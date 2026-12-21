/* ROR Labs — 보험금 점검 (insurance.html): the calculations behind the insurer disclosure tables. Pure functions:
   numbers in, numbers out. Nothing here touches the page, storage or the network, so the same file runs in the page
   (window.RORInsurerCalc), in tools/build-insurers.js and in the Node tests. Sorting and the middle value come from
   ror-brokers.js (RORBrokerCalc), shared with 하락장 점검. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RORInsurerCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MS = 86400000;
  /* a half-year disclosure appears about three months after the half ends; a quarterly one within two months */
  var MAX_DAYS = { half: 270, quarter: 150 };
  var CLAIM_KEYS = ['unpaid', 'cancelAfter', 'fastRate', 'fastDays', 'lateRate', 'lateDays'];

  /* columns each "나에게 해당하는 것" choice brings forward */
  var SITUATIONS = { claim: ['unpaid', 'late'], agent: ['missale'], longterm: ['solvency'] };
  /* columns of each table; the car-insurance disclosure has no mis-selling figure */
  var VIEWS = {
    life: ['name', 'unpaid', 'late', 'missale', 'solvency', 'complaints'],
    long: ['name', 'unpaid', 'late', 'missale', 'solvency', 'complaints'],
    auto: ['name', 'unpaid', 'late', 'solvency', 'complaints']
  };

  /* every claim figure zero: the insurer had no claims to pay or refuse (e.g. a pension-only company) */
  function isNoClaims(c) {
    if (!c) return false;
    for (var i = 0; i < CLAIM_KEYS.length; i++) if (c[CLAIM_KEYS[i]] !== 0) return false;
    return true;
  }

  function avgComplaints(quarters) {
    var sum = 0, n = 0;
    Object.keys(quarters || {}).forEach(function (q) {
      var v = quarters[q];
      if (v && typeof v.per100k === 'number') { sum += v.per100k; n++; }
    });
    return { value: n ? Math.round(sum / n * 100) / 100 : null, n: n };
  }

  function daysBetween(from, to) { return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS); }

  function staleByCycle(sources, today) {
    return Object.keys(sources).map(function (k) {
      return { key: k, asOf: sources[k].asOf, days: daysBetween(sources[k].asOf, today), limit: MAX_DAYS[sources[k].cycle] };
    }).filter(function (s) { return s.limit !== undefined && s.days > s.limit; })
      .map(function (s) { return { key: s.key, asOf: s.asOf, days: s.days }; });
  }

  return { MAX_DAYS: MAX_DAYS, SITUATIONS: SITUATIONS, VIEWS: VIEWS, isNoClaims: isNoClaims, avgComplaints: avgComplaints, staleByCycle: staleByCycle };
});
