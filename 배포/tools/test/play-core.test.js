/* 오늘의 촉 (site/play.html): the rules in site/assets/ror-play-core.js and the statistics it is given. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');
const Core = require('../../site/assets/ror-play-core.js');
const Data = require('../../site/assets/play-data.js');

const byId = Object.fromEntries(Data.stats.map(s => [s.id, s]));
const KST_NOON = Date.UTC(2026, 11, 26, 3, 0, 0);   /* 2026-12-26 12:00 in Korea */

function days(from, n) {
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(Core.dayKey(from + i * 86400000));
  return out;
}
function playDay(record, key, stars) {
  return Core.dailySet(Data.stats, key).reduce((rec, q) => q.type === 'slide'
    ? Core.withAnswer(rec, key, { t: 's', id: q.id, g: 50, s: stars }, 4.5)
    : Core.withAnswer(rec, key, { t: 'd', a: q.a, b: q.b, p: 'a', s: stars }), record);
}

test('the built statistics file matches its sources', () => {
  const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'build-play.js'), '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('every statistic the game can ask has its short question', () => {
  Core.slidePool(Data.stats).forEach(s => { assert.ok(s.who && s.ask, s.id); assert.ok(s.value >= 0 && s.value <= 100, s.id); });
  Core.duelPool(Data.stats).forEach(s => assert.ok(s.name, s.id));
  assert.ok(Core.slidePool(Data.stats).length >= 30);
  assert.ok(Core.duelPool(Data.stats).length >= 20);
});

test('every area has share questions, and there are enough that answers are not learned by heart in a season', () => {
  const slides = Core.slidePool(Data.stats);
  Object.keys(Data.areas).forEach(area => assert.ok(slides.filter(s => s.area === area).length >= 2, area));
  assert.ok(slides.length >= 70, String(slides.length));
});

test('the day changes at midnight in Korea', () => {
  assert.equal(Core.dayKey(Date.UTC(2026, 11, 26, 14, 59, 59)), '2026-12-26');
  assert.equal(Core.dayKey(Date.UTC(2026, 11, 26, 15, 0, 0)), '2026-12-27');
  assert.equal(Core.dayBefore('2027-01-01'), '2026-12-31');
  assert.equal(Core.dayBefore('2028-03-01'), '2028-02-29');
});

test('a day gives everyone the same five questions', () => {
  assert.deepEqual(Core.dailySet(Data.stats, '2026-12-26'), Core.dailySet(Data.stats, '2026-12-26'));
  assert.notDeepEqual(Core.dailySet(Data.stats, '2026-12-26'), Core.dailySet(Data.stats, '2026-12-27'));
});

test('two years of days all give a fair set', () => {
  days(KST_NOON, 730).forEach(key => {
    const set = Core.dailySet(Data.stats, key), seen = new Set();
    assert.deepEqual(set.map(q => q.type), Core.SET, key);
    set.forEach(q => {
      const ids = q.type === 'slide' ? [q.id] : [q.a, q.b];
      ids.forEach(id => { assert.ok(byId[id], key + ' ' + id); assert.ok(!seen.has(id), key + ' repeats ' + id); seen.add(id); });
      if (q.type !== 'duel') return;
      const r = Core.scoreDuel('a', byId[q.a], byId[q.b]).times;
      assert.ok(r >= 1.3 && r <= 40, key + ' ratio ' + r);
    });
  });
});

test('연승 도전 never repeats the pair just shown', () => {
  let last = null, n = 0;
  const rand = Core.rng('run');
  for (; n < 300; n += 1) {
    const q = Core.nextDuel(Data.stats, rand, last);
    assert.ok(byId[q.a] && byId[q.b] && q.a !== q.b);
    if (last) assert.ok(![last.a, last.b].includes(q.a) && ![last.a, last.b].includes(q.b));
    last = q;
  }
});

