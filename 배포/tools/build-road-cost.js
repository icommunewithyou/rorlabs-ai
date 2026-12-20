/* Build the road-accident cost table (도로교통공단 사고비용 추계).
   Usage: KOSIS_API_KEY=... node tools/build-road-cost.js
   Reads tools/data/koroad/road-cost-2024.json (figures transcribed from the report, with page numbers) and
   KOSIS mid-year population; writes api/road-data.js (server only, served through /api/model) (window.RORRoad / module.exports).

   Engine use (engine.js roadEffect): the transport area's loss is scaled by (1 − s + s × ageRR), where
   s = casualty cost ÷ the transport loss people bear (casualties + vehicle and property damage + cars lost to floods,
   tools/data/calib/manual.json carFlood; agency cost — police, insurance administration, 119 — is nobody's own loss
   and is left out). Vehicle damage does not follow the victim's age, so it sits in the 1 − s part and ageRR = casualty cost per person in the age band ÷ national. The province figure is
   shown as information only — the district statistics already carry the regional difference. */
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');

function kosisKey() {   /* KOSIS_API_KEY env, or the kosis MCP entry in ~/.claude.json (same as build-calibration.js) */
  if (process.env.KOSIS_API_KEY) return process.env.KOSIS_API_KEY;
  const find = o => { if (!o || typeof o !== 'object') return null; if (o.KOSIS_API_KEY) return o.KOSIS_API_KEY; for (const k in o) { const r = find(o[k]); if (r) return r; } return null; };
  try { return find(JSON.parse(fs.readFileSync(path.join(require('os').homedir(), '.claude.json'), 'utf8'))); } catch (e) { return null; }
}
const KEY = kosisKey();
if (!KEY) { console.error('KOSIS_API_KEY missing'); process.exit(1); }
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'koroad', 'road-cost-2024.json'), 'utf8'));
const FLOOD = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'calib', 'manual.json'), 'utf8')).carFlood;
const floodWon = Object.values(FLOOD.wonByYear).reduce((s, v) => s + v, 0) / Object.keys(FLOOD.wonByYear).length;
const personalWon = (R.total.casualtyK + R.total.propertyK) * 1000 + floodWon;   /* what people bear: no agency cost */

function get(params) {
  const q = Object.assign({ method: 'getList', apiKey: KEY, format: 'json', jsonVD: 'Y', prdSe: 'Y' }, params);
  const url = 'https://kosis.kr/openapi/Param/statisticsParameterData.do?' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  return new Promise((res, rej) => {
    https.get(url, r => { let t = ''; r.setEncoding('utf8'); r.on('data', c => t += c); r.on('end', () => { try { const j = JSON.parse(t); if (!Array.isArray(j)) return rej(new Error('KOSIS: ' + t.slice(0, 200))); res(j); } catch (e) { rej(e); } }); }).on('error', rej);
  });
}
const SIDO = { 서울: ['11', '서울특별시'], 부산: ['21', '부산광역시'], 대구: ['22', '대구광역시'], 인천: ['23', '인천광역시'], 광주: ['24', '광주광역시'], 대전: ['25', '대전광역시'], 울산: ['26', '울산광역시'], 세종: ['29', '세종특별자치시'],
  경기: ['31', '경기도'], 강원: ['32', '강원특별자치도'], 충북: ['33', '충청북도'], 충남: ['34', '충청남도'], 전북: ['35', '전북특별자치도'], 전남: ['36', '전라남도'], 경북: ['37', '경상북도'], 경남: ['38', '경상남도'], 제주: ['39', '제주특별자치도'] };
const r3 = v => Math.round(v * 1000) / 1000;

(async () => {
  const Y = String(R.year);
  /* national population by single year of age (for the report's uneven age bands) */
  const ages = await get({ orgId: '101', tblId: 'DT_1B040M1_1', itmId: 'T10', objL1: '00', objL2: '0', objL3: 'ALL', startPrdDe: Y, endPrdDe: Y });
  const byAge = {}; let natPop = 0;
  ages.forEach(r => { const nm = String(r.C3_NM || ''); const m = nm.match(/^(\d+)/); if (/계|합계/.test(nm) && !m) { natPop = +r.DT; return; } if (!m || /이상/.test(nm) && +m[1] === 80 || /이상/.test(nm) && +m[1] === 85) return; byAge[+m[1]] = (byAge[+m[1]] || 0) + +r.DT; });
  if (!natPop) natPop = Object.values(byAge).reduce((s, v) => s + v, 0);
  const popIn = (a, b) => Object.keys(byAge).reduce((s, k) => (+k >= a && +k <= b ? s + byAge[k] : s), 0);

  const natPer = R.regionCasualtyTotalK * 1000 / natPop;               /* casualty cost per resident, 원 */
  const age = R.age.bands.map(b => { const p = popIn(b[0], b[1]), per = b[2] * 1000 / p; return { from: b[0], to: b[1] > 150 ? null : b[1], perCap: Math.round(per), rr: r3(per / natPer) }; });

  /* province population (total) */
  const sp = await get({ orgId: '101', tblId: 'DT_1B040M5_1', itmId: 'T10', objL1: Object.values(SIDO).map(v => v[0]).join('+'), objL2: '0', objL3: '000', startPrdDe: Y, endPrdDe: Y });
  const P = {}; sp.forEach(r => { P[r.C1] = +r.DT; });
  const region = {};
  for (const k in SIDO) { const [code, name] = SIDO[k]; const per = R.region[k] * 1000 / P[code]; region[name] = { perCap: Math.round(per), rr: r3(per / natPer) }; }

  const out = { meta: { built: new Date().toISOString().slice(0, 10), year: R.year, source: R.source,
      totalWon: R.total.costK * 1000, casualtyWon: R.total.casualtyK * 1000, propertyWon: R.total.propertyK * 1000, agencyWon: R.total.agencyK * 1000,
      floodWon: Math.round(floodWon), floodYears: Object.keys(FLOOD.wonByYear), personalWon: Math.round(personalWon), s: r3(R.total.casualtyK * 1000 / personalWon),
      natPerCap: Math.round(natPer), totalPerCap: Math.round(R.total.costK * 1000 / natPop),
      perCasualty: { death: Math.round(R.perCasualtyK.death * 1000), serious: Math.round(R.perCasualtyK.serious * 1000), slight: Math.round(R.perCasualtyK.slight * 1000), reported: Math.round(R.perCasualtyK.reported * 1000) },
      trend: Object.fromEntries(Object.entries(R.trendTotalK).map(([y, v]) => [y, v * 1000])),
      pages: { total: R.total.page, perCasualty: R.perCasualtyK.page, region: R.region.page, age: R.age.page },
      popSource: '행정안전부 주민등록연앙인구 (KOSIS 101/DT_1B040M1_1·DT_1B040M5_1)' },
    age: age, region: region };
  const js = '/* ROR Labs — road-accident cost table. Generated by tools/build-road-cost.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORRoad=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
  for (const p of ['../api/road-data.js']) fs.writeFileSync(path.join(__dirname, p), js);
  console.log('pop', natPop, 'casualty per resident', Math.round(natPer), 'total per resident', out.meta.totalPerCap, 's', out.meta.s);
  console.log('age', age.map(a => a.from + '-' + (a.to || '') + ' ×' + a.rr).join(' · '));
  console.log('region', Object.keys(region).map(k => k.slice(0, 2) + ' ×' + region[k].rr).join(' · '));
})().catch(e => { console.error(e.message); process.exit(1); });
