// "Try it": pick a thing, turn its readings, or let it wear out and see what PAEIS would say.
(function () {
  const P = globalThis.PAEIS, { $, $$, clamp } = P, lab = $("#lab");
  if (!lab) return;
  const T = P.things.map((t) => ({ ...t, r: t.readings.map(P.reading) })), tabs = $$("[role=tab]"), turn = $(".dials", lab), see = $(".see", lab), msgs = $(".msgs", lab), plot = $(".plotbox svg", lab), go = $("#wear"), sumline = $(".sumline", lab);
  const GO = "Let it wear out", AGAIN = "Let it wear out again";
  const NS = "http://www.w3.org/2000/svg", el = (n, a, ...k) => { const e = document.createElementNS(NS, n); for (const x in a) e.setAttribute(x, a[x]); e.append(...k); return e; };
  let cur, vals, pic = null, run = null, ask = 0;
  const infos = JSON.parse($("#infos").textContent);

  const range = (r) => (r.band ? [r.limit[0], r.limit[1]] : r.limit > r.best ? [Math.min(r.normal, r.best) - (r.limit - r.best) * 0.15, r.limit] : [r.limit, Math.max(r.normal, r.best) + (r.best - r.limit) * 0.15]);
  const say = (title, text) => { const li = document.createElement("li"); li.append(title); const s = document.createElement("small"); s.textContent = text; li.append(s); $(".hint", msgs)?.remove(); msgs.prepend(li); while (msgs.children.length > 4) msgs.lastChild.remove(); };
  const quiet = (text) => { const li = document.createElement("li"); li.className = "hint"; li.textContent = text; msgs.replaceChildren(li); };

  function paint() {
    const s = P.sum(cur.r, vals), pts = P.score.wholePoints(s.parts), score = P.whole(s.score);
    lab.style.setProperty("--c", P.css(s.score));
    $(".readout b", lab).textContent = score; $(".readout strong", lab).textContent = P.word(s.score);
    $(".readout i", lab).textContent = s.score < 80 ? `${s.worst.label} is to blame` : s.worstD > 0.1 ? `${s.worst.label} is moving` : cur.thing;
    see.style.setProperty("--hot", clamp((82 - s.score) / 22));
    $$(".dial", turn).forEach((d, i) => {
      const r = cur.r[i], v = vals[r.key], [a, b] = range(r), inp = $("input", d), c = P.css(100 - s.parts[i].d * 75);
      if (document.activeElement !== inp || run) inp.value = v;
      inp.style.setProperty("--v", `${(clamp((v - a) / (b - a)) * 100).toFixed(1)}%`); inp.style.setProperty("--c", c);
      inp.setAttribute("aria-valuetext", `${P.withUnit(r, v)}, ${pts[i]} points off`);
      $("output", d).textContent = P.withUnit(r, v); $("output", d).style.color = c; $(".off", d).textContent = pts[i] ? `${pts[i]} point${pts[i] > 1 ? "s" : ""} off` : "no points off";
    });
    const off = pts.filter(Boolean), plain = 100 - pts.reduce((x, y) => x + y, 0);
    sumline.textContent = off.length ? `100 \u2212 ${off.join(" \u2212 ")} = ${plain}${s.cap < s.uncapped - 0.5 ? `. One bad reading caps the score at ${score}.` : ""}` : "100: every reading is where it should be";
    if (pic?.gl) pic.set(cur.id, s.score);
    return s;
  }
  async function picture() {
    const mine = ++ask, old = $(".relit", see), box = document.createElement("div");
    box.className = "relit"; box.dataset.relight = `thing-${cur.id}`;
    const img = new Image(); img.src = `img/thing-${cur.id}.webp`; img.alt = cur.kind;
    const js = document.createElement("script"); js.type = "application/json"; js.textContent = JSON.stringify(infos[cur.id]);
    const hot = new Image(); hot.src = `img/thing-${cur.id}-hot.webp`; hot.alt = ""; hot.className = "hot";
    box.append(img, hot, js); see.prepend(box); old?.remove(); pic?.gl?.getExtension("WEBGL_lose_context")?.loseContext(); pic = null;
    const p = new P.Relight(box);
    if ((await p.start().catch(() => false)) && mine === ask) { pic = p; pic.follow(see); pic.set(cur.id, P.sum(cur.r, vals).score); pic.draw(); }
  }
  function chart(f, i) {
    const W = plot.clientWidth, H = plot.clientHeight, r = failing(), lim = r.band ? r.limit[1] : r.limit, top = Math.max(lim, r.normal), low = Math.min(lim, r.normal), pad = (top - low) * 0.16;
    const X = (h) => (h / f.end) * W, Y = (v) => H - 24 - ((v - low + pad) / (top - low + 2 * pad)) * (H - 40);
    plot.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const out = [el("line", { x1: 0, x2: W, y1: Y(lim), y2: Y(lim), stroke: "#ff2f62", "stroke-width": 1.5, "stroke-dasharray": "2 7", "stroke-linecap": "round" })];
    const label = el("text", { x: 0, y: Y(lim) + (lim > r.normal ? -9 : 20), fill: "#ff8daa", "font-size": 13 }); label.textContent = `Limit ${P.withUnit(r, lim)}`; out.push(label);
    for (let d = 24; d < f.end; d += 24) { const x = X(d); if (f.end > 30) { out.push(el("line", { x1: x, x2: x, y1: 4, y2: H - 20, stroke: "rgba(255,255,255,.07)" })); const t = el("text", { x: x + 5, y: H - 2, fill: "#7f8896", "font-size": 12 }); t.textContent = `day ${d / 24 + 1}`; if (W > 480 || (d / 24) % 2) out.push(t); } }
    const n = Math.max(2, i + 1), d = "M" + f.vs.slice(0, n).map((v, k) => `${X(k * f.step).toFixed(1)} ${Y(v).toFixed(1)}`).join("L"), c = lab.style.getPropertyValue("--c");
    out.push(el("path", { d, fill: "none", stroke: c, "stroke-width": 2.5, "stroke-linejoin": "round" }));
    const x = X((n - 1) * f.step), y = Y(f.vs[n - 1]), e = f.eta[n - 1];
    if (e) { const to = Math.min(f.end, (n - 1) * f.step + e), k = (to - (n - 1) * f.step) / e; out.push(el("path", { d: `M${x} ${y}L${X(to)} ${y + (Y(lim) - y) * k}`, stroke: "#fff", "stroke-width": 1.8, "stroke-dasharray": "6 6", fill: "none", opacity: 0.8 })); }
    out.push(el("circle", { cx: x, cy: y, r: 6, fill: "#fff" }));
    plot.replaceChildren(...out);
  }
  const failing = () => cur.r.find((r) => r.key === cur.fail.key);
  const when = (h) => `on day ${Math.floor(h / 24) + 1}`;
  function wear() {
    const r = failing(), f = P.failure(cur.r, cur.fail, 5 + Math.floor(Math.random() * 40));
    run = { f, t: 0, said: 0, read: 0 }; quiet("Running. Nothing to say yet."); go.textContent = "Stop";
    if (P.still) { const i = f.vs.length - 1; vals = { ...vals, ...f.others[i], [r.key]: f.vs[i] }; for (const m of story(f, r)) say(m[1], m[2]); paint(); chart(f, i); run = null; go.textContent = AGAIN; }
    else if (innerWidth <= 940 || lab.getBoundingClientRect().bottom > innerHeight) lab.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const story = (f, r) => [f.drift && [f.drift.t, `${cur.thing}: ${r.label.toLowerCase()} is drifting`, `Seen ${when(f.drift.t)}. Limit in about ${Math.round(f.drift.eta)} h at the current pace, often sooner.`],
    f.near && [f.near.t + 0.01, `Message: ${cur.thing} may be heading for a limit`, `Sent ${when(f.near.t)}, with about ${Math.round(f.near.eta)} h to go.`],
    f.low && [f.low.t + 0.02, `Message: ${cur.thing} health is ${Math.floor(f.low.score)}`, `Sent ${when(f.low.t)}. Worst reading: ${r.label.toLowerCase()} at ${P.withUnit(r, f.vs[f.low.i])}.`],
    f.critical && [f.critical.t + 0.03, `Message: now critical, health is ${Math.floor(f.critical.score)}`, `Sent ${when(f.critical.t)}.`],
    [f.stop, cur.fail.fix, `${when(f.stop)[0].toUpperCase()}${when(f.stop).slice(1)}. The score comes back by itself${f.near || f.low ? ", and one last message says it is over" : ""}.`]].filter(Boolean);
  function pick(n) {
    cur = T[(n + T.length) % T.length]; run = null; go.textContent = GO;
    tabs.forEach((b, k) => { const on = T[k] === cur; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
    const b = tabs[T.indexOf(cur)], strip = b.parentElement; strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: "smooth" });
    vals = Object.fromEntries(cur.r.map((r) => [r.key, r.normal]));
    turn.replaceChildren(...cur.r.map((r, i) => {
      const d = document.createElement("div"), [a, z] = range(r), id = `d-${i}`; d.className = "dial";
      d.innerHTML = `<label for="${id}"></label><output for="${id}"></output><input type="range" id="${id}" step="any"><div class="pts"><span class="off"></span><span class="lim"></span></div>`;
      $("label", d).textContent = r.label; const inp = $("input", d); inp.min = a; inp.max = z; inp.value = r.normal;
      $(".lim", d).textContent = r.band ? `fine ${P.show(r, r.best[0])} to ${P.show(r, r.best[1])}` : `limit ${P.withUnit(r, r.limit)}`;
      inp.addEventListener("input", () => { if (run) { run = null; go.textContent = GO; } vals[r.key] = Number(inp.value); paint(); });
      return d;
    }));
    quiet("Messages appear here."); const f = P.failure(cur.r, cur.fail, 5); paint(); chart({ ...f, eta: [] }, 1); picture();
    history.replaceState(null, "", `#${cur.id}`);
  }
  tabs.forEach((b, n) => {
    b.addEventListener("click", () => pick(n));
    b.addEventListener("keydown", (e) => { const m = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (m) { const k = (n + m + T.length) % T.length; pick(k); tabs[k].focus(); } });
  });
  go.addEventListener("click", () => { if (run) { run = null; go.textContent = GO; } else wear(); });
  $("#reset").addEventListener("click", () => pick(T.indexOf(cur)));
  pick(Math.max(0, T.findIndex((t) => `#${t.id}` === location.hash)));
  P.loop(lab, (t, dt) => {
    if (run) {
      // Nothing happens for the first days, so they pass quicker. After a message time nearly stands still: long enough to read it.
      run.read = Math.max(0, run.read - dt);
      run.t += ((dt * run.f.end) / 24) * (run.read ? 0.1 : run.f.score[Math.floor(run.t / run.f.step)] > 97 && run.t < run.f.stop ? 6 : 1); const i = Math.min(run.f.vs.length - 1, Math.floor(run.t / run.f.step)), r = failing();
      Object.assign(vals, run.f.others[i], { [r.key]: run.f.vs[i] }); paint(); chart(run.f, i);
      const next = story(run.f, r)[run.said];
      if (next && !run.read && run.t >= next[0]) { say(next[1], next[2]); run.said++; run.read = 3.2; }
      if (i >= run.f.vs.length - 1 && !run.read) { run = null; go.textContent = AGAIN; }
    }
    if (pic?.gl) pic.tick();
  });
})();