test('a slide earns stars by how close the guess is', () => {
  assert.deepEqual(Core.scoreSlide(49, 48.6), { diff: 0.4, over: true, stars: 3 });
  assert.equal(Core.scoreSlide(45.6, 48.6).stars, 3);
  assert.equal(Core.scoreSlide(45, 48.6).stars, 2);
  assert.equal(Core.scoreSlide(40.6, 48.6).stars, 2);
  assert.equal(Core.scoreSlide(40, 48.6).stars, 1);
  assert.equal(Core.scoreSlide(33.6, 48.6).stars, 1);
  assert.deepEqual(Core.scoreSlide(30, 48.6), { diff: 18.6, over: false, stars: 0 });
});

test('a duel earns more when the two are close', () => {
  assert.deepEqual(Core.scoreDuel('a', { value: 200 }, { value: 100 }), { right: true, larger: 'a', times: 2, stars: 3 });
  assert.equal(Core.scoreDuel('b', { value: 100 }, { value: 500 }).stars, 2);
  assert.deepEqual(Core.scoreDuel('b', { value: 200 }, { value: 100 }), { right: false, larger: 'a', times: 2, stars: 0 });
});

test('the ranks run from 18급 to 9단 and take years to finish', () => {
  assert.deepEqual(Core.rankOf(0), { index: 0, name: '18급', next: '17급', into: 0, need: 8 });
  assert.equal(Core.rankOf(7).name, '18급');
  assert.equal(Core.rankOf(8).name, '17급');
  assert.equal(Core.rankOf(679).name, '2급');
  assert.equal(Core.rankOf(680).name, '1급');
  assert.equal(Core.rankOf(980).name, '1단');
  assert.equal(Core.rankOf(8779).name, '8단');
  assert.deepEqual(Core.rankOf(8780), { index: 26, name: '9단', next: null, into: 0, need: 0 });
  assert.equal(Core.rankOf(1e7).name, '9단');
  assert.equal(Core.rankOf(-5).name, '18급');
  let total = 0, r;
  while ((r = Core.rankOf(total)).next) total += r.need - r.into;
  assert.equal(total, 8780, 'the stars that 9단 takes');
  assert.ok(total / (Core.SET.length * 3) > 365, 'even a perfect player needs more than a year');
});

test('answers add up, and the fifth one closes the day', () => {
  const empty = Core.emptyRecord();
  const one = Core.withAnswer(empty, '2026-12-26', { t: 's', id: 's-lonely', g: 40, s: 2 }, 6.2);
  assert.deepEqual(empty, Core.emptyRecord(), 'the record given is not changed');
  assert.equal(one.stars, 2);
  assert.equal(Core.isDone(one, '2026-12-26'), false);
  assert.equal(one.streak, 0);
  const done = playDay(empty, '2026-12-26', 2);
  assert.equal(done.stars, 10);
  assert.equal(Core.isDone(done, '2026-12-26'), true);
  assert.equal(done.streak, 1);
  assert.equal(done.lastDone, '2026-12-26');
  assert.equal(Core.starsOf(Core.answersOf(done, '2026-12-26')), 10);
  assert.equal(playDay(done, '2026-12-26', 3), done, 'a closed day takes no more answers');
});

test('the streak grows on the next day and starts again after a gap', () => {
  const two = playDay(playDay(Core.emptyRecord(), '2026-12-26', 1), '2026-12-27', 1);
  assert.equal(two.streak, 2);
  assert.equal(Core.streakNow(two, '2026-12-27'), 2);
  assert.equal(Core.streakNow(two, '2026-12-28'), 2, 'still alive on the day after');
  assert.equal(Core.streakNow(two, '2026-12-29'), 0);
  assert.equal(playDay(two, '2026-12-30', 1).streak, 1);
});

test('every calendar year keeps its own line', () => {
  let rec = Core.emptyRecord();
  ['2026-12-30', '2026-12-31', '2027-01-01'].forEach(key => { rec = playDay(rec, key, 3); });
  assert.deepEqual(Core.rings(rec), [
    { year: 2026, stars: 30, days: 2, miss: 4.5 },
    { year: 2027, stars: 15, days: 1, miss: 4.5 }
  ]);
  assert.equal(rec.streak, 3, 'the streak crosses the new year');
});

