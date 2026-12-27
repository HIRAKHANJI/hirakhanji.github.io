// Product clips play while they are on screen, and not at all for people who asked for less motion.
(function () {
  const P = globalThis.PAEIS;
  for (const v of document.querySelectorAll("video[data-auto]")) {
    if (P.still) { v.controls = true; continue; }
    new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.35 }).observe(v);
  }
})();
