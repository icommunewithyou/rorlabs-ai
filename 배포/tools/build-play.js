/* Build the statistics of 오늘의 촉 (site/play.html) from tools/data/play/stats-<year>.json into site/assets/play-data.js.
   Every statistic there was opened and read at its source (docs/play-stat-sources.md). The page gets only what it shows:
   the sentence, the value, the unit, the year and who published it, and the short question written for it
   (tools/data/play/ask-<year>.json): a statistic the game can ask must have one.
   The question bank comes on top of these: the subjects listed in tools/data/play/bank-<year>.json, each read from a
   captured table once per group of people (tools/play-bank.js). The page gets the bank folded (one line per subject
   with its values) and unfolds it into statistics as it loads.
   The days of a year that has begun must stay as they were, or questions already asked come again: the build pins
   the order of this year and the next (tools/data/play/order-lock.json) and refuses statistics that move a pinned
   year. A question added in the middle of a year takes "since": next year; one taken away takes "until": this year.
   node tools/build-play.js                   writes the file (and pins a year that has no pin yet)
   node tools/build-play.js --check           exits 1 if the file on disk differs
   node tools/build-play.js --lock-order      pins the years after this one again (their order may still change)
   node tools/build-play.js --lock-order=all  pins this year again too: only before the game is public, or knowing
                                              that questions already asked this year will come again */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SOURCE = path.join(__dirname, 'data/play/stats-2026.json');
const ASK = path.join(__dirname, 'data/play/ask-2026.json');
const BANK = path.join(__dirname, 'data/play/bank-2026.json');
const TABLES = path.join(__dirname, 'data/play/tables-2026');
const OUT = path.join(ROOT, 'site/assets/play-data.js');
const LOCK = path.join(__dirname, 'data/play/order-lock.json');
const DAY_MS = 86400000;
const Bank = require('./play-bank.js');
const Core = require('../site/assets/ror-play-core.js');
const AREAS = { M1: '건강', M2: '사고', M3: '교통', M4: '돈', M5: '집', M6: '범죄·보안', M7: '재해·환경', M8: '마음·관계', M9: '법·제도' };
const MEASURES = ['share', 'count-year', 'won-year', 'per100k'];

function problems(s) {
  const out = [];
  const name = s.id || '(no id)';
  if (!/^s-[a-z0-9-]+$/.test(s.id || '')) out.push(name + ': bad id');
  if (!AREAS[s.area]) out.push(name + ': unknown area');
  if (typeof s.text !== 'string' || s.text.length < 6) out.push(name + ': no sentence');
  if (typeof s.value !== 'number' || !isFinite(s.value) || s.value < 0) out.push(name + ': bad value');
  if (!MEASURES.includes(s.measure)) out.push(name + ': bad measure');
  if (s.measure === 'share' && (s.unit !== '%' || s.value > 100)) out.push(name + ': a share is a percent up to 100');
  if (!Number.isInteger(s.year) || s.year < 2020 || s.year > 2100) out.push(name + ': bad year');
  if (typeof s.org !== 'string' || !s.org) out.push(name + ': no publisher');
  if (!/^https:\/\//.test(s.url || '')) out.push(name + ': no address');
  out.push(...yearProblems(s, name));
  return out;
}
/* since and until, when there, are years */
function yearProblems(s, name) {
  return ['since', 'until'].filter(k => s[k] !== undefined && !(Number.isInteger(s[k]) && s[k] >= 2026 && s[k] <= 2100)).map(k => name + ': ' + k + ' is not a year');
}
const years = s => Object.assign({}, s.since === undefined ? {} : { since: s.since }, s.until === undefined ? {} : { until: s.until });

/* ---------------- the pinned order of a year */
function orderDigest(stats, year) {
  const hash = crypto.createHash('sha256');
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY_MS) hash.update(JSON.stringify(Core.dailySet(stats, new Date(t).toISOString().slice(0, 10))));
  return hash.digest('hex');
}
/* the pinned years, from this one on, whose days the statistics would change */
function movedYears(pins, stats, thisYear) {
  return Object.keys(pins).filter(y => Number(y) >= thisYear && pins[y] !== orderDigest(stats, Number(y)));
}
/* the pins after a build. how: 'missing' adds this year and the next when they have none, 'later' also sets the
   years after this one again, 'all' sets this year again too. A year that is over is dropped */
