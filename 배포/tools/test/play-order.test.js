/* 오늘의 촉: the order of a year. Every day takes the next questions of one shuffled order of the whole bank, so that
   a share question does not come back within the year once the bank is large enough (site/assets/ror-play-core.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../../site/assets/ror-play-core.js');

const DAY = 86400000;
const yearDays = year => { const out = []; for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY) out.push(new Date(t).toISOString().slice(0, 10)); return out; };

/* a made-up bank: topics with several groups each, and yearly counts spread over a wide range */
function bank(topics, groups, counts) {
  const stats = [];
  for (let t = 0; t < topics; t += 1) for (let g = 0; g < groups; g += 1) {
    stats.push({ id: 's-t' + t + '-g' + g, topic: 't' + t, area: 'M1', text: 'x', value: (t * 7 + g * 3) % 97 + 1, unit: '%', year: 2026, measure: 'share', dim: null });
  }
  for (let c = 0; c < counts; c += 1) stats.push({ id: 's-c' + c, area: 'M2', text: '한 해 c' + c, value: Math.round(100 * Math.pow(1.35, c % 14)) + c, unit: '건', year: 2026, measure: 'count-year', dim: null });
  return stats;
}

test('with 1,098 share questions or more, a year never asks one twice', () => {
  const stats = bank(100, 11, 40);
  [2027, 2028].forEach(year => {
    const seen = new Set();
    yearDays(year).forEach(key => Core.dailySet(stats, key).filter(q => q.type === 'slide').forEach(q => {
      assert.ok(!seen.has(q.id), key + ' asks ' + q.id + ' again');
      seen.add(q.id);
    }));
    assert.equal(seen.size, yearDays(year).length * 3);
  });
});

test('the same subject asked of another group stays at least a week away', () => {
  const stats = bank(100, 11, 40), last = {};
  yearDays(2027).forEach((key, day) => Core.dailySet(stats, key).filter(q => q.type === 'slide').forEach(q => {
    const topic = q.id.split('-')[1];
    if (last[topic] !== undefined) assert.ok(day - last[topic] >= 7, key + ' ' + topic + ' after ' + (day - last[topic]) + ' days');
    last[topic] = day;
  }));
});

test('two years do not go through the bank in the same order', () => {
  const stats = bank(100, 11, 40);
  assert.notDeepEqual(Core.dailySet(stats, '2027-03-01'), Core.dailySet(stats, '2028-03-01'));
  assert.deepEqual(Core.dailySet(stats, '2027-03-01'), Core.dailySet(stats, '2027-03-01'));
  assert.deepEqual(Core.dailySet(stats.slice(), '2027-03-01'), Core.dailySet(stats, '2027-03-01'), 'the same bank in another array gives the same day');
});

test('a pair of counts does not come back until the other fair pairs have had their turn', () => {
  const stats = bank(100, 11, 44), byId = Object.fromEntries(stats.map(s => [s.id, s])), seen = new Map();
  let fair = 0;
  const counts = stats.filter(s => s.measure === 'count-year');
  counts.forEach((a, i) => counts.slice(i + 1).forEach(b => { const r = Math.max(a.value, b.value) / Math.min(a.value, b.value); if (r >= 1.3 && r <= 40) fair += 1; }));
  yearDays(2027).forEach((key, day) => {
    const duels = Core.dailySet(stats, key).filter(q => q.type === 'duel');
    assert.equal(new Set(duels.flatMap(q => [q.a, q.b])).size, 4, key + ' uses a count twice');
    duels.forEach(q => {
      const r = Math.max(byId[q.a].value, byId[q.b].value) / Math.min(byId[q.a].value, byId[q.b].value);
      assert.ok(r >= 1.3 && r <= 40, key);
      const pair = [q.a, q.b].sort().join('|');
      if (seen.has(pair)) assert.ok(day - seen.get(pair) >= Math.floor(fair / 2) - 1, key + ' repeats ' + pair + ' after ' + (day - seen.get(pair)) + ' days');
      seen.set(pair, day);
    });
  });
  assert.ok(fair >= 365 * 2, 'this bank has enough pairs for a year: ' + fair);
  assert.equal(seen.size, 365 * 2, 'so no pair was asked twice');
});

test('a small bank still gives five fair questions every day, going round', () => {
  const stats = bank(4, 2, 6);
  yearDays(2027).slice(0, 60).forEach(key => {
    const set = Core.dailySet(stats, key), ids = set.flatMap(q => q.type === 'slide' ? [q.id] : [q.a, q.b]);
    assert.deepEqual(set.map(q => q.type), Core.SET);
    assert.equal(new Set(ids).size, ids.length, key);
  });
});
