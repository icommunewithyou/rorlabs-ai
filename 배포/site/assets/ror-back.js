/* ROR Labs — "← 돌아가기" on the pages opened from the first screen (downturn.html, insurance.html). It goes back in the
   history, to the very place the reader left; a reader who came from elsewhere follows the link itself, to the first screen.
   Nothing is stored or sent. */
(function () {
  'use strict';
  function cameFromHere() {
    try {
      var r = new URL(document.referrer);   /* not .origin: in the iPhone app (capacitor://) it is always "null" */
      return history.length > 1 && r.protocol === location.protocol && r.host === location.host;
    } catch (e) { return false; }   /* no referrer: not a URL */
  }
  [].forEach.call(document.querySelectorAll('[data-back]'), function (a) {
    a.addEventListener('click', function (e) {
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || !cameFromHere()) return;
      e.preventDefault(); history.back();
    });
  });
})();