test('the days played are kept in full next to the yearly lines', () => {
  let rec = Core.emptyRecord();
  days(KST_NOON, 40).forEach(key => { rec = playDay(rec, key, 1); });
  assert.equal(Object.keys(rec.days).length, 40);
  assert.equal(rec.stars, 200);
  assert.equal(Core.rings(rec).reduce((n, y) => n + y.days, 0), 40);
  assert.deepEqual(Core.read(JSON.stringify(rec)), rec, 'the record reads back as it was saved');
});

test('a damaged record reads as an empty or cleaned one', () => {
  assert.deepEqual(Core.read(null), Core.emptyRecord());
  assert.deepEqual(Core.read('{nope'), Core.emptyRecord());
  assert.deepEqual(Core.read('{"v":2,"stars":50}'), Core.emptyRecord());
  const rec = Core.read(JSON.stringify({
    v: 1, stars: -4, streak: 'many', best: 3.5, lastDone: '<b>', extra: 'x',
    days: { '2026-12-26': [{ t: 's', id: 's-lonely', g: 400, s: 3 }], 'bad': [], '2026-12-25': [{ t: 'd', a: 's-fires', b: 's-wildfires', p: 'a', s: 9 }] },
    years: { '2026': { stars: 12, days: 999, slides: 'x', off: 3 }, 'abcd': { stars: 1 } }
  }));
  assert.deepEqual(rec, {
    v: 1, stars: 0, streak: 0, best: 0, lastDone: null,
    days: { '2026-12-25': [{ t: 'd', a: 's-fires', b: 's-wildfires', p: 'a', s: 0 }] },
    runs: {}, years: { '2026': { stars: 12, days: 0, slides: 0, off: 3 } }
  });
});

test('the best run only moves up', () => {
  const rec = Core.withBest(Core.emptyRecord(), 5);
  assert.equal(rec.best, 5);
  assert.equal(Core.withBest(rec, 3), rec);
  assert.equal(Core.withBest(rec, 9).best, 9);
});

test('the lean of a day is the mean of guess minus real over its slides', () => {
  const stats = { x: { value: 20 }, y: { value: 50 } };
  assert.equal(Core.lean([{ t: 's', id: 'x', g: 30, s: 1 }, { t: 's', id: 'y', g: 44, s: 2 }, { t: 'd', a: 'x', b: 'y', p: 'a', s: 0 }], stats), 2);
  assert.equal(Core.lean([{ t: 'd', a: 'x', b: 'y', p: 'a', s: 0 }], stats), null);
});

test('the lean of a day goes by the share kept with the answer, as its row does', () => {
  const stats = { x: { value: 60 } };
  assert.equal(Core.lean([{ t: 's', id: 'x', g: 50, s: 2, v: 40 }], stats), 10, 'the value has changed since: the guess was high then');
  assert.equal(Core.lean([{ t: 's', id: 's-gone', g: 50, s: 2, v: 40 }], stats), 10, 'and a question that is gone still counts');
});

test('days stored later than today never push today out', () => {
  let ahead = Core.emptyRecord();
  days(KST_NOON + 86400000, 14).forEach(key => { ahead = playDay(ahead, key, 1); });
  assert.equal(Object.keys(ahead.days).length, 14);
  const one = Core.withAnswer(ahead, '2026-12-26', { t: 's', id: 's-lonely', g: 40, s: 2 }, 6);
  assert.equal(Core.answersOf(one, '2026-12-26').length, 1, 'the answer of today is kept');
  assert.equal(one.stars, ahead.stars + 2);
  assert.equal(playDay(ahead, '2026-12-26', 1).stars, ahead.stars + 5, 'and the day can be finished once');
});

