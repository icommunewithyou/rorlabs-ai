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

test('ranges with weekdays, years or dots are read; hours that were not read leave the app blank', () => {
  ['12월 6일 (일) ~ 12월 12일 (토)', '2026년 12월 6일 ~ 2026년 12월 12일', '2026. 12. 6. ~ 12. 12.', '12.6 - 12.12'].forEach((s) =>
    assert.deepEqual(W.read(s, TODAY).range, { from: '2026-12-06', to: '2026-12-12' }, s));
  assert.deepEqual(W.read('유튜브 l시간 5분', TODAY).apps, {});
  assert.deepEqual(W.read('Instagram 1 hr, 5 min', TODAY).apps, { instagram: 65 });
});

test('a week already kept: the same numbers fit, other numbers go to the week before, a new app joins', () => {
  const list = W.weeks(TODAY, null), kept = W.rows(list[0], 'week', { kakao: 420 }, 1);
  assert.equal(W.likely(list, 'week', { kakao: 420 }, kept), 0);
  assert.equal(W.likely(list, 'week', { kakao: 840 }, kept), 1);
  assert.equal(W.likely(list, 'week', { tiktok: 60 }, kept), 0);
  assert.equal(W.differs(list[0], 'day', { kakao: 60 }, kept), false);
  const half = W.rows({ from: list[0].from, to: '2026-12-15' }, 'week', { kakao: 100 }, 1);
  assert.equal(W.likely(list, 'week', { kakao: 420 }, half), 0, 'a week saved half-way is filled, not passed over');
});