function pinned(pins, stats, thisYear, how) {
  const out = {};
  [thisYear, thisYear + 1].forEach(y => {
    const again = how === 'all' || (how === 'later' && y > thisYear) || pins[y] === undefined;
    out[y] = again ? orderDigest(stats, y) : pins[y];
  });
  return out;
}

/* the bank as the page unfolds it. It runs in the page too (its text goes into play-data.js), so it stays plain */
function unfold(data) {
  var b = data.bank, more = [];
  b.topics.forEach(function (t) {
    Object.keys(t.v).forEach(function (g) {
      var who = g === 'all' ? t.p : (t.r ? t.r + ' ' : '') + b.groups[g] + (t.o ? ' ' + t.o : '');
      var s = { id: 's-b-' + t.k + '-' + g, topic: t.k, area: t.a, text: who + ' 가운데 ' + t.t + (g === 'all' ? '' : ' (' + t.p + ' 조사)'), value: t.v[g], unit: '%', year: t.y, org: b.org, measure: 'share', dim: null, who: who, ask: t.q };
      if (t.s) s.since = t.s;
      if (t.u) s.until = t.u;
      more.push(s);
    });
  });
  return { areas: data.areas, stats: data.stats.concat(more) };
}

const short = s => typeof s === 'string' && s.length >= 2 && s.length <= 40;

/* the bank read from its tables: { questions, folded, bad } */
function readBank(ids) {
  const bank = JSON.parse(fs.readFileSync(BANK, 'utf8')), bad = [], keys = {}, groups = {};
  const questions = bank.topics.flatMap(t => {
    const name = 'bank ' + (t.key || '(no key)');
    const file = path.join(TABLES, '101_' + t.table + '.json');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.key || '') || keys[t.key]) bad.push(name + ': bad key, or twice');
    keys[t.key] = true;
    if (!AREAS[t.area]) bad.push(name + ': unknown area');
    if (!short(t.ask) || !/[은는]\?( \(.*\))?$/.test(t.ask)) bad.push(name + ': the question is short and ends "…은?"');
    if (typeof t.text !== 'string' || t.text.length < 6 || !short(t.pop)) bad.push(name + ': no sentence, or no people');
    if (t.same && !ids.includes(t.same)) bad.push(name + ': same names no statistic');
    bad.push(...yearProblems(t, name));
    if (!Array.isArray(t.cols) || !t.cols.length || !fs.existsSync(file)) { bad.push(name + ': no columns, or its table was not captured'); return []; }
    try { return Bank.topicStats(t, JSON.parse(fs.readFileSync(file, 'utf8')), bank.org).map(q => Object.assign({}, q, years(t))); } catch (e) { bad.push(name + ': ' + e.message); return []; }
  });
  questions.forEach(q => {
    if (!short(q.who)) bad.push(q.id + ': who is too long');
    if (q.label && groups[q.group] && groups[q.group] !== q.label) bad.push(q.id + ': a group with two names');
    if (q.label) groups[q.group] = q.label;
  });
  const folded = {
    org: bank.org, groups,
    topics: bank.topics.map(t => {
      const mine = questions.filter(q => q.topic === t.key);
      if (!mine.length) bad.push('bank ' + t.key + ': no question came out of it');
      return Object.assign({ k: t.key, a: t.area, q: t.ask, t: t.text, y: mine.length ? mine[0].year : 0, p: t.pop }, t.pre ? { r: t.pre } : {}, t.of ? { o: t.of } : {},
        t.since === undefined ? {} : { s: t.since }, t.until === undefined ? {} : { u: t.until },
        { v: Object.fromEntries(mine.map(q => [q.group, q.value])) });
    })
  };
  return { bank, questions, folded, bad };
}

