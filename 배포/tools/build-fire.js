/* Build the district fire-loss table from 소방청 지역별 화재피해 현황 (data.go.kr 1661000/FireDamageStatus).
   Usage: node tools/build-fire.js     (data.go.kr key: DATA_GO_KR_KEY env or HIRA_API_KEY in tools/.env;
                                        KOSIS key: KOSIS_API_KEY env or the kosis MCP entry in ~/.claude.json)
   Every fire comes with its 법정동 address, deaths, injuries and property damage. Summed over the years the service
   covers and divided by the district population (주민등록인구, KOSIS 101/DT_1B040A3), it gives fire damage per person
   by 시·군·구. The engine scales the fire share of the disaster area (M7) by this ratio to the national figure, in
   place of the older fire grade and fire-count terms.
   Writes api/fire-data.js (server only, served through /api/model): window.RORFire / module.exports = {meta, d, sido}. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../api/engine.js');
const { assertAliasRows, assertMergedRows } = require('./alias-guard.js');

function goKey() {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY;
  const m = fs.readFileSync(path.join(__dirname, '.env'), 'utf8').match(/^(?:DATA_GO_KR_KEY|HIRA_API_KEY)=(.*)$/m);
  return m ? m[1].trim() : null;
}
function kosisKey() {
  if (process.env.KOSIS_API_KEY) return process.env.KOSIS_API_KEY;
  const find = o => { if (!o || typeof o !== 'object') return null; if (o.KOSIS_API_KEY) return o.KOSIS_API_KEY; for (const k in o) { const r = find(o[k]); if (r) return r; } return null; };
  try { return find(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8'))); } catch (e) { return null; }
}
const GO = goKey(), KOSIS = kosisKey();
if (!GO || !KOSIS) { console.error('missing data.go.kr or KOSIS key'); process.exit(1); }

const SIDO = ['서울특별시', '부산광역시', '대구광역시', '인천광역시', '광주광역시', '대전광역시', '울산광역시', '세종특별자치시', '경기도', '강원특별자치도', '충청북도', '충청남도', '전북특별자치도', '전라남도', '경상북도', '경상남도', '제주특별자치도'];
/* the service asks for the name used at the time; older rows say 강원도 / 전라북도 */
const QUERY = { '강원특별자치도': ['강원도', '강원특별자치도'], '전북특별자치도': ['전라북도', '전북특별자치도'] };
const ALIAS = { '강원도': '강원특별자치도', '전라북도': '전북특별자치도' };
const CODE_UNUSED = { '11': '서울특별시', '21': '부산광역시', '22': '대구광역시', '23': '인천광역시', '24': '광주광역시', '25': '대전광역시', '26': '울산광역시', '29': '세종특별자치시',
  '31': '경기도', '32': '강원특별자치도', '33': '충청북도', '34': '충청남도', '35': '전북특별자치도', '36': '전라남도', '37': '경상북도', '38': '경상남도', '39': '제주특별자치도' };
const RENAMED = { '인천광역시|남구': '미추홀구' };

async function page(sidoNm, y, p) {
  const u = 'https://apis.data.go.kr/1661000/FireDamageStatus/getOcByregionFpcnd?serviceKey=' + encodeURIComponent(GO) + '&' +
    new URLSearchParams({ pageNo: p, numOfRows: 1000, resultType: 'json', startYmd: y + '0101', endYmd: y + '1231', sidoNm: sidoNm });
  for (let t = 0; t < 3; t++) {
    try { const j = JSON.parse(await (await fetch(u)).text()); if (j.header.resultCode !== '00') throw new Error(j.header.resultMsg); return j; }
    catch (e) { if (t === 2) throw e; await new Promise(r => setTimeout(r, 1500)); }
  }
}
/* 법정동 address → engine district */
function place(addr) {
  const w = String(addr || '').trim().split(/\s+/);
  let sido = ALIAS[w[0]] || w[0];
  if (!E.dataSidos().includes(sido)) return null;
  if (sido === '세종특별자치시') return sido + '|세종시';
  let sgg = RENAMED[sido + '|' + w[1]] || w[1];
  if (sido === '경상북도' && sgg === '군위군') sido = '대구광역시';          /* moved to 대구 in 2023-07 */
  const list = E.dataRegionList(sido).map(r => r.name).concat(E.retiredDistricts(sido));
  if (list.includes(sgg)) return sido + '|' + sgg;
  const parent = list.find(x => String(sgg).indexOf(x) === 0);            /* 안산시단원구 → 안산시 */
  return parent ? sido + '|' + parent : null;
}

