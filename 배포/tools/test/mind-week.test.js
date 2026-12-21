/* The phone's weekly usage report, read from a screenshot (site/assets/ror-mind-week.js). The texts are made up in the
   shape a reader gives back; they are not real captures. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../../site/assets/ror-mind-week.js');
const M = require('../../site/assets/ror-mind.js');

const TODAY = new Date(2026, 11, 22, 10).getTime();   /* a Tuesday */

test('iPhone week: the app name and its time on one line, the daily average and the change', () => {
  const r = W.read(['스크린 타임', '주 일', '일일 평균', '4시간 32분', '지난주보다 12% 증가', '총 스크린 타임 31시간 44분', '가장 많이 사용한 앱',
    '카카오톡 5시간 12분', 'YouTube 9시간 3분', 'Safari 2시간 10분', 'Instagram 48분'].join('\n'), TODAY);
  assert.deepEqual(r.apps, { kakao: 312, youtube: 543, instagram: 48 });
  assert.equal(r.avg, 272); assert.equal(r.change, 12); assert.equal(r.per, 'week');
});

test('the name on one line and its time on the next; letters the reader spaced out', () => {
  const r = W.read('카 카 오 톡\n5 시 간 12 분\n유 튜 브\n—\n1시간\n네이버 블로그\n카메라\n20분', TODAY);
  assert.deepEqual(r.apps, { kakao: 312, youtube: 60 }, 'a time that belongs to another app is not taken');
});

test('English screens read too', () => {
  const r = W.read('Daily Average\n2h 5m\n15% down from last week\nTikTok 3h 20m\nThreads 41m\nWhatsApp\n1h', TODAY);
  assert.deepEqual(r.apps, { tiktok: 200, threads: 41, whatsapp: 60 });
  assert.equal(r.avg, 125); assert.equal(r.change, -15);
});

test('look-alike apps and web addresses are not counted, and an app seen twice counts once', () => {
  const r = W.read('YouTube Music 4시간\n유튜브 뮤직 4시간\nTikTok Lite 2시간\ninstagram.com 30분\n카카오톡 1시간\n카카오톡 1시간', TODAY);
  assert.deepEqual(r.apps, { kakao: 60 });
});

test('times that add up to less than the daily average may be a day\'s: the screen asks, a week is the default', () => {
  assert.equal(W.read('일일 평균 5시간\n카카오톡 40분', TODAY).per, 'week');
  assert.equal(W.read('카카오톡 하루 평균 40분', TODAY).per, 'day', 'said on the line itself');
});

test('a text with nothing of use gives no apps', () => {
  const r = W.read('안녕하세요 5시간 뒤에 만나요', TODAY);
  assert.deepEqual([r.apps, r.avg, r.change, r.range], [{}, null, null, null]);
  assert.deepEqual(W.read('', TODAY).apps, {});
});

test('the direction of the change is given only when it was read', () => {
  assert.equal(W.read('지난주 대비 12%', TODAY).change, null);
  assert.equal(W.read('지난주보다 8% 감소', TODAY).change, -8);
});

test('the date range on the picture is used when it is a week that has begun', () => {
  assert.deepEqual(W.read('12월 14일 ~ 12월 20일', TODAY).range, { from: '2026-12-14', to: '2026-12-20' });
  assert.deepEqual(W.read('12월 13일 - 19일', TODAY).range, { from: '2026-12-13', to: '2026-12-19' });
  assert.equal(W.read('12월 1일 ~ 12월 20일', TODAY).range, null, 'longer than a week');
  assert.equal(W.read('2월 30일 ~ 3월 2일', TODAY).range, null, 'no such day');
  const jan = new Date(2027, 0, 4, 9).getTime();
  assert.deepEqual(W.read('12월 27일 ~ 1월 2일', jan).range, { from: '2026-12-27', to: '2027-01-02' });
});

