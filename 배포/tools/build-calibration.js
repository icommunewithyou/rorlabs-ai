/* Build the engine calibration: how much each of the 9 risks costs the average adult a year, and the data-driven
   multipliers that move people away from that average.
   Usage: node tools/build-calibration.js   (KOSIS_API_KEY env or the kosis MCP entry in ~/.claude.json;
                                             data.go.kr key: DATA_GO_KR_KEY env or HIRA_API_KEY in tools/.env)
   Writes api/calib-data.js (server only; the site gets it through /api/model): window.RORCalib / module.exports.

   Score model (engine 2.x): every area starts at 500 = the national average adult. Expected yearly loss for area k is
     loss_k = A × f_k × 2^((500 − m_k)/100),  f_k = (national loss_k per adult) ÷ Yref,  A = the user's yearly income.
   So the same risk shows a bigger won amount for a bigger income, and weights W_k = f_k / Σf are the areas' real shares.

   Only losses that people bear count: damage to a business, farm, fishery, public facility or the state is left
   out, and so are costs nobody personally loses (police, insurance administration, congestion).

   Loss per area (national, per adult 15+):
     M1 건강   가계동향조사 보건 지출 (가구당 월평균 ÷ 가구원수 × 12 × 인구) − 초미세먼지 몫 (M7로 옮김)
     M2 사고   산재 요양+휴업급여 (근로복지공단) ÷ 업무중 손상 비율 (퇴원손상심층조사, 이동중·미상 제외)
     M3 교통   도로교통공단 사상자 비용 + 물적피해(차량 파손 등) + 자동차보험 침수 손해 (road-data.js; 사회기관비용은 넣지 않는다)
     M4 돈     실업자 수 (경제활동인구조사) × 평균 임금 소득 × 12
     M5 집     HUG 전세보증 사고금액 (연평균) + 주거시설 화재 재산피해 (소방청)
     M6 범죄   개인이 피해자인 재산범죄 피해액 − 회수액 (검찰청, fraud-data.js; 횡령·배임 제외, 사기는 법인·국가 몫 제외: tools/crime-base.js)
     M7 재해   자연재난 사유시설 피해(주택·농어가 시설) + 인명피해 × 교통사고 1인당 사상자 비용 (행정안전부 5년 평균, 도로교통공단)
               + 산불 주택·인명 피해 (중대본 발표, tools/data/calib/manual.json wildfire) + 자동차 화재 재산피해 (소방청, 3년 평균).
               공공시설과 공장·창고·가게 화재는 개인 몫이 아니라 뺀다
               + 공기: 보건 지출 × 초미세먼지 기여 몫 PAF (api/air-data.js, tools/build-air.js: 측정소 PM2.5 + 공장·발전소·소각장 근처 가정치,
               WHO 2021 대기질 가이드라인 10µg/m³당 1.08배, 기준 5µg/m³). 같은 금액을 M1에서 뺀다
     M8 마음   정신 및 행동장애 진료비 (건보공단)
     M9 법     민사 1심 사건 × 전형적 다툼 금액 × 잃는 몫 (사법연감 + 가정, tools/data/calib/manual.json)
               + 교통 과태료·범칙금 (경찰청, tools/data/law/changes.json base.fines; tools/law-base.js) */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

