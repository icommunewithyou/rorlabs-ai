/* 오늘의 촉: the order of a year stays as it was once its days have begun (tools/build-play.js, order-lock.json).
   A question added in the middle of a year joins the next year's order (since), one taken away stays until the year
   ends (until), and the build refuses statistics that would move the days of a pinned year. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Build = require('../build-play.js');
const Core = require('../../site/assets/ror-play-core.js');
const Data = require('../../site/assets/play-data.js');

const DAY = 86400000;
const yearDays = year => { const out = []; for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY) out.push(new Date(t).toISOString().slice(0, 10)); return out; };
const slide = (id, more) => Object.assign({ id, topic: id, area: 'M1', text: 'x', value: 40, unit: '%', year: 2026, measure: 'share', dim: null }, more);
const count = (id, value, more) => Object.assign({ id, area: 'M2', text: '한 해 ' + id, value, unit: '건', year: 2026, measure: 'count-year', dim: null }, more);
function bank() {
  const stats = [];
  for (let i = 0; i < 1200; i += 1) stats.push(slide('s-q' + i));
  for (let c = 0; c < 44; c += 1) stats.push(count('s-c' + c, Math.round(100 * Math.pow(1.35, c % 14)) + c));
  return stats;
}
const days = (stats, year) => yearDays(year).map(key => Core.dailySet(stats, key));
const asked = sets => new Set(sets.flatMap(set => set.flatMap(q => q.type === 'slide' ? [q.id] : [q.a, q.b])));

test('a question that joins next year leaves the days of this year as they were', () => {
  const stats = bank(), before = days(stats, 2027);
  const more = stats.slice(0, 500).concat([slide('s-new', { since: 2028 }), count('s-cnew', 5000, { since: 2028 })], stats.slice(500));
  assert.deepEqual(days(more, 2027), before);
  assert.ok(!asked(days(more, 2027)).has('s-cnew'));
  assert.ok(asked(days(more, 2028)).has('s-cnew'), 'and it is asked from its year on');
});

test('a question taken away is still asked until its last year ends, and not after', () => {
  const stats = bank(), before = days(stats, 2027);
  const gone = before[40][0].id, goneCount = before[40][1].a;
  const marked = stats.map(s => s.id === gone || s.id === goneCount ? Object.assign({}, s, { until: 2027 }) : s);
  assert.deepEqual(days(marked, 2027), before);
  const next = asked(days(marked, 2028));
  assert.ok(!next.has(gone) && !next.has(goneCount));
});

test('the digest of a year is the same for the same days and another once a day changes', () => {
  const stats = bank();
  assert.equal(Build.orderDigest(stats, 2027), Build.orderDigest(stats.slice(), 2027));
  assert.match(Build.orderDigest(stats, 2027), /^[0-9a-f]{64}$/);
  assert.notEqual(Build.orderDigest(stats, 2027), Build.orderDigest(stats, 2028));
  assert.notEqual(Build.orderDigest(stats, 2027), Build.orderDigest(stats.slice(1), 2027));
});

test('statistics that move a pinned year are named, a year that is over is not looked at', () => {
  const stats = bank(), pinned = { 2026: 'x'.repeat(64), 2027: Build.orderDigest(stats, 2027), 2028: Build.orderDigest(stats, 2028) };
  assert.deepEqual(Build.movedYears(pinned, stats, 2027), []);
  assert.deepEqual(Build.movedYears(pinned, stats.slice(1), 2027), ['2027', '2028']);
  assert.deepEqual(Build.movedYears(pinned, stats.concat([slide('s-new', { since: 2028 })]), 2027), ['2028'], 'a question for next year moves next year only');
});

test('pinning keeps a year that has begun unless told to, sets the years after it again, and adds a missing year', () => {
  const stats = bank(), d27 = Build.orderDigest(stats, 2027), d28 = Build.orderDigest(stats, 2028);
  assert.deepEqual(Build.pinned({}, stats, 2027, 'missing'), { 2027: d27, 2028: d28 });
  assert.deepEqual(Build.pinned({ 2027: 'old', 2028: 'old' }, stats, 2027, 'missing'), { 2027: 'old', 2028: 'old' });
  assert.deepEqual(Build.pinned({ 2027: 'old', 2028: 'old' }, stats, 2027, 'later'), { 2027: 'old', 2028: d28 });
  assert.deepEqual(Build.pinned({ 2026: 'past', 2027: 'old', 2028: 'old' }, stats, 2027, 'all'), { 2027: d27, 2028: d28 }, 'a year that is over is dropped');
});

test('a subject of the bank carries its first and last year to each of its questions', () => {
  const data = { areas: {}, stats: [], bank: { org: 'o', groups: { m: '남자' }, topics: [
    { k: 'a', a: 'M1', q: 'q는?', t: 'tttttt', y: 2026, p: '13세 이상', s: 2028, u: 2030, v: { all: 1, m: 2 } },
    { k: 'b', a: 'M1', q: 'q는?', t: 'tttttt', y: 2026, p: '13세 이상', v: { all: 3 } }] } };
  const out = Build.unfold(data).stats;
  assert.deepEqual(out.map(s => [s.id, s.since, s.until]), [['s-b-a-all', 2028, 2030], ['s-b-a-m', 2028, 2030], ['s-b-b-all', undefined, undefined]]);
});

test('a first or last year that is not a year is refused', () => {
  const ok = { id: 's-x', area: 'M1', text: '한 해 xxxxx', value: 1, unit: '건', year: 2026, org: 'o', url: 'https://x', measure: 'count-year', dim: null };
  assert.deepEqual(Build.problems(Object.assign({}, ok, { since: 2028, until: 2030 })), []);
  assert.equal(Build.problems(Object.assign({}, ok, { since: '2028' })).length, 1);
  assert.equal(Build.problems(Object.assign({}, ok, { until: 1999 })).length, 1);
});

test('the days of this year and the next are the pinned ones', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'play', 'order-lock.json'), 'utf8'));
  const thisYear = Number(Core.dayKey(Date.now()).slice(0, 4));
  assert.ok(Object.keys(lock.years).length >= 1);
  assert.deepEqual(Build.movedYears(lock.years, Data.stats, thisYear), [], 'see docs/play-stat-sources.md: 해 중간에 문제은행을 바꿀 때');
});
