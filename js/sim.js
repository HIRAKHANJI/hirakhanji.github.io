// Simulated readings for the site: ten things, scored with the product's own sum (score.js) and drift rule (trend.js).
(function (root) {
  const P = (root.PAEIS = root.PAEIS || {});
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  P.clamp = clamp;
  P.ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gaussian = (rnd) => () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  P.random = random; P.gaussian = gaussian;

  // [key, label, unit, best, limit, normal, noise, decimals, weight]; best and limit are pairs when the middle is healthy.
  P.reading = ([key, label, unit, best, limit, normal, noise, dec, weight]) => ({ key, label, unit, best, limit, normal, noise, dec, weight, band: Array.isArray(best) });
  P.distance = (r, v) => (r.band ? P.score.band(v, r.best, r.limit) : P.score.distance(v, r.best, r.limit));
  P.show = (r, v) => v.toFixed(r.dec).replace(/^-(0(\.0+)?)$/, (m, zero) => zero).replace("-", "\u2212");
  P.withUnit = (r, v) => `${P.show(r, v)}${r.unit ? (r.unit === "%" ? "%" : "\u00a0" + r.unit) : ""}`;
  // The whole sum for one thing: values is { key: number }.
  P.sum = (readings, values) => {
    const s = P.score.score(readings.map((r) => ({ d: P.distance(r, values[r.key]), weight: r.weight })));
    let worst = 0;
    s.parts.forEach((p, i) => { if (p.d > s.parts[worst].d) worst = i; });
    return { ...s, worst: readings[worst], worstD: s.parts[worst].d };
  };
  // The value at which a reading has used up the share d of its way to the limit.
  P.at = (r, d, side = 1) => {
    if (r.band) return side > 0 ? r.best[1] + (r.limit[1] - r.best[1]) * d : r.best[0] + (r.limit[0] - r.best[0]) * d;
    return r.best + (r.limit - r.best) * d;
  };
  // Slow, believable noise: a sum of sines, so that it needs no memory and never jumps.
  P.wobble = (seed, t) => (Math.sin(t * 0.9 + seed * 1.7) + Math.sin(t * 1.63 + seed * 3.1) * 0.7 + Math.sin(t * 2.71 + seed * 5.3) * 0.45) / 1.6;
  // A whole number that never says 80 while the state is still "Warning", nor 50 while it is "Critical".
  P.whole = (s) => (s < 80 && s >= 79.5 ? 79 : s < 50 && s >= 49.5 ? 49 : Math.round(s));
  P.word = (s) => (s < 50 ? "Critical" : s < 80 ? "Warning" : "Healthy");

  // How a failure shows: the reading that gives it away, and the one that moves with it. k = 1 is as bad as it gets, `to` how far that is.
  P.worn = (readings, fail, k, to = 0.78) => {
    const at = (r, d) => r.normal + (P.at(r, d) - r.normal) * k, by = (key) => readings.find((r) => r.key === key), out = { [fail.key]: at(by(fail.key), to) };
    if (fail.with) out[fail.with[0]] = at(by(fail.with[0]), fail.with[1]);
    return out;
  };

  // A slow failure, reading by reading, checked by the product's drift rule and its rules for messages: one when the limit is less than a day
  // away, one when the score falls below 80 and one when it falls below 50, each only if it holds for two checks in a row.
  // The repair comes once the reading has used up `until` of the way from "points start to come off" to its limit.
  P.failure = (readings, fail, seed = 5, until = 0.72) => {
    const hours = fail.hours, reading = readings.find((r) => r.key === fail.key), rest = Object.fromEntries(readings.map((r) => [r.key, r.normal]));
    const g = gaussian(random(seed));
    const from = reading.normal, limit = reading.band ? reading.limit[1] : reading.limit;
    const step = hours / 220, lead = hours * 0.28, stop = lead + (hours * (P.at(reading, until) - from)) / (limit - from), end = stop + hours * 0.24;
    const ts = [], vs = [], out = { step, end, stop, ts, vs, others: [], score: [], drift: null, near: null, low: null, critical: null, eta: [] };
    let streak = 0, close = 0, low = 0, bad = 0;
    for (let i = 0; i * step <= end; i++) {
      const t = i * step;
      const up = clamp((t - lead) / hours);
      const back = t > stop ? 1 - Math.exp(-(t - stop) / (hours * 0.035)) : 0;
      ts.push(t * 3600); vs.push(from + (limit - from) * up * (1 - back) + g() * reading.noise * 0.8);
      const other = fail.with ? { [fail.with[0]]: P.worn(readings, fail, up * (1 - back))[fail.with[0]] } : {};
      out.others.push(other); out.score.push(P.sum(readings, { ...rest, ...other, [reading.key]: vs[i] }).score);
      if (t > stop || i < 12) { out.eta.push(null); continue; }
      low = out.score[i] < 80 ? low + 1 : 0; bad = out.score[i] < 50 ? bad + 1 : 0;
      if (low === 2 && !out.low) out.low = { i, t, score: out.score[i] };
      if (bad === 2 && !out.critical) out.critical = { i, t, score: out.score[i] };
      const bottom = reading.band ? reading.limit[0] : Math.min(reading.best, limit), top = reading.band ? reading.limit[1] : Math.max(reading.best, limit);
      const w = P.trend.predictBreach(ts, vs, bottom, top, !reading.band && limit < reading.best, reading.band);
      streak = w ? streak + 1 : 0;
      out.eta.push(streak >= 3 ? w.eta / 3600 : null);
      if (streak === 3 && !out.drift) out.drift = { i, t, eta: w.eta / 3600 };
      close = streak && w.eta <= 24 * 3600 ? close + 1 : 0;
      if (streak >= 3 && close >= 2 && !out.near && !out.low) out.near = { i, t, eta: w.eta / 3600 };
    }
    return out;
  };
})(globalThis);
