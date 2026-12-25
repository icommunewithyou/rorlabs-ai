/* What a weaker won and dearer loans cost a household over the next year (engine: macroEffect, added to M4 in won).

   For every month since 2000 the 12 months that followed are looked at: how much more a household paid, on average over
   those 12 months, than if prices and loan rates had stayed where they were in the first month. Only a rise counts (the
   investments of build-calibration.js are treated the same way), and the mean over all months is the expected loss.
     won    won per US dollar (IFS, KOSIS 101/DT_2IFS011) → consumer prices, with the pass-through the Bank of Korea found:
            ordinary months 0.28%p within 3 months and 0.19%p more by month 12 for a 10% rise; in a surge (3 months or
            more of rises in a row, 10% or more in all) 0.31%p and 1.30%p.
     loan   the rate households paid on their outstanding bank loans: all household loans until 2012 (nine in ten were
            floating), floating mortgages from 2013 (KOSIS 301/DT_121Y015).
   What a person has at stake: spending from income (household survey) and floating debt, answered or else the usual debt of
   the age and the kind of home (Survey of Household Finances) times the floating share of household loans.
   Not counted: jobs and sales lost in a crisis (the unemployed of the M4 base), house prices, assets held in dollars.

   node tools/macro-base.js --fetch : read the statistics again into tools/data/calib/macro.json (needs the KOSIS key)
   node tools/macro-base.js --write : apply them to api/calib-data.js without rebuilding the rest of the calibration */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rewrite } = require('./calib-file.js');

const RAW = path.join(__dirname, 'data/calib/macro.json'), YEAR = 12, FROM = '200001', SPLICE = '201301';
/* Bank of Korea, 환율의 장단기 물가 전가효과 분석 (2025-02-27), %p of consumer prices per 1% of the won, by months 3 and 12 */
const PASS = { usual: [0.028, 0.047], surge: [0.031, 0.161] }, SHORT = 3, SURGE_MONTHS = 3, SURGE_RISE = 0.10;
const r = (v, d) => +v.toFixed(d);
const sum = a => a.reduce((s, v) => s + v, 0);

/* the price effect k months after a change of the won, per 1 of change */
function passed(kind, k) {
  const [near, far] = PASS[kind];
  if (k <= 0) return 0;
  return k <= SHORT ? near * k / SHORT : k >= YEAR ? far : near + (far - near) * (k - SHORT) / (YEAR - SHORT);
}
/* true for each month whose change belongs to a surge */
function surges(list) {
  const out = list.map(() => false);
  let i = 1;
  while (i < list.length) {
    let j = i; while (j < list.length && list[j] > list[j - 1]) j++;
    if (j - i >= SURGE_MONTHS && list[j - 1] / list[i - 1] - 1 >= SURGE_RISE) for (let k = i; k < j; k++) out[k] = true;
    i = Math.max(j, i + 1);
  }
  return out;
}
/* one number for each start month: how much dearer the next 12 months were on average, as a share of spending */
function priceLosses(won) {
  const v = won.map(x => x[1]), hot = surges(v), out = [];
  for (let t = 0; t + YEAR < v.length; t++) {
    let s = 0;
    for (let m = 1; m <= YEAR; m++) for (let j = 1; j <= m; j++) s += passed(hot[t + j] ? 'surge' : 'usual', m - j + 1) * (v[t + j] / v[t + j - 1] - 1);
    out.push([won[t][0], s / YEAR]);
  }
  return out;
}
/* the same for a loan rate in %, as a share of the debt */
function rateLosses(rate) {
  const out = [];
  for (let t = 0; t + YEAR < rate.length; t++) out.push([rate[t][0], (sum(rate.slice(t + 1, t + 1 + YEAR).map(x => x[1])) / YEAR - rate[t][1]) / 100]);
  return out;
}
function expected(losses) {
  const worst = losses.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { rate: r(sum(losses.map(x => Math.max(0, x[1]))) / losses.length, 6), worst: r(worst[1], 5), worstFrom: worst[0], n: losses.length };
}
/* the two loan series one after the other: a window never crosses the join */
function loanLosses(raw) {
  const old = raw.loanAll.filter(x => x[0] <= SPLICE);
  return rateLosses(old).concat(rateLosses(raw.loanFloating.filter(x => x[0] >= SPLICE)));
}
/* [relative income, spending ÷ income], quintile by quintile: income against the average of all households */
function spending(q) { return q.quintiles.map(x => [r(x.income / q.all.income, 3), r(x.spend / x.income, 3)]); }
function debts(d) {
  const all = d.all.debt / d.all.income;
  return { all: r(all, 3), age: d.age.map(a => [a.from, r(a.debt / a.income / all, 3)]), home: d.home.map(h => r(h.debt / h.income / all, 3)) };
}
function macro(raw) {
  const D = debts(raw.debt);
  return { won: expected(priceLosses(raw.won.filter(x => x[0] >= FROM))), loan: Object.assign(expected(loanLosses(raw)), { from: raw.loanAll[0][0].slice(0, 4) }), spend: spending(raw.spend),
    debt: D, floating: r(raw.floatingShare[1] / 100, 3), from: FROM.slice(0, 4), to: raw.won[raw.won.length - 1][0].slice(0, 4), source: raw.source };
}
function withMacro(cal, raw) { return Object.assign({}, cal, { macro: macro(raw) }); }