test('a correction made later wins on every device, even when it is smaller', () => {
  const Sync = require('../../site/assets/ror-mind-sync.js');
  const wk = { from: '2026-12-13', to: '2026-12-19' };
  const a = W.rows(wk, 'day', { kakao: 600 }, 100), b = W.rows(wk, 'day', { kakao: 60 }, 200);
  [[a, b], [b, a]].forEach(([mine, theirs]) => {
    const out = Sync.merge({ rows: [], useRows: mine, salt: 's' }, [{ dev: 'Dev1bbbbbbbbbbbb', at: 1, salt: 's', rows: [], useRows: theirs }]);
    assert.ok(out.useRows.length === 7 && out.useRows.every((r) => r.min === 60 && r.at === 200));
  });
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
  const rows = W.rows({ from: '2026-12-13', to: '2026-12-19' }, 'week', { kakao: 350, youtube: 70 }, 5);
  assert.equal(rows.length, 14);
  assert.deepEqual(rows[0], { src: 'screentime', dev: 'week:kakao', day: '2026-12-13', min: 50, night: 0, at: 5 });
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
const weekRows = (n, min) => Array.from({ length: n }, (_, i) => ({ src: 'screentime', dev: 'week:kakao', day: day(i), min, night: 0, at: 1 }));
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

/* ---------------------------------------------------------------- read twice. These texts are what the site's own reader
   (tesseract, 2026-12-22) gave for week screens drawn for this test: the mixed reading gets Latin app names right and
   takes 분 for a digit, the Korean-only one gets the times right and the Latin names wrong. */
const MIXED1 = '일일 평균\n=\n4시간 328\n지난주보다 12% 증가\n총 스크린 타임 31시간 44분\n가장 많이 사용한 AH\nYouTube 9시간 32\n카카오톡 5시간 12분\nInstagram 3시간 48분\nSafari 2시간 102\n네이버 블로그 41분\nTikTok 1시간\n';
const KOR1 = '일일 평균\n버\n4시간 32분\n지난주보다 12% 증가\n총 스크린 타임 31시간 44분\n가장 많이 사용한\n\\041466 9시간 3분\n카카오톡 5시간 12분\n1055391『301 3시간 48분\n93131 2시간 10분\n네이버 블로그 41분\n11101 1시간\n';
const MIXED2 = '일일 평균\n브\n4시간 32분\n지난주보다 12% 증가\n총 스크린 타임 31시간 44분\n가장 많이 사용한 AH\nYouTube\n9시간 32\n카카오톡\n5시간 12분\nInstagram\n3시간 482\nSafari\n2시간 102\n네이버 블로그\n41분\nTikTok\n1시간\n';
const KOR2 = '일일 평균\n브\n4시간 32분\n지난주보다 12% 증가\n총 스크린 타임 31시간 44분\n가장 많이 사용한\n\\041406\n9시간 3분\n카카오톡\n5시간 12분\n1055391『3\n3시간 48분\n5313\n2시간 10분\n네이버 블로그\n41분\n11010\n1시간\n';
const ALL = { youtube: 543, kakao: 312, instagram: 228, blog: 41, tiktok: 60 };

test('the two readings together give the right names and the right times, on one line or on two', () => {
  [[MIXED1, KOR1], [MIXED2, KOR2]].forEach(([a, k]) => {
    const r = W.read(a, TODAY, k);
    assert.deepEqual(r.apps, ALL); assert.deepEqual(r.doubt, {});
    assert.equal(r.avg, 272); assert.equal(r.change, 12);
  });
});

test('with one reading only, the last digit after 시간 is taken for a misread 분 and the app is marked to check', () => {
  const r = W.read(MIXED2, TODAY);
  assert.deepEqual(r.apps, ALL);
  assert.deepEqual(r.doubt, { youtube: true, instagram: true });
  assert.deepEqual(W.read(MIXED1, TODAY, '줄\n수가\n다름').apps, ALL, 'readings that do not line up: the first one alone');
});

test('a half-read time is never given as certain', () => {
  const a = 'YouTube\nOA|\n카카오톡\n290 5A < ㅣ 12 분\nInstagram\n—— 3A 4852\nTikTok\n992 A ZF';
  const k = '\\041406\n12222222222220000000220 <) /.| < ㅣ 3 분\n카카오톡\n290 > /.| < ㅣ 12 분\n10558391『3907\n20 -) |! 48분\n10101\n992 |... [';
  const r = W.read(a, TODAY, k);
  Object.keys(r.apps).forEach((id) => assert.equal(r.doubt[id], true, id));
  assert.equal(r.apps.tiktok, undefined);
});

test('a time that may be wrong is marked or left blank, never shown as certain', () => {
  const at = (a, k) => { const r = W.read(a, TODAY, k); return [r.apps, r.doubt]; };
  assert.deepEqual(at('카카오톡 5시간 l2분'), [{ kakao: 300 }, { kakao: true }]);
  assert.deepEqual(at('유튜브 l5시간 12분'), [{ youtube: 312 }, { youtube: true }]);
  assert.deepEqual(at('YouTube lh 5m'), [{}, {}]);
  assert.deepEqual(at('YouTube 9시간 32', '\\04146 9시간 ㅋ분'), [{ youtube: 543 }, { youtube: true }]);
  assert.deepEqual(at('YouTube 9시간 32', '\\0414669시간 3분'), [{ youtube: 543 }, { youtube: true }]);
  assert.deepEqual(at('YouTube 9시간 32', '\\04146 9시간'), [{ youtube: 543 }, { youtube: true }]);
  assert.deepEqual(at('TikTok\nX\n2시간 10분'), [{}, {}], 'X is an app too');
  assert.deepEqual(at('TikTok\nX 2시간 10분'), [{}, {}]);
  assert.deepEqual(at('카카오톡 1시간\n12분'), [{ kakao: 72 }, { kakao: true }]);
  assert.deepEqual(at('카카오톡 700시간'), [{ kakao: 42000 }, { kakao: true }]);
});

test('two readings whose lines slipped past each other do not swap times between apps', () => {
  const r = W.read('YouTube 9시간 32\nInstagram 3시간 482\nSafari 2시간 102\n=', TODAY, '=\n\\041 9시간 3분\n105 3시간 48분\n931 2시간 10분');
  assert.deepEqual(r.apps, { youtube: 543, instagram: 228 });
  assert.deepEqual(r.doubt, { youtube: true, instagram: true });
});

test('a picture of one day is told apart from a week', () => {
  const day = (a, k) => W.read(a, TODAY, k).day === true;
  ['오늘\n카카오톡 1시간 12분', '오늘, 12월 19일\n4시간 32분\n카카오톡 1시간 12분', '< 어제, 12월 18일 >\n카카오톡 1시간 12분', '오늘 3시간 5분\n카카오톡 1시간 12분',
    '12월 16일 수요일\n카카오톡 1시간 12분', '12월 16일 (수)\n카카오톡 1시간 12분', 'Today, December 19\nInstagram 1h 5m', 'Yesterday\nInstagram 1h 5m', 'Monday, December 14\nInstagram 1h 5m', 'Mon, Dec 14\nInstagram 1h 5m'].forEach((s) => assert.ok(day(s), s));
  ['일일 평균\n4시간 32분\n카카오톡 7시간', '일일 평균\n4시간 32분\n카카오톡 7시간\n오늘 오후 3:12에 업데이트됨', '업데이트: 오늘 오후 3:12\n카카오톡 7시간', 'Instagram 7h\nUpdated today at 3:12 PM', '오늘 업데이트됨\n카카오톡 7시간',
    '12월 6일 ~ 12월 12일\n오늘\n카카오톡 7시간', '12월 6일 – 12일\n카카오톡 7시간', '12월 6일 ~\n12월 12일\n카카오톡 7시간', '12월 6일~\n12일\n카카오톡 7시간', '12월 6일\n~ 12월 12일\n카카오톡 7시간', '12월 6일\n12월 12일\n카카오톡 7시간', 'December 6 – 12\nInstagram 7h', 'Dec 6 –\nDec 12\nInstagram 7h', '카카오톡 7시간'].forEach((s) => assert.ok(!day(s), s));
  assert.ok(day('2 =\n카카오톡 1시간 12분', '오늘\n카카오톡 1시간 12분'), 'seen by the Korean-only reading alone');
});

test('two readings that disagree are marked to check', () => {
  const r = W.read('카카오톡 5시간 12분', TODAY, '카카오톡 5시간 72분');
  assert.equal(r.apps.kakao, 312, '72 minutes cannot be');
  assert.equal(W.read('카카오톡 5시간 12분', TODAY, '카카오톡 5시간 17분').doubt.kakao, true);
});
