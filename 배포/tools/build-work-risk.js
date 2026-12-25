/* Build the work-risk table: how the job you do moves the accident (M2) and mind (M8) areas.
   Usage: node tools/build-work-risk.js     (KOSIS_API_KEY env or the kosis MCP entry in ~/.claude.json;
                                              data.go.kr key: DATA_GO_KR_KEY env or HIRA_API_KEY in tools/.env)
   Writes api/work-data.js (server only, served through /api/model): window.RORWork / module.exports = {meta, occ, hours, injury};
   the counts behind `injury` are kept in tools/data/kdca/injury-<year>.json.

   Sources (all public):
   - 118 / DT_11806_N000   고용노동부 산업재해현황 업종별: 근로자수, 재해자수, 재해율, 사망만인율.
   - 177, 118, 101         accidents by sex and age and by activity: see tools/injury-base.js. s = the part of a person's accident
                           risk that comes from work, among accidents outside traffic ('이동중' and unknown activities left out).
   - 101 / DT_1DA7001S     경제활동인구조사 고용률 → e. The engine compares a job with the average adult, and only e of adults work.
   - 380 / 근로환경조사     건강상 문제 우울함·불안감 (A0967, A0965) and 업무상 관련 여부 (A096017, A096015) by 주당 근로시간.
   - 근로복지공단 고용/산재보험 현황정보 (data.go.kr, B490001) 산재보험급여 지급 현황 by 업종: recipients and benefits paid.

   Engine use (engine.js workEffect/hoursEffect):
   - M2: ratio = (my industry's 재해율 ÷ all-industry 재해율) ÷ e, nw = injury (my sex and age, neither road nor work):
     accidents = (1 − s)·nw + s·ratio of the average adult's. Non-workers: ratio 0.
     Drivers use the non-driving transport row (창고·운수관련 서비스) — road crashes are already in the transport area.
   - M8: work-related depression+anxiety changes with weekly hours; the non-work part is held at the all-worker level.
     ratio_b = (nonwork_all + work_b) ÷ total_all; effect = −100·log2(1 − s8 + s8·ratio_b), s8 = 0.5, capped [−25, +10]. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fetchRaw, injuryTable } = require('./injury-base.js');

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
async function kcomwel(op, q) {
  const u = 'https://apis.data.go.kr/B490001/gySjbPstateInfoService/' + op + '?serviceKey=' + encodeURIComponent(GO) + '&' +
    new URLSearchParams(Object.assign({ pageNo: 1, numOfRows: 1000 }, q));
  const t = await (await fetch(u)).text();
  if (!/<resultCode>00<\/resultCode>/.test(t)) throw new Error('근로복지공단 ' + op + ': ' + t.slice(0, 200));
  return [...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => Object.fromEntries([...m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map(x => [x[1], x[2].trim()])));
}

/* stage-1 occupations (engine OCC order) → 산업재해현황 업종 rows and 근로복지공단 급여 업종 */
const OCC = [
  ['office', ['전문·보건·교육·여가관련 서비스업', '금융 및 보험업'], ['기타의사업', '금융및보험업']],
  ['professional', ['전문·보건·교육·여가관련 서비스업'], ['기타의사업']],
  ['it', ['통신업'], ['운송창고및통신업']],
  ['sales', ['도소매·음식·숙박업'], ['기타의사업']],
  ['education', ['전문·보건·교육·여가관련 서비스업'], ['기타의사업']],
  ['care', ['전문·보건·교육·여가관련 서비스업'], ['기타의사업']],
  ['field', ['제조업', '건설업'], ['제조업', '건설업']],
  ['driving', ['철도·항공·창고·운수관련 서비스업'], ['운송창고및통신업']],
  ['self', ['도소매·음식·숙박업'], ['기타의사업']],
  ['public', ['전문·보건·교육·여가관련 서비스업', '금융 및 보험업'], ['기타의사업']],   /* 공무원 are under 공무원 재해보상, not 산재 */
  ['creative', ['전문·보건·교육·여가관련 서비스업'], ['기타의사업']],
  ['student'], ['home'], ['jobless'], ['retired']
];
const BANDS = ['20시간 이하', '21~34시간', '35~40시간', '41~47시간', '48시간 이상'];

