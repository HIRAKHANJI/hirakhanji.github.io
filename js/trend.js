// The PAEIS drift rule, ported line for line from apps/backend/src/paeis/trend.py
// (detect_drift and the breach part of analyze_field_trend). tests/trend.test.mjs compares the two.
(function (root) {
  const MIN_DRIFT_POINTS = 12; // fewer readings than this cannot show a drift
  const DRIFT_BUCKETS = 12; // average into time buckets first: damps noise and autocorrelation
  const MIN_DRIFT_T = 5.0; // slope must be at least this many standard errors from zero
  const MAX_HORIZON_SPANS = 1.5; // never look further ahead than 1.5x the time observed
  const MIN_RECENT_SHARE = 0.4; // the newer half must still move at 40%+ of the overall rate

  const sum = (a) => a.reduce((x, y) => x + y, 0);

  function regression(ts, vs) {
    const n = ts.length;
    if (n < 2) return [0, n ? vs[0] : 0];
    const xm = sum(ts) / n;
    const ym = sum(vs) / n;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < n; i++) {
      sxy += (ts[i] - xm) * (vs[i] - ym);
      sxx += (ts[i] - xm) ** 2;
    }
    if (sxx === 0) return [0, ym];
    const slope = sxy / sxx;
    return [slope, ym - slope * xm];
  }

  function bucketMeans(ts, vs, buckets) {
    const t0 = ts[0];
    const width = (ts[ts.length - 1] - t0) / buckets;
    const cells = Array.from({ length: buckets }, () => [0, 0, 0]);
    for (let i = 0; i < ts.length; i++) {
      const c = cells[Math.min(buckets - 1, Math.trunc((ts[i] - t0) / width))];
      c[0] += ts[i];
      c[1] += vs[i];
      c[2] += 1;
    }
    const filled = cells.filter((c) => c[2]);
    return [filled.map((c) => c[0] / c[2]), filled.map((c) => c[1] / c[2])];
  }

  function slopeWithError(ts, vs) {
    const [slope, intercept] = regression(ts, vs);
    const n = ts.length;
    const mean = sum(ts) / n;
    let sxx = 0;
    let res = 0;
    for (let i = 0; i < n; i++) {
      sxx += (ts[i] - mean) ** 2;
      res += (vs[i] - (slope * ts[i] + intercept)) ** 2;
    }
    if (n < 3 || sxx === 0) return [slope, Infinity, intercept];
    return [slope, Math.sqrt(res / (n - 2) / sxx), intercept];
  }

  function fitWindow(ts, vs) {
    const n = ts.length;
    const span = n ? ts[n - 1] - ts[0] : 0;
    if (n < MIN_DRIFT_POINTS || span <= 0) return null;
    const rel = ts.map((t) => t - ts[0]);
    const [xs, ys] = n >= 2 * DRIFT_BUCKETS ? bucketMeans(rel, vs, DRIFT_BUCKETS) : [rel, vs];
    if (xs.length < 6) return null;
    const [slope, se, intercept] = slopeWithError(xs, ys);
    return { xs, ys, span, slope, se, intercept };
  }

  // Do two flat levels explain this better than wear does, from the start or from later on?
  function isAStep(xs, ys) {
    const off = (part) => {
      const mean = sum(part) / part.length;
      return sum(part.map((y) => (y - mean) ** 2));
    };
    const n = xs.length;
    let step = Infinity;
    // The change may fall inside one bucket, so that one may lie between the two levels.
    for (let k = 2; k < n - 2; k++) step = Math.min(step, off(ys.slice(0, k)) + off(ys.slice(k + 1)));
    let wear = Infinity;
    for (let k = 0; k < n - 3; k++) { // flat until k, then a straight line
      const bent = xs.map((x) => Math.max(0, x - xs[k]));
      const [slope, intercept] = regression(bent, ys);
      wear = Math.min(wear, sum(ys.map((y, i) => (y - (slope * bent[i] + intercept)) ** 2)));
    }
    return step < wear;
  }

  function solidDrift(ts, vs) {
    const f = fitWindow(ts, vs);
    if (f === null) return null;
    if (f.slope === 0 || Math.abs(f.slope) < MIN_DRIFT_T * f.se) return null;
    const half = Math.floor(f.xs.length / 2);
    const recent = slopeWithError(f.xs.slice(half), f.ys.slice(half))[0];
    if (recent * f.slope <= 0 || Math.abs(recent) < MIN_RECENT_SHARE * Math.abs(f.slope)) return null;
    if (isAStep(f.xs, f.ys)) return null;
    return { slope: f.slope, slopeSe: f.se, level: f.slope * f.span + f.intercept, spanSeconds: f.span };
  }

  // Swap in the steepest supported slope from more recent windows: a window that starts before the drift
  // did dilutes its slope, which makes the limit look further away than it is.
  function atCurrentPace(gate, windows) {
    let best = gate;
    for (const [ts, vs] of windows) {
      const recent = solidDrift(ts, vs);
      if (recent && recent.slope * gate.slope > 0 && Math.abs(recent.slope) > Math.abs(best.slope)) best = recent;
    }
    return { ...best, spanSeconds: gate.spanSeconds }; // the longer observation decides how far ahead we may look
  }

  // Full history first, then its newer half, which catches a drift that began recently.
  function detectDrift(ts, vs) {
    const half = Math.floor(ts.length / 2);
    for (const [t, v] of [[ts, vs], [ts.slice(half), vs.slice(half)]]) {
      const drift = solidDrift(t, v);
      if (drift !== null) {
        return atCurrentPace(drift, [2, 3, 4].map((k) => Math.floor(t.length / k)).map((m) => [t.slice(-m), v.slice(-m)]));
      }
    }
    return null;
  }

  // Returns null when there is no supported warning, else { limit, eta, drift } with eta in seconds.
  // The product also watches hourly averages for drifts that take days; the site's examples do not need that part.
  function predictBreach(ts, vs, low, high, higherIsBetter, band) {
    if (ts.length < 3) return null;
    const drift = detectDrift(ts, vs);
    if (drift === null) return null;
    const rising = drift.slope > 0;
    if (!band && rising === higherIsBetter) return null; // moving toward the good end is recovery
    const current = vs[vs.length - 1];
    const limit = rising ? high : low;
    const dist = rising ? limit - drift.level : drift.level - limit;
    const alreadyPast = rising ? current >= limit : current <= limit;
    const eta = dist / Math.abs(drift.slope);
    if (dist <= 0 || alreadyPast || eta > MAX_HORIZON_SPANS * drift.spanSeconds) return null;
    return { limit, eta, drift };
  }

  // For the "noise is not a warning" scale only: how many standard errors the slope is from zero.
  function slopeStrength(ts, vs) {
    const f = fitWindow(ts, vs);
    return f === null || f.se === 0 ? 0 : Math.abs(f.slope) / f.se;
  }

  root.PAEIS = root.PAEIS || {};
  root.PAEIS.trend = { detectDrift, predictBreach, slopeStrength, regression, MIN_DRIFT_T };
})(globalThis);
