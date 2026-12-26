/* 오늘의 촉: 내 기록, the screen that looks back over the answers kept on this device (site/assets/ror-play-history.js,
   opened from ror-play-ui.js). The document is made up: see play-fake-page.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { page, walk, Core, Data, TODAY } = require('./play-fake-page.js');

const slides = Core.slidePool(Data.stats), duels = Core.duelPool(Data.stats);
const S = slides[0], S2 = slides[1], A = duels[0], B = duels.find(d => d.value !== duels[0].value && d.id !== duels[0].id);
const BIG = A.value >= B.value ? 'a' : 'b';
/* five answers: two slides right (one stored with its real share), one slide wrong, one duel right, one duel wrong */
const FIVE = [
  { t: 's', id: S.id, g: 40, s: 3, v: 41.2 }, { t: 'd', a: A.id, b: B.id, p: BIG, s: 2 },
  { t: 's', id: S2.id, g: 10, s: 0, v: 62 }, { t: 'd', a: A.id, b: B.id, p: BIG === 'a' ? 'b' : 'a', s: 0 }, { t: 's', id: S.id, g: 55, s: 1 }
];
const stored = days => JSON.stringify({ v: 1, stars: 0, streak: 0, lastDone: null, best: 0, years: {}, days: Object.fromEntries(days.map(k => [k, FIVE])) });
const pressed = p => walk(p.root).filter(n => n.tag === 'button' && n.attrs['aria-pressed'] === 'true').map(n => n.text);
const dates = p => walk(p.root).filter(n => n.tag === 'h2' && n.className === 'pl-log-date').map(n => n.text.match(/\d{4}-\d\d-\d\d/)[0]);
const cells = p => Object.fromEntries(walk(p.root).filter(n => n.className === 'pl-log-cell').map(n => [n.children[0].text, n.children[1].text]));

test('the button under the page opens 내 기록 on the last month, and 돌아가기 goes back to the question', () => {
  const p = page({ stored: stored(['2026-12-20']) });
  assert.equal(p.log.hidden, false, 'shown once the script runs');
  p.log.click();
  assert.ok(p.texts().includes('내 기록'));
  assert.deepEqual(pressed(p), ['1개월']);
  assert.deepEqual(dates(p), ['2026-12-20']);
  assert.deepEqual(cells(p), { '푼 문제': '5개', '맞힌 문제': '3개', '틀린 문제': '2개', '정답률': '60%' });
  assert.equal(p.calls.set, 0, 'looking writes nothing');
  p.button('돌아가기').click();
  assert.equal(p.last().o.stat.id, Core.dailySet(Data.stats, TODAY)[0].id);
});

test('a finished day offers 내 기록 보기 next to its result', () => {
  const p = page();
  for (let i = 0; i < 5; i += 1) p.answer();
  p.button('내 기록 보기').click();
  assert.deepEqual(dates(p), [TODAY]);
  assert.equal(cells(p)['푼 문제'], '5개');
  p.button('돌아가기').click();
  assert.ok(p.button('결과 복사'), 'back at the result');
});

test('each answer is a row that says what was asked, what was picked, what was real and whether it counted', () => {
  const p = page({ stored: stored(['2026-12-20']) });
  p.log.click();
  const texts = p.texts();
  assert.ok(texts.some(t => t.startsWith(S.who + ': ')), 'the group the share is of');
  assert.ok(texts.includes('맞힘 · 내 촉 40%, 실제 41.2%'), 'the share stored with the answer, not today\'s');
  assert.ok(texts.includes('틀림 · 내 촉 10%, 실제 62%'));
  assert.ok(texts.includes('맞힘 · 내 촉 55%, 실제 ' + S.value + '%'), 'an answer stored without its share shows today\'s');
  const big = A.value >= B.value ? A : B;
  assert.ok(texts.includes('맞힘 · ' + big.name + ' 쪽이 더 많아요'));
  assert.ok(texts.includes('틀림 · ' + big.name + ' 쪽이 더 많아요'));
  assert.ok(texts.some(t => t.includes('15%p 안이면 맞힌 것')), 'what counts as right is said');
  assert.ok(texts.some(t => t.includes('평균 26.6%p')), 'the mean miss of the slides that kept their share');
});