(async () => {
  /* 1. 업종별 재해율 — newest year */
  const inj = await kosis({ orgId: '118', tblId: 'DT_11806_N000', newEstPrdCnt: '1' });
  const year = inj[0].PRD_DE, ind = {};
  inj.forEach(r => { const o = ind[r.C1_NM] = ind[r.C1_NM] || { code: r.C1 }; if (o.code !== r.C1) return; o[r.ITM_NM] = +r.DT; });
  const all = ind['총계'];
  const sumRows = names => { const t = { w: 0, n: 0, d: 0 }; names.forEach(n => { const o = ind[n]; if (!o) throw new Error('no 업종 ' + n); t.w += o['근로자수']; t.n += o['재해자수']; t.d += o['사망자수']; }); return t; };

  /* 2. accidents by sex and age, and s — the work share of accidents outside traffic */
  const raw = await fetchRaw(kosis), injury = injuryTable(raw), s = injury.s;
  fs.writeFileSync(path.join(__dirname, 'data/kdca/injury-' + raw.year + '.json'), JSON.stringify(raw, null, 1));

  /* 3. e — employment rate, 15+ */
  const emp = await kosis({ orgId: '101', tblId: 'DT_1DA7001S', startPrdDe: year, endPrdDe: year });
  const e = +emp.find(r => r.C1_NM === '계' && r.ITM_NM === '고용률').DT / 100;

  /* 4. 근로복지공단 산재보험급여 지급 현황 — recipients and amount per 업종 */
  const pay = await kcomwel('getSjBoheomGeupyeoSalpayPstateItem', {});
  const payNote = (pay.find(r => /기준/.test(r.eopjongFg)) || {}).eopjongFg || '';
  const payYear = (payNote.match(/(\d{4})년/) || [])[1] || year;
  const payOf = cats => { const t = { n: 0, won: 0 }; cats.forEach(c => { const g = x => +((pay.find(r => r.eopjongFg === c && r.geupyeoFg === '합계' && r.geupyeoSebuFg === x) || {}).prc || NaN);
    const n = g('수급자'), w = g('금액'); if (!(n > 0)) throw new Error('no 급여 ' + c); t.n += n; t.won += w; }); return t; };

  const occ = OCC.map(([key, rows, cats]) => {
    if (!rows) return { key: key, work: false };
    const t = sumRows(rows), rate = t.n / t.w * 100, p = payOf(cats);
    return { key: key, work: true, ind: rows, rate: +rate.toFixed(3), death: +(t.d / t.w * 1e4).toFixed(2), ratio: +(rate / all['재해율'] / e).toFixed(3),
      pay: { cats: cats, n: p.n, won: p.won, perHead: Math.round(p.won / p.n) } };
  });

  /* 5. weekly hours → work-related depression + anxiety (근로환경조사) */
  async function survey(tbl, c1) {
    const r = await kosis({ orgId: '380', tblId: tbl, prdSe: 'F', objL2: 'ALL', newEstPrdCnt: '1' });
    const v = n => +r.find(x => x.C1_NM === c1 && x.C2_NM === n).DT;
    return { year: r[0].PRD_DE, all: v('전체'), band: BANDS.map(v) };
  }
  const dep = await survey('DT_380002_A0967_7TH', '있다'), anx = await survey('DT_380002_A0965_7TH', '있다');
  const depW = await survey('DT_380002_A096017_7TH', '그렇다'), anxW = await survey('DT_380002_A096015_7TH', '그렇다');
  const workAll = dep.all * depW.all / 100 + anx.all * anxW.all / 100, totAll = dep.all + anx.all, nonWork = totAll - workAll;
  const workBand = BANDS.map((b, i) => dep.band[i] * depW.band[i] / 100 + anx.band[i] * anxW.band[i] / 100);
  const hours = { year: dep.year, bands: BANDS, s8: 0.5, cap: [-25, 10],
    dep: dep.band, anx: anx.band, depAll: dep.all, anxAll: anx.all, depWork: depW.band, anxWork: anxW.band, depWorkAll: depW.all, anxWorkAll: anxW.all,
    work: workBand.map(v => +v.toFixed(3)), workAll: +workAll.toFixed(3), ratio: workBand.map(w => +((nonWork + w) / totAll).toFixed(3)) };

  const out = {
    meta: { built: new Date().toISOString().slice(0, 10), year: +year, allRate: all['재해율'], allDeath: all['사망만인율'], allWorkers: all['근로자수'], allInjured: all['재해자수'],
      s: s, injYear: injury.year, e: e, payYear: +payYear,
      sources: ['고용노동부 산업재해현황 업종별 (KOSIS 118/DT_11806_N000) · ' + year,
        '질병관리청 퇴원손상심층조사 성별·연령별 손상·운수사고와 손상시 활동별 (KOSIS 177/DT_11760NP54·NP55·NP28·NP15) · ' + injury.year,
        '국가데이터처 경제활동인구조사 고용률 (KOSIS 101/DT_1DA7001S) · ' + year,
        '근로복지공단 고용/산재보험 현황정보 산재보험급여 지급 현황 (공공데이터포털) · ' + payYear],
      hoursSource: '한국산업안전보건공단 근로환경조사 우울함·불안감과 업무 관련 여부 (KOSIS 380) · ' + dep.year },
    occ: occ, hours: hours, injury: injury
  };
  const js = '/* ROR Labs — work risk (occupational injury, weekly hours). Generated by tools/build-work-risk.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORWork=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
  fs.writeFileSync(path.join(__dirname, '../api/work-data.js'), js);
  const eff = r => Math.round(-100 * Math.log2(r) * 10) / 10;
  console.log('year', year, 'all rate', all['재해율'], 's', out.meta.s, 'e', e, 'bytes', js.length);
  occ.forEach(o => console.log(o.key.padEnd(13), o.work ? 'rate ' + o.rate.toFixed(2) + '% ratio ' + o.ratio + ' M2 ' + eff(1 - s + s * o.ratio) + ' pay/head ' + o.pay.perHead : 'M2 ' + eff(1 - s)));
  hours.ratio.forEach((r, i) => console.log(BANDS[i].padEnd(10), 'work dep+anx', hours.work[i], 'ratio', r, 'M8', Math.max(-25, Math.min(10, eff(1 - 0.5 + 0.5 * r)))));
})().catch(e => { console.error(e.message); process.exit(1); });
