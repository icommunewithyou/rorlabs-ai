/* 오늘의 촉: the answers kept day by day and the look back over a period (내 기록), in site/assets/ror-play-core.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../../site/assets/ror-play-core.js');

const DAY = 86400000;
const keyAt = (from, i) => new Date(Date.parse(from + 'T00:00:00Z') + i * DAY).toISOString().slice(0, 10);
const slide = (id, g, s, v) => Object.assign({ t: 's', id, g, s }, v === undefined ? {} : { v });
const duel = (a, b, p, s) => ({ t: 'd', a, b, p, s });
const FIVE = [slide('s-a', 40, 3, 41.2), duel('s-x', 's-y', 'a', 2), slide('s-b', 10, 0, 62), duel('s-x', 's-z', 'b', 0), slide('s-c', 55, 1, 44.5)];

function recordOf(keys) {
  return keys.reduce((rec, key) => FIVE.reduce((r, a) => Core.withAnswer(r, key, a, a.t === 's' ? Math.abs(a.g - a.v) : undefined), rec), Core.emptyRecord());
}

test('every day played stays in the record, for about ten years', () => {
  const keys = Array.from({ length: 400 }, (unused, i) => keyAt('2026-01-01', i));
  const rec = recordOf(keys);
  assert.equal(Object.keys(rec.days).length, 400);
  assert.deepEqual(Core.read(JSON.stringify(rec)), rec, 'and reads back as it was saved');
  assert.equal(Core.KEEP_DAYS, 3660);
  const many = { v: 1, stars: 0, streak: 0, best: 0, lastDone: null, years: {}, days: {} };
  for (let i = 0; i < Core.KEEP_DAYS + 25; i += 1) many.days[keyAt('2026-01-01', i)] = [FIVE[0]];
  const kept = Object.keys(Core.read(JSON.stringify(many)).days).sort();
  assert.equal(kept.length, Core.KEEP_DAYS);
  assert.equal(kept[0], keyAt('2026-01-01', 25), 'the oldest days are the ones let go');
});

test('a slide keeps the share it was scored against, and nothing else that is stored with it', () => {
  const stored = { v: 1, days: { '2026-12-26': [
    { t: 's', id: 's-a', g: 40, s: 3, v: 41.26, note: '<b>' }, { t: 's', id: 's-b', g: 40, s: 1, v: 'x' },
    { t: 's', id: 's-c', g: 40, s: 1, v: 400 }, { t: 's', id: 's-d', g: 40, s: 1, v: -1 }, { t: 'd', a: 's-x', b: 's-y', p: 'a', s: 2, v: 5 }
  ] } };
  assert.deepEqual(Core.read(JSON.stringify(stored)).days['2026-12-26'], [
    { t: 's', id: 's-a', g: 40, s: 3, v: 41.3 }, { t: 's', id: 's-b', g: 40, s: 1 }, { t: 's', id: 's-c', g: 40, s: 1 }, { t: 's', id: 's-d', g: 40, s: 1 },
    { t: 'd', a: 's-x', b: 's-y', p: 'a', s: 2 }
  ]);
});

test('one month, six months and one year end today and start the day after the same date back then', () => {
  assert.deepEqual(Core.span('1m', '2026-12-26'), { from: '2026-11-27', to: '2026-12-26' });
  assert.deepEqual(Core.span('6m', '2026-12-26'), { from: '2026-06-27', to: '2026-12-26' });
  assert.deepEqual(Core.span('1y', '2026-12-26'), { from: '2025-12-27', to: '2026-12-26' });
  assert.deepEqual(Core.span('1m', '2026-03-31'), { from: '2026-03-01', to: '2026-03-31' }, 'February has no 31st');
  assert.deepEqual(Core.span('1y', '2028-02-29'), { from: '2027-03-01', to: '2028-02-29' });
  assert.deepEqual(Core.span('1m', '2027-01-15'), { from: '2026-12-16', to: '2027-01-15' });
  assert.equal(Core.span('week', '2026-12-26'), null);
});

test('a period typed by hand is put in order, ends no later than today, and is refused when it is not two dates', () => {
  assert.deepEqual(Core.spanBetween('2026-12-01', '2026-12-10', '2026-12-26'), { from: '2026-12-01', to: '2026-12-10' });
  assert.deepEqual(Core.spanBetween('2026-12-10', '2026-12-01', '2026-12-26'), { from: '2026-12-01', to: '2026-12-10' });
  assert.deepEqual(Core.spanBetween('2026-12-20', '2027-03-01', '2026-12-26'), { from: '2026-12-20', to: '2026-12-26' });
  assert.equal(Core.spanBetween('2027-01-01', '2027-03-01', '2026-12-26'), null, 'all of it is still to come');
  assert.equal(Core.spanBetween('', '2026-12-10', '2026-12-26'), null);
  assert.equal(Core.spanBetween('2026-02-30', '2026-12-10', '2026-12-26'), null, 'not a day of the calendar');
  assert.equal(Core.spanBetween('2026-12-01', { toString: 1 }, '2026-12-26'), null);
});

test('the look back lists the days of the period, the newest first', () => {
  const rec = recordOf(['2026-10-01', '2026-11-27', '2026-12-01', '2026-12-26']);
  const month = Core.span('1m', '2026-12-26');
  assert.deepEqual(Core.history(rec, month.from, month.to).map(d => d.key), ['2026-12-26', '2026-12-01', '2026-11-27']);
  assert.deepEqual(Core.history(rec, '2026-10-01', '2026-10-01')[0].answers, rec.days['2026-10-01']);
  assert.deepEqual(Core.history(rec, '2026-10-02', '2026-11-26'), []);
});

test('the tally counts what was solved and what was right: a slide within 15 points, a duel picked right', () => {
  const rec = recordOf(['2026-12-25', '2026-12-26']);
  const half = Core.withAnswer(rec, '2026-12-27', FIVE[0], 1.2);
  assert.deepEqual(Core.tally(Core.history(half, '2026-12-01', '2026-12-31')), {
    days: 3, solved: 11, right: 7, wrong: 4, stars: 15,
    slides: 7, slideRight: 5, duels: 4, duelRight: 2, runs: 0, miss: 18.4
  });
  assert.deepEqual(Core.tally([]), { days: 0, solved: 0, right: 0, wrong: 0, stars: 0, slides: 0, slideRight: 0, duels: 0, duelRight: 0, runs: 0, miss: null });
  const old = [{ key: '2026-12-01', answers: [slide('s-a', 40, 2)] }];
  assert.equal(Core.tally(old).miss, null, 'an answer stored without its real share adds nothing to the mean miss');
});

/* ---------------- 연승 도전: its answers are kept by day too, apart from the day's five */
const won = (a, b) => duel(a, b, 'a', 1), lost = (a, b) => duel(a, b, 'b', 0);

