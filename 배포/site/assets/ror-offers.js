/* ROR Labs — offers from businesses, for people who agreed to marketing alerts.
   The server sends every current offer with its filter. Whether an offer is for this person is decided HERE, against the
   answers and index kept on this device; that decision is never sent anywhere. Two bare counts go back per offer —
   shown and opened — once a day per browser, with nothing about who. */
(function (root) {
  'use strict';
  var KNOWN = ['idx', 'area', 'areaIdx', 'sex', 'age', 'income', 'sido'];
  /* a financial company's ad may be narrowed by 시·도 only, and no offer is aimed by the health area (api/offers.js) */
  var FINANCIAL = ['insurance', 'investment', 'loan'], FINANCIAL_KEYS = ['sido'], HEALTH_AREA = 'M1';
  function isFinancial(kind) { return FINANCIAL.indexOf(kind) > -1; }
  var MONTHS_IN_YEAR = 12;

  /* 2026-07-01: 광주광역시 + 전라남도 → 전남광주통합특별시, every 시·군·구 kept. A person there is in the merged 시·도 and in the
     former one their 시·군·구 belonged to, so an offer for either name still finds them; a former name means just its part. */
  var MERGED = '전남광주통합특별시', GWANGJU_GU = ['동구', '서구', '남구', '북구', '광산구'];
  function sidoNames(sido, sgg) {
    if (sido === '광주광역시' || sido === '전라남도') return [MERGED, sido];
    if (sido !== MERGED) return sido ? [sido] : [];
    return sgg ? [MERGED, GWANGJU_GU.indexOf(sgg) > -1 ? '광주광역시' : '전라남도'] : [MERGED];
  }
  function inRange(value, pair) { return typeof value === 'number' && isFinite(value) && value >= pair[0] && value <= pair[1]; }
  /* what this device knows about its owner; null where it does not know (locked, or not answered yet) */
  function profileOf(answers, result) {
    var a = answers || {}, r = result || {};
    return {
      /* the overall index without the SNS steps when there were any (spec §6: offer conditions never see SNS) */
      idx: r.shared && typeof r.shared.idx === 'number' && isFinite(r.shared.idx) ? r.shared.idx : typeof r.idx === 'number' ? r.idx : null,
      areas: (r.shared && r.shared.mi) || r.mi || {},   /* M8 without the SNS steps, which stay on the device (api/engine.js r.shared) */
      sex: a.sex === 'm' || a.sex === 'f' ? a.sex : null,
      age: typeof a.age === 'number' ? a.age : null,
      income: typeof a.income === 'number' ? a.income * MONTHS_IN_YEAR : null,
      sido: typeof a.sido === 'string' && a.sido ? a.sido : null,
      sidos: sidoNames(typeof a.sido === 'string' ? a.sido : null, typeof a.sgg === 'string' ? a.sgg : null)
    };
  }
  /* true when every condition holds. A condition about something the device does not know, or one this version
     does not understand, hides the offer: a filter is never loosened. */
  function matches(filter, me, kind) {
    var f = filter || {}, allowed = isFinancial(kind) ? FINANCIAL_KEYS : KNOWN;
    for (var key in f) if (Object.prototype.hasOwnProperty.call(f, key) && allowed.indexOf(key) < 0) return false;
    if (f.area === HEALTH_AREA) return false;
    if (f.idx && !inRange(me.idx, f.idx)) return false;
    if (f.area || f.areaIdx) { if (!f.area || !f.areaIdx || !inRange(me.areas[f.area], f.areaIdx)) return false; }
    if (f.sex && me.sex !== f.sex) return false;
    if (f.age && !inRange(me.age, f.age)) return false;
    if (f.income && !inRange(me.income, f.income)) return false;
    if (f.sido && !(me.sidos || (me.sido ? [me.sido] : [])).some(function (s) { return f.sido.indexOf(s) > -1; })) return false;
    return true;
  }

  /* every offer is marked as advertising, with who sends it and how to stop (정보통신망법 제50조 ④).
     The service follows Korean rules in every language, so the English wording keeps the Korean mark too. */
  /* 이 after a syllable that ends in a consonant (한빛생명이), 가 otherwise (하나카드가); a name that does not end in Hangul gets 이(가) */
  function subjectMark(word) {
    var c = String(word || '').charCodeAt(String(word || '').length - 1);
    if (!(c >= 0xAC00 && c <= 0xD7A3)) return '이(가)';
    return (c - 0xAC00) % 28 ? '이' : '가';
  }
  var TEXTS = {
    ko: { fin: function (co, review) { return '이 광고는 ' + co + subjectMark(co) + ' 만들고 책임져요. ROR Labs는 광고를 싣기만 하고, 상품을 추천하거나 비교·중개하지 않아요. 상담과 가입은 ' + co + '에서 직접 해요. ' + review; }, goAt: function (co) { return co + '에서 보기'; },
      head: '함께하는 기업의 제안', tag: '광고', mark: '(광고) ', go: '보러 가기', note: '내 기기 안에서 골라 보여 드려요. 기업에는 내가 누구인지 알리지 않아요. 보낸 곳: ROR Labs (rorlabs@naver.com). 그만 받으려면 첫 화면의 「기업 제안 받기」를 끄세요.' },
    en: { fin: function (co, review) { return 'This ad is made by ' + co + ', who is responsible for it. ROR Labs only carries it: we do not recommend, compare or broker the product. Ask and sign up with ' + co + ' directly. ' + review; }, goAt: function (co) { return 'See it at ' + co; },
      head: 'Offers from our partners', tag: 'Ad · 광고', mark: '(광고) Ad · ', go: 'Take a look', note: 'Chosen on your device. The business is never told who you are. Sent by ROR Labs (rorlabs@naver.com). To stop, turn off "Offers from businesses" at the top of this page.' }
  };
  function textFor(lang) { return /^ko/i.test(String(lang || '')) ? TEXTS.ko : TEXTS.en; }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { matches: matches, profileOf: profileOf, textFor: textFor }; return; }
  if (!root.RORLabs || !root.RORLabs._ || !root.RORAccount) return;

  var I = root.RORLabs._, state = I.state, ls = I.ls;
  var box = document.getElementById('offers');
  if (!box) return;
  var TEXT = textFor(document.documentElement.lang);
  var items = null;

  function today() { return new Date().toISOString().slice(0, 10); }
  /* Count once a day per browser. The request carries the offer and the kind, nothing else, and it is not sent now:
     it waits a random while (or for the next visit), so it does not travel next to a request that names the account. */
  var MIN_WAIT_MS = 2 * 60000, MAX_WAIT_MS = 30 * 60000, sendTimer = null;
  function count(id, kind) {
    var seen = ls('ror-offer-seen') || {}, key = id + ':' + kind;
    if (seen[key] === today()) return;
    var fresh = {}; fresh[key] = today();
    Object.keys(seen).forEach(function (k) { if (seen[k] === today()) fresh[k] = seen[k]; });
    ls('ror-offer-seen', fresh);
    var q = ls('ror-offer-q') || [];
    q.push({ id: id, kind: kind, due: Date.now() + MIN_WAIT_MS + Math.floor(Math.random() * (MAX_WAIT_MS - MIN_WAIT_MS)) });
    ls('ror-offer-q', q.slice(-40));
    sendDue();
  }
  function sendDue() {
    var q = ls('ror-offer-q') || [], now = Date.now(), later = [];
    q.forEach(function (h) {
      if (h.due > now) return later.push(h);
      I.api('/offers/hit', { id: h.id, kind: h.kind }).catch(function () { /* a lost count is not worth a message */ });
    });
    ls('ror-offer-q', later.length ? later : null);
    clearTimeout(sendTimer);
    if (later.length) sendTimer = setTimeout(sendDue, Math.max(1000, Math.min.apply(null, later.map(function (h) { return h.due; })) - now));
  }
  function el(tag, cls, words) { var e = document.createElement(tag); if (cls) e.className = cls; if (words != null) e.textContent = words; return e; }
  var jumped = false;
  function draw() {
    box.textContent = '';
    var acc = root.RORAccount.account();
    var mine = acc && acc.mk === true && items ? items.filter(function (o) { return matches(o.filter, profileOf(state.s1, state.r2 || state.r1), o.kind); }) : [];
    box.hidden = !mine.length;
    if (!mine.length) return;
    var head = el('div', 'of-h'); head.appendChild(el('h2', '', TEXT.head)); head.appendChild(el('span', 'of-tag', TEXT.tag)); box.appendChild(head);
    mine.forEach(function (o) {
      var row = el('article', 'of-row'), words = el('div', 'of-w');
      var fin = isFinancial(o.kind);
      words.appendChild(el('div', 'of-co', TEXT.mark + o.company)); words.appendChild(el('h3', '', o.title)); words.appendChild(el('p', '', o.body));
      if (fin) words.appendChild(el('p', 'of-fin', TEXT.fin(o.company, o.review || '')));
      var go = el('a', 'btn btn-navy', fin ? TEXT.goAt(o.company) : TEXT.go);
      if (/^https:\/\//.test(o.url)) go.href = o.url;
      go.target = '_blank'; go.rel = 'noopener noreferrer sponsored';
      go.addEventListener('click', function () { count(o.id, 'click'); });
      row.appendChild(words); row.appendChild(go); box.appendChild(row);
      count(o.id, 'shown');
    });
    box.appendChild(el('p', 'of-n', TEXT.note));
    /* an alert about an offer opens /#offers; the box is filled in after the page has loaded, so go to it now (once) */
    if (!jumped && root.location && root.location.hash === '#offers') { jumped = true; box.scrollIntoView({ block: 'start' }); }
  }
  function refresh() {
    var acc = root.RORAccount.account();
    if (!acc || acc.mk !== true) { items = null; return draw(); }
    /* the list is public and the request names no one */
    I.api('/offers', null, 'GET').then(function (r) { items = r && Array.isArray(r.items) ? r.items : []; draw(); }, function () { items = null; draw(); });
  }
  /* the answers on the device change what matches: draw again when a result is applied or the vault opens */
  document.addEventListener('ror:score', draw);
  root.ROROffers = { refresh: refresh, draw: draw };
  sendDue();
  refresh();
})(typeof window !== 'undefined' ? window : globalThis);
