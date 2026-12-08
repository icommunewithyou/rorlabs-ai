/* Build the age-adjusted medical-cost index per 시·군·구 (국민건강보험공단 지역별의료이용통계, 거주지 기준).
   Usage: KOSIS_API_KEY=... node tools/build-health-cost.js
   Writes api/health-data.js (server only, served through /api/model) (window.RORHealth / module.exports).

   Method (indirect age standardisation):
     national cost per person at age a  = Σ provinces cost(a) ÷ national population(a)
     expected cost of a district         = Σ_a population(district, a) × national cost per person(a)
     index                               = actual cost ÷ expected cost
   An index above 1 means residents spend more on care than their age mix predicts.
   Engine use (engine.js healthEffect): M1 loss × (1 − s + s × index), s = 0.5 — half of the gap is read as
   health risk; the other half may be access to hospitals rather than illness. Index clipped to 0.75–1.35. */
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');
const E = require('../api/engine.js');
const { assertAliasRows, assertMergedRows } = require('./alias-guard.js');

const KEY = process.env.KOSIS_API_KEY;
if (!KEY) { console.error('KOSIS_API_KEY missing'); process.exit(1); }
function get(params) {
  const q = Object.assign({ method: 'getList', apiKey: KEY, format: 'json', jsonVD: 'Y', prdSe: 'Y' }, params);
  const url = 'https://kosis.kr/openapi/Param/statisticsParameterData.do?' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  return new Promise((res, rej) => {
    https.get(url, r => { let t = ''; r.setEncoding('utf8'); r.on('data', c => t += c); r.on('end', () => { try { const j = JSON.parse(t); if (!Array.isArray(j)) return rej(new Error('KOSIS: ' + t.slice(0, 200))); res(j); } catch (e) { rej(e); } }); }).on('error', rej);
  });
}
/* [table, item code for 진료비] — the 광주·전북·전남·제주 table uses a different item code */
const TABLES = [['TX_35003_A035', 'H004'], ['TX_35003_A064', 'H004'], ['TX_35003_A093', '16350AAA5'], ['TX_35003_A122', 'H004']];
const SHORT = { 서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시', 울산: '울산광역시', 세종: '세종특별자치시',
  경기: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도', 전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도' };
const SIDO_CODE = { '서울특별시': '11', '부산광역시': '21', '대구광역시': '22', '인천광역시': '23', '광주광역시': '24', '대전광역시': '25', '울산광역시': '26', '세종특별자치시': '29', '경기도': '31',
  '강원특별자치도': '32', '충청북도': '33', '충청남도': '34', '전북특별자치도': '35', '전라남도': '36', '경상북도': '37', '경상남도': '38', '제주특별자치도': '39' };
/* NHIS 10-year bands ↔ KOSIS 5-year population codes */
const BANDS = { '0~9세': ['020', '050'], '10~19세': ['070', '100'], '20~29세': ['120', '130'], '30~39세': ['150', '160'], '40~49세': ['180', '190'],
  '50~59세': ['210', '230'], '60~69세': ['260', '280'], '70~79세': ['310', '330'], '80세 이상': ['340'] };
const POPCODES = [].concat(...Object.values(BANDS));
function sggOf(sido, name) {
  const list = E.dataRegionList(sido).map(r => r.name).concat(E.retiredDistricts(sido));
  name = String(name).trim().replace(/\s+/g, ' ');
  if (list.includes(name)) return name;
  for (const p of name.split(' ')) if (list.includes(p)) return p;
  return null;
}

