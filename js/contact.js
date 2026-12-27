// Fills in an email in the visitor's own mail program. Nothing is sent from the page itself.
(function () {
  const to = globalThis.PAEIS.config.contactEmail, form = document.querySelector("#ask");
  if (!to || !form) return;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = (id) => document.getElementById(id).value.trim();
    const body = [`I want to watch: ${v("f-what")}`, `How many: ${v("f-many")}`, "", "What went wrong last time:", v("f-text")].join("\n");
    location.href = `mailto:${to}?subject=${encodeURIComponent(`PAEIS: ${v("f-what")}`)}&body=${encodeURIComponent(body)}`;
  });
})();