test('the weeks to choose from: last week first, then earlier ones and this week so far; the range read comes first', () => {
  const w = W.weeks(TODAY, null);
  assert.deepEqual(w[0], { from: '2026-12-13', to: '2026-12-19', kind: 'last' });
  assert.deepEqual(w.map((x) => x.from), ['2026-12-13', '2026-12-06', '2026-11-29', '2026-11-22', '2026-12-20']);
  assert.deepEqual(w[4], { from: '2026-12-20', to: '2026-12-22', kind: 'now' });
  assert.deepEqual(W.weeks(TODAY, { from: '2026-12-14', to: '2026-12-20' })[0], { from: '2026-12-14', to: '2026-12-20', kind: 'read' });
  assert.equal(W.weeks(TODAY, { from: '2026-12-13', to: '2026-12-19' }).length, 5, 'not listed twice');
  assert.equal(W.weeks(TODAY, { from: '2026-12-20', to: '2026-12-26' })[0].to, '2026-12-22', 'never a day that has not come');
});

test('rows: a week\'s minutes spread over its days, night left unknown', () => {
  const rows = W.rows({ from: '2026-12-13', to: '2026-12-19' }, 'week', { kakao: 350, youtube: 70 });
  assert.equal(rows.length, 7);
  assert.deepEqual(rows[0], { src: 'screentime', dev: 'week', day: '2026-12-13', min: 60, night: 0 });
  assert.equal(rows[6].day, '2026-12-19');
  assert.equal(W.rows({ from: '2026-12-20', to: '2026-12-22' }, 'day', { kakao: 40 })[0].min, 40);
  assert.equal(W.rows({ from: '2026-12-20', to: '2026-12-22' }, 'week', { kakao: 90 })[0].min, 30, 'this week: over the days so far');
  assert.equal(W.rows({ from: '2026-12-13', to: '2026-12-19' }, 'week', { kakao: 0 })[0].min, 0, 'a typed 0 counts');
});

test('rows refuses nothing at all, more than a day a day, and what is not a number', () => {
  const wk = { from: '2026-12-13', to: '2026-12-19' };
  assert.equal(W.rows(wk, 'week', {}), null);
  assert.equal(W.rows(wk, 'day', { kakao: 1500 }), null);
  assert.equal(W.rows(wk, 'day', { kakao: 800, youtube: 800 }), null);
  assert.equal(W.rows(wk, 'week', { kakao: NaN }), null);
  assert.equal(W.rows(wk, 'week', { kakao: -5 }), null);
});

/* ---------------------------------------------------------------- in the measures */
const day = (back) => { const d = new Date(TODAY); return M.dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime()); };
const weekRows = (n, min) => Array.from({ length: n }, (_, i) => ({ src: 'screentime', dev: 'week', day: day(i), min, night: 0 }));
const appRows = (n, min, night) => Array.from({ length: n }, (_, i) => ({ src: 'screentime', dev: 'phone-1', day: day(i), min, night }));

test('three weeks of captures give use with its level; night stays unknown, never 0', () => {
  const m = M.measures([], weekRows(21, 240), TODAY);
  assert.deepEqual([m.use.now, m.use.enough, m.use.from], [240, true, 'screentime']);
  assert.equal(m.night.enough, false); assert.match(m.night.why, /밤/);
  const e = M.forEngine(m);
  assert.equal(e.use.level, 240); assert.equal(e.night.level, null);
  assert.equal(M.measures([], weekRows(14, 240), TODAY).use.enough, false, 'two weeks are not enough');
});

test('a day the app recorded is not counted again from the capture, in either order', () => {
  const both = weekRows(21, 100).concat(appRows(21, 60, 6));
  [both, both.slice().reverse()].forEach((rows) => {
    const m = M.measures([], rows, TODAY);
    assert.equal(m.use.now, 60); assert.equal(m.night.now, 0.1);
  });
});

test('capture days do not water down the night share of the days the app recorded', () => {
  const m = M.measures([], appRows(20, 60, 6).concat(weekRows(27, 100).slice(20)), TODAY);
  assert.equal(m.night.now, 0.1);
});
