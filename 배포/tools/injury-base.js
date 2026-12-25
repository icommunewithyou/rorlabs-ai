/* How likely an adult is to be admitted to hospital for an accident that is neither a road crash nor a work injury, by sex
   and age, against the average adult. Road crashes are in the transport area and work injuries come from the job
   (work-data.js occ), so both are taken out here and nothing is counted twice. Used by build-work-risk.js.

   Sources (KOSIS):
   - 177 / DT_11760NP54, NP55  질병관리청 퇴원손상심층조사 손상환자의 퇴원환자수·퇴원율, 성별·연령별 (count ÷ rate = population)
   - 177 / DT_11760NP28        운수사고 손상환자의 퇴원환자수, 성별·연령별
   - 177 / DT_11760NP15        손상시 활동별, 성별: 업무중 ÷ (전체 − 미상 − 이동중) = the work share of the rest
   - 118 / DT_11806_N003, N036 산업재해 연령별 재해자수 − 업무상질병 연령별: how the work accidents spread over the ages (work
                               illnesses, mostly at 60+, are no accidents). The last band, 60+, is split by the number of
                               workers (101 / DT_1DA7024S). The same spread is used for men and women. */
'use strict';
const BANDS = [['15-24세', 15], ['25-34세', 25], ['35-44세', 35], ['45-54세', 45], ['55-64세', 55], ['65-74세', 65], ['75세이상', 75]];
const CHILD = '0-14세', SEX = { m: '남자', f: '여자' };
const WORK_BANDS = [['18세 미만', '18~24세'], ['25~29세', '30~34세'], ['35~39세', '40~44세'], ['45~49세', '50~54세'], ['55~59세']];
const OLD = '60세 이상', OLD_WORKERS = [['60 - 64세', 4], ['65 - 69세', 5], ['70 - 74세', 5], ['75세 이상', 6]];   /* → index in BANDS */
const sum = a => a.reduce((x, y) => x + y, 0);

/** The public counts, as they come. `kosis` is build-work-risk.js's own request function. */
async function fetchRaw(kosis) {
  const table = (orgId, tblId, period) => kosis(Object.assign({ orgId, tblId, objL2: 'ALL' }, period));
  const cells = (rows, item) => { const o = {}; for (const r of rows) if (r.ITM_NM === item && r.DT !== '-' && isFinite(+r.DT)) (o[r.C1_NM] = o[r.C1_NM] || {})[r.C2_NM.replace(/^ㆍ/, '')] = +r.DT; return o; };
  const injured = await table('177', 'DT_11760NP54', { newEstPrdCnt: '1' }), year = injured[0].PRD_DE, same = { startPrdDe: year, endPrdDe: year };
  const [rate, road, activity, work, illness, employed] = await Promise.all([table('177', 'DT_11760NP55', same), table('177', 'DT_11760NP28', same),
    table('177', 'DT_11760NP15', same), table('118', 'DT_11806_N003', same), table('118', 'DT_11806_N036', same), table('101', 'DT_1DA7024S', same)]);
  return { year: +year, injured: cells(injured, '퇴원환자수'), rate: cells(rate, '퇴원율'), road: cells(road, '퇴원환자수'), activity: cells(activity, '퇴원환자수'),
    work: cells(work, work[0].ITM_NM)['총계'], illness: cells(illness, illness[0].ITM_NM)['총계'], employed: cells(employed, employed[0].ITM_NM)['계'] };
}

/** Each band's share of all work injuries. */
function workSpread(raw) {
  const accidents = k => raw.work[k] - raw.illness[k];
  const n = BANDS.map((b, i) => sum((WORK_BANDS[i] || []).map(accidents)));
  const workers = sum(OLD_WORKERS.map(([k]) => raw.employed[k]));
  for (const [k, i] of OLD_WORKERS) n[i] += accidents(OLD) * raw.employed[k] / workers;
  return n.map(x => x / sum(n));
}
/** {year, s, bands:[{from, m, f, all}]}: rate ÷ the average adult's rate; s = the work share of accidents outside traffic. */
function injuryTable(raw) {
  const spread = workSpread(raw), rest = a => a['전체'] - a['미상'] - a['이동중'];
  const cell = {};
  for (const k in SEX) {
    const name = SEX[k], left = b => raw.injured[name][b] - raw.road[name][b];
    const work = raw.activity[name]['업무중'] / rest(raw.activity[name]) * sum([CHILD].concat(BANDS.map(b => b[0])).map(left));
    cell[k] = BANDS.map(([b], i) => ({ n: left(b) - work * spread[i], pop: raw.injured[name][b] / raw.rate[name][b] * 1e5 }));
  }
  cell.all = BANDS.map((b, i) => ({ n: cell.m[i].n + cell.f[i].n, pop: cell.m[i].pop + cell.f[i].pop }));
  const mean = sum(cell.all.map(c => c.n)) / sum(cell.all.map(c => c.pop)), ratio = c => +(c.n / c.pop / mean).toFixed(3);
  const s = raw.activity['전체']['업무중'] / rest(raw.activity['전체']);
  return { year: raw.year, s: +s.toFixed(4), per100k: Math.round(mean * 1e5), bands: BANDS.map(([, from], i) => ({ from, m: ratio(cell.m[i]), f: ratio(cell.f[i]), all: ratio(cell.all[i]) })) };
}
module.exports = { fetchRaw, injuryTable, BANDS };