test('an answer of 연승 도전 is kept under its day, and moves neither the stars nor the day\'s five', () => {
  const day = recordOf(['2026-12-26']);
  const rec = Core.withRun(Core.withRun(day, '2026-12-26', won('s-x', 's-y')), '2026-12-26', lost('s-x', 's-z'));
  assert.deepEqual(rec.runs, { '2026-12-26': [won('s-x', 's-y'), lost('s-x', 's-z')] });
  assert.deepEqual([rec.stars, rec.streak, rec.best, rec.days, rec.years], [day.stars, day.streak, day.best, day.days, day.years]);
  assert.deepEqual(day.runs, {}, 'the record given is not changed');
  assert.deepEqual(Core.read(JSON.stringify(rec)), rec, 'and it reads back as it was saved');
  assert.deepEqual(Core.emptyRecord().runs, {});
  assert.deepEqual(Core.read(JSON.stringify({ v: 1, stars: 3 })).runs, {}, 'a record of before has none');
  const later = Core.withAnswer(Core.withRun(Core.emptyRecord(), '2026-12-27', won('s-x', 's-y')), '2026-12-27', FIVE[0], 1.2);
  assert.equal(later.runs['2026-12-27'].length, 1, 'answering the day\'s question keeps them');
});

test('only pairs are kept as answers of 연승 도전, whatever else is stored there', () => {
  const stored = { v: 1, runs: { '2026-12-26': [won('s-x', 's-y'), slide('s-a', 40, 3, 41), null, { t: 'd', a: '<b>', b: 's-y', p: 'a', s: 1 }, { t: 'd', a: 's-x', b: 's-y', p: 'a', s: 1, note: 'x' }],
    'not-a-day': [won('s-x', 's-y')], '2026-12-27': 'x', '2026-12-28': [] } };
  assert.deepEqual(Core.read(JSON.stringify(stored)).runs, { '2026-12-26': [won('s-x', 's-y'), won('s-x', 's-y')] });
  assert.deepEqual(Core.read(JSON.stringify({ v: 1, runs: [1, 2] })).runs, {});
});

