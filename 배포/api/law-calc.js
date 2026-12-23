/* ROR Labs — the next 12 months of rules against a year earlier, for one person: the law table (api/law-data.js) and
   the tax formulas (api/law-tax.js) turned into won per item. Pure functions: the table comes in as T, nothing passed
   in is changed. Income, prices and use stay as answered, so only the rules make the difference.
   An answer that is missing, impossible or at odds with another one is never guessed: its item goes to `missing`.
   Answers to questions the form hides are not read at all: no home, no plan, or the question before is not answered.
   Money answers come in 만 원 and leave as won; a month is 'YYYY-MM', in an answer the number 202704. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(function (g, file) { return require('./' + file); });
  else (root.__rorParts = root.__rorParts || {}).RORLawCalc = factory;   /* inside the browser core bundle: the core calls it with its own get, nothing is published */
})(typeof self !== 'undefined' ? self : this, function (get) {
  'use strict';
  var X = get('RORLawTax', 'law-tax.js');
  /* the second-stage answers this file reads. They stay on the device: the engine takes them out of what it sends */
  var FIELDS = ['homesHouse', 'homesMine', 'joint', 'gongMine', 'gongLive', 'holdYears', 'liveYears', 'sellYm', 'sellPrice', 'sellGain', 'sellShare', 'sellGong', 'sellAdj', 'sellKind', 'tollYear', 'carKind', 'carYm', 'carPrice', 'rentMonth', 'cardYear', 'transitYear', 'pensionKind'];
  var MONTHS = 12, MAN = 1e4;
  var FIRST = '2026-01', DEFAULT_MONTH = '2027-01';   /* the table starts in 2025-01, so this is the first month with a year before it */
  /* above these an answer is a slip of the keyboard, not an amount */
  var MAX = { age: 130, occ: 14, monthly: 1e12, man: 1e8, years: 130 };
  /* occupation → how the insurance is paid: alone (자영업, 프리랜서), not at all (학생, 주부, 무직, 은퇴), the rest half with the employer */
  var ALONE = { 8: 1, 10: 1 }, NOT_WORKING = { 11: 1, 12: 1, 13: 1, 14: 1 }, PUBLIC = 9;
  var HALF = .5, WHOLE = 1;
  var PENSION_SHARE = [HALF, WHOLE, 0, 0];            /* pensionKind: 직장, 지역, 공무원·사학·군인, 안 냄 */
  var PENSION_AGE = { from: 18, until: 60 };          /* 국민연금법 제8조·제9조 */
  var MOVING = 1, EXEMPT = 2, KIND_UNKNOWN = 3, ADJ_UNKNOWN = 2;
  var CARS = [null, 'gas', 'hy', 'ev', 'h2', null];   /* carKind: 0 no plan, 5 경차 pays none */
  /* 조세특례제한법 제95조의2: 총급여 5,500만 원까지 17%, 8,000만 원까지 15%. LOCAL: 지방소득세 on what is saved */
  var RENT = { lowPay: 55e6, topPay: 80e6, low: .17, high: .15 }, LOCAL = 1.1;
  var SEOUL = '서울특별시', SEWER_M3 = 6;
  var MISSING = 'missing';
  var SAME = .01;                                     /* won: closer than this is no change */

  /* ---- months ---- */
  function addMonths(ym, n) {
    var i = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n, m = i % 12 + 1;
    return Math.floor(i / 12) + (m < 10 ? '-0' : '-') + m;
  }
  function monthOf(asOf) { return typeof asOf === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(asOf) && asOf >= FIRST ? asOf : DEFAULT_MONTH; }
  function lastMonth(asOf) { return addMonths(asOf, MONTHS - 1); }
  /* what 12 months cost more under each month's rules than under those of a year before it. f(rules, now): `now` is
     the month itself, for what must not differ between the two */
  function overYear(asOf, f) {
    var won = 0;
    for (var i = 0; i < MONTHS; i++) { var now = addMonths(asOf, i); won += f(now, now) - f(addMonths(now, -MONTHS), now); }
    return won;
  }

  /* ---- reading the answers: a usable value or null ---- */
  function num(v, max) { return typeof v === 'number' && v >= 0 && v <= max ? v : null; }
  function code(v, max) { return num(v, max) !== null && v % 1 === 0 ? v : null; }
  function won(v) { return num(v, MAX.man) === null ? null : Math.round(v * MAN); }
  function blank(v) { return v === undefined || v === null || v === ''; }
  /* a month to sell or buy in: 'YYYY-MM' inside the window, 0 no plan, 'past', null for anything else */
  function planMonth(v, asOf) {
    if (v === 0) return 0;
    if (code(v, 999912) === null || v < 100000 || v % 100 < 1 || v % 100 > 12) return null;
    var ym = addMonths(Math.floor(v / 100) + '-01', v % 100 - 1);
    return ym < asOf ? 'past' : ym <= lastMonth(asOf) ? ym : null;
  }
  function isMonth(plan) { return !!plan && plan !== 'past'; }
  function shareOf(v, joint) {
    if (blank(v)) return joint ? HALF : WHOLE;
    return num(v, 100) ? v / 100 : null;              /* 0% would be somebody else's home */
  }
  function readHomes(a) {
    var h = { house: code(a.homesHouse, 3), mine: code(a.homesMine, 3), joint: code(a.joint, 1), gong: won(a.gongMine), live: won(a.gongLive),
      hold: num(a.holdYears, MAX.years), stay: num(a.liveYears, MAX.years) };
    if (h.house === null) h.mine = null;              /* asked after it: what is left there is an old answer */
    h.sale = h.mine >= 1;                             /* the form asks about a sale */
    if (h.mine > h.house) h.mine = null;
    if (h.stay > h.hold) h.stay = null;               /* years lived in count only while it was held */
    h.none = h.house === 0 || h.mine === 0;
    return h;
  }
  function readSale(a, h, asOf) {
    var s = { ym: h.none ? 0 : h.sale ? planMonth(a.sellYm, asOf) : null, price: won(a.sellPrice), gain: won(a.sellGain), share: shareOf(a.sellShare, h.house === 1 && h.joint === 1),
      gong: null, adj: code(a.sellAdj, ADJ_UNKNOWN), kind: code(a.sellKind, KIND_UNKNOWN) };
    if (s.gain > s.price) s.gain = null;
    if (s.adj === ADJ_UNKNOWN) s.adj = null;
    if (s.kind === KIND_UNKNOWN) s.kind = null;
    if (isMonth(s.ym) && !blank(a.sellGong)) s.gong = won(a.sellGong) || 0;   /* 0: answered, but not a part of my homes */
    return s;
  }
  function read(who, asOf) {
    var w = who || {}, a = w.a || {}, homes = readHomes(a), monthly = num(w.monthly, MAX.monthly);
    return { age: num(w.age, MAX.age), occ: code(w.occ, MAX.occ), monthly: monthly, wage: monthly === null ? null : Math.round(monthly * MONTHS), sido: w.sido,
      homes: homes, sale: readSale(a, homes, asOf), car: { kind: code(a.carKind, 5), ym: planMonth(a.carYm, asOf), price: won(a.carPrice) },
      toll: won(a.tollYear), rent: won(a.rentMonth), card: won(a.cardYear), transit: won(a.transitYear), pension: code(a.pensionKind, 3) };
  }

  /* ---- the items. Each gives MISSING, null for nothing to count, or {won, until, since, touches, total}: the rule shown
     is the last one that started after `since`, not after `until`, and touches(month) says it changed this person's money ---- */
  function differs(a, b) { return Math.abs(a - b) > SAME; }
  function yearly(asOf, f) {
    return { won: overYear(asOf, f), until: lastMonth(asOf), since: addMonths(asOf, -MONTHS), touches: function (from) {
      for (var i = 0; i < MONTHS; i++) { var now = addMonths(asOf, i); if (differs(f(from, now), f(addMonths(from, -1), now))) return true; }
      return false;
    } };
  }

  function pensionShare(r) {
    if (r.pension !== null) return PENSION_SHARE[r.pension];
    if (r.occ === null || r.occ === PUBLIC) return null;
    return NOT_WORKING[r.occ] ? 0 : ALONE[r.occ] ? WHOLE : HALF;
  }
  function nps(T, r, asOf) {
    var share = pensionShare(r), S = T.series;
    if (share === 0 || r.monthly === 0 || (r.age !== null && (r.age < PENSION_AGE.from || r.age >= PENSION_AGE.until))) return null;
    if (share === null || r.monthly === null || r.age === null) return MISSING;
    return yearly(asOf, function (ym) { return Math.min(Math.max(r.monthly, X.at(S.npsFloor, ym)), X.at(S.npsCeil, ym)) * X.at(S.npsRate, ym) * share; });
  }
  function health(T, r, asOf, premium) {
    if (NOT_WORKING[r.occ] || r.monthly === 0) return null;
    if (r.occ === null || r.monthly === null) return MISSING;
    return yearly(asOf, function (ym) {
      return premium(Math.min(r.monthly * X.at(T.series.nhiRate, ym) * (ALONE[r.occ] ? WHOLE : HALF), X.at(T.series.nhiCap, ym)), ym);
    });
  }
  function nhi(T, r, asOf) { return health(T, r, asOf, function (p) { return p; }); }
  /* 장기요양 is a share of the health premium (노인장기요양보험법 제9조) */
  function ltc(T, r, asOf) { return health(T, r, asOf, function (p, ym) { return p * X.at(T.series.ltcRate, ym) / X.at(T.series.nhiRate, ym); }); }

  /* ---- 종합부동산세: once, on the 6월 1일 inside the window ---- */
  /* my part of each home: the one lived in, the one to sell if known, the rest in equal parts. null: they do not add
     up, or one of several homes would be worth nothing */
  function parts(h, sold) {
    var list = [];
    if (h.live > 0) list.push(h.live);
    if (sold && sold !== h.live) list.push(sold);
    var rest = h.gong - list.reduce(function (a, b) { return a + b; }, 0), left = h.mine - list.length;
    if (sold === 0 || rest < 0 || left < 0 || (!left && rest > 0) || (left && !rest && h.mine > 1)) return null;
    for (var i = 0; i < left; i++) list.push(rest / left);
    return list;
  }
  function person(r, o) {
    return { homes: o.homes, mine: o.mine, joint: !!o.joint, parts: o.parts, live: o.live, age: r.age, hold: o.hold || 0, stay: o.stay || 0, creditShare: o.creditShare };
  }
  /* after a sale before June: one home less in both years. The years answered are those of the home sold, so the home
     that stays gets the age credit only. joint is then about the home that stays, and read only when that one is mine */
  function homesLeft(r) {
    var h = r.homes, sold = r.sale.gong, list = sold ? parts(h, sold) : null;
    var couple = h.house === 2 && h.mine === 2;
    if (!list || (couple && h.joint === null)) return null;
    if (sold === h.live && (h.gong - sold) / (h.mine - 1) === sold) return null;   /* homes of the same share: which one goes? */
    list.splice(list.indexOf(sold), 1);
    return person(r, { homes: h.house - 1, mine: h.mine - 1, joint: couple && h.joint === 1, parts: list, live: sold === h.live ? 0 : h.live });
  }
  /* two homes for a while while moving count as one (종합부동산세법 제8조④2호), if both are mine: with an owner beside me
     in the household nobody is a one-home owner (시행령 제2조의3①). The credit is for the old home's part (제9조⑦⑨) */
  function homesMoving(r) {
    var h = r.homes, sold = r.sale.gong, list = sold ? parts(h, sold) : null;
    if (!list || h.hold === null || h.stay === null) return null;
    return person(r, { homes: 1, mine: 1, parts: list, live: h.live, hold: h.hold, stay: h.stay, creditShare: sold / h.gong });
  }
  function homesNow(r) {
    var h = r.homes, selling = isMonth(r.sale.ym), list;
    if (h.house === 2 && h.mine === 2 && selling) {
      if (r.sale.kind === null) return null;          /* one-home or two-home rules: it changes even the sign */
      if (r.sale.kind === MOVING) return homesMoving(r);
    }
    list = parts(h, h.house > 1 ? r.sale.gong : null);
    if (!list || (h.house === 1 && (h.joint === null || h.hold === null || h.stay === null))) return null;
    return person(r, { homes: h.house, mine: h.mine, joint: h.house === 1 && h.joint === 1, parts: list, live: h.live, hold: h.hold, stay: h.stay });
  }
  function jbt(T, r, asOf) {
    var h = r.homes, june = asOf.slice(0, 4) + '-06';
    if (june < asOf) june = addMonths(june, MONTHS);
    if (h.none) return null;
    if (h.house === null || h.mine === null) return MISSING;
    var sold = isMonth(r.sale.ym) && r.sale.ym < june;
    if (sold && h.house === 1) return null;
    if (h.gong === null || h.live === null || h.live > h.gong) return MISSING;
    var p = sold ? homesLeft(r) : homesNow(r);
    if (!p || (p.homes === 1 && p.age === null)) return MISSING;
    var d = X.jbtChange(T, +june.slice(0, 4), p);
    /* a year further back than the comparison: what last year's 150% limit held back of a change is paid this year */
    return d && { won: d.won, until: june, since: addMonths(june, -2 * MONTHS), touches: function (from) { return jbtTouched(T, from, p); } };
  }
  /* the first 6월 1일 under a rule against the one before it, without the 150% limit */
  function jbtTouched(T, from, p) {
    var year = +addMonths(from, 6).slice(0, 4), now = X.jbt(T, year, p), last = X.jbt(T, year - 1, p);
    return !!now && !!last && (differs(now.tax, last.tax) || differs(now.prop, last.prop));
  }

  /* ---- once, in the month picked. The other side is always the rules of 12 months before asOf: with a year before each
     month picked, waiting would look like saving ---- */
  function once(asOf, ym, tax) {
    var since = addMonths(asOf, -MONTHS), after = tax(ym), before = tax(since);
    return after === null || before === null ? null : { won: after - before, until: ym, since: since, total: Math.round(after),
      touches: function (from) { return differs(tax(from), tax(addMonths(from, -1))); } };
  }
  function cgt(T, r, asOf) {
    var h = r.homes, s = r.sale;
    if (h.none || s.ym === 0 || s.ym === 'past') return null;
    if (h.house === null || h.mine === null || s.ym === null) return MISSING;
    if (s.price === null || s.gain === null || s.share === null || h.hold === null || h.stay === null) return MISSING;
    if (h.house === 1 && h.joint === null) return MISSING;   /* a couple does not divide the deduction, others do */
    var many = h.house > 1, moving = many && s.kind === MOVING;
    if (many && (s.adj === null || s.kind === null)) return MISSING;
    if (moving && h.house > 2) return MISSING;        /* three homes are not two for a while */
    var o = { homes: moving ? 1 : h.house, adj: s.adj === 0, exempt: s.kind === EXEMPT, price: s.price, gain: s.gain, share: s.share, hold: h.hold, stay: h.stay,
      couple: !many && h.joint === 1 };
    return once(asOf, s.ym, function (ym) { return X.cgt(T, ym, o); });
  }
  function car(T, r, asOf) {
    var c = r.car, kind = CARS[c.kind];
    if (c.kind === null) return MISSING;
    if (!kind || c.ym === 0 || c.ym === 'past') return null;
    if (c.ym === null || c.price === null) return MISSING;
    var base = X.carBase(T, c.ym, kind, c.price);     /* the same car on both sides */
    return once(asOf, c.ym, function (ym) { return X.carTax(T, ym, kind, base); });
  }

  /* ---- 연말정산, employees only. The wage tax itself is always that of the month (`now`): a new pension rate moves it
     too, and that is not a change of the credit ---- */
  function employee(r) {
    if (ALONE[r.occ] || NOT_WORKING[r.occ] || r.wage === 0) return null;
    return r.occ === null || r.wage === null ? MISSING : r;
  }
  /* the wage tax after the card deduction; without both card answers there is none */
  function taxAfterCard(T, r, ym, now) {
    var known = r.card !== null && r.transit !== null;
    return X.wageTax(T, now, r.wage, known ? X.cardDeduct(T, ym, r.wage, r.card, r.transit) : 0);
  }
  function card(T, r, asOf) {
    var e = employee(r);
    if (e !== r) return e;
    if (r.card === null || r.transit === null) return MISSING;
    return yearly(asOf, function (ym, now) { return taxAfterCard(T, r, ym, now) * LOCAL / MONTHS; });
  }
  /* never more than the tax that is left after the card deduction, so the two together are right */
  function rent(T, r, asOf) {
    var e = employee(r), rate = r.wage <= RENT.lowPay ? RENT.low : RENT.high;
    if (r.homes.house > 0) return null;
    if (e !== r) return e;
    if (r.wage > RENT.topPay) return null;
    if (r.rent === null) return MISSING;
    return yearly(asOf, function (ym, now) {
      return -Math.min(Math.min(r.rent * MONTHS, X.at(T.series.rentCap, ym)) * rate, taxAfterCard(T, r, ym, now)) * LOCAL / MONTHS;
    });
  }

  function toll(T, r, asOf) {
    if (r.toll === null) return MISSING;
    return yearly(asOf, function (ym) { return -r.toll * X.at(T.series.evToll, ym) / MONTHS; });
  }
  function sewer(T, r, asOf) {
    return r.sido !== SEOUL ? null : yearly(asOf, function (ym) { return SEWER_M3 * X.at(T.series.sewer, ym); });
  }
  var ITEMS = { nps: nps, nhi: nhi, ltc: ltc, jbt: jbt, cgt: cgt, card: card, rent: rent, car: car, toll: toll, sewer: sewer };

  /* the change to show. Passed over: a step that is not confirmed, and one that left this person's money as it was */
  function stepOf(steps, d) {
    var s = null;
    steps.forEach(function (x) { if (x.status !== 'pending' && x.from > d.since && x.from <= d.until && (!s || x.from > s.from) && d.touches(x.from)) s = x; });
    return s || { day: '', change: '' };
  }
  function pastPlans(r) {
    var list = [];
    if (r.sale.ym === 'past') list.push('sell');
    if (CARS[r.car.kind] && r.car.ym === 'past') list.push('car');
    return list;
  }
  function compute(T, who, asOf) {
    var month = monthOf(asOf), r = read(who, month), out = { asOf: month, sum: 0, items: [], missing: [], past: pastPlans(r) };
    T.items.forEach(function (it) {
      var d = ITEMS[it.id] ? ITEMS[it.id](T, r, month) : null;
      if (d === MISSING) { out.missing.push(it.id); return; }
      var amount = d ? Math.round(d.won) : 0, step;
      if (!amount) return;
      step = stepOf(it.steps, d);
      var line = { id: it.id, won: amount, day: step.day, change: step.change };
      if (d.total !== undefined) line.total = d.total;
      out.items.push(line); out.sum += amount;
    });
    return out;
  }

  return { FIELDS: FIELDS, compute: compute, addMonths: addMonths };
});