(async () => {
  /* 1. medical cost by district × age (latest year) */
  const cost = {}, sidoCost = {};   /* cost[sido|sgg][band] (천원), sidoCost[band] summed over provinces */
  let year = null;
  for (const [tbl, itm] of TABLES) {
    const rows = await get({ orgId: '350', tblId: tbl, itmId: itm, objL1: 'ALL', objL2: 'ALL', newEstPrdCnt: '1' });
    let curSido = null;
    rows.forEach(r => {
      year = r.PRD_DE; const band = r.C2_NM; if (!BANDS[band]) return;
      const nm = String(r.C1_NM).trim(), v = +r.DT || 0;
      if (SHORT[nm]) { sidoCost[band] = (sidoCost[band] || 0) + v; return; }
      const code = String(r.C1), sidoShort = Object.keys(SHORT).find(k => code.indexOf('11101HJG' + SIDO_CODE[SHORT[k]]) === 0);
      const sido = sidoShort ? SHORT[sidoShort] : null; if (!sido) return;
      if (sido === '세종특별자치시') return;                     /* 세종 has no districts; handled at province level */
      const g = sggOf(sido, nm); if (!g) return;
      const k = sido + '|' + g; cost[k] = cost[k] || {}; cost[k][band] = (cost[k][band] || 0) + v;
    });
    /* 세종: province row only */
    rows.forEach(r => { if (String(r.C1_NM).trim() === '세종' && BANDS[r.C2_NM]) { const k = '세종특별자치시|세종시'; cost[k] = cost[k] || {}; cost[k][r.C2_NM] = (cost[k][r.C2_NM] || 0) + (+r.DT || 0); } });
  }
  /* 2. population by district × 5-year age, same year */
  const pop = await get({ orgId: '101', tblId: 'DT_1B040M5_1', itmId: 'T10', objL1: 'ALL', objL2: '0', objL3: POPCODES.join('+'), startPrdDe: year, endPrdDe: year });
  const P = {}, nat = {};
  pop.forEach(r => {
    const code = String(r.C1), nm = String(r.C1_NM).trim(), v = +r.DT || 0;
    const band = Object.keys(BANDS).find(b => BANDS[b].includes(r.C3)); if (!band) return;
    if (code === '00') { nat[band] = (nat[band] || 0) + v; return; }
    const sido = Object.keys(SIDO_CODE).find(s => code.slice(0, 2) === SIDO_CODE[s] || (code.slice(0, 2) === '12' && code.slice(2, 4) === SIDO_CODE[s]));
    if (!sido || code.length <= 2 || (code.length === 4 && code.slice(0, 2) === '12')) { if (sido === '세종특별자치시') { const k = '세종특별자치시|세종시'; P[k] = P[k] || {}; P[k][band] = (P[k][band] || 0) + v; } return; }
    const g = sggOf(sido, nm); if (!g) return;
    const k = sido + '|' + g; P[k] = P[k] || {};
    /* KOSIS lists both a city and its 구; keep the city-level row when there is one */
    const isGu = /시 \S+구$/.test(nm);
    if (isGu && P[k]._city) return;
    if (!isGu && !/시$|군$|구$/.test(nm)) return;
    if (!isGu) { if (!P[k]._city) { P[k] = { _city: true }; } }
    P[k][band] = (P[k][band] || 0) + v;
  });
  /* 3. national cost per person by age, then the index */
  const rate = {}; for (const b in BANDS) rate[b] = sidoCost[b] * 1000 / nat[b];
  const d = {}, sido = {}; let n = 0;
  for (const k in cost) {
    const pk = P[k]; if (!pk) continue;
    let actual = 0, expected = 0;
    for (const b in BANDS) { actual += (cost[k][b] || 0) * 1000; expected += (pk[b] || 0) * rate[b]; }
    if (!(expected > 0) || !(actual > 0)) continue;
    const popAll = Object.keys(BANDS).reduce((s, b) => s + (pk[b] || 0), 0);
    d[k] = { i: Math.round(actual / expected * 1000) / 1000, pc: Math.round(actual / popAll) };
    const s = k.split('|')[0]; sido[s] = sido[s] || { a: 0, e: 0 }; sido[s].a += actual; sido[s].e += expected; n++;
  }
  for (const s in sido) sido[s] = { i: Math.round(sido[s].a / sido[s].e * 1000) / 1000 };
  const natPop = Object.values(nat).reduce((s, v) => s + v, 0), natCost = Object.values(sidoCost).reduce((s, v) => s + v, 0) * 1000;
  const out = { meta: { built: new Date().toISOString().slice(0, 10), year: +year, s: 0.5, clip: [0.75, 1.35], districts: n, natPerCap: Math.round(natCost / natPop),
      rateByAge: Object.fromEntries(Object.entries(rate).map(([b, v]) => [b, Math.round(v)])),
      sources: ['국민건강보험공단 지역별의료이용통계 · 시군구별 연령별 진료현황 (KOSIS 350/TX_35003_A035·A064·A093·A122)', '행정안전부 주민등록연앙인구 (KOSIS 101/DT_1B040M5_1)'] },
    d: d, sido: sido };
  assertAliasRows(d, E.KR_ALIAS, 'health-data');   /* before anything is written */
  assertMergedRows(d, E.KR_MERGED, 'health-data', sido);
  const js = '/* ROR Labs — age-adjusted medical-cost index. Generated by tools/build-health-cost.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORHealth=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
  for (const p of ['../api/health-data.js']) fs.writeFileSync(path.join(__dirname, p), js);
  const arr = Object.entries(d).sort((a, b) => a[1].i - b[1].i);
  console.log('year', year, 'districts', n, 'national per person', out.meta.natPerCap);
  console.log('lowest', arr.slice(0, 5).map(([k, v]) => k + ' ' + v.i).join(' · '));
  console.log('highest', arr.slice(-5).map(([k, v]) => k + ' ' + v.i).join(' · '));
  console.log('sido', Object.entries(sido).map(([k, v]) => k.slice(0, 2) + ' ' + v.i).join(' · '));
  console.log('age rate', JSON.stringify(out.meta.rateByAge));
})().catch(e => { console.error(e.message); process.exit(1); });