test('an answer leaves the record it was given as it was', () => {
  const before = playDay(Core.emptyRecord(), '2026-12-25', 2), copy = JSON.parse(JSON.stringify(before));
  Core.withAnswer(before, '2026-12-26', { t: 's', id: 's-lonely', g: 40, s: 2 }, 6);
  Core.withBest(before, 9);
  assert.deepEqual(before, copy);
});

test('stored fields of the wrong kind cannot make reading throw', () => {
  const odd = { toString: 1, valueOf: 1 };
  const rec = Core.read(JSON.stringify({
    v: 1, stars: 3, lastDone: odd,
    days: { '2026-12-26': [{ t: 's', id: odd, g: 10, s: 1 }], '2026-12-25': [{ t: 'd', a: odd, b: 's-fires', p: 'a', s: 1 }] },
    runs: { '2026-12-26': [{ t: 'd', a: odd, b: 's-fires', p: 'a', s: 1 }, odd], '2026-12-25': odd },
    years: { '2026': odd }
  }));
  assert.deepEqual(rec, { v: 1, stars: 3, streak: 0, best: 0, lastDone: null, days: {}, runs: {}, years: { '2026': { stars: 0, days: 0, slides: 0, off: 0 } } });
});

test('a record of a newer version is told apart from a damaged one', () => {
  assert.equal(Core.isNewer('{"v":2,"stars":50}'), true);
  assert.equal(Core.isNewer('{"v":1}'), false);
  assert.equal(Core.isNewer('{nope'), false);
  assert.equal(Core.isNewer(null), false);
  assert.equal(Core.isNewer('[2]'), false);
});

/* ---------------- the yearly season: every year its own 단, earned by how close the slides were */
function yearLine(days, miss) { return { stars: days * 9, days: days, slides: days * 3, off: Math.round(days * 3 * miss * 10) }; }
function recordOf(years) { return Core.read(JSON.stringify({ v: 1, stars: 0, years: years })); }

test('the 단 of a year comes from the mean miss, once twenty days are played', () => {
  assert.deepEqual(Core.seasonOf({ year: 2026, stars: 171, days: 19, miss: 2 }), { year: 2026, days: 19, miss: 2, dan: null, left: 1, next: null });
  assert.deepEqual(Core.seasonOf({ year: 2026, stars: 180, days: 20, miss: 2 }), { year: 2026, days: 20, miss: 2, dan: 9, left: 0, next: null });
  assert.deepEqual(Core.seasonOf({ year: 2026, stars: 180, days: 20, miss: 21.2 }), { year: 2026, days: 20, miss: 21.2, dan: 1, left: 0, next: 17 });
  [[17, 2], [13, 3], [10, 4], [8, 5], [6.5, 6], [5, 7], [4, 8], [3, 9]].forEach(([miss, dan]) => {
    assert.equal(Core.seasonOf({ year: 2026, days: 200, miss: miss }).dan, dan, 'at ' + miss);
    assert.equal(Core.seasonOf({ year: 2026, days: 200, miss: miss + 0.1 }).dan, dan - 1, 'just over ' + miss);
  });
  assert.equal(Core.seasonOf({ year: 2026, days: 200, miss: 6.4 }).next, 5, 'the miss that the next 단 asks for');
  assert.equal(Core.seasonOf({ year: 2026, days: 40, miss: null }).dan, null, 'a year with no slide has no 단');
});

test('a season stands next to the year before it', () => {
  const s = Core.season(recordOf({ '2025': yearLine(248, 7.8), '2026': yearLine(98, 6) }), 2026);
  assert.equal(s.now.dan, 6);
  assert.equal(s.last.dan, 5);
  assert.equal(s.gap, 1.8, 'closer than last year by this many points');
  assert.equal(Core.season(recordOf({ '2025': yearLine(248, 6), '2026': yearLine(98, 7.8) }), 2026).gap, -1.8);
});