function kosisKey() {
  if (process.env.KOSIS_API_KEY) return process.env.KOSIS_API_KEY;
  const find = o => { if (!o || typeof o !== 'object') return null; if (o.KOSIS_API_KEY) return o.KOSIS_API_KEY; for (const k in o) { const r = find(o[k]); if (r) return r; } return null; };
  try { return find(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8'))); } catch (e) { return null; }
}
function goKey() {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY;
  const m = fs.readFileSync(path.join(__dirname, '.env'), 'utf8').match(/^(?:DATA_GO_KR_KEY|HIRA_API_KEY)=(.*)$/m);
  return m ? m[1].trim() : null;
}
const KOSIS = kosisKey(), GO = goKey();
if (!KOSIS || !GO) { console.error('missing KOSIS_API_KEY or data.go.kr key'); process.exit(1); }

async function kosis(p) {
  const q = Object.assign({ method: 'getList', apiKey: KOSIS, format: 'json', jsonVD: 'Y', prdSe: 'Y', itmId: 'ALL', objL1: 'ALL' }, p);
  const t = await (await fetch('https://kosis.kr/openapi/Param/statisticsParameterData.do?' + new URLSearchParams(q))).text();
  const j = JSON.parse(t); if (!Array.isArray(j)) throw new Error('KOSIS ' + p.tblId + ': ' + t.slice(0, 200));
  return j;
}
const num = v => +String(v).replace(/,/g, '');
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const r3 = v => Math.round(v * 1000) / 1000;

const SIDO_CODE = { '서울특별시': '11', '부산광역시': '21', '대구광역시': '22', '인천광역시': '23', '광주광역시': '24', '대전광역시': '25', '울산광역시': '26', '세종특별자치시': '29',
  '경기도': '31', '강원특별자치도': '32', '충청북도': '33', '충청남도': '34', '전북특별자치도': '35', '전라남도': '36', '경상북도': '37', '경상남도': '38', '제주특별자치도': '39' };
/* 시·도 → 지방법원 관할 (사법연감 표 4). 경기는 북부(의정부)·남부(수원)로 나눈다. */
const COURT = { '서울특별시': ['서울중앙', '서울동부', '서울남부', '서울북부', '서울서부'], '부산광역시': ['부산'], '대구광역시': ['대구'], '인천광역시': ['인천'], '광주광역시': ['광주'],
  '대전광역시': ['대전'], '울산광역시': ['울산'], '세종특별자치시': ['대전'], '강원특별자치도': ['춘천'], '충청북도': ['청주'], '충청남도': ['대전'], '전북특별자치도': ['전주'],
  '전라남도': ['광주'], '경상북도': ['대구'], '경상남도': ['창원'], '제주특별자치도': ['제주'] };

(async () => {
  const manual = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'calib', 'manual.json'), 'utf8'));
  const court = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'court', 'judicial-2025.json'), 'utf8'));
  const road = require('../api/road-data.js'), fraud = require('../api/fraud-data.js'), health = require('../api/health-data.js');
  const north = fraud.north;

  /* population */
  const popRows = await kosis({ orgId: '101', tblId: 'DT_1B040M5_1', itmId: 'T10', objL1: '00+' + Object.values(SIDO_CODE).join('+'), objL2: '0', objL3: '000', newEstPrdCnt: '1' });
  const popYear = popRows[0].PRD_DE, P = {}; popRows.forEach(r => { P[r.C1] = num(r.DT); });
  const pop = P['00'];
  const lab = await kosis({ orgId: '101', tblId: 'DT_1DA7001S', newEstPrdCnt: '1' });
  const labYear = lab[0].PRD_DE, labV = n => num(lab.find(r => r.C1_NM === '계' && r.ITM_NM === n).DT) * 1000;
  const adults = labV('15세이상인구'), unemployed = labV('실업자');
  const Yref = manual.income.monthly * 12;

  const L = {};
  /* M1 health: household health spending */
  const hh = await kosis({ orgId: '101', tblId: 'DT_1L9U001', newEstPrdCnt: '1' });
  const hhYear = hh[0].PRD_DE, hv = n => num(hh.find(r => r.C1_NM === n && r.ITM_NM === '전체가구').DT);
  const healthPerPerson = hv('06.보건') / hv('가구원수') * 12;
  L.M1 = { won: healthPerPerson * pop, quality: 'survey', parts: [{ k: 'hhHealth', won: healthPerPerson * pop, perHousehold: Math.round(hv('06.보건')), size: hv('가구원수') }],
    source: '국가데이터처 가계동향조사 가구당 월평균 보건 지출 (KOSIS 101/DT_1L9U001) · ' + hhYear };

  /* M2 accidents: work injuries (요양+휴업급여) scaled up by the at-work share of injuries */
  const act = await kosis({ orgId: '177', tblId: 'DT_11760NP15', objL2: 'ALL', newEstPrdCnt: '1' });
  const ac = n => num(act.find(r => r.C1_NM === '전체' && r.C2_NM === n && r.ITM_NM === '퇴원환자수').DT);
  const sWork = ac('업무중') / (ac('전체') - ac('미상') - ac('이동중'));
  const payT = await (await fetch('https://apis.data.go.kr/B490001/gySjbPstateInfoService/getSjBoheomGeupyeoSalpayPstateItem?serviceKey=' + encodeURIComponent(GO) +
    '&pageNo=1&numOfRows=1000&eopjongFg=' + encodeURIComponent('총계'))).text();
  const pay = n => { const m = payT.match(new RegExp('<geupyeoFg>' + n + '</geupyeoFg><geupyeoSebuFg>금액</geupyeoSebuFg><prc>(\\d+)')); if (!m) throw new Error('산재 ' + n); return +m[1]; };
  const workInj = pay('요양급여') + pay('휴업급여');
  L.M2 = { won: workInj / sWork, quality: 'proxy', parts: [{ k: 'workInjury', won: workInj, sWork: r3(sWork) }],
    source: '근로복지공단 산재보험급여 요양·휴업급여 (공공데이터포털) ÷ 질병관리청 퇴원손상심층조사 업무중 비율 (KOSIS 177/DT_11760NP15) · ' + act[0].PRD_DE };

  /* M3 transport: road casualties + vehicle and property damage + cars lost to floods (agency cost left out) */
  L.M3 = { won: road.meta.personalWon, quality: 'official',
    parts: [{ k: 'casualty', won: road.meta.casualtyWon }, { k: 'property', won: road.meta.propertyWon }, { k: 'flood', won: road.meta.floodWon, years: road.meta.floodYears }],
    source: road.meta.source + ' 사상자·물적피해 · ' + road.meta.year + ' + ' + manual.carFlood.source };

  /* M4 money: income lost to unemployment */
  L.M4 = { won: unemployed * manual.income.monthly * 12, quality: 'proxy', parts: [{ k: 'unemployed', n: unemployed }],
    source: '국가데이터처 경제활동인구조사 실업자 (KOSIS 101/DT_1DA7001S) · ' + labYear + ' × ' + manual.income.source };

  /* fire damage, 3 years: residential → M5, cars → M7; businesses, farms, forests and public buildings are not counted */
  const fire = await kosis({ orgId: '156', tblId: 'DT_15601N_009', objL2: 'ALL', newEstPrdCnt: '3' });
  const fv = (y, n) => num(fire.find(r => r.PRD_DE === y && r.C1_NM === n && r.C2_NM === '계').DT) * 1000;
  const fireYears = [...new Set(fire.map(r => r.PRD_DE))].sort();
  const fireHome = mean(fireYears.map(y => fv(y, '주거'))), fireCar = mean(fireYears.map(y => fv(y, '자동차')));

  /* M5 home: HUG deposit-guarantee accidents + residential fire */
  const U = manual.hug.unrecovered, uy = Object.keys(U).sort(), hugYears = [+uy[0] + 1 + '~' + uy[uy.length - 1]];
  const hug = (U[uy[uy.length - 1]] - U[uy[0]]) / (uy[uy.length - 1] - uy[0]);   /* yearly growth of deposits never recovered */
  L.M5 = { won: hug + fireHome, quality: 'news', parts: [{ k: 'hug', won: hug, years: hugYears }, { k: 'fireHome', won: fireHome, years: fireYears }],
    source: manual.hug.source + ' + 소방청 화재 장소별 재산피해 주거 (KOSIS 156/DT_15601N_009) · ' + fireYears.join('~') };

  /* M6 crime: property crimes whose victims are people, net of what was recovered (fraud-data.js, crime-base.js) */
  L.M6 = Object.assign({ quality: 'official', parts: [] }, require('./crime-base.js').grossLoss(fraud.meta));   /* companies' share of fraud: taken out last, below */

  /* M7 disaster: natural-disaster damage to private property (homes, farm and fishery households) and people (5y)
     + wildfire homes and people (manual.json, over the fire years) + car fires (3y); region multiplier from the same.
     People hurt or killed are valued at 도로교통공단's cost per road casualty (death·serious injury), the same scale M3 uses. */
  const dis = await kosis({ orgId: '110', tblId: 'DT_156003_013', objL2: 'ALL', newEstPrdCnt: '5' });
  const disYears = [...new Set(dis.map(r => r.PRD_DE))].sort();
  const dn = (y, c, place) => { const r = dis.find(x => x.PRD_DE === y && x.C1 === c && x.C2_NM === place && x.ITM_NM === '자연재난 시도별 피해'); return r ? num(r.DT) : 0; };
  const PC = road.meta.perCasualty;   /* 원 per death / serious injury */
  const people = (y, place) => (dn(y, 'A0401', place) + dn(y, 'A0402', place)) * PC.death + dn(y, 'A0403', place) * PC.serious;
  const personDis = (y, place) => (dn(y, 'A01', place) - dn(y, 'A0901', place)) * 1000 + people(y, place);   /* 총피해 − 공공시설 = 사유시설 */
  const WF = manual.wildfire, wfYears = WF.years.length;
  const wfWon = place => WF.events.filter(e => place === '총계' || e.sido === place).reduce((s, e) => s + e.homes * WF.perHome + e.dead * PC.death + e.injured * PC.serious, 0) / wfYears;
  const privDis = place => mean(disYears.map(y => personDis(y, place))) + wfWon(place);
  const disNat = privDis('총계'), disProp = mean(disYears.map(y => (dn(y, 'A01', '총계') - dn(y, 'A0901', '총계')) * 1000)), wildfire = wfWon('총계');
  L.M7 = { won: disNat + fireCar, quality: 'official',
    parts: [{ k: 'disasterPrivate', won: disProp, years: disYears }, { k: 'disasterPeople', won: disNat - disProp - wildfire, years: disYears }, { k: 'wildfire', won: wildfire, years: WF.years }, { k: 'fireCar', won: fireCar, years: fireYears }],
    source: '행정안전부 자연재난 시도별 피해 사유시설·인명 (KOSIS 110/DT_156003_013) · ' + disYears[0] + '~' + disYears[disYears.length - 1] + ' × 도로교통공단 1인당 사상자 비용 + ' + WF.source + ' + 소방청 화재 재산피해 자동차 (KOSIS 156/DT_15601N_009) · ' + fireYears.join('~') };
  /* air: the share of health spending owed to fine dust (air-data.js PAF, population-weighted) moves from M1 to M7 */
  const AIR = require('../api/air-data.js'), airWon = L.M1.won * AIR.meta.pafNat;
  L.M1.won -= airWon; L.M1.parts.push({ k: 'airOut', won: -airWon, paf: AIR.meta.pafNat });
  L.M1.source += ' − 초미세먼지 몫 (M7로 옮김)';
  L.M7.won += airWon; L.M7.quality = 'proxy';   /* most of M7 is now the fine-dust estimate: an indirect figure */
  L.M7.parts.push({ k: 'air', won: airWon, paf: AIR.meta.pafNat, year: AIR.meta.year });
  L.M7.source += ' + ' + AIR.meta.source;
  const disaster = { s: r3(disNat / L.M7.won), air: { s: r3(airWon / L.M7.won), paf: AIR.meta.pafNat, pm: AIR.meta.pmNat }, sido: {} };
  /* a single big event (the 2025 wildfire) would otherwise push one province past 8×: kept within 0.25×–4×, as the U.S. hazard step is */
  const DIS_CLIP = [0.25, 4];
  for (const s in SIDO_CODE) { const per = privDis(s) / P[SIDO_CODE[s]], nat = disNat / pop; disaster.sido[s] = r3(Math.max(DIS_CLIP[0], Math.min(DIS_CLIP[1], per / nat))); }

  /* M8 mind: mental and behavioural disorder care */
  const ment = await kosis({ orgId: '350', tblId: 'TX_35001_A060', objL2: 'ALL', newEstPrdCnt: '1' });
  const mentRow = ment.find(r => /정신 및 행동장애/.test(r.C1_NM) && r.C2_NM === '계' && r.ITM_NM === '진료비');
  L.M8 = { won: num(mentRow.DT) * 1000, quality: 'narrow', parts: [],
    source: '국민건강보험공단 22대 분류별 진료현황 정신 및 행동장애 진료비 (KOSIS 350/TX_35001_A060) · ' + mentRow.PRD_DE };

  /* M9 legal: civil suits × typical amount × share lost */
  const civ = court.civil.firstInstance, civYear = Object.keys(civ).sort().pop();
  L.M9 = { won: civ[civYear] * manual.litigation.typicalClaim * manual.litigation.lossShare, quality: 'assumption', parts: [{ k: 'civil', n: civ[civYear] }],
    source: court.source + ' 민사 1심 접수 · ' + civYear + ' × ' + manual.litigation.assumption };

  const REL = { official: 0.15, survey: 0.2, news: 0.3, proxy: 0.35, narrow: 0.5, assumption: 0.8 };
  let F = 0; const W = {};
  for (const k in L) { L[k].perAdult = Math.round(L[k].won / adults); L[k].f = L[k].perAdult / Yref; L[k].rel = REL[L[k].quality]; F += L[k].f; }
  for (const k in L) W[k] = r3(L[k].f / F);
  /* rounding to 3 decimals can leave the weights a thousandth off 1; the largest area takes the difference */
  { const top = Object.keys(W).sort((a, b) => W[b] - W[a])[0]; W[top] = r3(W[top] + 1 - Object.values(W).reduce((s, v) => s + v, 0)); }


  /* M8 age × sex: suicide rate ÷ adult rate */
  const sui = await kosis({ orgId: '101', tblId: 'DT_1B34E01', objL2: 'ALL', objL3: 'ALL', newEstPrdCnt: '1' });
  const suiYear = sui[0].PRD_DE, suiRows = sui.filter(r => /고의적 자해/.test(r.C1_NM));
  const sv = (sex, age, itm) => { const r = suiRows.find(x => x.C2_NM === sex && x.C3_NM === age && x.ITM_NM === itm); return r ? num(r.DT) || 0 : 0; };
  const adultN = sv('계', '15 - 64세', '사망자수') + sv('계', '65세 이상', '사망자수');
  const adultPop = sv('계', '15 - 64세', '사망자수') / sv('계', '15 - 64세', '사망률') * 1e5 + sv('계', '65세 이상', '사망자수') / sv('계', '65세 이상', '사망률') * 1e5;
  const adultRate = adultN / adultPop * 1e5;
  const AGES = ['15 - 19세', '20 - 24세', '25 - 29세', '30 - 34세', '35 - 39세', '40 - 44세', '45 - 49세', '50 - 54세', '55 - 59세', '60 - 64세', '65 - 69세', '70 - 74세', '75 - 79세', '80 - 84세', '85 - 89세', '90세이상'];
  /* M1 age: medical cost per person by age band ÷ the adult (15+) average. Adult age weights come from the suicide
     table's own population (deaths ÷ rate), so no extra download is needed. */
  const popOf = a => { const n = sv('계', a, '사망자수'), r = sv('계', a, '사망률'); return r > 0 ? n / r * 1e5 : 0; };
  const band10 = from => from === 10 ? ['15 - 19세'] : from === 80 ? ['80 - 84세', '85 - 89세', '90세이상'] : [from + ' - ' + (from + 4) + '세', (from + 5) + ' - ' + (from + 9) + '세'];
  const medRows = Object.keys(health.meta.rateByAge).map(b => { const from = +b.match(/(\d+)/)[1]; return { from: from, rate: health.meta.rateByAge[b], pop: from === 0 ? 0 : band10(from).reduce((s, a) => s + popOf(a), 0) }; });
  const adultMed = medRows.reduce((s, r) => s + r.rate * r.pop, 0) / medRows.reduce((s, r) => s + r.pop, 0);
  const medAge = medRows.map(r => [r.from, r3(r.rate / adultMed)]);
  const suicide = { year: +suiYear, adultRate: Math.round(adultRate * 10) / 10, s: 0.5, m: [], f: [] };
  AGES.forEach(a => { const from = +a.match(/\d+/)[0]; suicide.m.push([from, r3(sv('남자', a, '사망률') / adultRate)]); suicide.f.push([from, r3(sv('여자', a, '사망률') / adultRate)]); });

  /* M5 tenure: who carries deposit-guarantee losses (인구총조사 2020 점유형태) */
  const ten = await kosis({ orgId: '101', tblId: 'DT_1PE2002', prdSe: 'F', objL2: 'ALL', newEstPrdCnt: '1' });
  const tv = n => num(ten.find(r => r.C1_NM === '전국' && r.C2_NM === '계' && r.ITM_NM === n).DT);
  const all = tv('일반가구'), share = { own: tv('자기집') / all, jeonse: tv('전세(월세없음)') / all, banjeonse: tv('보증금 있는 월세') / all, wolse: (tv('보증금 없는 월세') + tv('사글세')) / all };
  const w = manual.tenureWeights, D = share.own * w.own + share.jeonse * w.jeonse + share.banjeonse * w.banjeonse + share.wolse * w.wolse;
  const tenure = { year: +ten[0].PRD_DE, s: r3(hug / L.M5.won), share: { own: r3(share.own), jeonse: r3(share.jeonse), banjeonse: r3(share.banjeonse), wolse: r3(share.wolse) },
    rr: [w.own / D, w.jeonse / D, w.banjeonse / D, w.wolse / D].map(r3) };     /* engine HOUSING order: 자가·전세·반전세·월세 */
  /* deposit protection (전세·반전세): loss given default by protection, normalised so the tenant mix averages 1 */
  const DP = manual.depositProtection, lgdAvg = DP.lgd.reduce((t, v, i) => t + v * DP.mix[i], 0);
  tenure.protect = { k: DP.lgd.map(v => r3(v / lgdAvg)), lgd: DP.lgd, mix: DP.mix, note: DP.assumption };

  /* M9 region: first-instance main cases per person by court district */
  const cr = court.regional.courts, natRate = court.regional.total[1] / court.regional.total[0];
  const rate = names => names.reduce((s, n) => s + cr[n][1], 0) / names.reduce((s, n) => s + cr[n][0], 0) / natRate;
  const courtRR = { s: 0.5, sido: {}, north: north, gyeonggi: { north: r3(rate(['의정부'])), south: r3(rate(['수원'])) } };
  for (const s in COURT) courtRR.sido[s] = r3(rate(COURT[s]));

  /* investments: expected yearly loss rate per won (downside only) */
  const kospi = (await kosis({ orgId: '343', tblId: 'DT_343_2010_S0029', newEstPrdCnt: '30' })).filter(r => r.C1_NM === 'KOSPI').map(r => [+r.PRD_DE, num(r.DT)]).sort((a, b) => a[0] - b[0]);
  const kr = kospi.slice(1).map((v, i) => v[1] / kospi[i][1] - 1);
  const btc = await (await fetch('https://api.upbit.com/v1/candles/months?market=KRW-BTC&count=200')).json();
  const dec = btc.filter(c => c.candle_date_time_kst.slice(5, 7) === '12').map(c => [+c.candle_date_time_kst.slice(0, 4), c.trade_price]).sort((a, b) => a[0] - b[0]);
  const br = dec.slice(1).map((v, i) => v[1] / dec[i][1] - 1);
  const lev = manual.derivatives.leverage;
  const invest = {
    dep: { rate: 0, note: '예금자보호' },
    stock: { rate: r3(mean(kr.map(r => Math.max(0, -r)))), years: kospi[0][0] + 1 + '~' + kospi[kospi.length - 1][0], downYears: kr.filter(r => r < 0).length, n: kr.length, worst: r3(Math.min(...kr)) },
    deriv: { rate: r3(mean(kr.map(r => Math.min(1, Math.max(0, -lev * r))))), leverage: lev, fss: manual.derivatives.fssLossEok },
    coin: { rate: r3(mean(br.map(r => Math.max(0, -r)))), years: dec[0][0] + 1 + '~' + dec[dec.length - 1][0], downYears: br.filter(r => r < 0).length, n: br.length, worst: r3(Math.min(...br)) },
    sources: ['한국거래소 코스피 주요주가지수 연말값 (KOSIS 343/DT_343_2010_S0029)', '업비트 KRW-BTC 월봉 12월 종가 (api.upbit.com)', manual.derivatives.source + ' · ' + manual.derivatives.assumption]
  };

  const base = {
    meta: { built: new Date().toISOString().slice(0, 10), Yref: Yref, F: r3(F * 1000) / 1000, adults: adults, pop: pop, popYear: +popYear, incomeSource: manual.income.source },
    L: L, W: W, medAge: medAge, medAdult: Math.round(adultMed), suicide: suicide, tenure: tenure, tenureNote: w.assumption, hugMethod: manual.hug.method, disaster: disaster, court: courtRR, invest: invest,
    stage2: require('./stage2-calib.js').build(JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'calib', 'stage2.json'), 'utf8')))
  };
  /* M9 = civil suits + traffic fines, which also keeps the U.S. values as they are here; then M6 without fraud against
     companies and the state. The other areas keep their loss. */
  const settled = require('./crime-base.js').withCrime(require('./law-base.js').withFines(base, require('./data/law/changes.json').base.fines), fraud.meta);
  /* the won and the loan rates, from the saved statistics (macro-base.js --fetch reads them again) */
  const out = require('./macro-base.js').withMacro(settled, JSON.parse(fs.readFileSync(require('./macro-base.js').RAW, 'utf8')));
  const js = '/* ROR Labs — engine calibration. Generated by tools/build-calibration.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORCalib=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
  fs.writeFileSync(path.join(__dirname, '../api/calib-data.js'), js);
  console.log('adults', adults, 'Yref', Yref, 'F', (F * 100).toFixed(2) + '%', 'bytes', js.length);
  for (const k in out.L) console.log(k, (out.L[k].won / 1e12).toFixed(2) + '조', 'perAdult', out.L[k].perAdult.toLocaleString(), 'W', out.W[k], out.L[k].quality);
  console.log('medAge', JSON.stringify(medAge), 'adult', Math.round(adultMed));
  console.log('protect k', tenure.protect.k, 'hug', Math.round(hug / 1e8) + '억');
  console.log('sWork', r3(sWork), 'tenure rr', tenure.rr, 's', tenure.s, 'invest', invest.stock.rate, invest.deriv.rate, invest.coin.rate);
  console.log('suicide adult', suicide.adultRate, 'm', JSON.stringify(suicide.m.slice(0, 4)), 'f', JSON.stringify(suicide.f.slice(0, 4)));
  console.log('air', Math.round(airWon / 1e8) + '억', 'paf', AIR.meta.pafNat, 'sA', disaster.air.s, 'sD', disaster.s);
  console.log('disaster', JSON.stringify(disaster.sido), 'court', JSON.stringify(courtRR.sido), JSON.stringify(courtRR.gyeonggi));
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
