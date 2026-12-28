// The one file to fill in before launch. Then run: node website/tools/build.mjs && node website/check.mjs
(function (root) {
  root.PAEIS = root.PAEIS || {};
  root.PAEIS.config = {
    contactEmail: "hello@paeis.com", // where "Get started" goes
    contactPhone: "", // optional
    founderName: "",
    founderBio: "", // two or three plain sentences
    securityEmail: "", // optional; contactEmail is used when empty
    siteUrl: "https://hirakhanji.github.io", // e.g. https://www.example.com, no trailing slash. Used for link previews and the site map.
  };
})(globalThis);
