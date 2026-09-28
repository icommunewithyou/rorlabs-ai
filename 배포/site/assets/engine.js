/* ROR Labs risk engine — shared by the browser (stage 1, local) and the API (stage 2, no-store compute).
   Score scale: 500 = carrying exactly your share of loss; every doubling of expected loss costs 100 points. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.ROREngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = '1.7.0';
  var BASE = { M1: 690, M2: 760, M3: 610, M4: 640, M5: 820, M6: 790, M7: 850, M8: 720, M9: 800 };
  var W = { M1: .16, M2: .14, M3: .10, M4: .16, M5: .10, M6: .10, M7: .08, M8: .08, M9: .08 };

  /* ---- Korea regions: 시·도 → 시·군·구 (특례시 marked with *) ---- */
  var KR_REGIONS = {
    '서울특별시': '종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구',
    '부산광역시': '중구 서구 동구 영도구 부산진구 동래구 남구 북구 해운대구 사하구 금정구 강서구 연제구 수영구 사상구 기장군',
    '대구광역시': '중구 동구 서구 남구 북구 수성구 달서구 달성군 군위군',
    '인천광역시': '중구 동구 미추홀구 연수구 남동구 부평구 계양구 서구 강화군 옹진군',
    '광주광역시': '동구 서구 남구 북구 광산구',
    '대전광역시': '동구 중구 서구 유성구 대덕구',
    '울산광역시': '중구 남구 동구 북구 울주군',
    '세종특별자치시': '세종시',
    '경기도': '수원시* 고양시* 용인시* 화성시* 성남시 부천시 안산시 안양시 남양주시 평택시 의정부시 파주시 시흥시 김포시 광명시 광주시 군포시 하남시 오산시 양주시 이천시 구리시 안성시 의왕시 포천시 여주시 동두천시 과천시 양평군 가평군 연천군',
    '강원특별자치도': '춘천시 원주시 강릉시 동해시 태백시 속초시 삼척시 홍천군 횡성군 영월군 평창군 정선군 철원군 화천군 양구군 인제군 고성군 양양군',
    '충청북도': '청주시 충주시 제천시 보은군 옥천군 영동군 증평군 진천군 괴산군 음성군 단양군',
    '충청남도': '천안시 공주시 보령시 아산시 서산시 논산시 계룡시 당진시 금산군 부여군 서천군 청양군 홍성군 예산군 태안군',
    '전북특별자치도': '전주시 군산시 익산시 정읍시 남원시 김제시 완주군 진안군 무주군 장수군 임실군 순창군 고창군 부안군',
    '전라남도': '목포시 여수시 순천시 나주시 광양시 담양군 곡성군 구례군 고흥군 보성군 화순군 장흥군 강진군 해남군 영암군 무안군 함평군 영광군 장성군 완도군 진도군 신안군',
    '경상북도': '포항시 경주시 김천시 안동시 구미시 영주시 영천시 상주시 문경시 경산시 의성군 청송군 영양군 영덕군 청도군 고령군 성주군 칠곡군 예천군 봉화군 울진군 울릉군',
    '경상남도': '창원시* 진주시 통영시 사천시 김해시 밀양시 거제시 양산시 의령군 함안군 창녕군 고성군 남해군 하동군 산청군 함양군 거창군 합천군',
    '제주특별자치도': '제주시 서귀포시'
  };
  function regionList(sido) { return (KR_REGIONS[sido] || '').split(' ').filter(Boolean).map(function (n) { return { name: n.replace('*', ''), special: n.indexOf('*') > -1 }; }); }
  /* 0 서울 · 1 수도권 시/구 · 2 광역시·세종·특례시 · 3 도의 시 · 4 군(농어촌) */
  function regionCat(sido, sgg) {
    if (!sido) return 2;
    if (/군$/.test(sgg || '')) return 4;
    if (sido === '서울특별시') return 0;
    if (sido === '경기도' || sido === '인천광역시') { return /\*/.test(sgg || '') || regionList(sido).some(function (r) { return r.name === sgg && r.special; }) ? 2 : 1; }
    if (/광역시|세종/.test(sido)) return 2;
    if (regionList(sido).some(function (r) { return r.name === sgg && r.special; })) return 2;
    return 3;
  }

  /* ---- stage 1 effect tables ---- */
  var AGE = [[20, { M1: 30, M2: 10 }], [30, { M1: 15, M2: 5 }], [40, { M1: 0, M2: 0 }], [50, { M1: -15, M2: -5 }], [60, { M1: -35, M2: -15 }], [75, { M1: -55, M2: -28 }], [90, { M1: -70, M2: -40 }]];
  function ageEffect(age) {
    age = Math.max(15, Math.min(99, +age || 40)); var out = {};
    for (var i = 0; i < AGE.length - 1; i++) {
      var x0 = AGE[i][0], x1 = AGE[i + 1][0];
      if (age <= x1 || i === AGE.length - 2) { var t = Math.max(0, Math.min(1, (age - x0) / (x1 - x0))); for (var k in AGE[i][1]) out[k] = AGE[i][1][k] + (AGE[i + 1][1][k] - AGE[i][1][k]) * t; return out; }
    }
    return out;
  }
  var SEX = { m: { M1: -4, M2: -8 }, f: { M1: 4, M2: 8, M6: -6 } };
  var REGION = { M3: [-10, -5, 0, 5, -20], M6: [-10, 0, 5, 15, 20], M7: [0, -5, 0, -10, -25] };
  /* ---- district table (KOSIS: 행정안전부 지역안전지수 등급, 한국도시통계 교통사고, 소방청 화재) ----
     Loaded from region-data.js (window.RORRegion in the browser, require() on the server). When the district is in the
     table its own statistics replace the 5-type REGION effect above; otherwise the type effect is the fallback. */
  function regionData() {
    if (typeof self !== 'undefined' && self.RORRegion) return self.RORRegion;
    if (typeof require === 'function') { try { return require('./region-data.js'); } catch (e) { return null; } }
    return null;
  }
  function districtEffect(sido, sgg) {
    var RD = regionData(); if (!RD || !sido) return null;
    var o = sgg ? RD.d[sido + '|' + sgg] : null, level = 'district';
    if (!o) { o = RD.sido[sido]; level = 'sido'; }
    if (!o) return null;
    var g = o.g || [], ref = RD.meta.ref || {};
    var gd = function (i, w) { return g[i] != null ? (3 - g[i]) * w : 0; };                       /* grade 1 best … 5 worst */
    var lr = function (v, r, w, cap) { if (v == null || !r || v <= 0) return 0; var x = -w * Math.log2(v / r); return Math.max(-cap, Math.min(cap, x)); };
    var e = {};
    e.M3 = gd(0, 7) + lr(o.ti, ref.ti, 5, 10) + lr(o.td, ref.td, 3, 8);   /* 교통: grade + injuries/deaths per 100k vs national median */
    e.M7 = gd(1, 6) + lr(o.fr, ref.fr, 5, 10);                             /* 재해·환경: fire grade + fires per 10k residents */
    e.M6 = gd(2, 8) + gd(3, 3);                                            /* 범죄·보안: crime grade, a little life-safety */
    e.M2 = gd(3, 5);                                                       /* 사고: life-safety grade */
    e.M8 = gd(4, 4);                                                       /* 마음·관계: suicide grade */
    e.M1 = gd(5, 3);                                                       /* 건강: infectious-disease grade */
    for (var k in e) e[k] = Math.round(e[k] * 10) / 10;
    return { e: e, level: level, grades: g, years: RD.meta.years, src: o };
  }
  /* ---- voice phishing (전화금융사기) — fraud-data.js from tools/build-fraud-risk.js (경찰청 + KOSIS population).
     The crime area's loss is scaled by (1 − f + f × ageRR × regionRR), f = voice phishing's share of property-crime
     damage (검찰청), so the adjustment in points is −100·log2 of that factor. */
  function fraudData() {
    if (typeof self !== 'undefined' && self.RORFraud) return self.RORFraud;
    if (typeof require === 'function') { try { return require('./fraud-data.js'); } catch (e) { return null; } }
    return null;
  }
  function fraudEffect(age, sido, sgg) {
    var FD = fraudData(); if (!FD) return null;
    age = +age || 40; var band = FD.age[0];
    for (var i = 0; i < FD.age.length; i++) if (age >= FD.age[i].from) band = FD.age[i];
    var agency = null, name = null;
    if (sido) for (var k in FD.agency) {
      if (FD.agency[k].sido !== sido) continue;
      if (sido === '경기도') { var north = FD.north.indexOf(sgg) > -1; if ((k === '경기북부') !== north) continue; }
      agency = FD.agency[k]; name = k; break;
    }
    var rrR = agency ? agency.rr : 1, f = FD.meta.f, factor = 1 - f + f * band.rr * rrR;
    return { v: Math.round(-100 * Math.log(factor) / Math.LN2 * 10) / 10, band: band.band, rrAge: band.rr, rrRegion: rrR, agency: name,
      perCap: FD.meta.nat.perCap, perCase: FD.meta.nat.perCase, mine: Math.round(FD.meta.nat.perCap * band.rr * rrR), f: f, year: FD.meta.year, fYear: FD.meta.fYear };
  }
  /* ---- road-accident casualties by age — road-data.js from tools/build-road-cost.js (도로교통공단 사고비용 추계 + KOSIS).
     Transport loss × (1 − s + s × ageRR); s = casualty share of total road-accident cost, ageRR = casualty cost per
     person in the age band ÷ national. The regional difference already comes from the district statistics. */
  function dataFile(g, file) {
    if (typeof self !== 'undefined' && self[g]) return self[g];
    if (typeof require === 'function') { try { return require('./' + file); } catch (e) { return null; } }
    return null;
  }
  function roadEffect(age) {
    var RD = dataFile('RORRoad', 'road-data.js'); if (!RD) return null;
    age = +age || 40; var band = RD.age[0];
    for (var i = 0; i < RD.age.length; i++) if (age >= RD.age[i].from) band = RD.age[i];
    var s = RD.meta.s, factor = 1 - s + s * band.rr;
    return { v: Math.round(-100 * Math.log(factor) / Math.LN2 * 10) / 10, from: band.from, to: band.to, rr: band.rr, s: s,
      perCap: RD.meta.natPerCap, mine: Math.round(RD.meta.natPerCap * band.rr), year: RD.meta.year };
  }
  /* ---- work risk — work-data.js from tools/build-work-risk.js.
     Accident (M2): my industry's injury rate against the average adult (only e of adults work), scaled by s, the share of
     injuries that happen at work: −100·log2(1 − s + s·ratio). Non-workers have no work exposure (ratio 0).
     Mind (M8): weekly hours change the work-related part of depression and anxiety (근로환경조사), s8 = 0.5, capped. */
  function workEffect(occ) {
    var WD = dataFile('RORWork', 'work-data.js'); if (!WD) return null;
    var o = WD.occ[+occ || 0]; if (!o) return null;
    var s = WD.meta.s, ratio = o.work ? o.ratio : 0, factor = 1 - s + s * ratio;
    return { v: Math.round(-100 * Math.log(factor) / Math.LN2 * 10) / 10, occ: +occ || 0, work: o.work, rate: o.rate, death: o.death, ratio: ratio, s: s, e: WD.meta.e,
      allRate: WD.meta.allRate, year: WD.meta.year, ind: o.ind, pay: o.pay };
  }
  function hoursEffect(hours, occ) {
    var WD = dataFile('RORWork', 'work-data.js'); if (!WD || hours == null || hours === '') return null;
    var o = WD.occ[+occ || 0], H = WD.hours, i = +hours; if (!o || !o.work || !(i >= 0 && i < H.bands.length)) return null;
    var factor = 1 - H.s8 + H.s8 * H.ratio[i], v = -100 * Math.log(factor) / Math.LN2;
    var used = Math.max(H.cap[0], Math.min(H.cap[1], v));
    return { v: Math.round(used * 10) / 10, raw: Math.round(v * 10) / 10, band: H.bands[i], i: i, ratio: H.ratio[i], work: H.work[i], workAll: H.workAll,
      s8: H.s8, year: H.year };
  }
  /* ---- age-adjusted medical cost of the district — health-data.js from tools/build-health-cost.js (건보공단 지역별의료이용통계).
     Health loss × (1 − s + s × index), s = 0.5, index clipped to the build's range. */
  function healthEffect(sido, sgg) {
    var HD = dataFile('RORHealth', 'health-data.js'); if (!HD || !sido) return null;
    var o = sgg ? HD.d[sido + '|' + sgg] : null, level = 'district';
    if (!o) { o = HD.sido[sido]; level = 'sido'; }
    if (!o) return null;
    var c = HD.meta.clip, idx = Math.max(c[0], Math.min(c[1], o.i)), s = HD.meta.s, factor = 1 - s + s * idx;
    return { v: Math.round(-100 * Math.log(factor) / Math.LN2 * 10) / 10, i: o.i, used: idx, s: s, level: level, sido: sido, sgg: sgg,
      perCap: o.pc || null, natPerCap: HD.meta.natPerCap, year: HD.meta.year };
  }
  /* occupation: [M2 accidents, M3 transport, M4 money, M8 mind] */
  var OCC = [[0, 0, 0, 0], [-5, 0, 15, -10], [0, 5, 5, -5], [-5, -10, -5, -5], [0, 0, 0, 0], [-10, 0, 0, -15], [-40, -5, -5, -5], [-30, -35, -10, -10], [-5, -5, -25, -10], [0, 0, 10, 0], [0, 0, -20, -5], [0, 5, -20, 0], [-5, 5, -10, -5], [0, 5, -30, -15], [-5, 5, -10, -10]];
  /* household: [M8 mind, M4 money] */
  var HOUSE = [[-20, 0], [10, 5], [5, -10], [5, -18], [-5, -10], [0, -12], [0, -20], [-3, -28]];
  var HEALTH = [25, 10, -10, -40, -70];
  /* housing tenure: [M5 home, M4 money] 자가 · 전세 · 반전세 · 월세 */
  var HOUSING = [[-8, 5], [-20, 0], [-10, -5], [0, -12]];

  /* savings buffer (months of spending covered) and risky-asset share → money domain */
  function assetEffect(income, a) {
    a = a || {}; var dep = +a.dep || 0, stock = +a.stock || 0, deriv = +a.deriv || 0, coin = +a.coin || 0;
    var spend = Math.max(1, (+income || 0) * 0.7); var months = (dep + 0.7 * stock) / spend;
    var delta = lerp([[0, -40], [1, -15], [3, 10], [6, 25], [12, 30]], months);
    var total = dep + stock + deriv + coin; var risky = total > 0 ? (deriv + coin) / total : 0;
    delta -= 50 * risky + (deriv > 0 ? 5 : 0);
    return { delta: delta, months: months, risky: risky };
  }
  function lerp(pts, x) { for (var i = 0; i < pts.length - 1; i++) { if (x <= pts[i + 1][0] || i === pts.length - 2) { var t = Math.max(0, Math.min(1, (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]))); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; } } return pts[0][1]; }
  function clip(v) { return Math.max(0, Math.min(1000, Math.round(v))); }
  function burden(m) { var b = 0, k; for (k in m) b += 0.05 * W[k] * Math.pow(2, (500 - m[k]) / 100); return b; }
  function finish(m, A, band, meta) {
    var k; for (k in m) m[k] = clip(m[k]);
    var b = burden(m), total = clip(500 + 100 * Math.log2(0.05 / b));
    var sorted = Object.keys(m).sort(function (a, c) { return m[a] - m[c]; });
    var shares = {}; for (k in m) shares[k] = 0.05 * W[k] * Math.pow(2, (500 - m[k]) / 100) / b;
    var out = { m: m, total: total, lo: clip(total - band), hi: clip(total + band), el: b * A, A: A, top: sorted.slice(0, 3), best: sorted[sorted.length - 1], shares: shares, version: VERSION };
    for (k in meta) out[k] = meta[k];
    return out;
  }

  /* stage 1 input: {age, sex:'m'|'f', sido, sgg, occ, hours(0-4 weekly-hours band, workers only), house, income(만원/월), health, assets:{dep,stock,deriv,coin}(만원), housing, country:'KR'|'US', fx} */
  function stage1(s) {
    /* every adjustment goes through add(), which also records it in trace[module] so the site can show
       "why is my transport score 565" step by step. The arithmetic is exactly the sum of the steps. */
    var m = {}, tr = {}, k;
    for (k in BASE) { m[k] = BASE[k]; tr[k] = [{ f: 'base', v: BASE[k] }]; }
    function add(mod, v, f, x) { if (!v) return; m[mod] += v; tr[mod].push({ f: f, v: Math.round(v * 10) / 10, x: x }); }
    var e = ageEffect(s.age); for (k in e) add(k, e[k], 'age', +s.age || 40);
    if (SEX[s.sex]) for (k in SEX[s.sex]) add(k, SEX[s.sex][k], 'sex', s.sex);
    var de = s.regionCat == null ? districtEffect(s.sido, s.sgg) : null;
    if (de) { for (k in de.e) add(k, de.e[k], 'district', { sido: s.sido, sgg: s.sgg, level: de.level, src: de.src, years: de.years }); }
    else { var rc = s.regionCat != null ? s.regionCat : regionCat(s.sido, s.sgg); for (k in REGION) add(k, REGION[k][rc] || 0, 'regionType', { cat: rc, sido: s.sido, sgg: s.sgg }); }
    var fe = fraudEffect(s.age, s.sido, s.sgg); if (fe) add('M6', fe.v, 'fraud', fe);
    var re = roadEffect(s.age); if (re) add('M3', re.v, 'roadAge', re);
    var he = healthEffect(s.sido, s.sgg); if (he) add('M1', he.v, 'medCost', he);
    var o = OCC[s.occ] || OCC[0];
    var we = s.country === 'US' ? null : workEffect(s.occ);          /* Korean injury statistics replace the M2 column of OCC */
    if (we) add('M2', we.v, 'occInj', we); else add('M2', o[0], 'occ', s.occ);
    add('M3', o[1], 'occ', s.occ); add('M4', o[2], 'occ', s.occ); add('M8', o[3], 'occ', s.occ);
    var hw = s.country === 'US' ? null : hoursEffect(s.hours, s.occ); if (hw) add('M8', hw.v, 'hours', hw);
    var h = HOUSE[s.house] || HOUSE[0]; add('M8', h[0], 'house', s.house); add('M4', h[1], 'house', s.house);
    var income = Math.max(0, +s.income || 0);            /* monthly, 만원 (or USD/100 for US) */
    var fx = s.fx || 10000;                                 /* 만원 → KRW */
    var baseIncome = s.country === 'US' ? 45 : 350;         /* neutral point */
    if (income > 0) add('M4', Math.max(-30, Math.min(25, 25 * Math.log2(income / baseIncome))), 'income', { income: income, ref: baseIncome });
    add('M1', HEALTH[s.health] || 0, 'health', s.health);
    var ae = assetEffect(income, s.assets); add('M4', ae.delta, 'assets', { months: Math.round(ae.months * 10) / 10, risky: Math.round(ae.risky * 100) });
    var months = ae.months, risky = ae.risky;
    var hs = HOUSING[s.housing] || HOUSING[0]; add('M5', hs[0], 'housing', s.housing); add('M4', hs[1], 'housing', s.housing);
    var A = Math.max(income * 12 * fx, s.country === 'US' ? 18000 : 18000000);
    return finish(m, A, 45, { stage: 1, months: Math.round(months * 10) / 10, risky: Math.round(risky * 100), assetDelta: ae.delta, region: de ? de.level : 'type', trace: tr });
  }

  /* stage 2 input: {credit(0-1000), annualIncome(만원), jobType(0 정규직·1 계약직·2 자영업·3 프리랜서·4 무직), tenure(years),
     loanBalance(만원), monthlyRepay(만원), visits(/yr), chronic(0|1|2), healthIns(bool), carIns(bool)} */
  function stage2(s1, s2) {
    var r1 = stage1(s1); var m = {}, k; for (k in r1.m) m[k] = r1.m[k];
    var fx = s1.fx || 10000;
    var annual = +s2.annualIncome > 0 ? +s2.annualIncome : (+s1.income || 0) * 12;   /* 만원 */
    var monthly = annual / 12;
    /* connected balances replace the self-reported savings/investments of stage 1 */
    if (s2.deposits != null || s2.invest != null || s2.derivCoin != null) {
      var ae2 = assetEffect(monthly, { dep: +s2.deposits || 0, stock: +s2.invest || 0, deriv: +s2.derivCoin || 0, coin: 0 });
      m.M4 += ae2.delta - (r1.assetDelta || 0);
    }
    if (s2.credit != null && s2.credit !== '') m.M4 += Math.max(-40, Math.min(25, (+s2.credit - 700) / 5));
    var dsr = monthly > 0 ? (+s2.monthlyRepay || 0) / monthly : 0;
    m.M4 += lerp([[0, 5], [0.2, -10], [0.3, -25], [0.4, -40], [0.6, -60]], dsr);
    if (annual > 0 && (+s2.loanBalance || 0) / annual > 3) m.M4 -= 15;
    m.M4 += [10, -10, -15, -15, -35][s2.jobType] || 0;
    m.M4 += Math.min(10, +s2.tenure || 0) * 2;
    var v = +s2.visits || 0; m.M1 += v <= 2 ? 5 : v <= 6 ? 0 : v <= 12 ? -10 : -25;
    m.M1 += [0, -20, -40][s2.chronic] || 0;
    if (s2.healthIns) m.M1 += 15;
    if (s2.carIns) m.M3 += 12;
    /* pension, employment insurance → money resilience */
    if (+s2.pensionMonthly > 0) m.M4 += Math.min(12, (+s2.pensionMonthly) / (Math.max(1, monthly)) * 40);
    if (s2.employmentInsured) m.M4 += 8;
    /* driving score (0-100, e.g. TMAP) and accident history → transport */
    if (+s2.drivingScore > 0) m.M3 += Math.max(-30, Math.min(25, ((+s2.drivingScore) - 70) * 1.2));
    if (+s2.accidents > 0) m.M3 -= Math.min(45, (+s2.accidents) * 15);
    /* daily steps and screen time → health, mind */
    if (+s2.steps > 0) m.M1 += Math.max(-10, Math.min(15, ((+s2.steps) - 6000) / 400));
    if (+s2.screenHours > 0) m.M8 -= Math.max(0, Math.min(20, ((+s2.screenHours) - 4) * 4));
    /* owning the home you live in lowers housing volatility a little */
    if (s2.propertyOwned) m.M5 += 6;
    var A = Math.max(annual * fx, s1.country === 'US' ? 18000 : 18000000);
    var r = finish(m, A, 25, { stage: 2, dsr: Math.round(dsr * 100) });
    r.stage1Total = r1.total; r.trace = r1.trace; r.m1 = r1.m;   /* stage-1 steps + the stage-1 module scores the stage-2 data adjusted */
    return r;
  }

  function bucket(share) { var p = share * 100; return p < 10 ? '0-10%' : p < 20 ? '10-20%' : p < 30 ? '20-30%' : p < 50 ? '30-50%' : '50%+'; }
  function ageBand(age) { age = +age || 0; return age < 20 ? '10-19' : age < 30 ? '20-29' : age < 40 ? '30-39' : age < 50 ? '40-49' : age < 60 ? '50-59' : age < 70 ? '60-69' : '70+'; }
  var OCC_GROUP = ['office', 'professional', 'it', 'sales', 'education', 'care', 'field', 'driving', 'self', 'public', 'creative', 'student', 'home', 'jobless', 'retired'];
  /* the only payload the server may keep (business plan §4.5) */
  function serverPayload(token, s1, r) {
    var factors = r.top.map(function (k) { return { aru: k, share_bucket: bucket(r.shares[k]), controllable: k === 'M3' || k === 'M4' || k === 'M1' }; });
    var mods = {}; for (var k in r.m) mods[k] = r.m[k];
    return { token: token, stage: r.stage, score_total: r.total, score_modules: mods, band_95: [r.lo, r.hi], factors: factors,
      cohort_key: { country: s1.country || 'KR', age_band: ageBand(s1.age), region: s1.sido || s1.regionName || '', occ: OCC_GROUP[s1.occ] || 'office' },
      data_completeness: r.stage === 2 ? 0.85 : 0.45, source_mode: r.stage === 2 ? 'secure' : 'local', versions: { engine: VERSION } };
  }

  var TABLES = { AGE: AGE, SEX: SEX, REGION: REGION, OCC: OCC, HOUSE: HOUSE, HEALTH: HEALTH, HOUSING: HOUSING };
  return { VERSION: VERSION, BASE: BASE, W: W, TABLES: TABLES, KR_REGIONS: KR_REGIONS, regionList: regionList, regionCat: regionCat, districtEffect: districtEffect, fraudEffect: fraudEffect, roadEffect: roadEffect, healthEffect: healthEffect, workEffect: workEffect, hoursEffect: hoursEffect, stage1: stage1, stage2: stage2, burden: burden, serverPayload: serverPayload, ageBand: ageBand, bucket: bucket };
});