function build() {
  const stats = JSON.parse(fs.readFileSync(SOURCE, 'utf8')).stats;
  const bad = stats.flatMap(problems);
  const ids = stats.map(s => s.id);
  ids.forEach((id, i) => { if (ids.indexOf(id) !== i) bad.push(id + ': twice'); });
  const ask = JSON.parse(fs.readFileSync(ASK, 'utf8'));
  Core.slidePool(stats).forEach(s => { const a = ask.slide[s.id]; if (!a || !short(a.who) || !short(a.ask)) bad.push(s.id + ': no short question (who, ask)'); });
  Core.duelPool(stats).forEach(s => { if (!short(ask.duel[s.id])) bad.push(s.id + ': no short name'); });
  Object.keys(ask.slide).concat(Object.keys(ask.duel)).forEach(id => { if (!ids.includes(id)) bad.push(id + ': a question for no statistic'); });
  const b = readBank(ids);
  b.questions.forEach(q => { if (ids.includes(q.id)) bad.push(q.id + ': twice'); });
  bad.push(...b.bad);
  if (bad.length) throw new Error('statistics refused:\n' + bad.join('\n'));
  /* a statistic written by hand that a subject of the bank also covers carries that subject's name, so the two are
     kept apart in the order of the year */
  const topicOf = Object.fromEntries(b.bank.topics.filter(t => t.same).map(t => [t.same, t.key]));
  const data = {
    areas: AREAS,
    stats: stats.map(s => Object.assign({ id: s.id }, topicOf[s.id] ? { topic: topicOf[s.id] } : {},
      { area: s.area, text: s.text, value: s.value, unit: s.unit, year: s.year, org: s.org, measure: s.measure, dim: s.dim }, years(s),
      ask.slide[s.id] ? { who: ask.slide[s.id].who, ask: ask.slide[s.id].ask } : {}, ask.duel[s.id] ? { name: ask.duel[s.id] } : {})),
    bank: b.folded
  };
  /* what the page unfolds is what was read from the tables, question by question */
  const unfolded = unfold(data).stats.slice(stats.length);
  b.questions.forEach((q, i) => {
    const u = unfolded[i] || {};
    if (['id', 'topic', 'area', 'text', 'value', 'year', 'org', 'who', 'ask', 'since', 'until'].some(k => u[k] !== q[k])) throw new Error(q.id + ': the folded bank does not unfold to it');
  });
  if (unfolded.length !== b.questions.length) throw new Error('the folded bank unfolds to another number of questions');
  return { text: '/* ROR Labs: the statistics of 오늘의 촉. Generated by tools/build-play.js. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORPlayData=data;}})(typeof self!=="undefined"?self:this,(' +
    unfold.toString() + ')(' + JSON.stringify(data) + '));\n', count: stats.length + b.questions.length, stats: unfold(data).stats };
}

/* pins the order as asked and says which pinned years the statistics would move (none: the build may be written) */
function lockOrder(stats, how, write) {
  const thisYear = Number(Core.dayKey(Date.now()).slice(0, 4));
  const lock = fs.existsSync(LOCK) ? JSON.parse(fs.readFileSync(LOCK, 'utf8')) : { years: {} };
  const next = pinned(lock.years, stats, thisYear, how);
  if (write && JSON.stringify(next) !== JSON.stringify(lock.years)) {
    fs.writeFileSync(LOCK, JSON.stringify({ note: 'The order of each year, pinned by tools/build-play.js: a digest of every day\'s questions. Do not edit by hand.', years: next }, null, 2) + '\n');
  }
  return movedYears(write ? next : lock.years, stats, thisYear);
}

if (require.main === module) {
  const built = build(), text = built.text, check = process.argv.includes('--check');
  const how = process.argv.includes('--lock-order=all') ? 'all' : process.argv.includes('--lock-order') ? 'later' : 'missing';
  const moved = lockOrder(built.stats, how, !check);
  if (moved.length) {
    process.stderr.write('the days of ' + moved.join(', ') + ' would change, so questions already asked would come again.\n' +
      'Give a new question "since": next year and a removed one "until": this year, or see the top of tools/build-play.js (--lock-order).\n');
    process.exit(1);
  }
  if (check) {
    const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (now !== text) { process.stderr.write('play-data.js is out of date: run node tools/build-play.js\n'); process.exit(1); }
  } else {
    fs.writeFileSync(OUT, text);
    process.stdout.write('play-data.js: ' + built.count + ' statistics\n');
  }
}

module.exports = { build, problems, unfold, orderDigest, movedYears, pinned, AREAS };
