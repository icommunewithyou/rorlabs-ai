/* Build the voice-phishing (전화금융사기) risk table.
   Usage: KOSIS_API_KEY=... node tools/build-fraud-risk.js
   Writes api/fraud-data.js (server only, served through /api/model): window.RORFraud / module.exports = {meta, age, agency, sido, north}.

   Sources:
   - 경찰청 CSVs in tools/data/police/ (공공데이터포털, CP949):
       보이스피싱 현황 (연도별 기관사칭형·대출사기형 발생건수·피해액), 피해자 연령별 현황, 시도청별 피해금액 현황.
   - KOSIS 101 / DT_1B040M5_1  주민등록연앙인구 (시도·5세 연령) — denominators.
   - KOSIS 135 / DT_13501N_A016 검찰청 범죄분석 재산피해 — the crime area's loss and the share f of it that voice
     phishing stands for. Only crimes whose victims are people are counted (절도·강도·공갈·장물·손괴·사기), net of what
     was recovered. 횡령·배임 are left out: their victims are almost always employers and companies.
   - KOSIS 132 / DT_132004_A074 경찰청 범죄통계 사기 피해자 유형 — the share of companies and the state, taken out of the
     fraud loss (tools/crime-base.js; by number of victims, as no statistic gives it by amount).

   Engine use (engine.js fraudEffect): M6 loss × (1 − f + f × ageRR × regionRR) → points = −100·log2(that).
   ageRR  = victims per 100k in the age band ÷ all ages (latest year; "20대 이하" over the 15–29 population).
   regionRR = damage per resident in the police agency area ÷ national (latest year). 경기 is split 남부/북부. */
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');
const { personalShare } = require('./crime-base.js');

function kosisKey() {   /* KOSIS_API_KEY env, or the kosis MCP entry in ~/.claude.json (same as build-calibration.js) */
  if (process.env.KOSIS_API_KEY) return process.env.KOSIS_API_KEY;
  const find = o => { if (!o || typeof o !== 'object') return null; if (o.KOSIS_API_KEY) return o.KOSIS_API_KEY; for (const k in o) { const r = find(o[k]); if (r) return r; } return null; };
  try { return find(JSON.parse(fs.readFileSync(path.join(require('os').homedir(), '.claude.json'), 'utf8'))); } catch (e) { return null; }
}
/* property crimes whose victims are people (검찰청 범죄분석 죄명 codes); 횡령 15135AA1D4 and 배임 15135AA1D5 are not */
const PERSONAL_CRIMES = { '15135AA1A1': '절도', '15135AA1A2': '강도', '15135AA1A7': '공갈', '15135AA1B6': '장물', '15135AA1B7': '손괴', '15135AA1C4': '사기' };
const KEY = kosisKey();
if (!KEY) { console.error('KOSIS_API_KEY missing'); process.exit(1); }
const DIR = path.join(__dirname, 'data', 'police');

function get(params) {
  const q = Object.assign({ method: 'getList', apiKey: KEY, format: 'json', jsonVD: 'Y', prdSe: 'Y' }, params);
  const url = 'https://kosis.kr/openapi/Param/statisticsParameterData.do?' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  return new Promise((res, rej) => {
    https.get(url, r => { let t = ''; r.setEncoding('utf8'); r.on('data', c => t += c); r.on('end', () => { try { const j = JSON.parse(t); if (!Array.isArray(j)) return rej(new Error('KOSIS: ' + t.slice(0, 200))); res(j); } catch (e) { rej(e); } }); }).on('error', rej);
  });
}
function csv(name) {
  const file = fs.readdirSync(DIR).find(f => f.includes(name));
  if (!file) throw new Error('missing CSV: ' + name);
  return new TextDecoder('euc-kr').decode(fs.readFileSync(path.join(DIR, file))).trim().split(/\r?\n/).map(l => l.split(','));
}

/* police agency → engine 시·도 name; 경기 splits by 시·군 */
const AGENCY_SIDO = { 서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시', 울산: '울산광역시', 세종: '세종특별자치시',
  경기남부: '경기도', 경기북부: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도', 전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도' };
