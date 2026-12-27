// The page of one thing: its picture goes through a slow failure and back, with the score beside it.
(function () {
  const P = globalThis.PAEIS, { $, $$, ease } = P, el = $(".one [data-relight]");
  if (el) {
    const t = P.things[0], R = t.readings.map(P.reading), f = R.find((r) => r.key === t.fail.key), out = $(".readout"), id = t.id;
    const pic = new P.Relight(el);
    el.dataset.dir = "../img/";
    const paint = (time) => {
      const at = time % 13, k = P.still ? 0 : ease((at - 2) / 5) * (1 - ease((at - 10.4) / 1.2));
      const v = Object.fromEntries(R.map((r, i) => [r.key, r.normal + P.wobble(i, time) * r.noise * 0.5]));
      Object.assign(v, k ? P.worn(R, t.fail, k) : {});
      const s = P.sum(R, v);
      $("b", out).textContent = P.whole(s.score); out.style.setProperty("--c", P.css(s.score));
      $("strong", out).textContent = P.word(s.score); $("i", out).textContent = k > 0.15 ? `${f.label} ${P.withUnit(f, v[f.key])}` : `${t.thing}, ${R.length} readings`;
      $$("[data-r]").forEach((d, i) => { const r = R[i], p = s.parts[i]; $(".v", d).textContent = P.withUnit(r, v[r.key]); $(".track i", d).style.cssText = `transform:scaleX(${Math.max(0.015, p.d)});--c:${P.css(100 - p.d * 75, true)}`; });
      if (pic.gl) { pic.set(id, s.score, 1 + (k > 0.6 ? Math.sin(time * 4.5) * 0.1 : 0)); pic.tick(); }
    };
    paint(0);
    pic.start().then((ok) => { if (ok) { pic.follow(el.closest(".one")); paint(0); } }).catch(() => {});
    if (!P.still) P.loop($(".watching"), paint);
  }
})();
