// Product films play while they are on screen, and not at all for people who asked for less motion. Everybody can pause them.
(function () {
  const P = globalThis.PAEIS, films = P.$$("video[data-auto]");
  for (const box of new Set(films.map((v) => v.parentElement))) {
    const mine = films.filter((v) => v.parentElement === box), shown = () => mine.find((v) => v.offsetParent) || mine[0];
    const bar = document.createElement("div"), button = (text, act) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.addEventListener("click", act); bar.append(b); return b; };
    let stopped = P.still;
    bar.className = "filmbar";
    const go = button("", () => { stopped = !shown().paused; stopped ? shown().pause() : shown().play().catch(() => {}); });
    button("From the start", () => { stopped = false; shown().currentTime = 0; shown().play().catch(() => {}); });
    const name = () => (go.textContent = shown().paused ? "Play the film" : "Pause the film");
    for (const v of mine) {
      v.addEventListener("play", name); v.addEventListener("pause", name);
      new IntersectionObserver(([e]) => { if (e.isIntersecting && !stopped) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.35 }).observe(v);
    }
    name(); box.after(bar);
  }
})();
