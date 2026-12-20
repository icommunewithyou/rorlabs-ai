/* Build the district air table: how much of the health loss comes from fine dust where a person lives, and how much
   more for people next to heavy industry, power plants and waste incinerators/landfills.
   Usage: node tools/build-air.js --capss <CAPSS 시군구 배출량 CSV>   (once per CAPSS release: writes tools/data/air/capss.json)
          node tools/build-air.js                                    (KOSIS key: KOSIS_API_KEY env or the kosis MCP entry in ~/.claude.json)
   Writes api/air-data.js (server only, served through /api/model): window.RORAir / module.exports = {meta, d, sido}.

   1. Fine dust (official measurements): yearly mean PM2.5 of every city's urban stations (KOSIS 106/DT_106N_03_0200176).
      Share of deaths owed to it: PAF = 1 − RR^(−max(0, PM2.5 − CF)/10), RR 1.08 per 10 µg/m³ (WHO 2021 air quality
      guidelines, all-cause mortality, Chen & Hoek 2020), CF 5 µg/m³ (the WHO guideline level). build-calibration.js moves
      the national PAF of the health loss (M1) into the disaster/environment area (M7).
   2. Near-source exposure (assumption): stations average a whole city and often sit away from the plants, so people living
      beside a steelworks, cement kiln, power plant or incinerator breathe more than the station says (영월·삼척·동해 read
      below the national mean). An added concentration stands in for that:
        ΔPM2.5 = min(CAP_UG, UG_IND·log2(1 + industrial ratio) + UG_WASTE·min(3, waste facilities))
      industrial ratio = the larger of (PM10 per km² ÷ national) and (PM10 ÷ the mean district's): a big rural county spreads a
      cement plant over empty mountains, but its people live in the towns beside it.
      industrial = CAPSS 제조업 연소·생산공정·에너지산업 연소·폐기물처리; waste facilities = 소각·매립 sites with stack
      monitoring (굴뚝TMS, KOSIS 106/DT_106N_03_0200079). PAF uses PM2.5 + ΔPM2.5.
   rr = PAF_district ÷ PAF_national (population-weighted), so the national mean of rr is 1. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../api/engine.js');
const { assertAliasRows, assertMergedRows } = require('./alias-guard.js');

const RR10 = 1.08, CF = 5;              /* WHO 2021 AQG: all-cause mortality per 10 µg/m³ PM2.5; guideline annual level */
const UG_IND = 2, UG_WASTE = 1, CAP_UG = 10, WASTE_MAX = 3;   /* near-source assumption, µg/m³ */
const YEAR = process.env.AIR_YEAR || '2025';
const IND_CATS = ['제조업 연소', '생산공정', '에너지산업 연소', '폐기물처리'];
const WASTE_RE = /소각|자원회수|환경에너지|매립|폐기물|자원순환|클린|에너지화|환경센터|자원에너지|생활환경센터/;
const ALIAS = { '강원도': '강원특별자치도', '전라북도': '전북특별자치도' };
const RENAMED = { '인천광역시|남구': '미추홀구' };
const DATA = path.join(__dirname, 'data', 'air');