test('six months and a year widen the period, and each press says the tally aloud', () => {
  const p = page({ stored: stored(['2026-12-20', '2026-09-01', '2026-02-01', '2024-05-05']) });
  p.log.click();
  assert.deepEqual(dates(p), ['2026-12-20']);
  p.button('6개월').click();
  assert.deepEqual(pressed(p), ['6개월']);
  assert.deepEqual(dates(p), ['2026-12-20', '2026-09-01']);
  assert.equal(p.live.text, '푼 문제 10개, 맞힌 문제 6개, 틀린 문제 4개');
  p.button('1년').click();
  assert.deepEqual(dates(p), ['2026-12-20', '2026-09-01', '2026-02-01']);
  assert.equal(cells(p)['푼 문제'], '15개');
});

test('a period set by hand shows its days, in either order, and asks again when a date is missing', () => {
  const p = page({ stored: stored(['2026-12-20', '2024-05-05', '2024-05-20']) });
  p.log.click();
  const own = walk(p.root).find(n => n.className === 'pl-log-own');
  assert.equal(own.hidden, true, 'the two dates stay away until asked for');
  p.button('기간 지정').click();
  assert.equal(own.hidden, false);
  const [from, to] = p.inputs();
  assert.deepEqual([from.attrs.type, from.attrs.max], ['date', TODAY]);
  assert.deepEqual([from.value, to.value], ['2026-11-27', TODAY], 'it starts from the month that was showing');
  from.value = '2024-05-31'; to.value = '2024-05-01';
  from.on.change[0]();
  assert.deepEqual(dates(p), ['2024-05-20', '2024-05-05']);
  assert.ok(p.texts().includes('2024년 2024-05-01부터 2024년 2024-05-31까지'));
  from.value = '';
  from.on.change[0]();
  assert.ok(p.texts().includes('볼 기간의 첫 날과 끝 날을 골라 주세요.'));
  assert.equal(p.live.text, '볼 기간의 첫 날과 끝 날을 골라 주세요.', 'and it is said aloud, in place of the last tally');
  assert.deepEqual(dates(p), []);
});

test('with a record of today only, both dates can still be set to any day up to today', () => {
  const p = page({ stored: stored([TODAY]) });
  p.log.click();
  p.button('기간 지정').click();
  const [from, to] = p.inputs();
  /* a first day of the record as the earliest day left one day to pick, and the day it starts from below it */
  [from, to].forEach(f => { assert.ok(!f.min && !f.attrs.min, 'no earliest day'); assert.equal(f.attrs.max, TODAY); });
  assert.deepEqual([from.value, to.value], ['2026-11-27', TODAY]);
  assert.deepEqual(dates(p), [TODAY]);
  from.value = '2026-12-01'; to.value = '2026-12-10';
  to.on.change[0]();
  assert.ok(p.texts().includes('이 기간에 푼 문제가 없어요.'));
});

test('a period with nothing in it says so', () => {
  const p = page({ stored: stored(['2024-05-05']) });
  p.log.click();
  assert.ok(p.texts().includes('이 기간에 푼 문제가 없어요.'));
  assert.deepEqual(cells(p), {});
});

test('a long period is drawn twenty days at a time', () => {
  const keys = Array.from({ length: 45 }, (unused, i) => new Date(Date.UTC(2026, 10, 1) + i * 86400000).toISOString().slice(0, 10));
  const p = page({ stored: stored(keys) });
  p.log.click();
  p.button('6개월').click();
  assert.equal(dates(p).length, 20);
  assert.equal(cells(p)['푼 문제'], '225개', 'the tally is of the whole period');
  p.button('이전 날 더 보기').click();
  assert.equal(dates(p).length, 40);
  const heads = walk(p.root).filter(n => n.tag === 'h2' && n.className === 'pl-log-date');
  assert.deepEqual(heads.map(h => h.focused || 0).map((n, i) => n ? i : -1).filter(i => i >= 0), [20], 'the keyboard lands on the first day that was added');
  assert.equal(heads[20].tabIndex, -1);
  p.button('이전 날 더 보기').click();
  assert.equal(dates(p).length, 45);
  assert.equal(p.button('이전 날 더 보기'), undefined);
});