const SIDO_CODE = { '서울특별시': '11', '부산광역시': '21', '대구광역시': '22', '인천광역시': '23', '광주광역시': '24', '대전광역시': '25', '울산광역시': '26', '세종특별자치시': '29', '경기도': '31',
  '강원특별자치도': '32', '충청북도': '33', '충청남도': '34', '전북특별자치도': '35', '전라남도': '36', '경상북도': '37', '경상남도': '38', '제주특별자치도': '39' };
const NORTH = { '31030': '의정부시', '31080': '동두천시', '31100': '고양시', '31120': '구리시', '31130': '남양주시', '31200': '파주시', '31260': '양주시', '31270': '포천시', '31550': '연천군', '31570': '가평군' };
const BANDS = [[0, '20대이하', ['100', '120', '130']], [30, '30대', ['150', '160']], [40, '40대', ['180', '190']], [50, '50대', ['210', '230']], [60, '60대', ['260', '280']], [70, '70대이상', ['310', '330', '340']]];
const r1 = v => Math.round(v * 1000) / 1000;

(async () => {
  const vp = csv('보이스피싱 현황'), age = csv('연령별'), reg = csv('시도청별');
  const year = age[age.length - 1][0];                                   /* latest year in the police files */
  const vpRow = y => vp.find(r => r[0] === y);
  const vpY = vpRow(year), cases = +vpY[1] + +vpY[4], lossEok = +vpY[2] + +vpY[5];

  /* population: 시도 totals + 5-year bands (national), 경기북부 시·군 */
  const codes = ['00'].concat(Object.values(SIDO_CODE), Object.keys(NORTH)).join('+');
  const pop = await get({ orgId: '101', tblId: 'DT_1B040M5_1', itmId: 'T10', objL1: codes, objL2: '0', objL3: '000+' + BANDS.map(b => b[2].join('+')).join('+'), startPrdDe: year, endPrdDe: year });
  const P = {}; pop.forEach(r => { (P[r.C1] = P[r.C1] || {})[r.C3] = +r.DT; });
  if (!P['00']) throw new Error('population for ' + year + ' not found');
  const natPop = P['00']['000'];

  /* age multipliers */
  const ar = age.find(r => r[0] === year), ageOut = [];
  const bandPop = BANDS.map(b => b[2].reduce((s, k) => s + P['00'][k], 0));
  const allRate = ar.slice(1).reduce((s, v) => s + +v, 0) / bandPop.reduce((s, v) => s + v, 0);
  BANDS.forEach((b, i) => { const rate = +ar[i + 1] / bandPop[i]; ageOut.push({ from: b[0], band: b[1], victims: +ar[i + 1], per100k: Math.round(rate * 1e6) / 10, rr: r1(rate / allRate) }); });

  /* region multipliers (damage per resident, latest year) */
  const col = reg[0].findIndex(h => h.indexOf(year) === 0);
  if (col < 0) throw new Error('region CSV has no column for ' + year);
  const northPop = Object.keys(NORTH).reduce((s, c) => s + P[c]['000'], 0);
  const natPerCap = lossEok * 1e8 / natPop, agency = {};
  reg.slice(1).forEach(r => {
    const name = r[0], sido = AGENCY_SIDO[name]; if (!sido) throw new Error('unknown agency ' + name);
    const p = name === '경기북부' ? northPop : name === '경기남부' ? P['31']['000'] - northPop : P[SIDO_CODE[sido]]['000'];
    const perCap = +r[col] * 1e8 / p;
    agency[name] = { sido: sido, lossEok: +r[col], perCap: Math.round(perCap), rr: r1(perCap / natPerCap) };
  });

  /* f: voice-phishing share of the crime loss people bear, same year as the newest prosecution figure.
     Loss = damage occurred (15135AB8A0) − recovered (15135AB8A2), all property kinds, for PERSONAL_CRIMES (십만원). */
  const crime = await get({ orgId: '135', tblId: 'DT_13501N_A016', itmId: '16135AAC5', objL1: '15135AB8A0+15135AB8A2', objL2: Object.keys(PERSONAL_CRIMES).join('+'), objL3: '15135AB900', newEstPrdCnt: '1' });
  const fYear = crime[0].PRD_DE, byCrime = {};
  for (const c in PERSONAL_CRIMES) {
    const v = o => { const r = crime.find(x => x.C1 === o && x.C2 === c); if (!r) throw new Error('범죄분석 ' + PERSONAL_CRIMES[c] + ' ' + o); return +r.DT * 1e5; };
    byCrime[PERSONAL_CRIMES[c]] = { lossEok: Math.round(v('15135AB8A0') / 1e8), recoveredEok: Math.round(v('15135AB8A2') / 1e8) };
  }
  /* fraud victims by type, same year: companies (B06) and the state (B07) are not people; B02 = no victim */
  const VICTIM = { all: 'B01', none: 'B02', company: 'B06', state: 'B07' };
  const vic = await get({ orgId: '132', tblId: 'DT_132004_A074', itmId: 'T001', objL1: 'A0507', objL2: Object.values(VICTIM).join('+'), startPrdDe: fYear, endPrdDe: fYear });
  const victims = { year: +fYear };
  for (const k in VICTIM) { const r = vic.find(x => x.C2 === VICTIM[k]); if (!r) throw new Error('사기 피해자 유형 ' + k + ' ' + fYear); victims[k] = +r.DT; }
  byCrime.사기 = Object.assign({}, byCrime.사기, { victims: victims });
  const net = x => (x.lossEok - x.recoveredEok) * (x.victims ? personalShare(x.victims) : 1);
  const crimeWon = Object.values(byCrime).reduce((s, x) => s + net(x) * 1e8, 0), vpF = vpRow(fYear);
  if (!vpF) throw new Error('no voice-phishing row for ' + fYear);
  const vpWon = (+vpF[2] + +vpF[5]) * 1e8, f = r1(vpWon / crimeWon);
  const fAll = r1(vpWon / Object.values(byCrime).reduce((s, x) => s + (x.lossEok - x.recoveredEok) * 1e8, 0));   /* companies and the state in: the U.S. keeps it */

  const out = {
    meta: { built: new Date().toISOString().slice(0, 10), year: +year, fYear: +fYear, f: f, us: { f: fAll },
      nat: { cases: cases, lossEok: lossEok, perCase: Math.round(lossEok * 1e8 / cases), per100k: Math.round(cases / natPop * 1e6) / 10, perCap: Math.round(natPerCap),
        impersonation: { cases: +vpY[1], lossEok: +vpY[2] }, loan: { cases: +vpY[4], lossEok: +vpY[5] } },
      crimeLossEok: Math.round(crimeWon / 1e8), crimeByType: byCrime,
      crimeMethod: '절도·강도·공갈·장물·손괴·사기의 발생 피해액 − 회수액 (횡령·배임 제외: 피해자가 대부분 회사). 사기는 피해자 수로 본 법인·국가 몫을 뺌',
      sources: ['경찰청 보이스피싱 현황·피해자 연령별 현황·시도청별 피해금액 현황 (공공데이터포털)', '행정안전부 주민등록연앙인구 (KOSIS 101/DT_1B040M5_1)', '검찰청 범죄분석 재산피해 − 회수 (KOSIS 135/DT_13501N_A016)', '경찰청 범죄통계 사기 피해자 유형 (KOSIS 132/DT_132004_A074)'] },
    age: ageOut, agency: agency, north: Object.values(NORTH)
  };
  const body = JSON.stringify(out);
  const js = '/* ROR Labs — voice-phishing risk table. Generated by tools/build-fraud-risk.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORFraud=data;}})(typeof self!=="undefined"?self:this,' + body + ');\n';
  for (const p of ['../api/fraud-data.js']) fs.writeFileSync(path.join(__dirname, p), js);
  console.log('year', year, 'cases', cases, 'loss', lossEok + '억', 'perCap', out.meta.nat.perCap, 'f', f, '(' + fYear + ')');
  console.log('age', ageOut.map(a => a.band + ' ×' + a.rr).join(' · '));
  console.log('agency', Object.keys(agency).map(k => k + ' ×' + agency[k].rr).join(' · '));
})().catch(e => { console.error(e.message); process.exit(1); });
