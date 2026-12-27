// The PAEIS health score, as the product computes it.
//
//   health = 100 x (1 - sum(w_i x d_i))
//
// d_i is how far reading i has moved from its healthy end (0) to its limit (1).
// The weights add up to 1. Source: apps/backend/src/paeis/normalizer.py and engine.py.
(function (root) {
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  // Works in both directions: a limit below the healthy end means "lower is worse".
  function distance(value, healthy, limit) {
    if (!Number.isFinite(value) || healthy === limit) return 0.5; // the product treats these as unknown
    return clamp01((value - healthy) / (limit - healthy));
  }

  // A reading that is best in the middle, such as pH: 0 inside [low, high], 1 at either outer limit. normalize_band().
  function band(value, [low, high], [outLow, outHigh]) {
    if (!Number.isFinite(value)) return 0.5;
    if (value < low) return clamp01((low - value) / (low - outLow));
    return clamp01((value - high) / (outHigh - high));
  }

  // ==== CAP: START =======================================================================
  // One bad reading must not be averaged away by healthy ones: a machine can score at most 30 points
  // above its worst reading. Source: engine.py, WORST_READING_MARGIN and _score_detail.
  // To take the cap off the site, make this return 100.
  const WORST_READING_MARGIN = 30;
  function capFor(parts) {
    const worst = parts.reduce((m, p) => Math.max(m, p.d), 0);
    return Math.min(100, 100 * (1 - worst) + WORST_READING_MARGIN);
  }
  // ==== CAP: END =========================================================================

  // readings: [{ value, healthy, limit, weight }], or [{ d, weight }] when the distance is already known
  function score(readings) {
    const total = readings.reduce((s, r) => s + r.weight, 0) || 1;
    const parts = readings.map((r) => {
      const d = r.d ?? distance(r.value, r.healthy, r.limit);
      const weight = r.weight / total;
      return { d, weight, points: 100 * weight * d };
    });
    const uncapped = Math.max(0, Math.min(100, 100 - parts.reduce((s, p) => s + p.points, 0)));
    const cap = capFor(parts);
    return { score: Math.min(uncapped, cap), uncapped, cap, parts };
  }

  // Whole points that still add up to 100 minus the rounded score, so the sum can be checked by eye.
  function wholePoints(parts) {
    const lost = 100 - Math.round(100 - parts.reduce((s, p) => s + p.points, 0));
    const out = parts.map((p) => Math.floor(p.points));
    let left = lost - out.reduce((a, b) => a + b, 0);
    const order = parts.map((p, i) => [p.points - out[i], i]).sort((a, b) => b[0] - a[0]);
    for (const [, i] of order) {
      if (left <= 0) break;
      out[i] += 1;
      left -= 1;
    }
    return out;
  }

  // Same cut-offs as the product (entity_store.py: CRITICAL_HEALTH, DEGRADED_HEALTH).
  const status = (s) => (s < 50 ? "critical" : s < 80 ? "degraded" : "healthy");

  root.PAEIS = root.PAEIS || {};
  root.PAEIS.score = { distance, band, capFor, score, wholePoints, status };
})(globalThis);