test('an answer to a question that is no longer in the bank still shows as a row', () => {
  const gone = [{ t: 's', id: 's-gone-one', g: 30, s: 2, v: 35.5 }, { t: 'd', a: 's-gone-a', b: 's-gone-b', p: 'a', s: 2 }];
  const p = page({ stored: JSON.stringify({ v: 1, days: { '2026-12-20': gone } }) });
  p.log.click();
  const texts = p.texts();
  assert.equal(texts.filter(t => t === '지금은 문제은행에 없는 문제').length, 2);
  assert.ok(texts.includes('맞힘 · 내 촉 30%, 실제 35.5%'));
  assert.ok(texts.includes('맞힘'));
});

test('the answer to a share question is saved with the share it was scored against', () => {
  const p = page();
  const asked = p.last().o.stat;
  p.answer();
  assert.deepEqual(p.record().days[TODAY][0], { t: 's', id: asked.id, g: 50, s: Core.scoreSlide(50, asked.value).stars, v: asked.value });
});

test('the made-up example has no 내 기록, and neither has a page whose history script did not load', () => {
  const sample = page({ search: '?sample=years' });
  assert.equal(sample.log.hidden, true);
  assert.equal(sample.button('내 기록 보기'), undefined);
  const bare = page({ noHistory: true, stored: stored([TODAY]) });
  assert.equal(bare.log.hidden, true);
  assert.equal(bare.button('내 기록 보기'), undefined);
  assert.ok(bare.button('결과 복사'), 'the result is there all the same');
});

test('another window writing the record does not break into 내 기록', () => {
  const p = page({ stored: stored(['2026-12-20']) });
  p.log.click();
  p.store['ror-play'] = stored([TODAY]);
  p.onWindow.storage({ key: 'ror-play' });
  assert.ok(p.texts().includes('내 기록'));
  assert.deepEqual(dates(p), ['2026-12-20']);
});

test('the answers of 연승 도전 are shown under their day, counted in the tally, and folded when they are many', () => {
  const run = right => ({ t: 'd', a: A.id, b: B.id, p: right ? BIG : (BIG === 'a' ? 'b' : 'a'), s: right ? 1 : 0 });
  const rec = JSON.parse(stored(['2026-12-20']));
  rec.runs = { '2026-12-20': [run(true), run(true), run(false)], '2026-12-22': Array.from({ length: 11 }, () => run(true)) };
  const p = page({ stored: JSON.stringify(rec) });
  p.log.click();
  assert.deepEqual(dates(p), ['2026-12-22', '2026-12-20'], 'a day with nothing but 연승 도전 is a day too');
  assert.deepEqual(cells(p), { '푼 문제': '19개', '맞힌 문제': '16개', '틀린 문제': '3개', '정답률': '84%' });
  assert.ok(p.texts().some(t => t.includes('연승 도전에서 푼 14문제도 함께 셌어요')));
  const heads = walk(p.root).filter(n => n.tag === 'h2' && n.className === 'pl-log-date').map(n => n.text);
  assert.ok(!heads[0].includes('별') && heads[1].includes('별 6개'), 'stars are named only on a day that has its five');
  const folds = walk(p.root).filter(n => n.tag === 'details');
  assert.deepEqual(folds.map(d => d.children[0].text), ['연승 도전 11문제 · 맞힘 11, 틀림 0', '연승 도전 3문제 · 맞힘 2, 틀림 1']);
  assert.deepEqual(folds.map(d => d.open), [false, true], 'a long list starts folded');
  const rows = walk(folds[1]).filter(n => n.className === 'pl-recap-row');
  assert.equal(rows.length, 3);
  assert.ok(rows.every(r => r.children.length === 1), 'no stars on these rows: 연승 도전 gives none');
  const big = A.value >= B.value ? A : B;
  assert.deepEqual(rows.map(r => walk(r).map(n => n.text).filter(Boolean)[1]), ['맞힘 · ' + big.name + ' 쪽이 더 많아요', '맞힘 · ' + big.name + ' 쪽이 더 많아요', '틀림 · ' + big.name + ' 쪽이 더 많아요']);
  assert.equal(p.calls.set, 0, 'looking writes nothing');
});