(async () => {
  /* which years does the service cover? */
  const years = [];
  for (let y = new Date().getFullYear(); y >= 2015; y--) { const j = await page('경기도', y, 1); if (j.totalCount > 0) years.push(y); else if (years.length) break; }
  years.sort();
  const d = {}, miss = {};
  let n = 0;
  for (const s of SIDO) for (const q of (QUERY[s] || [s])) for (const y of years) {
    const first = await page(q, y, 1); let items = first.body.items || [];
    for (let p = 2; (p - 1) * 1000 < first.totalCount; p++) items = items.concat((await page(q, y, p)).body.items || []);
    for (const it of items) {
      const k = place(it.lawAddrName), head = String(it.lawAddrName).split(' ').slice(0, 2).join(' ');
      if (!k) { miss[head] = (miss[head] || 0) + 1; continue; }
      const o = d[k] = d[k] || { n: 0, dead: 0, inj: 0, won: 0 };
      o.n++; o.dead += +it.deadPercnt || 0; o.inj += +it.injrdprPercnt || 0; o.won += (+it.prptDmgSbttAmt || 0) * 1000; n++;
    }
  }

  /* district population, middle of the last covered year */
  const ym = years[years.length - 1] + '07';
  const q = { method: 'getList', apiKey: KOSIS, format: 'json', jsonVD: 'Y', prdSe: 'M', orgId: '101', tblId: 'DT_1B040A3', itmId: 'T20', objL1: 'ALL', startPrdDe: ym, endPrdDe: ym };
  const pop = JSON.parse(await (await fetch('https://kosis.kr/openapi/Param/statisticsParameterData.do?' + new URLSearchParams(q))).text());
  if (!Array.isArray(pop)) throw new Error('KOSIS population: ' + JSON.stringify(pop).slice(0, 200));
  const P = {}, exact = {}, PRE = {};
  /* this table uses 행정표준코드 (경기 41, 부산 26 …): read each 시·도 prefix from its own 2-digit row */
  for (const r of pop) { const c = String(r.C1); if (c.length === 2) { const nm = ALIAS[r.C1_NM] || r.C1_NM; if (E.dataSidos().includes(nm)) PRE[c] = nm; } }
  for (const r of pop) {
    const code = String(r.C1); if (code.length !== 5) continue;
    const sido = PRE[code.slice(0, 2)]; if (!sido) continue;
    const name = r.C1_NM.replace(/\s+/g, '');
    const list = sido === '세종특별자치시' ? ['세종시'] : E.dataRegionList(sido).map(x => x.name).concat(E.retiredDistricts(sido));
    const sgg = sido === '세종특별자치시' ? '세종시' : (RENAMED[sido + '|' + name] || name);
    if (list.includes(sgg)) { exact[sido + '|' + sgg] = true; P[sido + '|' + sgg] = +r.DT; continue; }
    const parent = list.find(x => sgg.indexOf(x) === 0);                        /* 수원시장안구 → 수원시 */
    if (parent && !exact[sido + '|' + parent]) P[sido + '|' + parent] = (P[sido + '|' + parent] || 0) + +r.DT;
  }
  const keys = Object.keys(d).filter(k => P[k]);
  const popNat = keys.reduce((s, k) => s + P[k], 0), wonNat = keys.reduce((s, k) => s + d[k].won, 0);
  const nat = wonNat / years.length / popNat;
  const out = { meta: { built: new Date().toISOString().slice(0, 10), years: years[0] + '~' + years[years.length - 1], nYears: years.length, fires: n, perCap: Math.round(nat), clip: [0.33, 3],
    source: '소방청 지역별 화재피해 현황 (공공데이터포털, 법정동 단위) · ' + years[0] + '~' + years[years.length - 1] + ' ÷ 주민등록인구 (KOSIS 101/DT_1B040A3) · ' + ym },
    d: {}, sido: {} };
  const sidoAgg = {};
  for (const k in d) {
    const p = P[k]; if (!p) { miss['(no population) ' + k] = d[k].n; continue; }
    const o = d[k], per = o.won / years.length / p;
    out.d[k] = { rr: Math.round(per / nat * 1000) / 1000, perCap: Math.round(per), n: o.n, dead: o.dead, inj: o.inj };
    const s = k.split('|')[0], a = sidoAgg[s] = sidoAgg[s] || { won: 0, pop: 0, n: 0, dead: 0, inj: 0 };
    a.won += o.won; a.pop += p; a.n += o.n; a.dead += o.dead; a.inj += o.inj;
  }
  for (const s in sidoAgg) { const a = sidoAgg[s], per = a.won / years.length / a.pop; out.sido[s] = { rr: Math.round(per / nat * 1000) / 1000, perCap: Math.round(per), n: a.n, dead: a.dead, inj: a.inj }; }
  assertAliasRows(out.d, E.KR_ALIAS, 'fire-data');   /* before anything is written */
  assertMergedRows(out.d, E.KR_MERGED, 'fire-data', out.sido);
  const js = '/* ROR Labs — district fire loss. Generated by tools/build-fire.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORFire=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
  fs.writeFileSync(path.join(__dirname, '../api/fire-data.js'), js);
  const rr = Object.values(out.d).map(o => o.rr).sort((a, b) => a - b);
  console.log('years', out.meta.years, 'fires', n, 'districts', rr.length, 'national per person', out.meta.perCap, 'rr p10/p50/p90', rr[Math.floor(rr.length * .1)], rr[rr.length >> 1], rr[Math.floor(rr.length * .9)], 'bytes', js.length);
  console.log('unmatched', JSON.stringify(Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 12)));
  console.log(['서울특별시|강남구', '서울특별시|종로구', '경기도|화성시', '전라남도|신안군', '세종특별자치시|세종시'].map(k => k + ' ' + JSON.stringify(out.d[k])).join('\n'));
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });