/* Check the law table and build it for the engine.
   Usage: node tools/build-law.js
   tools/data/law/changes.json is the only place a law value is written; every tax formula reads it, so a slip here
   becomes a wrong tax amount. Writes api/law-data.js (server only, served through /api/model):
   window.RORLaw / module.exports = the table. */
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'data/law/changes.json');
const OUT = path.join(__dirname, '../api/law-data.js');
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const STATUS = ['final', 'pending'];
const SERIES = ['npsRate', 'npsCeil', 'npsFloor', 'nhiRate', 'nhiCap', 'ltcRate', 'jbt', 'heavy', 'basicLong', 'ltRule', 'card',
  'rentCap', 'carRate', 'carRelief', 'evToll', 'sewer'];
const RATES = ['npsRate', 'nhiRate', 'ltcRate', 'evToll'];
const PARTS = { card: ['transit', 'extraLow', 'extraHigh'], carRate: ['rate'], carRelief: ['hy', 'ev', 'h2'],
  heavy: ['two', 'three', 'localTwo', 'localThree'] };
/* the series behind each visitor item, to keep the two pending marks the same */
const ITEM_SERIES = { nps: ['npsRate', 'npsCeil', 'npsFloor'], nhi: ['nhiRate', 'nhiCap'], ltc: ['ltcRate'], jbt: ['jbt'],
  cgt: ['heavy', 'basicLong', 'ltRule'], card: ['card'], rent: ['rentCap'], car: ['carRate', 'carRelief'], toll: ['evToll'], sewer: ['sewer'] };
/* the situations a step's text may tell apart, and which of them a new value calls for (v against the one before it):
   api/law-calc.js finds what the rule did to a person and shows the text under that name */
const SITUATIONS = { nps: ['high', 'low'], nhi: ['rate', 'cap'], ltc: ['rate', 'cap'], car: ['hy', 'ev', 'h2'],
  jbt: ['oneLive', 'oneAway', 'coupleLive', 'eachLive', 'eachAway', 'many', 'ratio', 'rates', 'credit', 'cap', 'toOne', 'toEach'],
  cgt: ['two', 'three', 'noLong', 'basic', 'basicShared', 'living', 'holding', 'limit'] };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const CALLS_FOR = { npsCeil: () => ['high'], npsFloor: () => ['low'], nhiRate: () => ['rate'], nhiCap: () => ['cap'], ltcRate: () => ['rate'],
  carRelief: (v, p) => Object.keys(v).filter(k => v[k] !== p[k]), basicLong: () => ['basic', 'basicShared'],
  heavy: (v, p) => ['two', 'three'].concat(p ? [] : ['noLong']), ltRule: v => ['living', v === 'stay' ? 'noLong' : 'holding', 'limit'],
  jbt: (v, p) => [['oneLive', v.one.live, p.one.live], ['coupleLive', v.one.live, p.one.live], ['oneAway', [v.one.away, v.one.min], [p.one.away, p.one.min]],
    ['eachLive', v.joint.live, p.joint.live], ['eachAway', v.joint.away, p.joint.away], ['many', v.other, p.other], ['ratio', v.ratio, p.ratio],
    ['rates', [v.rates2, v.rates3], [p.rates2, p.rates3]], ['credit', [v.credit.stay, v.credit.hold], [p.credit.stay, p.credit.hold]],
    ['cap', v.credit.cap, p.credit.cap]].filter(x => !same(x[1], x[2])).map(x => x[0]).concat('toOne', 'toEach') };

const isNum = v => typeof v === 'number' && Number.isFinite(v);
const isRate = v => isNum(v) && v >= 0 && v <= 1;
/* 'YYYY-MM-DD' that is on the calendar */
function isDay(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(s);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
}
/* soon[].when: a day, "2027년", "2027년 4월" or "2027년 4월 14일", each alone or with 예정 / 까지 인하, or 미정.
   {day, whole}: a month or a year alone means its first day and is not whole. {day: null}: not set. null: unreadable */
const WHEN = /^(?:(\d{4}-\d{2}-\d{2})|(\d{4})년(?: (\d{1,2})월(?: (\d{1,2})일)?)?)(?: 예정|까지 인하)?$/;
function soonDay(when) {
  if (/^(시행일 )?미정$/.test(when)) return { day: null, whole: false };
  const m = WHEN.exec(when);
  if (!m) return null;
  const two = n => String(n || 1).padStart(2, '0');
  const day = m[1] || m[2] + '-' + two(m[3]) + '-' + two(m[4]);
  return isDay(day) ? { day: day, whole: !!(m[1] || m[4]) } : null;
}
function need(obj, keys, ok, at, out) {
  keys.forEach(k => { if (!ok((obj || {})[k])) out.push(at + '.' + k + ': missing or out of range'); });
}
function values(obj, ok, at, out) {
  const keys = Object.keys(obj || {});
  if (!keys.length) out.push(at + ': empty');
  need(obj, keys, ok, at, out);
}
function rows(list, name, out, each) {
  if (!Array.isArray(list) || !list.length) { out.push(name + ': no rows'); return; }
  list.forEach((r, i) => each(r || {}, name + '[' + i + ']', list[i - 1], i));
}
/* over / up_to / rate, shared by every bracket table; only the last row is open */
function steps(list, name, out, extra) {
  rows(list, name, out, (r, at, prev, i) => {
    need(r, ['over'].concat(extra), isNum, at, out);
    if (i === 0 ? r.over !== 0 : r.over !== (prev || {}).up_to) out.push(at + ': does not start where the row above ends');
    if (i === list.length - 1 ? r.up_to !== null : !isNum(r.up_to)) out.push(at + ': up_to (only the last row is open)');
  });
}
/* a tax bracket says the same thing twice (base_tax + rate and rate - progressive_deduction), so one typo shows */
function brackets(list, name, out) {
  steps(list, name, out, ['base_tax', 'progressive_deduction']);
  rows(list, name, out, (r, at, prev) => {
    need(r, ['rate'], isRate, at, out);
    if (Math.abs(r.over * r.rate - r.base_tax - r.progressive_deduction) > 0.5) out.push(at + ': base_tax and progressive_deduction disagree');
    if (prev && Math.abs(prev.base_tax + (prev.up_to - prev.over) * prev.rate - r.base_tax) > 0.5) out.push(at + ': base_tax does not follow the row above');
  });
}
function jbt(v, at, out) {
  const o = v || {}, c = o.credit || {};
  need(o, ['ratio'], isRate, at, out);
  ['one', 'joint'].forEach(k => need(o[k], ['live', 'away', 'min'], isNum, at + '.' + k, out));
  need(o.other, ['flat', 'perLive', 'min'], isNum, at + '.other', out);
  brackets(o.rates2, at + '.rates2', out);
  brackets(o.rates3, at + '.rates3', out);
  ['stay', 'hold'].forEach(k => { if (c[k] !== null) values(c[k], isRate, at + '.credit.' + k, out); });
  if (c.cap !== null && !isNum(c.cap)) out.push(at + '.credit.cap: missing or not a number');
  need(o.propRatio, ['one', 'other'], isRate, at + '.propRatio', out);
}
/* null only where a rule is switched off: the heavy rates, the card's transit rate, the jbt credits */
function value(name, v, at, out) {
  if (name === 'jbt') { jbt(v, at, out); return; }
  if (name === 'ltRule') { if (['hold', 'mid', 'stay'].indexOf(v) < 0) out.push(at + ': unknown rule ' + v); return; }
  if (name === 'heavy' && v === null) return;
  if (PARTS[name]) {
    const rate = k => name === 'heavy' || k === 'transit' || k === 'rate';
    PARTS[name].forEach(k => { if (!(name === 'card' && k === 'transit' && (v || {})[k] === null)) need(v, [k], rate(k) ? isRate : isNum, at, out); });
    return;
  }
  if (!(RATES.indexOf(name) < 0 ? isNum(v) : isRate(v))) out.push(at + ': missing or out of range');
}
function series(list, name, out) {
  if (!Array.isArray(list) || !list.length) { out.push('series.' + name + ': missing'); return; }
  list.forEach((entry, i) => {
    const x = entry || {}, at = 'series.' + name + '[' + i + ']';
    if (!MONTH.test(x.from)) out.push(at + ': bad month ' + x.from);
    if (i && !((list[i - 1] || {}).from < x.from)) out.push(at + ': out of order');
    if (STATUS.indexOf(x.status) < 0) out.push(at + ': unknown status ' + x.status);
    value(name, x.v, at, out);
    if (!x.ref) out.push(at + ': no source');
  });
}
function tables(tb, out) {
  const pt = tb.propertyTax || {}, lt = tb.ltOneHome || {}, wd = tb.wageDeduction || {}, wc = tb.wageCredit || {};
  brackets(tb.incomeTax, 'tables.incomeTax', out);
  brackets(pt.standard, 'tables.propertyTax.standard', out);
  brackets(pt.one_home_special, 'tables.propertyTax.one_home_special', out);
  values(tb.ltTable1, isRate, 'tables.ltTable1', out);
  values(lt.holding, isRate, 'tables.ltOneHome.holding', out);
  values(lt.residence, isRate, 'tables.ltOneHome.residence', out);
  need(wd, ['max'], isNum, 'tables.wageDeduction', out);
  [[wd.rows, 'tables.wageDeduction.rows'], [wc.rows, 'tables.wageCredit.rows']].forEach(([list, name]) => {
    steps(list, name, out, ['base_tax']);
    rows(list, name, out, (r, at) => need(r, ['rate'], isRate, at, out));
  });
  steps(wc.limits, 'tables.wageCredit.limits', out, ['base', 'min']);
  rows(wc.limits, 'tables.wageCredit.limits', out, (r, at) => need(r, ['cut'], isRate, at, out));
}
/* words for the page: something to read, and no markup */
const isText = v => typeof v === 'string' && v.trim() !== '' && !/[<>]/.test(v);
/* one text for everybody, or one for each situation the new values tell apart */
function texts(id, p, s, at, out) {
  const c = p.change;
  const wanted = new Set();
  (ITEM_SERIES[id] || []).concat(id === 'ltc' ? 'nhiCap' : []).forEach(name => {
    const list = [].concat(s[name] || []), i = list.findIndex(x => x && x.from === p.from);
    if (i > 0 && CALLS_FOR[name]) { try { CALLS_FOR[name](list[i].v, list[i - 1].v).forEach(k => wanted.add(k)); } catch (e) { out.push(at + ': its value in ' + name + ' cannot be read'); } }
  });
  if (typeof c === 'string') {
    if (!isText(c)) out.push(at + ': no text, or markup in it');
    if (wanted.size > 1) out.push(at + ': one text for ' + [...wanted].join(', '));
    return;
  }
  if (!c || typeof c !== 'object' || Array.isArray(c) || !Object.keys(c).length) { out.push(at + ': no text'); return; }
  Object.keys(c).forEach(k => { wanted.add(k); if ((SITUATIONS[id] || []).indexOf(k) < 0) out.push(at + ': unknown situation ' + k); });
  wanted.forEach(k => { if (!isText(c[k])) out.push(at + ': ' + k + ': no text, or markup in it'); });
}
function items(list, s, out) {
  const ids = {};
  list.forEach(entry => {
    const it = entry || {};
    if (!it.id || ids[it.id]) out.push('items: missing or repeated id ' + it.id);
    ids[it.id] = true;
    if (!isText(it.name) || !isText(it.law) || !(it.note === '' || isText(it.note))) out.push('items.' + it.id + ': name, law or note');
    if (!it.steps || !it.steps.length) out.push('items.' + it.id + ': no steps');
    (it.steps || []).forEach(p => {
      const at = 'items.' + it.id + ' step ' + p.from;
      if (!MONTH.test(p.from) || !isDay(p.day) || p.day.slice(0, 7) !== p.from) out.push(at + ': bad step');
      texts(it.id, p, s, at, out);
      if (p.status !== undefined && STATUS.indexOf(p.status) < 0) out.push(at + ': unknown status ' + p.status);
      const waits = (ITEM_SERIES[it.id] || []).some(k => [].concat(s[k] || []).some(x => x && x.from === p.from && x.status === 'pending'));
      if (waits !== (p.status === 'pending')) out.push(at + ': pending in one of the step and the series, not both');
    });
  });
}
function check(table) {
  const out = [], t = table || {}, s = t.series || {}, assume = t.assume || {};
  if (!isDay(t.read)) out.push('read: not a date');
  SERIES.forEach(k => series(s[k], k, out));
  Object.keys(s).forEach(k => { if (SERIES.indexOf(k) < 0) out.push('series.' + k + ': unknown series'); });
  /* estimates are not rules: they carry what they rest on instead of a status */
  need(assume.carMargin, ['v'], isRate, 'assume.carMargin', out);
  Object.keys(assume).forEach(k => {
    if (!isNum((assume[k] || {}).v) || !assume[k].basis) out.push('assume.' + k + ': needs a number and a basis');
  });
  tables(t.tables || {}, out);
  ['items', 'soon', 'maybe'].forEach(k => { if (!Array.isArray(t[k]) || !t[k].length) out.push(k + ': empty'); });
  items([].concat(t.items || []), s, out);
  [].concat(t.soon || []).forEach((x, i) => { if (!soonDay((x || {}).when)) out.push('soon[' + i + '].when: cannot be read as a date'); });
  [['soon', ['name', 'state', 'when']], ['maybe', ['name', 'who']]].forEach(([k, keys]) =>
    [].concat(t[k] || []).forEach((x, i) => need(x, keys, isText, k + '[' + i + ']', out)));
  return out;
}
function render(table) {
  return '/* ROR Labs — law values for the legal area. Generated by tools/build-law.js from tools/data/law/changes.json (read '
    + table.read + '). Do not edit by hand. */\n'
    + '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORLaw=data;}})'
    + '(typeof self!=="undefined"?self:this,' + JSON.stringify(table) + ');\n';
}

module.exports = { check, render, ITEM_SERIES, isDay, soonDay };

if (require.main === module) {
  const table = JSON.parse(fs.readFileSync(SRC, 'utf8')), problems = check(table);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  fs.writeFileSync(OUT, render(table));
  console.log('wrote ' + OUT);
}
