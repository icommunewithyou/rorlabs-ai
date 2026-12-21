/* The first screen waits for its own font (2026-12-21). Chrome starts using the preloaded "ROR Hero KR" only when it first
   lays the page out, so on a slow phone the first frame was drawn in a wider font and the heading and chips rewrapped a
   moment later, pushing the sign-up box down and up. While .hero-wait is on, the first screen's contents are laid out but not
   shown (ror-site.css), and a box that moves unseen is not a layout shift. Loaded as a plain script right after the
   stylesheets, so the font face already exists and this runs before the first paint. */
(function () {
  var root = document.documentElement;
  var fonts = document.fonts;
  var LONGEST_WAIT_MS = 3000;   /* past this the text shows in whatever font there is, as before */
  if (!fonts || !fonts.load || !window.Promise) return;
  var show = function () { root.classList.remove('hero-wait'); };
  setTimeout(show, LONGEST_WAIT_MS);
  root.classList.add('hero-wait');
  /* both weights the first screen uses: 800 for the heading, 400 for the chips, lead and buttons */
  Promise.all([fonts.load('800 34px "ROR Hero KR"', '흩'), fonts.load('400 16px "ROR Hero KR"', '흩')]).then(show, show);
})();
