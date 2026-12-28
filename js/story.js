// "It sees the slow ones coming": a few days of one freezer, drawn as you scroll. The readings are simulated; what is said, and when,
// comes from the product's own drift rule (trend.js).
(function () {
  const P = globalThis.PAEIS, { $, $$, clamp } = P, box = $("#story");
  if (!box) return;
  const S = JSON.parse($("script[type='application/json']", box).textContent);
  const svg = $(".plot svg", box), now = $(".now b", box), label = $(".now span", box), beats = $$(".beat", box);
  const NS = "http://www.w3.org/2000/svg";
  const el = (n, a, ...kids) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
  let W = 0, H = 0, parts = null;
  const lo = S.from - 8, hi = S.limit + 5;
  const X = (h) => 6 + (h / S.end) * (W - 14), Y = (v) => H - 30 - ((v - lo) / (hi - lo)) * (H - 50);
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], name = (d) => (W < 680 ? DAYS[d].slice(0, 3) : DAYS[d]);
  const day = (h) => `${name(Math.floor(h / 24))} ${String(Math.floor(h % 24)).padStart(2, "0")}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, "0")}`;

  function lay() {
    W = svg.clientWidth; H = svg.clientHeight;
    if (!W || !H) return;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const bg = [];
    for (let d = 0; d * 24 < S.end; d++) {
      const h = d * 24, x = X(h);
      if (h > 0) bg.push(el("line", { x1: x, x2: x, y1: 8, y2: H - 26, stroke: "rgba(255,255,255,.08)" }));
      const t = el("text", { x: x + (h > 0 ? 8 : 0), y: H - 6, fill: "#8d96a5", "font-size": 13 }); t.textContent = S.end - h > 9 ? name(d) : ""; bg.push(t);
    }
    const lim = el("line", { x1: X(0), x2: X(S.end), y1: Y(S.limit), y2: Y(S.limit), stroke: "#ff2f62", "stroke-width": 1.5, "stroke-dasharray": "2 7", "stroke-linecap": "round" });
    const lt = el("text", { x: X(0), y: Y(S.limit) - 10, fill: "#ff8daa", "font-size": 14 }); lt.textContent = `Limit ${S.limit}\u00a0°C`;
    const lead = el("text", { x: X(0), y: Y(S.from) + 34, fill: "#b4bdca", "font-size": 14 }); lead.textContent = "Compressor temperature, °C";
    const pts = S.vs.map((v, i) => [X(i * S.step), Y(v)]);
    const d = "M" + pts.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L");
    const cut = el("rect", { x: 0, y: 0, width: 0, height: H });
    const grad = el("linearGradient", { id: "g1", gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: Y(S.best), y2: Y(S.limit) }, ...[[0, "#86c8ff"], [0.4, "#ffc9d8"], [0.8, "#ff2f62"]].map(([o, c]) => el("stop", { offset: o, "stop-color": c })));
    const fill = el("linearGradient", { id: "g2", x1: 0, x2: 0, y1: 0, y2: 1 }, el("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 0.13 }), el("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 0 }));
    const area = el("path", { d: `${d}L${X(S.vs.length * S.step - S.step)} ${H - 30}L${X(0)} ${H - 30}Z`, fill: "url(#g2)" });
    const line = el("path", { d, fill: "none", stroke: "url(#g1)", "stroke-width": W < 680 ? 2.5 : 3, "stroke-linejoin": "round", "stroke-linecap": "round" });
    const ahead = el("path", { fill: "none", stroke: "#fff", "stroke-width": 2, "stroke-dasharray": "7 7", opacity: 0 });
    const eta = el("text", { fill: "#fff", "font-size": W < 680 ? 14 : 17, "font-weight": 600, "text-anchor": W < 680 ? "start" : "end", opacity: 0 });
    const dot = el("circle", { r: 7, fill: "#fff" }), halo = el("circle", { r: 16, fill: "#fff", opacity: 0.16 });
    const marks = S.marks.map((m) => { const x = X(m.t), y = Y(S.vs[Math.min(S.vs.length - 1, Math.round(m.t / S.step))]); return el("g", { opacity: 0 }, el("circle", { cx: x, cy: y, r: 5, fill: "#050609", stroke: "#fff", "stroke-width": 2 })); });
    svg.replaceChildren(el("defs", {}, grad, fill, el("clipPath", { id: "c1" }, cut)), ...bg, lim, lt, lead, el("g", { "clip-path": "url(#c1)" }, area, line), ahead, eta, ...marks, halo, dot);
    parts = { cut, dot, halo, ahead, eta, marks };
  }
  function show(p) {
    if (!parts) return;
    const h = clamp(p) * S.end, i = Math.min(S.vs.length - 1, h / S.step), a = Math.floor(i), f = i - a, v = S.vs[a] + ((S.vs[a + 1] ?? S.vs[a]) - S.vs[a]) * f, s = S.score[a] + ((S.score[a + 1] ?? S.score[a]) - S.score[a]) * f;
    const x = X(h), y = Y(v);
    parts.cut.setAttribute("width", x);
    for (const c of [parts.dot, parts.halo]) { c.setAttribute("cx", x); c.setAttribute("cy", y); }
    parts.dot.setAttribute("fill", P.css(s)); parts.halo.setAttribute("fill", P.css(s));
    now.textContent = P.whole(s); now.style.setProperty("--c", P.css(s)); label.textContent = W < 680 ? day(h) : `Score, ${day(h)}`;
    const e = S.eta[a];
    if (e && h < S.stop) {
      const to = Math.min(S.end, h + e), k = (to - h) / e;
      parts.ahead.setAttribute("d", `M${x} ${y}L${X(to)} ${y + (Y(S.limit) - y) * k}`); parts.ahead.setAttribute("opacity", 0.75);
      parts.eta.textContent = `Limit in about ${Math.round(e)} h at the current pace`;
      if (W < 680) { parts.eta.setAttribute("x", X(0)); parts.eta.setAttribute("y", Y(S.limit) + 26); } else { parts.eta.setAttribute("x", Math.max(330, Math.min(W - 4, x - 22))); parts.eta.setAttribute("y", Math.max(Y(S.limit) + 26, y - 26)); } parts.eta.setAttribute("opacity", 1);
    } else { parts.ahead.setAttribute("opacity", 0); parts.eta.setAttribute("opacity", 0); }
    S.marks.forEach((m, k) => parts.marks[k].setAttribute("opacity", h >= m.t ? 1 : 0));
    let on = 0; S.marks.forEach((m, k) => { if (h >= m.t) on = k; });
    beats.forEach((b, k) => { b.classList.toggle("on", k === on); const from = S.marks[k].t, to = S.marks[k + 1]?.t ?? S.end; b.style.setProperty("--p", clamp((h - from) / (to - from))); });
  }
  const at = () => { const r = box.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); };
  const pinned = !P.still;
  if (pinned) box.classList.add("pinned");
  let shown = -1;
  new ResizeObserver(() => { lay(); shown = -1; show(pinned ? at() : 1); }).observe(svg);
  if (pinned) P.loop(box, () => { const p = at(); const q = shown < 0 ? p : shown + (p - shown) * 0.16; if (Math.abs(q - shown) > 0.0002) { shown = q; show(q); } });
  else beats.forEach((b) => b.classList.add("on"));
})();
