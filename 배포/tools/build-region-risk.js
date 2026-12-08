/* Build the district risk table from KOSIS (통계청 국가통계포털) OpenAPI.
   Usage: KOSIS_API_KEY=... node tools/build-region-risk.js
   Writes api/region-data.js (server only, served through /api/model): window.RORRegion / module.exports = {meta, d, sido}.

   Sources (all public tables):
   - 101 / DT_1YL20341  지역안전등급현황 (행정안전부 지역안전지수): grade 1(best)–5(worst) per 시·군·구 in
                        교통사고·화재·범죄·생활안전·자살·감염병.
   - 110 / DT_110001_A046 한국도시통계 교통사고 건수: 인구 10만명당 사망자·부상자 per 시·군·구 (2023).
   - 101 / DT_1YL21081  주민 만명당 화재발생건수 per 시·군·구.
   Names are aligned to engine.js KR_REGIONS (시·도 full names, 시·군·구 short names). */
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');
const E = require('../api/engine.js');
const { assertAliasRows, assertMergedRows } = require('./alias-guard.js');

const KEY = process.env.KOSIS_API_KEY;
if (!KEY) { console.error('KOSIS_API_KEY missing'); process.exit(1); }

const SIDO_BY_CODE = { '11': '서울특별시', '21': '부산광역시', '22': '대구광역시', '23': '인천광역시', '24': '광주광역시', '25': '대전광역시', '26': '울산광역시', '29': '세종특별자치시', '31': '경기도', '32': '강원특별자치도', '33': '충청북도', '34': '충청남도', '35': '전북특별자치도', '36': '전라남도', '37': '경상북도', '38': '경상남도', '39': '제주특별자치도' };
const SIDO_ALIAS = { '서울': '서울특별시', '부산': '부산광역시', '대구': '대구광역시', '인천': '인천광역시', '광주': '광주광역시', '대전': '대전광역시', '울산': '울산광역시', '세종': '세종특별자치시', '경기': '경기도', '강원': '강원특별자치도', '강원도': '강원특별자치도', '충북': '충청북도', '충남': '충청남도', '전북': '전북특별자치도', '전라북도': '전북특별자치도', '전남': '전라남도', '경북': '경상북도', '경남': '경상남도', '제주': '제주특별자치도', '전남광주통합특별시': '전라남도' };
const SIDOS = E.dataSidos();

function get(params) {
  const q = Object.assign({ method: 'getList', apiKey: KEY, format: 'json', jsonVD: 'Y', prdSe: 'Y' }, params);
  const url = 'https://kosis.kr/openapi/Param/statisticsParameterData.do?' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  return new Promise((res, rej) => {
    https.get(url, r => { let t = ''; r.setEncoding('utf8'); r.on('data', c => t += c); r.on('end', () => { try { const j = JSON.parse(t); if (!Array.isArray(j)) return rej(new Error('KOSIS: ' + t.slice(0, 200))); res(j); } catch (e) { rej(new Error('bad json: ' + t.slice(0, 200))); } }); }).on('error', rej);
  });
}
/* KOSIS codes: 2-digit 시·도, 5-digit 시·군·구; 광주·전남 rows carry a '12' prefix (1224…, 1236…) after the 2026 merger. */
function sidoCode(code) { code = String(code); if (code.length >= 4 && code.slice(0, 2) === '12') return code.slice(2, 4); return code.slice(0, 2); }
function isSidoCode(code) { code = String(code); return code.length === 2 || (code.length === 4 && code.slice(0, 2) === '12'); }
function sidoOf(name) { name = name.trim(); if (SIDOS.includes(name)) return name; if (SIDO_ALIAS[name]) return SIDO_ALIAS[name]; return null; }
function sggOf(sido, name) {
  if (!sido) return null;
  name = name.trim().replace(/\s+/g, ' ');
  const list = E.dataRegionList(sido).map(r => r.name).concat(E.retiredDistricts(sido));
  if (list.includes(name)) return name;
  const parts = name.split(' ');                         /* "서울 종로구" → "종로구", "수원시 장안구" → "수원시" */
  for (const p of parts) if (list.includes(p)) return p;
  const clean = name.replace(/\(.*?\)/g, '').trim();
  if (list.includes(clean)) return clean;
  return null;
}
const num = v => { const n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : null; };