/* ---- reading the statistics ---- */
function key() {
  const find = o => { if (!o || typeof o !== 'object') return null; if (o.KOSIS_API_KEY) return o.KOSIS_API_KEY; for (const k in o) { const v = find(o[k]); if (v) return v; } return null; };
  return process.env.KOSIS_API_KEY || find(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8')));
}
async function kosis(p) {
  const q = Object.assign({ method: 'getList', apiKey: key(), format: 'json', jsonVD: 'Y', itmId: 'ALL', objL1: 'ALL' }, p);
  const t = await (await fetch('https://kosis.kr/openapi/Param/statisticsParameterData.do?' + new URLSearchParams(q))).text();
  const j = JSON.parse(t); if (!Array.isArray(j) || !j.length) throw new Error('KOSIS ' + p.tblId + ': ' + t.slice(0, 200));
  return j;
}
const RATE = '13102134612ACC_ITEM.', SHARE = '13102134655ACC_ITEM.', MONTHS = { prdSe: 'M', startPrdDe: '199912', endPrdDe: '209912' };
const series = rows => rows.map(x => [x.PRD_DE, r(+x.DT, 2)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
async function fetchRaw() {
  const bank = (tblId, objL1) => kosis(Object.assign({ orgId: '301', tblId, objL1 }, MONTHS));
  const finance = tblId => kosis({ orgId: '101', tblId, itmId: 'T01', objL1: 'A0100', objL2: 'ALL', objL3: 'ALL', prdSe: 'Y', newEstPrdCnt: '1' });
  const [won, all, floating, share, age, home, spend] = await Promise.all([
    kosis(Object.assign({ orgId: '101', tblId: 'DT_2IFS011', itmId: 'T004', objL1: '1005', objL2: 'B2' }, MONTHS)),
    bank('DT_121Y015', RATE + 'BECBLB0202'), bank('DT_121Y015', RATE + 'BECBLB020209'), bank('DT_121Y011', SHARE + 'LG20000'),
    finance('DT_1HDAAA06'), finance('DT_1HDAAA03'),
    kosis({ orgId: '101', tblId: 'DT_1L9U103', objL2: 'ALL', prdSe: 'Q', newEstPrdCnt: '4' })]);
  const cell = (rows, group) => {
    const get = item => { const x = rows.find(y => [y.C2_NM, y.C3_NM].includes(group) && [y.C2_NM, y.C3_NM].some(n => n.replace(/\(.*$/, '').trim() === item)); if (!x) throw new Error('no ' + item + ' for ' + group); return Math.round(+x.DT); };
    return { income: get('경상소득'), debt: get('금융부채') };
  };
  const quarter = (g, item) => { const x = spend.filter(y => y.C1_NM === g && y.C2_NM === item && y.ITM_NM === '전체가구'); if (x.length !== 4) throw new Error(g + ' ' + item + ': ' + x.length); return Math.round(sum(x.map(y => +y.DT)) / 4); };
  const budget = g => ({ income: quarter(g, '소득'), spend: quarter(g, '소비지출') });
  const last = series(share).pop(), quarters = spend.map(x => x.PRD_DE).sort();
  return { read: new Date().toISOString().slice(0, 10), won: series(won), loanAll: series(all), loanFloating: series(floating), floatingShare: last,
    debt: { year: age[0].PRD_DE, all: cell(age, '전체'),
      age: [['29세 이하', 0], ['30~39세', 30], ['40~49세', 40], ['50~59세', 50], ['60세 이상', 60]].map(([g, from]) => Object.assign({ from }, cell(age, g))),
      home: ['자기집', '전세', '월세'].map(g => Object.assign({ g }, cell(home, g))) },
    spend: { quarters: [quarters[0], quarters[quarters.length - 1]], all: budget('전체 평균'), quintiles: ['1분위', '2분위', '3분위', '4분위', '5분위'].map(budget) },
    source: '한국은행 예금은행 대출금리·변동금리대출 비중 (KOSIS 301/DT_121Y015·DT_121Y011) · 한국은행 환율의 장단기 물가 전가효과 분석 (2025) · 국가데이터처 가계금융복지조사·가계동향조사 (KOSIS 101/DT_1HDAAA06·DT_1HDAAA03·DT_1L9U103) · 국제통화기금 환율 (KOSIS 101/DT_2IFS011)' };
}

module.exports = { passed, surges, priceLosses, rateLosses, expected, macro, withMacro, RAW };

if (require.main === module) (async () => {
  const how = process.argv[2];
  if (how === '--fetch') fs.writeFileSync(RAW, JSON.stringify(await fetchRaw()) + '\n');
  else if (how === '--write') rewrite(cal => withMacro(cal, JSON.parse(fs.readFileSync(RAW, 'utf8'))));
  else { console.error('usage: node tools/macro-base.js --fetch | --write'); process.exit(1); }
  process.stdout.write(JSON.stringify(macro(JSON.parse(fs.readFileSync(RAW, 'utf8')))) + '\n');
})().catch(e => { console.error(e.message); process.exit(1); });
