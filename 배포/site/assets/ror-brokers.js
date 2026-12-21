/* ROR Labs — 하락장 점검 (downturn.html): the calculations behind the broker disclosure table. Pure functions: numbers
   in, numbers out. Nothing here touches the page, storage or the network, so the same file runs in the page
   (window.RORBrokerCalc), in tools/build-brokers.js and in the Node tests.

   Interest follows the worked example on the KOFIA 신용거래융자 이자율 page: 체차법 charges each day at the rate of the
   period that day falls in, 소급법 charges every day at the rate of the period the loan ends in; both count a year
   as 365 days and round to the won once, at the end. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RORBrokerCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MS = 86400000;
  var STALE_DAYS = 150;          /* a quarterly disclosure appears within two months of the quarter's end */

  /* columns each "나에게 해당하는 것" choice brings forward */
  var SITUATIONS = { credit: ['rate61', 'int60', 'method'], app: ['outage4'], report: ['buy', 'hold', 'sell'] };

  /* rates: [[fromDay, toDay or null for "and after", percent], ...] as published */
  function rateOn(rates, day) {
    if (!rates) return null;
    for (var i = 0; i < rates.length; i++) {
      var r = rates[i];
      if (day >= r[0] && (r[1] === null || day <= r[1])) return r[2];
    }
    return null;
  }

  function interest(rates, method, principal, days) {
    var last = rateOn(rates, days);
    if (last === null || (method !== '체차' && method !== '소급')) return null;   /* 기타: the firm's own rules, no example */
    if (method === '소급') return Math.round(principal * last / 100 * days / 365);
    var sum = 0;
    for (var d = 1; d <= days; d++) {
      var r = rateOn(rates, d);
      if (r === null) return null;
      sum += principal * r / 100 / 365;
    }
    return Math.round(sum);
  }

  function median(values) {
    var v = values.filter(function (x) { return x !== null && x !== undefined; }).sort(function (a, b) { return a - b; });
    if (!v.length) return null;
    var m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  function byName(a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); }

  /* a new array; firms without the value always go last, whichever way the list runs */
  function sortFirms(firms, key, dir) {
    var sign = dir === 'desc' ? -1 : 1;
    return firms.slice().sort(function (a, b) {
      var x = a[key], y = b[key], xn = x === null || x === undefined, yn = y === null || y === undefined;
      if (xn || yn) return xn && yn ? byName(a, b) : (xn ? 1 : -1);
      var c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko');
      return c ? sign * c : byName(a, b);
    });
  }

  function daysBetween(from, to) { return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS); }

  function staleSources(sources, today, maxDays) {
    var limit = maxDays === undefined ? STALE_DAYS : maxDays;
    return Object.keys(sources).map(function (k) {
      return { key: k, asOf: sources[k].asOf, days: daysBetween(sources[k].asOf, today) };
    }).filter(function (s) { return s.days > limit; });
  }

  return { SITUATIONS: SITUATIONS, STALE_DAYS: STALE_DAYS, rateOn: rateOn, interest: interest, median: median, sortFirms: sortFirms, staleSources: staleSources };
});