test('a day keeps a set number of them and the record a set number in all, letting the oldest days go', () => {
  assert.deepEqual([Core.RUNS_A_DAY, Core.RUNS_KEPT], [200, 6000]);
  let rec = Core.emptyRecord();
  for (let i = 0; i < Core.RUNS_A_DAY + 5; i += 1) rec = Core.withRun(rec, '2026-12-26', i % 2 ? won('s-x', 's-y') : lost('s-x', 's-z'));
  assert.equal(rec.runs['2026-12-26'].length, Core.RUNS_A_DAY);
  const many = { v: 1, runs: {} };
  for (let d = 0; d < 40; d += 1) many.runs[keyAt('2026-01-01', d)] = Array.from({ length: Core.RUNS_A_DAY }, () => won('s-x', 's-y'));
  const kept = Core.read(JSON.stringify(many)).runs, keys = Object.keys(kept).sort();
  assert.equal(keys.length, 30, '30 days of 200');
  assert.equal(keys[0], keyAt('2026-01-01', 10), 'the oldest days are the ones let go');
  const added = Core.withRun(Core.read(JSON.stringify(many)), keyAt('2026-01-01', 40), won('s-x', 's-y'));
  assert.equal(Object.keys(added.runs).sort()[0], keyAt('2026-01-01', 11), 'one more answer lets the oldest day go');
  assert.equal(added.runs[keyAt('2026-01-01', 40)].length, 1);
  /* a small day older than a day that did not fit is not kept in its place: what is kept has no hole in it */
  const holed = { v: 1, runs: { '2025-06-01': [won('s-x', 's-y')] } };
  for (let d = 0; d < 31; d += 1) holed.runs[keyAt('2026-01-01', d)] = Array.from({ length: Core.RUNS_A_DAY }, () => won('s-x', 's-y'));
  assert.deepEqual(Object.keys(Core.read(JSON.stringify(holed)).runs).sort()[0], keyAt('2026-01-01', 1));
});

test('answers of 연승 도전 stored under a day later than today are let go, so they cannot push today out', () => {
  const ahead = { v: 1, runs: {} };
  for (let d = 1; d <= 30; d += 1) ahead.runs[keyAt('2026-12-26', d)] = Array.from({ length: Core.RUNS_A_DAY }, () => won('s-x', 's-y'));
  const rec = Core.withRun(Core.read(JSON.stringify(ahead)), '2026-12-26', lost('s-x', 's-z'));
  assert.deepEqual(rec.runs, { '2026-12-26': [lost('s-x', 's-z')] });
});

test('the look back gives each day its five and its 연승 도전 answers, and a day that has only the second', () => {
  const rec = Core.withRun(Core.withRun(recordOf(['2026-12-25']), '2026-12-25', won('s-x', 's-y')), '2026-12-26', lost('s-x', 's-z'));
  assert.deepEqual(Core.history(rec, '2026-12-01', '2026-12-31'), [
    { key: '2026-12-26', answers: [], runs: [lost('s-x', 's-z')] },
    { key: '2026-12-25', answers: FIVE, runs: [won('s-x', 's-y')] }
  ]);
  assert.deepEqual(Core.history(rec, '2026-12-26', '2026-12-26').map(d => d.key), ['2026-12-26']);
  assert.deepEqual(Core.history(recordOf(['2026-12-25']), '2026-12-25', '2026-12-25')[0].runs, []);
});

test('the tally counts the answers of 연승 도전 as solved, right or wrong, and gives them no stars', () => {
  const rec = Core.withRun(Core.withRun(Core.withRun(recordOf(['2026-12-25']), '2026-12-25', won('s-x', 's-y')), '2026-12-25', won('s-y', 's-z')), '2026-12-26', lost('s-x', 's-z'));
  assert.deepEqual(Core.tally(Core.history(rec, '2026-12-01', '2026-12-31')), {
    days: 2, solved: 8, right: 5, wrong: 3, stars: 6,
    slides: 3, slideRight: 2, duels: 5, duelRight: 3, runs: 3, miss: 21.2
  });
});