test('a first year, an empty year and a thin last year have nothing to stand next to', () => {
  const first = Core.season(recordOf({ '2026': yearLine(30, 9) }), 2026);
  assert.equal(first.last, null);
  assert.equal(first.gap, null);
  assert.deepEqual(Core.season(Core.emptyRecord(), 2027), { now: { year: 2027, days: 0, miss: null, dan: null, left: 20, next: null }, last: null, gap: null });
  const newYear = Core.season(recordOf({ '2026': yearLine(300, 5) }), 2027);
  assert.equal(newYear.now.days, 0);
  assert.equal(newYear.last.dan, 7, 'last year is still shown on the first day of a new one');
  assert.equal(newYear.gap, null);
  const thin = Core.season(recordOf({ '2025': yearLine(3, 2), '2026': yearLine(50, 6) }), 2026);
  assert.equal(thin.last.dan, null);
  assert.equal(thin.gap, null, 'three days of last year are not a year to beat');
  assert.equal(Core.season(recordOf({ '2024': yearLine(200, 5), '2026': yearLine(50, 6) }), 2026).last, null, 'a skipped year is not last year');
});

test('the next question is the day\'s set in order while the statistics stay as they were', () => {
  for (const key of days(KST_NOON, 30)) {
    const set = Core.dailySet(Data.stats, key);
    let rec = Core.emptyRecord();
    set.forEach((q, at) => {
      assert.deepEqual(Core.questionAfter(Data.stats, key, Core.answersOf(rec, key)), q, key + ' #' + at);
      rec = q.type === 'slide' ? Core.withAnswer(rec, key, { t: 's', id: q.id, g: 50, s: 1 }, 4) : Core.withAnswer(rec, key, { t: 'd', a: q.a, b: q.b, p: 'a', s: 2 });
    });
  }
});

test('a statistic answered earlier that day is not asked again when the statistics changed in between', () => {
  for (const key of days(KST_NOON, 60)) {
    const set = Core.dailySet(Data.stats, key);
    /* as if an older list had already asked, as questions 1 and 2, what today's list holds for questions 3 and 4 */
    const done = [{ t: 's', id: set[2].id, g: 50, s: 1 }, { t: 'd', a: set[3].a, b: set[3].b, p: 'a', s: 2 }];
    const seen = [set[2].id, set[3].a, set[3].b], later = [set[4].id];
    const third = Core.questionAfter(Data.stats, key, done);
    assert.equal(third.type, 'slide');
    assert.ok(!seen.includes(third.id) && !later.includes(third.id), key + ' slide ' + third.id);
    const fourth = Core.questionAfter(Data.stats, key, done.concat([{ t: 's', id: third.id, g: 50, s: 1 }]));
    assert.equal(fourth.type, 'duel');
    assert.ok(!seen.includes(fourth.a) && !seen.includes(fourth.b), key + ' duel');
    const r = Math.max(byId[fourth.a].value, byId[fourth.b].value) / Math.min(byId[fourth.a].value, byId[fourth.b].value);
    assert.ok(fourth.a !== fourth.b && r >= 1.3 && r <= 40, key + ' a fair pair');
    assert.deepEqual(Core.questionAfter(Data.stats, key, done), third, 'the same on every look');
  }
});

test('a day half answered on 31 December stays in the old year, and the new year starts its own line', () => {
  const eve = '2026-12-31', first = '2027-01-01';
  let rec = playDay(Core.emptyRecord(), '2026-12-30', 2);
  Core.dailySet(Data.stats, eve).slice(0, 2).forEach((q) => {
    rec = q.type === 'slide' ? Core.withAnswer(rec, eve, { t: 's', id: q.id, g: 50, s: 3 }, 1) : Core.withAnswer(rec, eve, { t: 'd', a: q.a, b: q.b, p: 'a', s: 2 });
  });
  assert.equal(rec.years['2026'].days, 1, 'the half day is not a day played');
  rec = playDay(rec, first, 1);
  assert.equal(rec.years['2026'].days, 1);
  assert.equal(rec.years['2026'].stars, 10 + 5);
  assert.deepEqual([rec.years['2027'].days, rec.years['2027'].stars], [1, 5]);
  assert.equal(Core.streakNow(rec, first), 1, '31 December was not finished, so the streak starts again');
});
