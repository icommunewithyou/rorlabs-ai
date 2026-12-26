/* ROR Labs risk engine — runs on the device (browser and app) and in the API (no-store compute).
   Scale: the ROR index. 100 = one month of your own pay lost per year (T below) — a fixed, published line that
   does not move when other people change. The index is b/T, so 1 point = 1% of a month's pay, and the area
   indices add up to the total exactly. Module points (m) stay internal: they are how the data steps compose.
   Expected yearly loss = your yearly income × the average loss rate of each area (calib-data.js), so the same risk
   is a bigger won amount for a bigger income.
   Data comes through one door, get(globalName, fileName): the server reads the files next to this one; the browser
   build (web-src/ror-core.js) hands in the model it decrypted, kept in a closure — no tables on window. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(function (g, file) { try { return require('./' + file); } catch (e) { return null; } });
  else if (root.__rorCore) root.__rorFactory = factory;   /* inside the browser core bundle: hand the factory over, publish nothing */
  else root.ROREngine = factory(function (g) { return root[g] || null; });
})(typeof self !== 'undefined' ? self : this, function (get) {
  'use strict';
  var VERSION = '3.4.0';
  /* calibration (tools/build-calibration.js): national loss per adult for each area → weights W and the average loss
     rate C. Without it the engine falls back to the old hand-set starting points. */
  var CAL = get('RORCalib', 'calib-data.js');
  var BASE = CAL ? { M1: 500, M2: 500, M3: 500, M4: 500, M5: 500, M6: 500, M7: 500, M8: 500, M9: 500 }
    : { M1: 690, M2: 760, M3: 610, M4: 640, M5: 820, M6: 790, M7: 850, M8: 720, M9: 800 };
  var W = CAL ? CAL.W : { M1: .16, M2: .14, M3: .10, M4: .16, M5: .10, M6: .10, M7: .08, M8: .08, M9: .08 };
  var C = CAL ? CAL.meta.F : 0.05;
  /* C and W by country: the traffic fines in the M9 base are Korean, so the U.S. keeps the values from before them
     (tools/law-base.js). An older saved model has one set for both. */
  var KR_BASE = { C: C, W: W }, US_BASE = CAL && CAL.meta.us ? { C: CAL.meta.us.F, W: CAL.meta.us.W } : KR_BASE;
  function baseOf(country) { return country === 'US' ? US_BASE : KR_BASE; }
  function weights(country) { return baseOf(country).W; }
  function relOf(k, country) { var L = CAL.L[k]; return (country === 'US' && L.us ? L.us : L).rel; }
  /* expected yearly loss of an area with m points, as a share of income */
  function lossRate(k, m, country) { var b = baseOf(country); return b.C * b.W[k] * Math.pow(2, (500 - m) / 100); }
  /* T = the reference line: one month of income lost per year. Fixed and published; never recomputed from a
     population. (For reference only: the national average adult sits at C = 8.57% = 1.03 months.) */
  var T = 1 / 12;
  var MAN = 10000;                                                 /* 만원 → won */
  var GRADES = [[50, 'safe+'], [75, 'safe'], [100, 'ok'], [150, 'watch'], [300, 'risk'], [Infinity, 'risk+']];
  function gradeOf(idx) { for (var i = 0; i < GRADES.length; i++) if (idx < GRADES[i][0]) return GRADES[i][1]; return 'risk+'; }

  /* ---- Korea regions: 시·도 → 시·군·구 (특례시 marked with *) ---- */
  var KR_REGIONS = {
    '서울특별시': '종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구',
    '부산광역시': '중구 서구 동구 영도구 부산진구 동래구 남구 북구 해운대구 사하구 금정구 강서구 연제구 수영구 사상구 기장군',
    '대구광역시': '중구 동구 서구 남구 북구 수성구 달서구 달성군 군위군',
    '인천광역시': '제물포구 영종구 미추홀구 연수구 남동구 부평구 계양구 서해구 검단구 강화군 옹진군',
    '전남광주통합특별시': '목포시 여수시 순천시 나주시 광양시 동구 서구 남구 북구 광산구 담양군 곡성군 구례군 고흥군 보성군 화순군 장흥군 강진군 해남군 영암군 무안군 함평군 영광군 장성군 완도군 진도군 신안군',
    '대전광역시': '동구 중구 서구 유성구 대덕구',
    '울산광역시': '중구 남구 동구 북구 울주군',
    '세종특별자치시': '세종시',
    '경기도': '수원시* 고양시* 용인시* 화성시* 성남시 부천시 안산시 안양시 남양주시 평택시 의정부시 파주시 시흥시 김포시 광명시 광주시 군포시 하남시 오산시 양주시 이천시 구리시 안성시 의왕시 포천시 여주시 동두천시 과천시 양평군 가평군 연천군',
    '강원특별자치도': '춘천시 원주시 강릉시 동해시 태백시 속초시 삼척시 홍천군 횡성군 영월군 평창군 정선군 철원군 화천군 양구군 인제군 고성군 양양군',
    '충청북도': '청주시 충주시 제천시 보은군 옥천군 영동군 증평군 진천군 괴산군 음성군 단양군',
    '충청남도': '천안시 공주시 보령시 아산시 서산시 논산시 계룡시 당진시 금산군 부여군 서천군 청양군 홍성군 예산군 태안군',
    '전북특별자치도': '전주시 군산시 익산시 정읍시 남원시 김제시 완주군 진안군 무주군 장수군 임실군 순창군 고창군 부안군',
    '경상북도': '포항시 경주시 김천시 안동시 구미시 영주시 영천시 상주시 문경시 경산시 의성군 청송군 영양군 영덕군 청도군 고령군 성주군 칠곡군 예천군 봉화군 울진군 울릉군',
    '경상남도': '창원시* 진주시 통영시 사천시 김해시 밀양시 거제시 양산시 의령군 함안군 창녕군 고성군 남해군 하동군 산청군 함양군 거창군 합천군',
    '제주특별자치도': '제주시 서귀포시'
  };
  /* 2026-07-01: 인천 중구·동구·서구 were split into new 구. The statistics tables are still keyed by the old names, so a new
     name borrows its former district's row. Lookups try the exact key first and use the alias only as the fallback. */
  var KR_ALIAS = { '인천광역시|제물포구': '동구', '인천광역시|영종구': '중구', '인천광역시|서해구': '서구', '인천광역시|검단구': '서구' };
  /* 2026-07-01: 광주광역시 + 전라남도 → 전남광주통합특별시. Every 시·군·구 kept its name, so each one belongs to exactly one
     former 시·도, and the statistics are still keyed by the former names. dataSido() turns a place into the 시·도 name the
     tables use; a place saved under a former name is already one. KR_MERGED_POP (천 명, 2025 주민등록인구, KOSIS — the
     same figures fraud-data.js divides by) weighs the former rows when only the new 시·도 is known. */
  var KR_MERGED = { '전남광주통합특별시': {
    '광주광역시': '동구 서구 남구 북구 광산구',
    '전라남도': '목포시 여수시 순천시 나주시 광양시 담양군 곡성군 구례군 고흥군 보성군 화순군 장흥군 강진군 해남군 영암군 무안군 함평군 영광군 장성군 완도군 진도군 신안군' } };
  var KR_MERGED_POP = { '광주광역시': 1396, '전라남도': 1780 };
  /* names come from people and the network: only the table's own keys count ('constructor' is not a 시·도) */
  function has(o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }
  function mergedOf(sido) { return has(KR_MERGED, sido) ? KR_MERGED[sido] : null; }
  function formerList(sido) { for (var n in KR_MERGED) if (has(KR_MERGED[n], sido)) return KR_MERGED[n][sido].split(' '); return null; }
  /* the 시·도 a former name now belongs to (광주광역시 → 전남광주통합특별시); any other name is returned as it is */
  function currentSido(sido) { for (var n in KR_MERGED) if (has(KR_MERGED[n], sido)) return n; return sido; }
  function formerSidos() { var out = []; for (var n in KR_MERGED) for (var o in KR_MERGED[n]) out.push(o); return out; }
  function dataSido(sido, sgg) {
    var m = mergedOf(sido); if (!m || !sgg) return sido;
    for (var o in m) if (m[o].split(' ').indexOf(sgg) > -1) return o;
    return sido;
  }
  function sameSido(a, b) { return !!a && !!b && currentSido(a) === currentSido(b); }
  /* the 시·도 names the statistics are keyed by, in KR_REGIONS order (a merged 시·도 gives its former names), and their 시·군·구 */
  function dataSidos() { var out = []; for (var s in KR_REGIONS) { if (mergedOf(s)) for (var o in KR_MERGED[s]) out.push(o); else out.push(s); } return out; }
  function dataRegionList(sido) { var f = formerList(sido); return f ? f.map(function (n) { return { name: n, special: false }; }) : regionList(sido); }
  function districtKey(sido, sgg) { if (!sgg) return null; sido = dataSido(sido, sgg); return sido + '|' + (KR_ALIAS[sido + '|' + sgg] || sgg); }
  /* a value kept per 시·도 (a number or a row of numbers). A merged 시·도 with no 시·군·구 mixes its former rows by population;
     the fields named in `sums` are counts (fires, deaths) and are added up instead. */
  function blend(rows, w, sums) {
    var a = rows[0], tw = 0, i; for (i = 0; i < w.length; i++) tw += w[i];
    if (typeof a === 'number') { var v = 0; for (i = 0; i < rows.length; i++) { if (typeof rows[i] !== 'number') return null; v += rows[i] * w[i]; } return v / tw; }
    if (Array.isArray(a)) return a.map(function (_, j) { return blend(rows.map(function (r) { return r && r[j]; }), w); });
    if (a && typeof a === 'object') {
      var o = {};
      for (var k in a) {
        var col = rows.map(function (r) { return r && r[k]; }), x;
        if (sums && sums.indexOf(k) > -1) { x = 0; for (i = 0; i < col.length; i++) { if (typeof col[i] !== 'number') { x = null; break; } x += col[i]; } }
        else x = blend(col, w);
        if (x != null) o[k] = x;
      }
      return o;
    }
    return null;
  }
  function sidoValue(map, sido, sgg, sums) {
    if (!map || !sido) return null;
    var ds = dataSido(sido, sgg); if (has(map, ds) && map[ds] != null) return map[ds];
    var parts = mergedOf(ds); if (!parts) return null;
    var rows = [], w = [];
    for (var o in parts) { if (!has(map, o) || map[o] == null) return null; rows.push(map[o]); w.push(KR_MERGED_POP[o]); }
    return blend(rows, w, sums);
  }
  /* the old names of a 시·도 that the table above no longer lists (인천 중구·동구·서구): source data and saved places still use them */
  function retiredDistricts(sido) {
    var now = regionList(sido).map(function (r) { return r.name; }), out = [];
    for (var k in KR_ALIAS) if (k.slice(0, k.indexOf('|')) === sido && now.indexOf(KR_ALIAS[k]) < 0 && out.indexOf(KR_ALIAS[k]) < 0) out.push(KR_ALIAS[k]);
    return out;
  }
  function districtRow(table, sido, sgg) { return sgg ? (table[sido + '|' + sgg] || table[districtKey(sido, sgg)] || null) : null; }
  function regionList(sido) { return (has(KR_REGIONS, sido) ? KR_REGIONS[sido] : '').split(' ').filter(Boolean).map(function (n) { return { name: n.replace('*', ''), special: n.indexOf('*') > -1 }; }); }
  /* 0 서울 · 1 수도권 시/구 · 2 광역시·세종·특례시 · 3 도의 시 · 4 군(농어촌). The merged 전남광주통합특별시 with no 시·군·구
     is read as its larger former part, 전라남도 (3): a type cannot be mixed. Scoring only falls back to it when no table has a row. */
  function regionCat(sido, sgg) {
    if (!sido) return 2;
    sido = dataSido(sido, sgg);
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
  function regionData() { return get('RORRegion', 'region-data.js'); }
  function districtEffect(sido, sgg) {
    var RD = regionData(); if (!RD || !sido) return null;
    var o = districtRow(RD.d, sido, sgg), level = 'district';
    if (!o) { o = sidoValue(RD.sido, sido, sgg); level = 'sido'; }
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
     damage (검찰청), so the adjustment in points is −100·log2 of that factor. The Korean f is over the loss people bear;
     the U.S. keeps the one from before the companies' share was taken out (meta.us, tools/build-fraud-risk.js). */
  function fraudData() { return get('RORFraud', 'fraud-data.js'); }
  function fraudEffect(age, sido, sgg, country) {
    var FD = fraudData(); if (!FD) return null;
    age = +age || 40; var band = FD.age[0];
    for (var i = 0; i < FD.age.length; i++) if (age >= FD.age[i].from) band = FD.age[i];
    var agency = null, name = null, ds = dataSido(sido, sgg);
    if (ds) for (var k in FD.agency) {
      if (FD.agency[k].sido !== ds) continue;
      if (ds === '경기도') { var north = FD.north.indexOf(sgg) > -1; if ((k === '경기북부') !== north) continue; }
      agency = FD.agency[k]; name = k; break;
    }
    if (!agency && mergedOf(ds)) {                                /* only the merged 시·도 is known: its former agencies, by population */
      var rrs = {}; for (var a in FD.agency) if (has(KR_MERGED[ds], FD.agency[a].sido)) rrs[FD.agency[a].sido] = FD.agency[a].rr;
      var mix = sidoValue(rrs, ds, null); if (mix != null) agency = { rr: Math.round(mix * 1000) / 1000 };
    }
    var rrR = agency ? agency.rr : 1, f = country === 'US' && FD.meta.us ? FD.meta.us.f : FD.meta.f, factor = 1 - f + f * band.rr * rrR;
    return { v: Math.round(-100 * Math.log(factor) / Math.LN2 * 10) / 10, band: band.band, rrAge: band.rr, rrRegion: rrR, agency: name,
      perCap: FD.meta.nat.perCap, perCase: FD.meta.nat.perCase, mine: Math.round(FD.meta.nat.perCap * band.rr * rrR), f: f, year: FD.meta.year, fYear: FD.meta.fYear };
  }
  /* ---- road-accident casualties by age — road-data.js from tools/build-road-cost.js (도로교통공단 사고비용 추계 + KOSIS).
     Transport loss × (1 − s + s × ageRR); s = casualty share of total road-accident cost, ageRR = casualty cost per
     person in the age band ÷ national. The regional difference already comes from the district statistics. */
  function dataFile(g, file) { return get(g, file); }
  function roadEffect(age) {
    var RD = dataFile('RORRoad', 'road-data.js'); if (!RD) return null;
    age = +age || 40; var band = RD.age[0];
    for (var i = 0; i < RD.age.length; i++) if (age >= RD.age[i].from) band = RD.age[i];
    var s = RD.meta.s, factor = 1 - s + s * band.rr;
    return { v: Math.round(-100 * Math.log(factor) / Math.LN2 * 10) / 10, from: band.from, to: band.to, rr: band.rr, s: s,
      perCap: RD.meta.natPerCap, mine: Math.round(RD.meta.natPerCap * band.rr), year: RD.meta.year };
  }
  /* ---- work risk — work-data.js from tools/build-work-risk.js.
     Accident (M2), outside traffic: (1 − s)·nw + s·ratio of the average adult's. s = the share that happens at work;
     nw = the rest for my sex and age (hospital admissions, 질병관리청), step 'injury'; ratio = my industry's injury rate against
     the average adult (only e of adults work), step 'occInj'. Non-workers have no work exposure (ratio 0).
     Mind (M8): weekly hours change the work-related part of depression and anxiety (근로환경조사), s8 = 0.5, capped. */
  function injuryEffect(age, sex) {
    var WD = dataFile('RORWork', 'work-data.js'); if (!WD || !WD.injury) return null;
    var I = WD.injury, i = 0, k = sex === 'm' || sex === 'f' ? sex : 'all'; age = +age || 40;
    while (i + 1 < I.bands.length && age >= I.bands[i + 1].from) i++;
    var nw = I.bands[i][k], next = I.bands[i + 1];
    return { v: Math.round(capped(-100 * Math.log((1 - I.s) * nw + I.s) / Math.LN2) * 10) / 10, nw: nw, from: I.bands[i].from, to: next ? next.from - 1 : null, sex: k, year: I.year };
  }
  function workEffect(occ, nw) {
    var WD = dataFile('RORWork', 'work-data.js'); if (!WD) return null;
    var o = WD.occ[+occ || 0]; if (!o) return null;
    var s = WD.meta.s, ratio = o.work ? o.ratio : 0, own = (1 - s) * (nw == null ? 1 : nw), factor = (own + s * ratio) / (own + s);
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
    var o = districtRow(HD.d, sido, sgg), level = 'district';
    if (!o) { o = sidoValue(HD.sido, sido, sgg); level = 'sido'; }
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
    if (!CAL) delta -= 50 * risky + (deriv > 0 ? 5 : 0);          /* with calibration, investments are a direct-loss step */
    return { delta: delta, months: months, risky: risky };
  }
  function lerp(pts, x) { for (var i = 0; i < pts.length - 1; i++) { if (x <= pts[i + 1][0] || i === pts.length - 2) { var t = Math.max(0, Math.min(1, (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]))); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; } } return pts[0][1]; }
  function clip(v) { return Math.max(0, Math.min(1000, Math.round(v))); }
  function pts(factor) { return -100 * Math.log(factor) / Math.LN2; }        /* loss × factor → points */
  function r1(v) { return Math.round(v * 10) / 10; }
  /* burden = expected yearly loss as a share of income. Module points m are the internal substrate; the index the
     user sees is burden / T. Every area at 500 happens to land near the national average (C), but nothing in the
     score is anchored to it any more. */
  function burden(m, country) { var b = 0, k; for (k in m) b += lossRate(k, m[k], country); return b; }
  function shares(m, country) { var b = burden(m, country), o = {}, k; for (k in m) o[k] = lossRate(k, m[k], country) / b; return o; }

  /* ---- uncertainty: every step carries a relative error (data-driven steps less, hand-set tables more), every area
     carries the error of its national calibration; the band is 1.96 × the share-weighted combination. A step that adds or
     takes out a won amount (law, law2, noFines) has the error of that amount: worked out in points by moved(), in x.err. */
  var REL = { hazard: .35, district: .25, fraud: .25, roadAge: .25, medCost: .3, occInj: .3, injury: .25, hours: .35, medAge: .25, suicide: .3, tenure: .35, disaster: .35, court: .4, invest: .3, macro: .35, law: .2 };
  var REL2 = { krChronic: .3, krCarYears: .35, krCredit: .45, krJobYears: .45, macro2: .35, law2: .2, noFines: .4 };   /* other second-stage steps: .2 */
  function ownErr(s) { return s.x && typeof s.x.err === 'number' ? s.x.err : null; }
  function bandOf(tr, sh, tr2, replaced, country) {
    var se2 = 0, k;
    for (k in sh) {
      var base = CAL ? pts(1 / (1 + relOf(k, country))) : 15, v2 = base * base;
      var gone = (replaced && replaced[k]) || {};
      (tr[k] || []).forEach(function (s) { if (s.f === 'base' || gone[s.f]) return; var e = ownErr(s); if (e == null) e = (REL[s.f] || .5) * Math.abs(s.v); v2 += e * e; });
      ((tr2 && tr2[k]) || []).forEach(function (s) { var size = s.x && typeof s.x.raw === 'number' ? s.x.raw : s.v, e = ownErr(s); if (e == null) e = (REL2[s.f] || .2) * Math.abs(size); v2 += e * e; });
      se2 += sh[k] * sh[k] * v2;
    }
    return Math.max(10, Math.round(1.96 * Math.sqrt(se2)));
  }
  /* the area indices, the areas ordered by index, and each area's share of the loss, for module points m (clipped here,
     m itself is not changed). top = where the money actually goes (biggest index), not the lowest module points: a
     small-weight area with low points can cost less than a big-weight area with average points. */
  function spread(m, country) {
    var c = {}, mi = {}, k; for (k in m) { c[k] = clip(m[k]); mi[k] = r1(lossRate(k, c[k], country) / T * 100); }
    return { mi: mi, sorted: Object.keys(mi).sort(function (a, b) { return mi[b] - mi[a]; }), shares: shares(c, country) };
  }
  function finish(m, A, meta, country, tr, tr2, replaced) {
    var k; for (k in m) m[k] = clip(m[k]);
    var b = burden(m, country), idx = b / T * 100;
    var sp = spread(m, country), mi = sp.mi, sorted = sp.sorted;
    var sh = sp.shares, bp = bandOf(tr, sh, tr2, replaced, country);
    /* the uncertainty band is computed in points; ±p points is ×2^(∓p/100) on the index */
    var lo = idx * Math.pow(2, -bp / 100), hi = idx * Math.pow(2, bp / 100);
    var out = { m: m, mi: mi, idx: r1(idx), idxLo: r1(lo), idxHi: r1(hi), band: bp, grade: gradeOf(idx),
      el: b * A, elLo: lo / 100 * T * A, elHi: hi / 100 * T * A, elMonths: Math.round(b * 1200) / 100,
      A: A, T: T, top: sorted.slice(0, 3), best: sorted[sorted.length - 1], shares: sh, version: VERSION };
    for (k in meta) out[k] = meta[k];
    return out;
  }

  /* ---- calibrated, data-driven steps (calib-data.js from tools/build-calibration.js) ---- */
  var CAP = 200;                                                   /* no single data step moves an area more than this */
  function capped(v) { return Math.max(-CAP, Math.min(CAP, v)); }
  function band(list, age) { var b = list[0]; for (var i = 0; i < list.length; i++) if (age >= list[i][0]) b = list[i]; return b; }
  function medAgeEffect(age) {                                     /* M1: medical cost per person by age ÷ national */
    if (!CAL) return null; age = +age || 40; var b = band(CAL.medAge, age);
    return { v: r1(capped(pts(b[1]))), from: b[0], rr: b[1] };
  }
  function suicideEffect(age, sex) {                               /* M8: suicide rate by age × sex ÷ adult rate, s = 0.5 */
    if (!CAL || (sex !== 'm' && sex !== 'f')) return null; age = +age || 40;
    var S = CAL.suicide, b = band(S[sex], age), s = S.s;
    return { v: r1(capped(pts(1 - s + s * b[1]))), from: b[0], rr: b[1], s: s, sex: sex, year: S.year, adultRate: S.adultRate };
  }
  function tenureEffect(housing, protect) {                        /* M5: who carries unrecovered deposit losses */
    if (!CAL) return null; var T = CAL.tenure, i = +housing || 0, rr0 = T.rr[i], k = 1, p = null;
    /* 전세·반전세: how the deposit is protected changes what a default would actually cost (보증보험 · 1순위 · 선순위/깡통) */
    if ((i === 1 || i === 2) && T.protect && given(protect) && T.protect.k[+protect] != null) { p = +protect; k = T.protect.k[p]; }
    var rr = rr0 * k, raw = pts(1 - T.s + T.s * rr);
    return { v: r1(capped(raw)), raw: r1(raw), rr: Math.round(rr * 1000) / 1000, rr0: rr0, k: k, p: p, s: T.s, i: i, share: T.share };
  }
  function disasterEffect(sido, sgg) {                             /* M7: private natural-disaster damage per person by 시·도 */
    if (!CAL || !sido) return null; var D = CAL.disaster, rr = sidoValue(D.sido, sido, sgg); if (rr == null) return null;
    return { v: r1(capped(pts(1 - D.s + D.s * rr))), rr: rr, s: D.s, sido: sido };
  }
  /* M7: fire damage per person in the district (소방청 지역별 화재피해, fire-data.js), private natural-disaster damage
     by 시·도, and (engine 3.2) the health loss owed to the district's fine dust plus near-source industry and incinerators
     (air-data.js), mixed by their shares of the national M7 loss. Replaces the fire grade/count part of the district step.
     Without CAL.disaster.air (U.S. calibration, older files) the air share is 0 and this is the 3.1 formula. */
  function hazardEffect(sido, sgg) {
    if (!CAL || !sido) return null; var D = CAL.disaster, FD = dataFile('RORFire', 'fire-data.js'), f = null, level = null;
    if (FD) { f = districtRow(FD.d, sido, sgg); level = 'district'; if (!f) { f = sidoValue(FD.sido, sido, sgg, ['n', 'dead', 'inj']); level = f ? 'sido' : null; } }
    var rrD = sidoValue(D.sido, sido, sgg), sD = D.s; if (rrD == null) rrD = 1;
    var AD = D.air ? dataFile('RORAir', 'air-data.js') : null, sA = D.air ? D.air.s : 0, a = null, aLevel = null;   /* no table: the air share stays, at the national ratio */
    if (AD) { a = districtRow(AD.d, sido, sgg); aLevel = a ? 'district' : null; if (!a) { a = sidoValue(AD.sido, sido, sgg); aLevel = a ? 'sido' : null; } }
    var rrA = a ? a.rr : 1;
    var rrF = f ? Math.max(FD.meta.clip[0], Math.min(FD.meta.clip[1], f.rr)) : 1, factor = sA * rrA + sD * rrD + (1 - sD - sA) * rrF;
    return { v: r1(capped(pts(factor))), factor: Math.round(factor * 1000) / 1000, rrD: rrD, sD: sD, rrF: rrF, rrFraw: f ? f.rr : null, level: level,
      rrA: rrA, sA: sA, air: a ? { pm: a.pm, dpm: aLevel === 'district' ? a.dpm || 0 : null, wf: aLevel === 'district' ? a.wf || 0 : null, level: aLevel, pmNat: AD.meta.pmNat } : null,
      fire: f ? { n: f.n, dead: f.dead, inj: f.inj, perCap: f.perCap } : null, natFire: FD ? FD.meta.perCap : null, years: FD ? FD.meta.years : null, sido: sido, sgg: sgg };
  }
  /* M9: first-instance cases per person by court district. It moves the civil-suit part of the base only (K.c, older
     models: all of it); the traffic-fine part is the national average, and nothing for who does not drive. */
  function courtEffect(sido, sgg, drives) {
    if (!CAL || !sido) return null; var K = CAL.court, rr, part = null;
    if (sido === '경기도') { part = K.north.indexOf(sgg) > -1 ? 'north' : 'south'; rr = K.gyeonggi[part]; } else rr = sidoValue(K.sido, sido, sgg);
    if (rr == null) return null;
    var c = K.c == null ? 1 : K.c, factor = c * (1 - K.s + K.s * rr) + (1 - c) * (drives === false ? 0 : 1);
    return { v: r1(capped(pts(factor))), rr: rr, s: K.s, sido: sido, part: part };
  }
  /* investments are direct: expected yearly loss in won (amount × downside rate of the asset class) added to the
     money area's own expected loss. loss_M4 = A × f_M4 × 2^((500 − m)/100). */
  function investEffect(a, fx, A, m4) {
    if (!CAL || !a) return null; var I = CAL.invest;
    var items = [['dep', +a.dep || 0], ['stock', +a.stock || 0], ['deriv', +a.deriv || 0], ['coin', +a.coin || 0]].filter(function (x) { return x[1] > 0; });
    if (!items.length) return null;
    var X = 0; items = items.map(function (x) { var won = x[1] * fx, loss = won * I[x[0]].rate; X += loss; return { k: x[0], won: won, rate: I[x[0]].rate, loss: Math.round(loss) }; });
    if (X <= 0) return null;
    var l4 = CAL.L.M4.f * A * Math.pow(2, (500 - m4) / 100);
    return { v: r1(pts(1 + X / l4)), loss: Math.round(X), before: Math.round(l4), items: items };
  }

  /* a weaker won (dearer goods) and dearer loans, in won over the next year (CAL.macro, tools/macro-base.js): own spending
     and own floating debt × what they cost on average since 2000, counting only the rises. Added to M4 like the investments.
     floatLoan = the answer of the second stage (만원); without it the usual debt of the age and the kind of home, by income. */
  function macroEffect(s, floatLoan, A) {
    var X = CAL && CAL.macro; if (!X) return null;
    var own = given(floatLoan) && isFinite(+floatLoan) && +floatLoan >= 0, D = X.debt, h = D.home, i = +s.housing || 0;
    var spend = Math.round(A * lerp(X.spend, A / CAL.meta.Yref)), home = i === 2 ? (h[1] + h[2]) / 2 : i === 3 ? h[2] : h[i] || 1;   /* 반전세: between 전세 and 월세 */
    var debt = Math.round(own ? +floatLoan * MAN : A * D.all * band(D.age, +s.age || 40)[1] * home * X.floating);
    var won = { spend: spend, loss: Math.round(spend * X.won.rate), worst: Math.round(spend * X.won.worst), from: X.won.worstFrom };
    var loan = { debt: debt, own: own, loss: Math.round(debt * X.loan.rate), worst: Math.round(debt * X.loan.worst), from: X.loan.worstFrom, since: X.loan.from };
    return { loss: won.loss + loan.loss, won: won, loan: loan, since: X.from, to: X.to };
  }

  /* what someone who does not drive has less in M9: the traffic fines. Taken as the difference from the district step for
     a driver, so the two add up to the civil part alone; with no place given the district is the national average. */
  function noFinesEffect(sido, sgg) {
    if (!CAL) return null; var on = courtEffect(sido, sgg), c = CAL.court.c;
    return { v: on ? r1(courtEffect(sido, sgg, false).v - on.v) : c == null ? 0 : r1(pts(c)) };
  }
  /* ---- rule changes (engine 3.4): what the next 12 months of confirmed rules cost this person more than a year earlier
     (api/law-calc.js on the table api/law-data.js, won). Added to M9's own loss like the investments to M4, but not capped:
     the area's floor of 0 points is the limit, and law.items keep the real amounts. A total below zero counts as zero.
     Nothing without a month (s.asOf, 'YYYY-MM'), or on a device whose saved model has no law table yet. */
  var LAW = get('RORLaw', 'law-data.js'), LAW_CALC = get('RORLawCalc', 'law-calc.js');
  function numberOf(v) { return given(v) ? +v : null; }              /* a blank is a missing answer there, not 0 */
  function lawEffect(s, monthly, a, A, m9) {                         /* monthly in won; a = the second-stage answers */
    if (!s.asOf || !LAW || !LAW_CALC) return null;
    var c = LAW_CALC.compute(LAW, { age: numberOf(s.age), occ: numberOf(s.occ), monthly: monthly, sido: s.sido, a: a }, s.asOf), used = Math.max(0, c.sum);
    return { v: used ? pts(1 + used / (lossRate('M9', m9) * A)) : 0, used: used, change: c };
  }
  /* the points M9 would move if an amount in it (a share of income; below 0 when it was taken out) were `rel` larger or
     smaller, whichever is more: near the limit one side shows little or nothing. Only what shows inside 0-1000 counts: far
     over the limit 20% changes nothing. m9 = the score before it is clipped. */
  function moved(m9, share, rel) {
    function shown(v) { return Math.max(0, Math.min(1000, v)); }
    function by(part) { return Math.abs(shown(m9) - shown(m9 + pts(Math.max(0, 1 + part * share / lossRate('M9', m9))))); }
    return Math.max(by(rel), by(-rel));
  }
  /* m9 = the score with the change in, before it is clipped to 0-1000 */
  function lawResult(e, m9) { var c = e.change; return { asOf: c.asOf, sum: c.sum, used: e.used, over: m9 < 0, items: c.items, missing: c.missing, past: c.past }; }

  /* stage 1 input: {age, sex:'m'|'f', sido, sgg, occ, hours(0-4 weekly-hours band, workers only), house, income(만원/월), health, assets:{dep,stock,deriv,coin}(만원), housing, deposit(0 보증보험·1 1순위·2 선순위/깡통, 전세·반전세만), country:'KR'|'US', fx, asOf('YYYY-MM', the month the rule changes are counted from)} */
  function stage1(s) { return firstStage(s).r; }
  /* {r: the result, m9: the M9 score before the rule changes, not rounded or clipped, lawV: their points, cut4: what the
     limits of 0-1000 cut off M4, 0 for nearly everyone}. Stage 2 puts its own rule changes in from m9 and takes the
     investments out with cut4; none of them is in the result, so the page never has them. */
  function firstStage(s) {
    /* every adjustment goes through add(), which also records it in trace[module] so the site can show
       "why is my transport score 565" step by step. The arithmetic is exactly the sum of the steps. */
    var m = {}, tr = {}, k, KR = s.country !== 'US';
    for (k in BASE) { m[k] = BASE[k]; tr[k] = [{ f: 'base', v: BASE[k] }]; }
    function add(mod, v, f, x) { if (!v) return; m[mod] += v; tr[mod].push({ f: f, v: r1(v), x: x }); }
    var e = ageEffect(s.age), ma = KR ? medAgeEffect(s.age) : null, ie = KR ? injuryEffect(s.age, s.sex) : null;
    for (k in e) if (!(k === 'M1' && ma) && !(k === 'M2' && ie)) add(k, e[k], 'age', +s.age || 40);
    if (ie) add('M2', ie.v, 'injury', ie);
    if (ma) add('M1', ma.v, 'medAge', ma);
    if (SEX[s.sex]) for (k in SEX[s.sex]) if (!(k === 'M2' && ie)) add(k, SEX[s.sex][k], 'sex', s.sex);
    var su = KR ? suicideEffect(s.age, s.sex) : null; if (su) add('M8', su.v, 'suicide', su);
    var de = s.regionCat == null ? districtEffect(s.sido, s.sgg) : null, hz = KR ? hazardEffect(s.sido, s.sgg) : null;
    if (de) { for (k in de.e) if (!(k === 'M7' && hz && hz.fire)) add(k, de.e[k], 'district', { sido: s.sido, sgg: s.sgg, level: de.level, src: de.src, years: de.years }); }
    else { var rc = s.regionCat != null ? s.regionCat : regionCat(s.sido, s.sgg); for (k in REGION) add(k, REGION[k][rc] || 0, 'regionType', { cat: rc, sido: s.sido, sgg: s.sgg }); }
    if (hz) add('M7', hz.v, 'hazard', hz);
    var co = KR ? courtEffect(s.sido, s.sgg) : null; if (co) add('M9', co.v, 'court', co);
    var fe = fraudEffect(s.age, s.sido, s.sgg, s.country); if (fe) add('M6', fe.v, 'fraud', fe);
    var re = roadEffect(s.age); if (re) add('M3', re.v, 'roadAge', re);
    var he = healthEffect(s.sido, s.sgg); if (he) add('M1', he.v, 'medCost', he);
    var o = OCC[s.occ] || OCC[0];
    var we = KR ? workEffect(s.occ, ie ? ie.nw : 1) : null;                         /* Korean injury statistics replace the M2 column of OCC */
    if (we) add('M2', we.v, 'occInj', we); else add('M2', o[0], 'occ', s.occ);
    add('M3', o[1], 'occ', s.occ); add('M4', o[2], 'occ', s.occ); add('M8', o[3], 'occ', s.occ);
    var hw = KR ? hoursEffect(s.hours, s.occ) : null; if (hw) add('M8', hw.v, 'hours', hw);
    var h = HOUSE[s.house] || HOUSE[0]; add('M8', h[0], 'house', s.house); add('M4', h[1], 'house', s.house);
    var income = Math.max(0, +s.income || 0);            /* monthly: 만원 (KR) or USD (US) */
    var fx = s.fx || 10000;                                 /* 만원 → KRW */
    var baseIncome = !KR ? 4500 : CAL ? Math.round(CAL.meta.Yref / 12 / 10000) : 350;   /* neutral point: average wage */
    if (income > 0) add('M4', Math.max(-30, Math.min(25, 25 * Math.log2(income / baseIncome))), 'income', { income: income, ref: baseIncome });
    add('M1', HEALTH[s.health] || 0, 'health', s.health);
    var ae = assetEffect(income, s.assets); add('M4', ae.delta, 'assets', { months: Math.round(ae.months * 10) / 10, risky: Math.round(ae.risky * 100) });
    var months = ae.months, risky = ae.risky;
    var hs = HOUSING[s.housing] || HOUSING[0], te = KR ? tenureEffect(s.housing, s.deposit) : null;
    if (te) add('M5', te.v, 'tenure', te); else add('M5', hs[0], 'housing', s.housing);
    add('M4', hs[1], 'housing', s.housing);
    var A = Math.max(income * 12 * fx, KR ? 18000000 : 18000);
    var mc = KR ? macroEffect(s, null, A) : null; if (mc && mc.loss) add('M4', pts(1 + mc.loss / A / lossRate('M4', m.M4)), 'macro', { loss: mc.loss });
    var iv = investEffect(s.assets, fx, A, m.M4); if (iv) add('M4', iv.v, 'invest', iv);
    var lw = KR ? lawEffect(s, given(s.income) ? +s.income * MAN : null, {}, A, m.M9) : null, m9 = m.M9;
    if (lw) add('M9', lw.v, 'law', { used: lw.used, err: moved(m9 + lw.v, lw.used / A, REL.law) });
    var meta = { stage: 1, months: Math.round(months * 10) / 10, risky: Math.round(risky * 100), assetDelta: ae.delta, investV: iv ? iv.v : 0,
      region: de ? de.level : 'type', trace: tr };
    if (lw) meta.law = lawResult(lw, m.M9);
    if (mc) meta.macro = mc;
    var cut4 = Math.round(m.M4) - clip(m.M4);                        /* before finish(), which clips m itself */
    return { r: finish(m, A, meta, s.country, tr), m9: m9, lawV: lw ? lw.v : 0, cut4: cut4 };
  }

  /* stage 2 input: {credit(0-1000), annualIncome(만원), jobType(0 정규직·1 계약직·2 자영업·3 프리랜서·4 무직), tenure(years),
     loanBalance(만원), monthlyRepay(만원), visits(/yr), chronic(0|1|2), healthIns(bool), carIns(bool), deposits, invest, derivCoin (만원) …}
     Stage-2 answers replace the stage-1 guesses they overlap with (고용형태 → 직업의 돈 칸, 만성질환 → 스스로 본 건강,
     연결한 잔액 → 1단계 저축·투자), and every change is recorded in trace2 like stage 1. */
  var JOB = [10, -10, -15, -15, -35], CHRONIC = [10, -20, -45];
  function given(v) { return v != null && v !== ''; }
  function stage2(s1, s2) { s2 = s2 || {}; return s1.country !== 'US' ? stage2KR(s1, s2) : stage2Old(s1, s2); }

  /* Korea. Fields: credit (KCB 0-1000), annualIncome (만원), tenure (years in the job), deposits · invest · derivCoin (만원),
     chronicN (0-3 = none · 1 · 2 · 3 or more), carYears (0-3 = under 1 · 1-2 · 2-3 · 3+ years insured, 4 = does not drive).
     Every step is ratio = group ÷ average from a public statistic (tools/data/calib/stage2.json); inputs without one are ignored.
     SNS 항목은 예외(운영자 결정 2026-12-21): 공공 통계가 아니라 이용자 기록의 변화. sns = the six mind measures worked out on
     the device (site/assets/ror-mind.js forEngine); they move M8 a little (krSns, limits in stage2.json `sns`) and never leave
     the device on their own: r.shared is the result without them, and that is what is sent (serverPayload).
     The questions for the rule changes (LAW_CALC.FIELDS: homes, sale plans, cars, year-end tax) are not among the eight
     and never leave the device either: see stage2KR. */
  var S2_FIELDS = ['credit', 'annualIncome', 'tenure', 'deposits', 'invest', 'derivCoin', 'chronicN', 'carYears'];
  var NOT_WORKING = { 11: 1, 12: 1, 13: 1, 14: 1 };                 /* OCC_GROUP: student · home · jobless · retired */
  function ratioStep(S, rr) { return capped(pts(1 - S.s + S.s * rr)); }
  function whole(v, max) { var n = +v; return given(v) && isFinite(n) && n >= 0 && n <= max && Math.floor(n) === n ? n : null; }
  function usable(field, v) {                                      /* counts toward data completeness only if the engine can read it */
    if (!given(v) || typeof v === 'boolean') return false;
    if (field === 'chronicN') return whole(v, 3) != null;
    if (field === 'carYears') return whole(v, 4) != null;
    var n = +v; return isFinite(n) && n >= 0 && (field !== 'credit' || n <= 1000);
  }
  /* connected balances replace the self-reported savings/investments of stage 1. investV is all the points of that step, so
     it comes out of the score before the limit (cut4 back in): out of the clipped one it would take more than was there */
  function linkedBalances(s2, one, monthly, fx, A, m, add) {
    if (!(given(s2.deposits) || given(s2.invest) || given(s2.derivCoin))) return;
    var r1s = one.r; m.M4 += one.cut4;
    var dc = +s2.derivCoin || 0, a2 = { dep: +s2.deposits || 0, stock: +s2.invest || 0, deriv: dc / 2, coin: dc / 2 };
    var ae2 = assetEffect(monthly, a2); add('M4', ae2.delta - (r1s.assetDelta || 0), 'assets2', { months: Math.round(ae2.months * 10) / 10 });
    var iv2 = investEffect(a2, fx, A, m.M4 - (r1s.investV || 0));
    add('M4', (iv2 ? iv2.v : 0) - (r1s.investV || 0), 'invest2', iv2 || { loss: 0 });
  }
  /* the won and the loans again with the answers of the second stage, after the linked balances: those take the first stage's
     investments out as a factor, which would shrink an amount added before. Shares of income, as that may have changed too */
  function krMacro(s1, s2, r1s, A, m, add) {
    var was = r1s.macro, e = was && macroEffect(s1, s2.floatLoan, A); if (!e) return was;
    var more = e.loss / A - was.loss / r1s.A;
    if (Math.abs(more) > 1e-9) add('M4', pts(Math.max(0.01, 1 + more / lossRate('M4', m.M4))), 'macro2', { loss: e.loss });
    return e;
  }
  function krCredit(S, s2, add) {
    var score = +s2.credit; if (!given(s2.credit) || !isFinite(score) || score < 0 || score > 1000) return;
    var b = null, i; for (i = 0; i < S.bands.length; i++) if (score >= S.bands[i][0]) { b = S.bands[i]; break; }
    if (b) add('M4', ratioStep(S, b[1]), 'krCredit', { score: score, from: b[0], rr: b[1], s: S.s, assumed: !!S.assumed, year: S.year, org: S.org });
  }
  function krJobYears(S, s1, s2, add, skip) {
    var years = +s2.tenure; if (!given(s2.tenure) || !isFinite(years) || years < 0) return;
    if (NOT_WORKING[s1.occ]) { skip('krJobYears', 'notWorking'); return; }
    var b = band(S.bands, years);
    add('M4', ratioStep(S, b[1]), 'krJobYears', { years: years, from: b[0], rr: b[1], s: S.s, assumed: !!S.assumed, approx: true, year: S.year, org: S.org });
  }
  function krChronic(S, s1, s2, add, skip, replaced) {
    var n = whole(s2.chronicN, 3); if (n == null) return;
    var age = +s1.age || 40; if (age < S.minAge) { skip('krChronic', 'under19'); return; }
    var key = age >= S.split ? 'old' : 'young', rr = S[key] && S[key][n]; if (typeof rr !== 'number') return;
    var raw = ratioStep(S, rr), hOld = HEALTH[s1.health] || 0;
    add('M1', raw - hOld, 'krChronic', { n: n, band: key, rr: rr, raw: r1(raw), replaced: hOld, s: S.s, year: S.year, org: S.org });
    replaced.M1 = { health: 1 };
  }
  function krCarYears(S, s2, add, skip) {
    var i = whole(s2.carYears, 4); if (i == null) return;
    if (i === 4) { skip('krCarYears', 'noDrive'); return; }
    var rr = S.rr[i]; if (typeof rr !== 'number') return;
    add('M3', ratioStep(S, rr), 'krCarYears', { i: i, rr: rr, s: S.s, assumed: !!S.assumed, approx: true, year: S.year, org: S.org });
  }
  /* SNS (spec §6). Item points = clamp(−c × bad-direction change, itemMin, itemMax); the bad direction is more use,
     night use, harsh words and burden signals, and less care and width. use · night also count how far the level is
     above a reference (max(0, level ÷ reference − 1)), only when the calibration and the screen time both give a
     level. For use the reference is 3 hours a day (papers and press figures, stage2.json `sns.level`); night has none.
     x.over says the level counted. A measure that is not enough, or has no change, adds nothing. When all items together pass the total
     limits, every item is scaled by the same factor so they add up to the limit exactly; items are kept in tenths, so
     the trace adds up to the points applied. */
  var SNS_ITEMS = [['use', 'snsUse', 1, 'useMin'], ['night', 'snsNight', 1, 'nightShare'], ['harsh', 'snsHarsh', 1], ['burden', 'snsBurden', 1],
    ['care', 'snsCare', -1], ['width', 'snsWidth', -1]];
  function finite(v) { return typeof v === 'number' && isFinite(v); }
  function snsSteps(S, sns) {
    if (!S || !sns || typeof sns !== 'object') return [];
    var list = [], total = 0, i;
    for (i = 0; i < SNS_ITEMS.length; i++) {
      var it = SNS_ITEMS[i], x = sns[it[0]];
      if (!x || x.enough !== true || !finite(x.change)) continue;
      var bad = it[2] * x.change, ref = it[3] && S.level ? S.level[it[3]] : null;
      var above = finite(ref) && ref > 0 && finite(x.level) ? Math.max(0, x.level / ref - 1) : 0;
      bad += above;
      var tenths = Math.round(Math.max(S.itemMin, Math.min(S.itemMax, -S.c * bad)) * 10);
      if (!tenths) continue;
      list.push({ f: it[1], t: tenths, change: x.change, over: above > 0 }); total += tenths;
    }
    var lo = Math.round(S.totalMin * 10), hi = Math.round(S.totalMax * 10), bound = total < lo ? lo : total > hi ? hi : total;
    if (bound !== total) {
      /* out of bounds: every item, positive or negative, is scaled by the same factor bound ÷ total */
      var k = bound / total, left = bound, iMin = Math.round(S.itemMin * 10), iMax = Math.round(S.itemMax * 10);
      list.forEach(function (s) { s.t = Math.round(s.t * k); left -= s.t; });
      /* the few tenths lost to rounding go to items that still have room inside their own limits */
      for (i = list.length - 1; i >= 0 && left; i--) {
        var to = Math.max(iMin, Math.min(iMax, list[i].t + left)); left -= to - list[i].t; list[i].t = to;
      }
    }
    return list.filter(function (s) { return s.t; }).map(function (s) {
      var x = { change: s.change, own: true };
      if (s.over) x.over = true;
      return { f: s.f, v: s.t / 10, x: x };
    });
  }
  function krSns(S, sns, add) {
    var list = snsSteps(S, sns);
    list.forEach(function (s) { add('M8', s.v, s.f, s.x); });
    return list.length > 0;
  }
  /* the result as if no SNS step had applied: area indices, order, shares, and the overall index with its band, worked out
     exactly as finish() does (burden of the clipped points ÷ T). Offer conditions read this total (site/assets/ror-offers.js),
     so the SNS steps never decide which offers a person sees. */
  function withoutSns(m, trace, tr2, replaced) {
    var c = {}, k, t2 = {}; for (k in m) c[k] = clip(m[k]);
    for (k in tr2) t2[k] = tr2[k].filter(function (s) { return !/^sns/.test(s.f); });
    var sp = spread(c), idx = burden(c) / T * 100, bp = bandOf(trace, sp.shares, t2, replaced);
    return { mi: sp.mi, top: sp.sorted.slice(0, 3), shares: sp.shares, idx: r1(idx), idxLo: r1(idx * Math.pow(2, -bp / 100)), idxHi: r1(idx * Math.pow(2, bp / 100)) };
  }
  /* M9 in the second stage: no fines for who does not drive, then the rule changes again with the second-stage answers and
     income in place of the first ones (the same points are no step). It starts from the score before the first ones, so an
     amount over the limit there is replaced like any other. */
  function krLegal(s1, s2, one, A, m, add, replaced) {
    var had = !!one.r.law, nf = whole(s2.carYears, 4) === 4 ? noFinesEffect(s1.sido, s1.sgg) : null, fines = 0, nx = {}, e = null;
    if (had) m.M9 = one.m9;
    if (nf) { fines = lossRate('M9', m.M9 + nf.v) - lossRate('M9', m.M9); add('M9', nf.v, 'noFines', nx); }
    if (had) {
      var monthly = +s2.annualIncome > 0 ? +s2.annualIncome * MAN / 12 : given(s1.income) ? +s1.income * MAN : null;
      e = lawEffect(s1, monthly, s2, A, m.M9); m.M9 += one.lawV;
      if (e.v !== one.lawV) { replaced.M9 = { law: 1 }; add('M9', e.v - one.lawV, 'law2', { raw: r1(e.v), used: e.used, err: moved(m.M9 - one.lawV + e.v, e.used / A, REL2.law2) }); }
    }
    nx.err = moved(m.M9, fines, REL2.noFines);                       /* on the final score: the fines are a part of all of it */
    return e && lawResult(e, m.M9);
  }
  /* A plan to sell a home would show as a jump in M9 and in the overall index. So with any of the new answers the result is
     worked out a second time as if none had been given, and that is what leaves the device: r.shared is its result without
     SNS steps, r.shared.out its overall index as the device had it before (SNS counted, as when there is only SNS). */
  function stage2KR(s1, s2) {
    var r = krResult(s1, s2), old = withoutOwnAnswers(s2); if (!old) return r;
    var before = krResult(s1, old), sh = before.shared || before;
    r.shared = { mi: sh.mi, top: sh.top, shares: sh.shares, idx: sh.idx, idxLo: sh.idxLo, idxHi: sh.idxHi, out: { idx: before.idx, idxLo: before.idxLo, idxHi: before.idxHi } };
    return r;
  }
  /* the second-stage answers less the ones that never leave the device (the rule changes and the floating loan); null when
     there are none */
  function withoutOwnAnswers(s2) {
    var F = (LAW_CALC ? LAW_CALC.FIELDS : []).concat('floatLoan'), old = {}, k, found = false;
    for (k in s2) { if (F.indexOf(k) < 0) old[k] = s2[k]; else if (given(s2[k])) found = true; }
    return found ? old : null;
  }
  function krResult(s1, s2) {
    var one = firstStage(s1), r1s = one.r, m = {}, k, tr2 = {}, skipped = [], replaced = {}, noSns = null; for (k in r1s.m) m[k] = r1s.m[k];
    function add(mod, v, f, x) { if (!v) return; m[mod] += v; (tr2[mod] = tr2[mod] || []).push({ f: f, v: r1(v), x: x }); }
    function skip(f, why) { skipped.push({ f: f, why: why }); }
    var fx = s1.fx || 10000;
    var annual = +s2.annualIncome > 0 ? +s2.annualIncome : (+s1.income || 0) * 12, monthly = annual / 12;   /* 만원 */
    var A = Math.max(annual * fx, 18000000);
    linkedBalances(s2, one, monthly, fx, A, m, add);
    var macro = krMacro(s1, s2, r1s, A, m, add);
    var S = CAL && CAL.stage2;
    if (S) {
      if (S.credit) krCredit(S.credit, s2, add);
      if (S.jobYears) krJobYears(S.jobYears, s1, s2, add, skip);
      if (S.chronic) krChronic(S.chronic, s1, s2, add, skip, replaced);
      if (S.carYears) krCarYears(S.carYears, s2, add, skip);
    }
    var law = krLegal(s1, s2, one, A, m, add, replaced);
    if (S && S.sns && s2.sns) { noSns = {}; for (k in m) noSns[k] = m[k]; if (!krSns(S.sns, s2.sns, add)) noSns = null; }   /* last: noSns = every step but SNS */
    var filled = 0; for (k = 0; k < S2_FIELDS.length; k++) if (usable(S2_FIELDS[k], s2[S2_FIELDS[k]])) filled++;
    var r = finish(m, A, { stage: 2 }, s1.country, r1s.trace, tr2, replaced);
    r.stage1Idx = r1s.idx; r.trace = r1s.trace; r.trace2 = tr2; r.m1 = r1s.m;
    r.skipped2 = skipped; r.s2Filled = filled; r.s2Fields = S2_FIELDS.length;
    if (noSns) r.shared = withoutSns(noSns, r1s.trace, tr2, replaced);   /* only when an SNS step applied */
    if (law) r.law = law;
    if (macro) r.macro = macro;
    return r;
  }

  /* the hand-set rules, kept for the U.S. branch only */
  function stage2Old(s1, s2) {
    var r1s = stage1(s1); var m = {}, k, tr2 = {}; for (k in r1s.m) m[k] = r1s.m[k];
    function add(mod, v, f, x) { if (!v) return; m[mod] += v; (tr2[mod] = tr2[mod] || []).push({ f: f, v: r1(v), x: x }); }
    var fx = s1.fx || 10000, KR = s1.country !== 'US';
    var annual = +s2.annualIncome > 0 ? +s2.annualIncome : (+s1.income || 0) * 12;   /* 만원 */
    var monthly = annual / 12;
    var A = Math.max(annual * fx, KR ? 18000000 : 18000);
    /* connected balances replace the self-reported savings/investments of stage 1 */
    if (given(s2.deposits) || given(s2.invest) || given(s2.derivCoin)) {
      var dc = +s2.derivCoin || 0, a2 = { dep: +s2.deposits || 0, stock: +s2.invest || 0, deriv: dc / 2, coin: dc / 2 };
      var ae2 = assetEffect(monthly, a2); add('M4', ae2.delta - (r1s.assetDelta || 0), 'assets2', { months: Math.round(ae2.months * 10) / 10 });
      var iv2 = investEffect(a2, fx, A, m.M4 - (r1s.investV || 0));
      add('M4', (iv2 ? iv2.v : 0) - (r1s.investV || 0), 'invest2', iv2 || { loss: 0 });
    }
    if (given(s2.credit)) add('M4', Math.max(-40, Math.min(25, (+s2.credit - 700) / 5)), 'credit', { score: +s2.credit });
    var dsr = monthly > 0 ? (+s2.monthlyRepay || 0) / monthly : 0;
    if (given(s2.monthlyRepay)) add('M4', lerp([[0, 5], [0.2, -10], [0.3, -25], [0.4, -40], [0.6, -60]], dsr), 'dsr', { dsr: Math.round(dsr * 100) });
    if (annual > 0 && (+s2.loanBalance || 0) / annual > 3) add('M4', -15, 'debt', { ratio: Math.round((+s2.loanBalance || 0) / annual * 10) / 10 });
    if (given(s2.jobType) && JOB[s2.jobType] != null) { var occM4 = (OCC[s1.occ] || OCC[0])[2]; add('M4', JOB[s2.jobType] - occM4, 'jobType', { jt: +s2.jobType, replaced: occM4 }); }
    if (given(s2.tenure)) add('M4', Math.min(10, +s2.tenure || 0) * 2, 'jobYears', { years: +s2.tenure });
    if (given(s2.visits)) { var v = +s2.visits || 0; add('M1', v <= 2 ? 5 : v <= 6 ? 0 : v <= 12 ? -10 : -25, 'visits', { n: v }); }
    if (given(s2.chronic) && CHRONIC[s2.chronic] != null) { var hOld = HEALTH[s1.health] || 0; add('M1', CHRONIC[s2.chronic] - hOld, 'chronic', { c: +s2.chronic, replaced: hOld }); }
    if (s2.healthIns) add('M1', 15, 'healthIns', true);
    if (s2.carIns) add('M3', 12, 'carIns', true);
    if (+s2.pensionMonthly > 0) add('M4', Math.min(12, (+s2.pensionMonthly) / (Math.max(1, monthly)) * 40), 'pension', { monthly: +s2.pensionMonthly });
    if (s2.employmentInsured) add('M4', 8, 'empIns', true);
    if (+s2.drivingScore > 0) add('M3', Math.max(-30, Math.min(25, ((+s2.drivingScore) - 70) * 1.2)), 'driving', { score: +s2.drivingScore });
    if (+s2.accidents > 0) add('M3', -Math.min(45, (+s2.accidents) * 15), 'accidents', { n: +s2.accidents });
    if (+s2.steps > 0) add('M1', Math.max(-10, Math.min(15, ((+s2.steps) - 6000) / 400)), 'steps', { n: +s2.steps });
    if (+s2.screenHours > 0) add('M8', -Math.max(0, Math.min(20, ((+s2.screenHours) - 4) * 4)), 'screen', { h: +s2.screenHours });
    if (s2.propertyOwned) add('M5', 6, 'owned', true);
    var r = finish(m, A, { stage: 2, dsr: Math.round(dsr * 100) }, s1.country, r1s.trace, tr2);
    r.stage1Idx = r1s.idx; r.trace = r1s.trace; r.trace2 = tr2; r.m1 = r1s.m;   /* stage-1 steps, stage-2 changes, and the stage-1 module scores */
    return r;
  }

  function bucket(share) { var p = share * 100; return p < 10 ? '0-10%' : p < 20 ? '10-20%' : p < 30 ? '20-30%' : p < 50 ? '30-50%' : '50%+'; }
  function ageBand(age) { age = +age || 0; return age < 25 ? '15-24' : age < 35 ? '25-34' : age < 45 ? '35-44' : age < 55 ? '45-54' : age < 65 ? '55-64' : age < 75 ? '65-74' : age < 85 ? '75-84' : '85+'; }
  var OCC_GROUP = ['office', 'professional', 'it', 'sales', 'education', 'care', 'field', 'driving', 'self', 'public', 'creative', 'student', 'home', 'jobless', 'retired'];
  /* the only payload the server may keep (business plan §4.5) */
  /* the health area (M1) comes from answers about health: it counts toward the overall index but is not sent on its own
     (api/health-area.js, 2026-12-20) */
  /* the SNS part of M8 stays on the device too (spec §6, 2026-12-21): the area indices and factors come from r.shared (the
     result without SNS steps) when there is one; the overall index is the one the device worked out, as with M1. The
     answers about homes, plans, cars and year-end tax count in nothing that is sent, the overall index included: r.shared.out
     is that index without them (2026-12-24) */
  function serverPayload(token, s1, r) {
    var sh = r.shared || r, total = sh.out || r;
    var factors = sh.top.filter(function (k) { return k !== 'M1'; }).map(function (k) { return { aru: k, share_bucket: bucket(sh.shares[k]), controllable: k === 'M3' || k === 'M4' || k === 'M1' }; });
    var mods = {}; for (var k in sh.mi) if (k !== 'M1') mods[k] = sh.mi[k];
    return { token: token, stage: r.stage, index_total: total.idx, index_modules: mods, index_band_95: [total.idxLo, total.idxHi], factors: factors,
      cohort_key: { country: s1.country || 'KR', age_band: ageBand(s1.age), region: s1.sido || s1.regionName || '', occ: OCC_GROUP[s1.occ] || 'office' },
      data_completeness: r.stage !== 2 ? 0.45 : r.s2Fields ? Math.round((0.45 + 0.40 * r.s2Filled / r.s2Fields) * 100) / 100 : 0.85, source_mode: r.stage === 2 ? 'secure' : 'local', versions: { engine: VERSION } };
  }

  var TABLES = { AGE: AGE, SEX: SEX, REGION: REGION, OCC: OCC, HOUSE: HOUSE, HEALTH: HEALTH, HOUSING: HOUSING };
  return { VERSION: VERSION, BASE: BASE, W: W, weights: weights, T: T, gradeOf: gradeOf, TABLES: TABLES, KR_REGIONS: KR_REGIONS, KR_ALIAS: KR_ALIAS, KR_MERGED: KR_MERGED, districtKey: districtKey, retiredDistricts: retiredDistricts, dataSido: dataSido, currentSido: currentSido, sameSido: sameSido, formerSidos: formerSidos, dataSidos: dataSidos, dataRegionList: dataRegionList, sidoValue: sidoValue, regionList: regionList, regionCat: regionCat, districtEffect: districtEffect, fraudEffect: fraudEffect, roadEffect: roadEffect, healthEffect: healthEffect, workEffect: workEffect, hoursEffect: hoursEffect, stage1: stage1, stage2: stage2, bandOf: bandOf, burden: burden, shares: shares, CAL: CAL, medAgeEffect: medAgeEffect, suicideEffect: suicideEffect, tenureEffect: tenureEffect, disasterEffect: disasterEffect, courtEffect: courtEffect, hazardEffect: hazardEffect, investEffect: investEffect, snsSteps: snsSteps, serverPayload: serverPayload, ageBand: ageBand, bucket: bucket };
});
