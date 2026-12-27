// Home page: the first screen, and "numbers in, one score out".
(function () {
  const P = globalThis.PAEIS, { $, $$, clamp, ease } = P;
  const T = P.things, by = Object.fromEntries(T.map((t) => [t.id, { ...t, r: t.readings.map(P.reading) }]));
  const failing = (t) => t.r.find((r) => r.key === t.fail.key);

  // First screen: every ring breathes a little; now and then one thing gets into trouble and is put right.
  const hero = $("#stage");
  if (hero) {
    const phone = matchMedia("(max-width: 680px)").matches;
    const el = $("[data-relight]", hero);
    const [wide, tall] = $$("script", el);
    if (phone) { el.dataset.relight = "hero-phone"; wide.remove(); } else tall.remove();
    const info = JSON.parse($("script", el).textContent);
    const tags = Object.fromEntries($$(".tag", hero).map((a) => [a.dataset.id, a])), say = $(".say", hero), pic = new P.Relight(el);
    // How far each one gets before it is put right. The disk is dealt with while its score is still good.
    const PLAYS = [["cold", 0.78], ["fleets", 0.62], ["servers", 0.4], ["manufacturing", 0.86], ...(phone ? [] : [["labs", 0.7], ["water", 0.9]])], LEN = 9.6;
    const rest = Object.fromEntries(T.map((t, i) => [t.id, 0.03 + ((i * 37) % 9) / 60]));
    // The readings of one thing whose bad reading has used up the share d of its way to the limit, and the product's own sum of them.
    const state = (t, d, k) => {
      const vals = Object.fromEntries(t.r.map((r) => [r.key, r.normal])), f = failing(t);
      vals[f.key] = P.at(f, d);
      if (t.fail.with) { const w = t.r.find((r) => r.key === t.fail.with[0]); vals[w.key] = w.normal + (P.at(w, t.fail.with[1]) - w.normal) * k; }
      return { v: vals[f.key], score: P.sum(t.r, vals).score };
    };
    let playing = !P.still, clock = 0, shown = "";
    const button = $("#pause");
    const paint = (time, dt) => {
      if (playing) clock += dt;
      const lap = Math.max(0, clock - 2.2), n = Math.floor(lap / LEN), at = lap % LEN, [id, depth] = PLAYS[n % PLAYS.length], t = by[id], r = failing(t);
      let now = null;
      const down = clock > 2.2 ? ease((at - 0.7) / 3.4) * (1 - ease((at - 7) / 1.4)) : 0;
      for (const [i, k] of info.order.entries()) {
        const bad = k === id ? down : 0, d = rest[k] + Math.max(0, P.wobble(i, time)) * 0.03 * (1 - bad) + (depth - rest[k]) * bad, x = state(by[k], d, bad), s = x.score;
        if (k === id) now = x;
        const turn = ease((clock - 0.25 - i * 0.12) / 0.5), pulse = bad > 0.5 ? 1 + Math.sin(time * 5) * 0.14 * bad : 1;
        if (pic.gl) pic.set(k, s, turn * pulse);
        const a = tags[k], text = String(P.whole(s));
        if (a.lastText !== text) { a.lastText = text; $("i", a).textContent = text; a.style.setProperty("--c", P.css(s)); }
        a.classList.toggle("bad", s < 80);
      }
      const v = now.v, fixed = at > 6.8, back = fixed && now.score >= 80 && at > 7.6;
      const on = clock > 2.2 && (fixed ? at < 9.2 : down > 0.28);
      if (shown !== id) { shown = id; const [x, y] = info.things[id].top; say.style.left = `clamp(16px, calc(${x * 100}% - 172px), calc(100% - ${say.offsetWidth + 16}px))`; say.style.top = `calc(${y * 100}% - 6px)`; }
      if (on) {
        const score = tags[id].lastText, share = clamp((v - r.normal) / (r.limit - r.normal));
        $("u", say).textContent = score; $("u", say).style.setProperty("--c", P.css(Number(score), true));
        $("strong", say).textContent = fixed ? t.fail.fix : t.thing;
        $("span", say).textContent = back ? `${t.thing} is fine.` : fixed ? `${r.label} is ${r.limit > r.best ? "falling" : "rising"} again.` : `${r.label} is at ${P.withUnit(r, v)}.`;
        $("b", say).textContent = fixed ? "" : `Limit ${P.withUnit(r, r.limit)}`;
        $("em", say).textContent = back ? (depth < 0.5 ? "Caught early" : "Back to healthy") : fixed ? "The score is coming back" : "Drifting toward its limit";
        $(".meter i", say).style.cssText = `width:${(share * 100).toFixed(1)}%;--c:${P.css(now.score, true)}`;
      }
      if (say.classList.contains("on") !== on) {
        say.classList.toggle("on", on);
        // The card takes the place of its own label, and of any other label it would half cover.
        const c = say.getBoundingClientRect();
        for (const a of Object.values(tags)) { const b = a.firstElementChild.getBoundingClientRect(); a.classList.toggle("under", on && b.right > c.left && b.left < c.right && b.bottom > c.top - 14 && b.top < c.bottom + 14); }
      }
      if (pic.gl) { pic.studio = 0.25 + 0.75 * ease(clock / 1.6); if (clock < 1.8) pic.dirty = true; pic.tick(); }
    };
    if (P.still) { clock = 2.3 + 4.2; paint(0, 0); }
    pic.start().then((ok) => { if (ok && !P.still) pic.follow(hero.closest(".hero")); if (P.still) paint(0, 0); }).catch(() => {});
    if (!P.still) P.loop(hero, paint);
    button.hidden = P.still;
    button.addEventListener("click", () => { playing = !playing; button.textContent = playing ? "Pause the animation" : "Play the animation"; });
  }

  // Numbers in, one score out.
  const box = $("#sum");
  if (box) {
    const tabs = $$("[role=tab]"), rows = $(".reads", box), svg = $(".wires svg", box), pics = $(".pic", box), LEN = 9;
    let i = 0, t0 = 0, auto = !P.still, cur = null;
    const build = (n, user) => {
      i = (n + T.length) % T.length; t0 = 0; if (user) auto = false;
      cur = by[T[i].id];
      tabs.forEach((b, k) => { b.setAttribute("aria-selected", k === i); b.tabIndex = k === i ? 0 : -1; b.style.setProperty("--p", 0); });
      const strip = tabs[i].parentElement; strip.scrollTo({ left: tabs[i].offsetLeft - strip.clientWidth / 2 + tabs[i].offsetWidth / 2, behavior: user || auto ? "smooth" : "auto" });
      rows.replaceChildren(...cur.r.map((r) => {
        const d = document.createElement("div"); d.className = "read"; d.innerHTML = '<span></span><b></b><div class="track"><i></i></div>'; d.firstChild.textContent = r.label; return d;
      }));
      const N = "http://www.w3.org/2000/svg";
      svg.replaceChildren(...cur.r.flatMap((_, k) => {
        const y = 10 + (80 * (k + 0.5)) / cur.r.length, path = `M0 ${y}C55 ${y} 45 50 100 50`;
        return [0, 1].map((dot) => { const p = document.createElementNS(N, "path"); p.setAttribute("d", path); p.setAttribute("vector-effect", "non-scaling-stroke"); p.setAttribute("pathLength", "100"); p.style.cssText = dot ? "fill:none;stroke-linecap:round;stroke-dasharray:0 25" : "fill:none;stroke:#cdd4de;stroke-width:1.5"; return p; });
      }));
      const [a, b] = $$("img", pics); a.src = `img/thing-${cur.id}.webp`; b.src = `img/thing-${cur.id}-hot.webp`; a.alt = cur.kind;
      $("p", pics).innerHTML = ""; $("p", pics).append(cur.thing, Object.assign(document.createElement("span"), { textContent: cur.kind }));
      draw(0, 0);
    };
    const draw = (time, dt) => {
      t0 += dt;
      const k = P.still ? 1 : ease((t0 - 1.4) / 3.4) * (1 - ease((t0 - 7.4) / 0.9)), f = failing(cur), vals = {}, worn = P.worn(cur.r, cur.fail, k);
      cur.r.forEach((r, n) => { const w = P.wobble(n + i, time) * r.noise * 0.55; vals[r.key] = r.key in worn ? worn[r.key] + w * (1 - k) : r.normal + w; });
      const s = P.sum(cur.r, vals), score = P.whole(s.score);
      box.style.setProperty("--c", P.css(s.score, true)); box.style.setProperty("--s", `${s.score.toFixed(1)}%`); pics.style.setProperty("--hot", clamp((k - 0.3) / 0.5));
      $(".score", box).textContent = score; $(".state", box).textContent = P.word(s.score);
      $(".why", box).textContent = s.score < 80 ? `${f.label} is at ${P.withUnit(f, vals[f.key])}. The limit is ${P.withUnit(f, f.band ? f.limit[1] : f.limit)}.${s.cap < s.uncapped - 0.5 ? " It holds the whole score down." : ""}` : k > 0.12 ? `${f.label} is moving.` : "Nothing needs you here.";
      $$(".read", rows).forEach((d, n) => {
        const r = cur.r[n], p = s.parts[n]; $("b", d).innerHTML = ""; $("b", d).append(P.show(r, vals[r.key]), Object.assign(document.createElement("small"), { textContent: r.unit }));
        d.classList.toggle("bad", p.d > 0.4); d.style.setProperty("--d", Math.max(0.015, p.d)); d.style.setProperty("--c", P.css(100 - p.d * 75, true));
        const dot = svg.children[n * 2 + 1], hot = p.d > 0.25; dot.style.stroke = hot ? P.css(100 - p.d * 75, true) : "#7cb9e6"; dot.style.strokeWidth = hot ? 7 : 4.5; dot.style.strokeDashoffset = -((time * (hot ? 34 : 17) + n * 7) % 25);
      });
      if (auto) { tabs[i].style.setProperty("--p", clamp(t0 / LEN)); if (t0 > LEN) build(i + 1); }
    };
    tabs.forEach((b, n) => {
      b.addEventListener("click", () => build(n, true));
      b.addEventListener("keydown", (e) => { const m = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (m) { build(n + m, true); tabs[i].focus(); } });
    });
    build(0);
    if (!P.still) P.loop(box, draw);
  }

  // The last picture on the page: rings light up one after another, for ever.
  const ask = $(".ask [data-relight]");
  if (ask) P.near(ask, async () => {
    const pic = new P.Relight(ask);
    if (!(await pic.start().catch(() => false)) || P.still) return;
    pic.follow(ask.closest(".ask"));
    P.loop(ask, (t) => { pic.info.order.forEach((n, i) => pic.set(n, 100, 0.42 + 0.62 * Math.max(0, Math.sin(t * 0.9 - pic.info.things[n].c[0] * 7)) ** 2)); pic.tick(); });
  });
})();