function kosisKey() {
  if (process.env.KOSIS_API_KEY) return process.env.KOSIS_API_KEY;
  const find = o => { if (!o || typeof o !== 'object') return null; if (o.KOSIS_API_KEY) return o.KOSIS_API_KEY; for (const k in o) { const r = find(o[k]); if (r) return r; } return null; };
  try { return find(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8'))); } catch (e) { return null; }
}
const r3 = v => Math.round(v * 1000) / 1000;
const r1 = v => Math.round(v * 10) / 10;

/* 시·도 + any 시·군·구 spelling (단양, 단양군, 수원시장안구) → the engine's data key, or null */
function place(sidoRaw, nameRaw) {
  let sido = ALIAS[sidoRaw] || sidoRaw, name = String(nameRaw || '').replace(/\s+/g, '');
  if (!E.dataSidos().includes(sido)) return null;
  if (sido === '세종특별자치시') return sido + '|세종시';
  if (sido === '경상북도' && /^군위/.test(name)) sido = '대구광역시';          /* moved to 대구 in 2023-07 */
  name = RENAMED[sido + '|' + name] || name;
  const list = E.dataRegionList(sido).map(r => r.name).concat(E.retiredDistricts(sido));
  for (const c of [name, name + '시', name + '군', name + '구']) if (list.includes(c)) return sido + '|' + c;
  const parent = list.find(x => name.indexOf(x) === 0);                          /* 수원시장안구 → 수원시 */
  if (parent) return sido + '|' + parent;
  const pre = list.filter(x => x.length > 2 && x.indexOf(name) === 0);
  return pre.length === 1 ? sido + '|' + pre[0] : null;
}

/* ---- once per CAPSS release: the 5 MB CSV → industrial PM10 per district ---- */
function capss(file) {
  const parse = l => { const o = []; let q = false, c = ''; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
  const lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  const head = parse(lines[0]), iS = head.indexOf('시도'), iG = head.indexOf('시군구'), iC = head.indexOf('배출원대분류'), iP = head.indexOf('미세먼지(PM-10)');
  if ([iS, iG, iC, iP].some(i => i < 0)) throw new Error('CAPSS: unexpected columns ' + head.join(','));
  const d = {}, miss = new Set();
  for (const l of lines.slice(1)) {
    if (!l) continue; const f = parse(l); if (!IND_CATS.includes(f[iC])) continue;
    const k = place(f[iS], f[iG]); if (!k) { miss.add(f[iS] + '|' + f[iG]); continue; }
    d[k] = (d[k] || 0) + (+String(f[iP]).replace(/,/g, '') || 0);
  }
  if (miss.size) throw new Error('CAPSS: districts not matched: ' + [...miss].join(', '));
  for (const k in d) d[k] = Math.round(d[k]);
  const year = (path.basename(file).match(/20\d\d/) || [process.env.CAPSS_YEAR || '2023'])[0];
  const out = { meta: { year: year, unit: 'kg PM10', cats: IND_CATS, source: '기후에너지환경부 국가미세먼지정보센터 국가 대기오염물질 배출량 통계 (CAPSS, 공공데이터포털 15063218) · ' + year }, d: d };
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'capss.json'), JSON.stringify(out, null, 0) + '\n');
  console.log('capss districts', Object.keys(d).length, 'total t', Math.round(Object.values(d).reduce((s, v) => s + v, 0) / 1000));
}

async function main() {
  const KOSIS = kosisKey(); if (!KOSIS) { console.error('missing KOSIS key'); process.exit(1); }
  const call = async (base, q) => {
    const t = await (await fetch('https://kosis.kr/openapi/' + base + '?' + new URLSearchParams(Object.assign({ apiKey: KOSIS, format: 'json', jsonVD: 'Y' }, q)))).text();
    const j = JSON.parse(t); if (j && j.err === '30') return [];   /* KOSIS: no data for this selection */
    if (!Array.isArray(j)) throw new Error('KOSIS ' + (q.tblId || '') + ': ' + t.slice(0, 200)); return j;
  };
  const meta = (orgId, tblId) => call('statisticsData.do', { method: 'getMeta', type: 'ITM', orgId: orgId, tblId: tblId });
  const list = q => call('Param/statisticsParameterData.do', Object.assign({ method: 'getList', itmId: 'ALL', objL1: 'ALL' }, q));
  const keys = Object.keys(require('../api/fire-data.js').d);     /* the district keys every M7 table shares */
  const C = JSON.parse(fs.readFileSync(path.join(DATA, 'capss.json'), 'utf8'));
  const fix = JSON.parse(fs.readFileSync(path.join(DATA, 'waste-fix.json'), 'utf8'));

  /* 1. PM2.5: city nodes sit under a 시·도 node under 도시대기 */
  const PM_TBL = 'DT_106N_03_0200176', pmMeta = await meta('106', PM_TBL);
  const node = {}; pmMeta.filter(x => x.OBJ_ID !== 'ITEM').forEach(x => { node[x.ITM_ID] = x; });
  const top = Object.values(node).find(x => x.ITM_NM === '도시대기' && !x.UP_ITM_ID);
  const sidoNode = id => { const x = node[id]; return x && x.UP_ITM_ID === top.ITM_ID ? x : null; };
  const cities = Object.values(node).filter(x => x.UP_ITM_ID && sidoNode(x.UP_ITM_ID));
  /* the API only answers the whole table at once; a city needs 9+ months, else the mean of its stations is used */
  const rows = await list({ orgId: '106', tblId: PM_TBL, prdSe: 'M', startPrdDe: YEAR + '01', endPrdDe: YEAR + '12' });
  const byId = {}; rows.forEach(r => { const v = parseFloat(r.DT); if (isFinite(v)) (byId[r.C1] = byId[r.C1] || []).push(v); });
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  const mean = id => byId[id] && byId[id].length >= 9 ? avg(byId[id]) : null;
  const kids = id => Object.values(node).filter(x => x.UP_ITM_ID === id);
  const pmSum = {}, pmMiss = [];
  for (const c of cities) {
    let v = mean(c.ITM_ID);
    if (v == null) { const st = kids(c.ITM_ID).map(x => mean(x.ITM_ID)).filter(x => x != null); v = st.length ? avg(st) : null; }
    if (v == null) continue;
    const k = place(sidoNode(c.UP_ITM_ID).ITM_NM, c.ITM_NM); if (!k) { pmMiss.push(sidoNode(c.UP_ITM_ID).ITM_NM + '|' + c.ITM_NM); continue; }
    (pmSum[k] = pmSum[k] || []).push(v);
  }
  console.log('PM2.5 districts', Object.keys(pmSum).length, 'of', cities.length, 'cities');
  if (pmMiss.length) console.warn('PM2.5 cities not matched:', pmMiss.join(', '));

  /* 2. land area (km²) and population (주민등록, December of YEAR) by district */
  const ar = await list({ orgId: '460', tblId: 'TX_315_2009_H1009', itmId: '16315T2008_0012', objL2: '15315GBB005', prdSe: 'Y', newEstPrdCnt: '1' });
  const area = {}; let cur = null;
  /* codes: 15315HJG001 = 시·도, 15315HJG001001 = 시·군·구; 세종 has no 시·군·구 row */
  for (const r of ar) {
    const c = String(r.C1);
    if (c.length === 11) { cur = r.C1_NM; if (cur === '세종특별자치시') area['세종특별자치시|세종시'] = +r.DT / 1e6; }
    else if (c.length === 14 && cur && cur !== '세종특별자치시') { const k = place(cur, r.C1_NM); if (k) area[k] = (area[k] || 0) + +r.DT / 1e6; }
  }
  const areaYear = ar[0].PRD_DE;
  const pop = await list({ orgId: '101', tblId: 'DT_1B040A3', itmId: 'T20', prdSe: 'M', startPrdDe: YEAR + '12', endPrdDe: YEAR + '12' });
  const P = {}, exact = {}, PRE = {};
  for (const r of pop) { const c = String(r.C1); if (c.length === 2) { const nm = ALIAS[r.C1_NM] || r.C1_NM; if (E.dataSidos().includes(nm)) PRE[c] = nm; } }
  for (const r of pop) {
    const code = String(r.C1); if (code.length !== 5) continue;
    const sido = PRE[code.slice(0, 2)]; if (!sido) continue;
    const name = r.C1_NM.replace(/\s+/g, '');
    const lst = sido === '세종특별자치시' ? ['세종시'] : E.dataRegionList(sido).map(x => x.name).concat(E.retiredDistricts(sido));
    const sgg = sido === '세종특별자치시' ? '세종시' : (RENAMED[sido + '|' + name] || name);
    if (lst.includes(sgg)) { exact[sido + '|' + sgg] = true; P[sido + '|' + sgg] = +r.DT; continue; }
    const parent = lst.find(x => sgg.indexOf(x) === 0);
    if (parent && !exact[sido + '|' + parent]) P[sido + '|' + parent] = (P[sido + '|' + parent] || 0) + +r.DT;
  }

  /* 3. waste incinerators / landfills with stack monitoring */
  const tms = await meta('106', 'DT_106N_03_0200079'), tnode = {};
  tms.filter(x => x.OBJ_ID !== 'ITEM').forEach(x => { tnode[x.ITM_ID] = x; });
  const waste = {}, wasteMiss = [];
  for (const x of Object.values(tnode)) {
    if (!x.UP_ITM_ID || !tnode[x.UP_ITM_ID] || !WASTE_RE.test(x.ITM_NM) || fix.skip.includes(x.ITM_NM)) continue;
    const sido = ALIAS[tnode[x.UP_ITM_ID].ITM_NM] || tnode[x.UP_ITM_ID].ITM_NM;
    let k = fix.place[x.ITM_NM] || null;
    if (!k && x.ITM_NM.indexOf('수도권매립지') > -1) k = '인천광역시|서구';
    if (!k && sido === '세종특별자치시') k = '세종특별자치시|세종시';
    if (!k) {
      const lst = E.dataRegionList(sido).map(r => r.name).sort((a, b) => b.length - a.length);
      const hit = lst.find(g => x.ITM_NM.indexOf(g) > -1) || lst.find(g => g.length > 2 && x.ITM_NM.indexOf(g.slice(0, -1)) > -1);
      if (hit) k = place(sido, hit);
    }
    if (!k) { wasteMiss.push(sido + ':' + x.ITM_NM); continue; }
    (waste[k] = waste[k] || []).push(x.ITM_NM);
  }
  if (wasteMiss.length) throw new Error('waste facilities without a district (add them to tools/data/air/waste-fix.json): ' + wasteMiss.join(' / '));

  /* 4. combine */
  const lack = keys.filter(k => !P[k] || !area[k]);
  if (lack.length) throw new Error('no population or area for ' + lack.join(', '));
  const sidoOf = k => k.split('|')[0];
  const sidoPm = {};   /* population-weighted 시·도 PM2.5 for districts without a station */
  keys.forEach(k => { if (!pmSum[k]) return; const s = sidoPm[sidoOf(k)] = sidoPm[sidoOf(k)] || { w: 0, v: 0 }; const pm = pmSum[k].reduce((a, b) => a + b, 0) / pmSum[k].length; s.w += P[k]; s.v += pm * P[k]; });
  const paf = pm => 1 - Math.pow(RR10, -Math.max(0, pm - CF) / 10);
  const totPop = keys.reduce((s, k) => s + P[k], 0), totArea = keys.reduce((s, k) => s + area[k], 0), totInd = keys.reduce((s, k) => s + (C.d[k] || 0), 0);
  const natDens = totInd / totArea, row = {};
  let pafNat = 0;
  for (const k of keys) {
    const own = pmSum[k] ? pmSum[k].reduce((a, b) => a + b, 0) / pmSum[k].length : null, sp = sidoPm[sidoOf(k)];
    const pm = own != null ? own : sp.v / sp.w;
    const dens = Math.max((C.d[k] || 0) / area[k] / natDens, (C.d[k] || 0) / (totInd / keys.length)), wf = (waste[k] || []).length;
    const dpm = Math.min(CAP_UG, UG_IND * Math.log2(1 + dens) + UG_WASTE * Math.min(WASTE_MAX, wf));
    row[k] = { pm: pm, pmLevel: own != null ? 'district' : 'sido', paf: paf(pm + dpm), ind: dens, wf: wf, dpm: dpm };
    pafNat += P[k] * row[k].paf;
  }
  pafNat /= totPop;
  const out = { meta: { built: new Date().toISOString().slice(0, 10), year: YEAR, pafNat: r3(pafNat), pmNat: r1(keys.reduce((s, k) => s + P[k] * row[k].pm, 0) / totPop),
    dpmNat: r1(keys.reduce((s, k) => s + P[k] * row[k].dpm, 0) / totPop), rr10: RR10, cf: CF, ugInd: UG_IND, ugWaste: UG_WASTE, capUg: CAP_UG, quality: { pm: 'official', nearSource: 'assumption' },
    source: '기후에너지환경부 대기환경 월보 도시대기 초미세먼지(PM2.5) 연평균 (KOSIS 106/DT_106N_03_0200176) · ' + YEAR +
      ' × WHO 2021 대기질 가이드라인 (10µg/m³당 사망 위험 1.08배, 기준 5µg/m³) + ' + C.meta.source + ' 산업·발전·폐기물 처리 PM10 ÷ 한국국토정보공사 행정구역 면적 · ' + areaYear +
      ' + 기후에너지환경부 굴뚝TMS 부착 폐기물 소각·매립 시설 (KOSIS 106/DT_106N_03_0200079)' },
    d: {}, sido: {} };
  const agg = {};
  for (const k of keys) {
    const o = row[k], rr = o.paf / pafNat;
    out.d[k] = { rr: r3(rr), pm: r1(o.pm), dpm: r1(o.dpm), pmLevel: o.pmLevel, ind: r1(o.ind), wf: o.wf };
    const a = agg[sidoOf(k)] = agg[sidoOf(k)] || { w: 0, rr: 0, pm: 0 }; a.w += P[k]; a.rr += P[k] * rr; a.pm += P[k] * o.pm;
  }
  for (const s in agg) out.sido[s] = { rr: r3(agg[s].rr / agg[s].w), pm: r1(agg[s].pm / agg[s].w) };
  assertAliasRows(out.d, E.KR_ALIAS, 'air-data');
  assertMergedRows(out.d, E.KR_MERGED, 'air-data', out.sido);
  const js = '/* ROR Labs — district air and near-source exposure. Generated by tools/build-air.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORAir=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
  fs.writeFileSync(path.join(__dirname, '../api/air-data.js'), js);
  const rr = Object.values(out.d).map(o => o.rr).sort((a, b) => a - b);
  console.log('PAF', (pafNat * 100).toFixed(2) + '%', 'PM2.5', out.meta.pmNat, '+near', out.meta.dpmNat, 'districts', rr.length, 'rr min/p10/p50/p90/max', rr[0], rr[Math.floor(rr.length * .1)], rr[rr.length >> 1], rr[Math.floor(rr.length * .9)], rr[rr.length - 1], 'waste sites', Object.values(waste).reduce((s, a) => s + a.length, 0), 'bytes', js.length);
}

if (require.main === module) {
  const i = process.argv.indexOf('--capss');
  if (i > -1) capss(process.argv[i + 1]);
  else main().catch(e => { console.error(e.stack || e.message); process.exit(1); });
}
module.exports = { place: place, RR10: RR10, CF: CF };
