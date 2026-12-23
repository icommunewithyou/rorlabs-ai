/* ROR Labs — tax formulas for the legal area: the law table (api/law-data.js) turned into won. Pure functions: the
   table comes in as T, nothing is read from outside, nothing passed in is changed. Money is in won, a month is
   'YYYY-MM'. Checking the visitor's answers is the caller's work (api/law-calc.js).
   Only what the table has no place for is written here, each with its article. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else (root.__rorParts = root.__rorParts || {}).RORLawTax = factory;   /* inside the browser core bundle: the core calls it, nothing is published */
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /* 종합부동산세법 제9조⑤⑥, 제10조 · 지방세법 제111조①3호 · 농어촌특별세법 제5조①8호 */
  var AGE_CREDIT = { 60: .2, 65: .3, 70: .4 }, CREDIT_MAX = .8, BURDEN_MAX = 1.5, OVERLAP = .004, RURAL = .2;
  var JUNE = '-06';                                  /* 과세기준일 6월 1일 (제3조) */
  /* 소득세법 제89조①3호·시행령 제156조, 소득세법 제103조①④, 제95조⑤, 지방세법 제103조의3 */
  var HIGH_PRICE = 12e8, LONG_PRICE = 30e8, LONG_STAY = 10, LT_LIMIT = { mid: 20e8, stay: 10e8 }, LOCAL_INCOME = .1;
  var EXEMPT_HOLD = 2;                               /* 보유 2년: 1주택 비과세(시행령 제154조①), 그 미만은 단기세율(제104조①) */
  /* 소득세법 제95조②: any deduction needs 3 years held, 표 2 also 2 years lived in (시행령 제159조의4).
     2028 (mid) and 2029 on (stay): the rate for each year, and the year it stops growing */
  var LT_HOLD = 3, LT_STAY = 2;
  var LT_NEW = { mid: { one: { hold: .02, stay: .06 }, other: { hold: .01, stay: .02 } }, stay: { one: { hold: 0, stay: .08 }, other: { hold: 0, stay: .02 } } };
  var LT_YEARS = { one: 10, other: 15 };
  /* 소득세법 제50조①1호, 고용산재보험료징수법 시행령 제12조(근로자 몫) */
  var SELF_DEDUCT = 1.5e6, EMP_INS = .009;
  /* 조세특례제한법 제126조의2: 최저사용금액, 신용카드 공제율, 기본한도 */
  var CARD = { floor: .25, rate: .15, payLine: 70e6, limitLow: 3e6, limitHigh: 2.5e6 };
  /* 교육세법 제5조①2호, 부가가치세법 제30조 */
  var EDU = .3, VAT = .1;
  var SOLVE_STEPS = 40;

  /* the value in force that month: confirmed entries only */
  function at(series, ym) {
    var v = null;
    for (var i = 0; i < series.length; i++) if (series[i].status === 'final' && series[i].from <= ym) v = series[i].v;
    return v;
  }
  /* the row an amount falls in ("초과 … 이하"), null for nothing to tax */
  function rowOf(amount, rows) {
    var r = null;
    for (var i = 0; i < rows.length; i++) if (amount > rows[i].over) r = rows[i];
    return r;
  }
  function bracket(amount, rows) {
    var r = rowOf(amount, rows);
    return r ? r.base_tax + (amount - r.over) * r.rate : 0;
  }
  /* a table keyed by years or age: the last step reached, 0 before the first */
  function step(table, years) {
    var v = 0;
    for (var k in table) if (years >= +k && table[k] > v) v = table[k];
    return v;
  }
  function sum(list) { return list.reduce(function (a, b) { return a + b; }, 0); }

  /* ---- 종합부동산세 ---- */
  /* the 1주택 credit on a tax: age + years lived (or held, while the law allows it), by the credited home's share */
  function jbtCredit(credit, tax, h) {
    var years = Math.max(step(credit.stay || {}, h.stay), step(credit.hold || {}, h.hold));
    var share = h.creditShare == null ? 1 : h.creditShare;
    var won = tax * share * Math.min(CREDIT_MAX, step(AGE_CREDIT, h.age) + years);
    return credit.cap == null ? won : Math.min(won, credit.cap);
  }
  /* one-home household: `total` taxed with the deduction in d. The overlap with the property tax is at its top rate */
  function jbtOne(v, total, d, h) {
    if (total <= d.min) return 0;
    var base = Math.max(0, total - (h.live > 0 ? d.live : d.away)) * v.ratio;
    return Math.max(0, bracket(base, v.rates2) - base * v.propRatio.one * OVERLAP);
  }
  /* 시행령 제4조의3①: the property tax of the homes × the part of it that falls on the same base */
  function jbtMany(T, v, total, prop, h) {
    if (total <= v.other.min) return 0;
    var ratio = v.propRatio.other;
    var base = Math.max(0, total - v.other.flat - v.other.perLive * h.live / total) * v.ratio;
    var overlap = prop * base * ratio * OVERLAP / bracket(total * ratio, T.tables.propertyTax.standard);
    return Math.max(0, bracket(base, h.mine >= 3 ? v.rates3 : v.rates2) - overlap);
  }
  /* a year's tax before the 150% limit and before 농어촌특별세, and the property tax the limit is counted with.
     null: the table does not have that year */
  function jbt(T, year, h) {
    var v = at(T.series.jbt, year + JUNE);
    if (!v) return null;
    var one = h.homes === 1, couple = one && h.joint, total = sum(h.parts), whole = couple ? 2 : 1;
    var ratio = one ? v.propRatio.one : v.propRatio.other;
    var prop = sum(h.parts.map(function (p) { return bracket(p * whole * ratio, T.tables.propertyTax.standard) / whole; }));
    if (!one) return { tax: jbtMany(T, v, total, prop, h), prop: prop };
    /* a couple: the whole home under the one-home rule, half of it mine — or each their own share, without the credit */
    var tax = jbtOne(v, total * whole, v.one, h);
    tax = (tax - jbtCredit(v.credit, tax, h)) / whole;
    return { tax: couple ? Math.min(tax, jbtOne(v, total, v.joint, h)) : tax, prop: prop };
  }
  /* what is paid that year. 제10조: with the property tax no more than 1.5 times last year's, where last year is this
     year's homes under last year's law without that limit (시행령 제5조②) */
  function jbtPaid(T, year, h) {
    var now = jbt(T, year, h), last = jbt(T, year - 1, h);
    if (!now) return null;
    var tax = last ? Math.min(now.tax, Math.max(0, (last.tax + last.prop) * BURDEN_MAX - now.prop)) : now.tax;
    return tax * (1 + RURAL);
  }
  function jbtChange(T, year, h) {
    var before = jbtPaid(T, year - 1, h), after = jbtPaid(T, year, h);
    return before == null || after == null ? null : { before: before, after: after, won: after - before };
  }

  /* ---- 양도소득세 ---- */
  function ltNew(rule, kind, hold, stay) {
    var r = LT_NEW[rule][kind], max = LT_YEARS[kind];
    var byHold = r.hold * Math.min(max, Math.floor(hold)), byStay = stay >= LT_STAY ? r.stay * Math.min(max, Math.floor(stay)) : 0;
    return kind === 'one' ? byHold + byStay : Math.max(byHold, byStay);
  }
  /* the long-holding rate of the gain (제95조②) */
  function ltRate(T, rule, oneHome, hold, stay) {
    if (hold < LT_HOLD) return 0;
    var lived = oneHome && stay >= LT_STAY;
    if (rule !== 'hold') return ltNew(rule, lived ? 'one' : 'other', hold, stay);
    return lived ? step(T.tables.ltOneHome.holding, hold) + step(T.tables.ltOneHome.residence, stay) : step(T.tables.ltTable1, hold);
  }
  function longDeduct(T, rule, gain, rate, share) {
    var limit = LT_LIMIT[rule];
    return limit == null ? gain * rate : Math.min(gain * rate, limit * share);   /* a shared home shares the limit (제95조⑤2호) */
  }
  /* my tax with the local income tax. null: held under 2 years, not counted (short-term rates did not change) */
  function cgt(T, ym, o) {
    if (o.hold < EXEMPT_HOLD) return null;
    var oneHome = o.homes === 1;
    if (oneHome && o.price <= HIGH_PRICE) return 0;
    var gain = o.gain * o.share * (oneHome ? (o.price - HIGH_PRICE) / o.price : 1);
    var heavy = o.homes >= 2 && o.adj && !o.exempt ? at(T.series.heavy, ym) : null;
    var rate = heavy ? 0 : ltRate(T, at(T.series.ltRule, ym), oneHome, o.hold, o.stay);
    var long = oneHome && o.stay >= LONG_STAY && o.price <= LONG_PRICE;
    var basic = T.series.basicLong[0].v;
    if (long) basic = Math.max(basic, at(T.series.basicLong, ym) * (o.couple ? 1 : o.share));   /* co-owners divide it, a couple does not (제103조④) */
    var base = Math.max(0, gain - longDeduct(T, at(T.series.ltRule, ym), gain, rate, o.share) - basic);
    var extra = !heavy ? 0 : o.homes >= 3 ? heavy.three + heavy.localThree : heavy.two + heavy.localTwo;
    return bracket(base, T.tables.incomeTax) * (1 + LOCAL_INCOME) + base * extra;
  }

  /* ---- 근로소득세 ---- */
  /* a worker's own half of the social insurance for a year */
  function insurance(T, ym, wage) {
    var month = wage / 12;
    if (!(month > 0)) return 0;
    var pension = Math.min(Math.max(month, at(T.series.npsFloor, ym)), at(T.series.npsCeil, ym)) * at(T.series.npsRate, ym) / 2;
    var nhi = at(T.series.nhiRate, ym), health = Math.min(month * nhi / 2, at(T.series.nhiCap, ym));
    return (pension + health * (1 + at(T.series.ltcRate, ym) / nhi) + month * EMP_INS) * 12;   /* 장기요양 is a share of the health premium */
  }
  function wageCredit(T, wage, tax) {
    var r = rowOf(wage, T.tables.wageCredit.limits);
    if (!r) return 0;
    return Math.min(bracket(tax, T.tables.wageCredit.rows), Math.max(r.base - (wage - r.over) * r.cut, r.min));
  }
  /* the simple yearly tax of a worker alone, without the local tax. deduct: more deductions, such as cardDeduct */
  function wageTax(T, ym, wage, deduct) {
    var d = T.tables.wageDeduction;
    var base = wage - Math.min(d.max, bracket(wage, d.rows)) - SELF_DEDUCT - insurance(T, ym, wage) - (deduct || 0);
    var tax = bracket(base, T.tables.incomeTax);
    return Math.max(0, tax - wageCredit(T, wage, tax));
  }
  /* 신용카드 공제 for a year. transit: 대중교통 paid by the same card, not part of `card` */
  function cardDeduct(T, ym, wage, card, transit) {
    var v = at(T.series.card, ym), low = wage <= CARD.payLine, own = v.transit != null;
    var plain = own ? card : card + transit, ride = own ? transit : 0, floor = wage * CARD.floor;
    /* the floor comes off the 15% spending first */
    var amount = Math.max(0, plain - floor) * CARD.rate + Math.min(ride, Math.max(0, plain + ride - floor)) * (own ? v.transit : 0);
    var limit = low ? CARD.limitLow : CARD.limitHigh;
    var extra = Math.min(Math.max(0, amount - limit), ride * (own ? v.transit : 0), low ? v.extraLow : v.extraHigh);
    return Math.min(amount, limit) + extra;
  }

  /* ---- 자동차 개별소비세 ---- */
  /* the rate without a temporary cut (개별소비세법 제1조②3호) */
  function carFullRate(T) { return T.series.carRate.filter(function (x) { return x.v.cutMax == null; })[0].v.rate; }
  function carExcise(T, ym, kind, base) {
    if (kind === 'mini') return 0;
    var v = at(T.series.carRate, ym), relief = at(T.series.carRelief, ym)[kind] || 0, tax = base * v.rate;
    if (v.cutMax != null) { var full = carFullRate(T); tax = base * full - Math.min(base * (full - v.rate), v.cutMax); }
    return Math.max(0, tax - relief);
  }
  /* 개별소비세 + 교육세 + the 부가가치세 on both */
  function carTax(T, ym, kind, base) { return carExcise(T, ym, kind, base) * (1 + EDU) * (1 + VAT); }
  /* the taxed price behind a sticker price: price/1.1 = S + excise × 1.3, taxed price = S × (1 − margin). Each round
     moves the answer by a few percent of the last one, so it settles well before the end */
  function carBase(T, ym, kind, price) {
    var net = price / (1 + VAT), keep = 1 - T.assume.carMargin.v, base = net * keep;
    for (var i = 0; i < SOLVE_STEPS; i++) base = (net - carExcise(T, ym, kind, base) * (1 + EDU)) * keep;
    return base;
  }

  return { at: at, bracket: bracket, jbt: jbt, jbtChange: jbtChange, cgt: cgt, wageTax: wageTax, cardDeduct: cardDeduct, carTax: carTax, carBase: carBase };
});