(async () => {
  const d = {}, sido = {};
  const rec = (s, g) => { if (!s) return null; if (g) { const k = s + '|' + g; d[k] = d[k] || {}; return d[k]; } sido[s] = sido[s] || {}; return sido[s]; };

  /* 1. safety grades */
  const grades = await get({ orgId: '101', tblId: 'DT_1YL20341', itmId: 'ALL', objL1: 'ALL', objL2: 'ALL', newEstPrdCnt: '1' });
  const GIDX = { '10': 0, '20': 1, '30': 2, '50': 3, '60': 4, '70': 5 };   /* 교통사고 화재 범죄 생활안전 자살 감염병 */
  let gYear = null, gCount = 0;
  grades.forEach(r => {
    const code = r.C1, name = r.C1_NM || '', typ = r.C2, v = num(r.DT); if (v == null || GIDX[typ] == null) return;
    gYear = r.PRD_DE;
    const s = isSidoCode(code) ? (sidoOf(name) || SIDO_BY_CODE[sidoCode(code)]) : SIDO_BY_CODE[sidoCode(code)];
    const g = isSidoCode(code) ? null : sggOf(s, name.replace(/^\S+\s/, ''));
    if (!isSidoCode(code) && !g) return;
    const o = rec(s, g); if (!o) return; o.g = o.g || [null, null, null, null, null, null]; o.g[GIDX[typ]] = v; gCount++;
  });

  /* 2. traffic: per-100k deaths / injuries (flat list: 시도 rows followed by their 시군구) */
  const traffic = await get({ orgId: '110', tblId: 'DT_110001_A046', itmId: 'ALL', objL1: 'ALL', objL2: 'A4+A7', newEstPrdCnt: '1' });
  let tYear = null, cur = null, tCount = 0;
  const order = {}; traffic.forEach(r => { order[r.C1] = order[r.C1] || { name: r.C1_NM, vals: {} }; order[r.C1].vals[r.C2] = num(r.DT); tYear = r.PRD_DE; });
  Object.keys(order).sort().forEach(c => {
    const { name, vals } = order[c]; const s = sidoOf(name);
    if (s) { cur = s; const o = rec(s, null); o.td = vals.A4; o.ti = vals.A7; return; }
    const g = sggOf(cur, name); if (!g) return; const o = rec(cur, g); o.td = vals.A4; o.ti = vals.A7; tCount++;
  });

  /* 3. fires per 10k residents */
  const fires = await get({ orgId: '101', tblId: 'DT_1YL21081', itmId: 'T10', objL1: 'ALL', newEstPrdCnt: '1' });
  let fYear = null, fCount = 0;
  fires.forEach(r => {
    const code = r.C1, name = r.C1_NM || '', v = num(r.DT); if (v == null) return; fYear = r.PRD_DE;
    if (code === '00') return;
    const s = isSidoCode(code) ? (sidoOf(name) || SIDO_BY_CODE[sidoCode(code)]) : SIDO_BY_CODE[sidoCode(code)];
    const g = isSidoCode(code) ? null : sggOf(s, name);
    if (!isSidoCode(code) && !g) return;
    const o = rec(s, g); if (!o) return; o.fr = v; fCount++;
  });

  /* national reference points for the continuous measures */
  const med = arr => { const a = arr.filter(x => x != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
  const all = Object.values(d);
  const meta = { built: new Date().toISOString().slice(0, 10), years: { grades: gYear, traffic: tYear, fire: fYear }, counts: { districts: Object.keys(d).length, grades: gCount, traffic: tCount, fire: fCount },
    ref: { ti: med(all.map(o => o.ti)), td: med(all.map(o => o.td)), fr: med(all.map(o => o.fr)) },
    sources: ['행정안전부 지역안전지수 (KOSIS 101/DT_1YL20341)', '행정안전부 한국도시통계 교통사고 (KOSIS 110/DT_110001_A046)', '소방청 화재현황 · 주민 만명당 (KOSIS 101/DT_1YL21081)'] };
  const out = { meta, d, sido };
  assertAliasRows(d, E.KR_ALIAS, 'region-data');   /* before anything is written */
  assertMergedRows(d, E.KR_MERGED, 'region-data', sido);
  const js = '/* ROR Labs — district risk table built from KOSIS. Generated by tools/build-region-risk.js on ' + meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORRegion=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
  const root = path.join(__dirname, '..');
  fs.writeFileSync(path.join(root, 'api/region-data.js'), js);
  console.log(JSON.stringify(meta, null, 1));
  const missing = []; SIDOS.forEach(s => E.dataRegionList(s).forEach(r => { if (!d[s + '|' + r.name] || !d[s + '|' + r.name].g) missing.push(s + ' ' + r.name); }));
  console.log('engine districts without grades:', missing.length, missing.slice(0, 40).join(', '));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
