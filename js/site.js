// The top bar, the pictures that can be relit, and a clock that only runs for what is on screen.
(function (root) {
  const P = (root.PAEIS = root.PAEIS || {});
  P.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  P.$ = $; P.$$ = $$;

  // P.loop(element, (seconds, dt) => ...) calls back once a frame while the element is on screen.
  P.loop = (el, fn) => {
    let on = false, last = 0, t = 0, id = 0;
    const step = (now) => {
      id = 0;
      if (!on) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now; t += dt; fn(t, dt);
      id = requestAnimationFrame(step);
    };
    const start = () => { if (on && !id && !document.hidden) { last = performance.now(); id = requestAnimationFrame(step); } };
    new IntersectionObserver((e) => { on = e[e.length - 1].isIntersecting; start(); }, { rootMargin: "80px" }).observe(el);
    document.addEventListener("visibilitychange", start);
  };
  P.near = (el, fn, margin = "600px") => {
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { o.disconnect(); fn(); } }, { rootMargin: margin });
    o.observe(el);
  };

  const top = $(".top"), nav = $("#nav"), burger = $(".burger"), menu = $(".nav details");
  let opened = 0;
  const stuck = () => { top.classList.toggle("stuck", scrollY > 8); if (menu.open && innerWidth > 940 && Math.abs(scrollY - opened) > 160) menu.open = false; };
  menu.addEventListener("toggle", () => (opened = scrollY));
  menu.addEventListener("focusout", (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget) && innerWidth > 940) menu.open = false; });
  addEventListener("scroll", stuck, { passive: true }); stuck();
  burger.addEventListener("click", () => burger.setAttribute("aria-expanded", String(nav.classList.toggle("open"))));
  document.addEventListener("click", (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (menu.open) { menu.open = false; $("summary", menu).focus(); } else if (nav.classList.contains("open")) { burger.click(); burger.focus(); }
  });
})(globalThis);
