/* 마음·관계 SNS 분석, reminders (ror-mind-remind.js): which exports are due, and the calendar file.
   Pure logic; no page needed. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../site/assets/ror-mind-remind.js');

const DAY = 86400000;
const TODAY = new Date(2026, 11, 21, 12, 0, 0).getTime();   /* local noon */
const ago = (n) => TODAY - n * DAY;
const all = { sources: { kakao: true, whatsapp: true, instagram: true, facebook: true, youtube: true, tiktok: true, blog: true, screentime: true } };
const only = (...s) => ({ sources: s.reduce((o, k) => { o[k] = true; return o; }, {}) });
const srcs = (l) => l.map((x) => x.src);

test('a 30-day source is quiet on day 30 and due on day 31', () => {
  assert.deepEqual(R.due({ kakao: ago(30) }, only('kakao'), TODAY), []);
  assert.deepEqual(R.due({ kakao: ago(31) }, only('kakao'), TODAY), [{ src: 'kakao', days: 31 }]);
});

test('cadences: youtube 60 days, screentime 7 days, the rest 30', () => {
  assert.deepEqual(R.due({ youtube: ago(60) }, only('youtube'), TODAY), []);
  assert.deepEqual(R.due({ youtube: ago(61) }, only('youtube'), TODAY), [{ src: 'youtube', days: 61 }]);
  assert.deepEqual(R.due({ screentime: ago(7) }, only('screentime'), TODAY), []);
  assert.deepEqual(R.due({ screentime: ago(8) }, only('screentime'), TODAY), [{ src: 'screentime', days: 8 }]);
  ['whatsapp', 'instagram', 'facebook', 'tiktok', 'blog'].forEach((s) => {
    assert.deepEqual(R.due({ [s]: ago(30) }, only(s), TODAY), [], s);
    assert.deepEqual(srcs(R.due({ [s]: ago(31) }, only(s), TODAY)), [s], s);
  });
});

test('a source switched on but never imported is due at once, with days null', () => {
  assert.deepEqual(R.due({}, only('kakao'), TODAY), [{ src: 'kakao', days: null }]);
  assert.deepEqual(R.due(null, only('kakao'), TODAY), [{ src: 'kakao', days: null }]);
  assert.deepEqual(R.due({ kakao: 'x' }, only('kakao'), TODAY), [{ src: 'kakao', days: null }]);
});

test('sources that are off, or switched off with false, never show', () => {
  assert.deepEqual(R.due({}, { sources: { kakao: false } }, TODAY), []);
  assert.deepEqual(R.due({}, null, TODAY), []);
  assert.deepEqual(R.due({}, {}, TODAY), []);
  assert.deepEqual(srcs(R.due({}, only('blog', 'kakao'), TODAY)), ['kakao', 'blog'], 'listed in the page order');
});

test('an import dated in the future (clock moved) counts as today', () => {
  assert.deepEqual(R.due({ kakao: TODAY + 5 * DAY }, only('kakao'), TODAY), []);
});

test('youtube renewal shows from day 351 after the Takeout schedule was set up', () => {
  const c = only('youtube'), last = { youtube: ago(1) };
  assert.deepEqual(R.due(last, c, TODAY, { takeout: ago(350) }), []);
  assert.deepEqual(R.due(last, c, TODAY, { takeout: ago(351) }), [{ src: 'youtube', renew: true, days: 351 }]);
  assert.deepEqual(R.due(last, c, TODAY, { takeout: ago(400) }), [{ src: 'youtube', renew: true, days: 400 }]);
});

test('youtube renewal comes after its import reminder, and is absent when youtube is off or no schedule was recorded', () => {
  const l = R.due({ youtube: ago(90) }, only('youtube'), TODAY, { takeout: ago(360) });
  assert.deepEqual(l, [{ src: 'youtube', days: 90 }, { src: 'youtube', renew: true, days: 360 }]);
  assert.deepEqual(R.due({}, only('kakao'), TODAY, { takeout: ago(360) }), [{ src: 'kakao', days: null }]);
  assert.deepEqual(R.due({ youtube: ago(1) }, only('youtube'), TODAY, {}), []);
  assert.deepEqual(R.due({ youtube: ago(1) }, only('youtube'), TODAY, { takeout: 'nope' }), []);
});

test('the web skips screentime when the app collects it', () => {
  assert.deepEqual(R.due({}, only('screentime'), TODAY, { native: true }), []);
  assert.deepEqual(R.due({}, only('screentime'), TODAY, { native: false }), [{ src: 'screentime', days: null }]);
});

test('today may be a Date', () => {
  assert.deepEqual(R.due({ kakao: ago(31) }, only('kakao'), new Date(TODAY)), [{ src: 'kakao', days: 31 }]);
});

/* ---------------------------------------------------------------- the calendar file */
const events = (s) => s.split('\r\n').join('\n').split('BEGIN:VEVENT\n').slice(1);

test('the calendar file is RFC 5545 with CRLF line ends only', () => {
  const s = R.ics(all, TODAY);
  assert.ok(s.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(s.endsWith('END:VCALENDAR\r\n'));
  assert.ok(/VERSION:2\.0\r\n/.test(s) && /PRODID:[^\r\n]+\r\n/.test(s));
  assert.ok(!/[^\r]\n/.test(s) && !/\r[^\n]/.test(s), 'every line ends in CRLF');
});

test('one event per consented source with its own RRULE interval', () => {
  const s = R.ics(all, TODAY), ev = events(s);
  assert.equal(ev.length, 8);
  const want = { kakao: 30, whatsapp: 30, instagram: 30, facebook: 30, tiktok: 30, blog: 30, youtube: 60, screentime: 7 };
  Object.keys(want).forEach((k) => {
    const e = ev.filter((x) => x.includes('UID:ror-mind-' + k + '@rorlabs.ai'));
    assert.equal(e.length, 1, k);
    assert.ok(e[0].includes('RRULE:FREQ=DAILY;INTERVAL=' + want[k] + '\n'), k);
  });
  assert.equal((s.match(/BEGIN:VEVENT/g) || []).length, (s.match(/END:VEVENT/g) || []).length);
  assert.deepEqual(events(R.ics(only('kakao', 'youtube'), TODAY)).length, 2);
});

test('events start at 09:00 floating local time, cadence days from today', () => {
  const ev = events(R.ics(only('kakao', 'screentime'), TODAY));
  assert.ok(ev[0].includes('DTSTART:20270120T090000\n'), 'Dec 21 + 30 days');
  assert.ok(ev[1].includes('DTSTART:20261228T090000\n'), 'Dec 21 + 7 days');
  assert.ok(!/DTSTART[^\n]*Z/.test(ev[0]), 'floating, no Z and no TZID');
  assert.ok(ev[0].includes('DTEND:20270120T091500\n'));
});

test('summary is Korean, description points to the site, uid is stable between runs', () => {
  const a = R.ics(only('kakao'), TODAY), b = R.ics(only('kakao'), TODAY + 3 * DAY);
  const uid = (s) => s.match(/UID:[^\r]+/)[0];
  assert.equal(uid(a), uid(b));
  assert.ok(a.includes('SUMMARY:카카오톡 대화 내보내기'));
  assert.ok(a.includes('https://rorlabs.ai/ko/'));
  assert.ok(R.ics(only('youtube'), TODAY).includes('SUMMARY:유튜브 기록 내보내기'));
  const cap = R.ics(only('screentime'), TODAY).replace(/\r\n /g, '');
  assert.ok(cap.includes('SUMMARY:휴대폰 주간 이용시간 캡처'));
  assert.ok(cap.includes('주간 리포트') && !cap.includes('내보낸 파일을'), 'says what to do for this one');
});

test('no line is longer than 75 octets and folded lines continue with a space', () => {
  const s = R.ics(all, TODAY);
  s.split('\r\n').forEach((l) => assert.ok(Buffer.byteLength(l, 'utf8') <= 75, l));
  assert.ok(s.split('\r\n').some((l) => l.startsWith(' ')), 'something was long enough to fold');
  const un = s.replace(/\r\n /g, '');
  assert.ok(/DESCRIPTION:[^\r\n]*https:\/\/rorlabs\.ai\/ko\//.test(un), 'unfolds back to one line');
  assert.ok(!/\ufffd/.test(un), 'folding never cuts a Korean letter in half');
});

test('commas and semicolons in text are escaped', () => {
  assert.ok(R.escapeText('a,b;c\\d\ne') === 'a\\,b\\;c\\\\d\\ne');
});

test('screentime is left out of the calendar when the app collects it; nothing consented gives an empty calendar', () => {
  assert.equal(events(R.ics(all, TODAY, { native: true })).length, 7);
  const none = R.ics({ sources: {} }, TODAY);
  assert.ok(none.startsWith('BEGIN:VCALENDAR') && !none.includes('VEVENT'));
});

test('fold keeps short lines and splits at 75 octets', () => {
  assert.equal(R.fold('abc'), 'abc');
  const l = 'X:' + 'a'.repeat(200), f = R.fold(l).split('\r\n');
  assert.equal(f[0].length, 75);
  assert.ok(f.slice(1).every((x) => x[0] === ' ' && x.length <= 75));
  assert.equal(f.join('').replace(/ /g, ''), l.replace(/ /g, ''));
});

test('no markup, network or eval in the file', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../site/assets/ror-mind-remind.js'), 'utf8');
  ['innerHTML', 'insertAdjacentHTML', 'eval(', 'fetch(', 'XMLHttpRequest'].forEach((w) => assert.ok(!s.includes(w), w));
});

/* ---------------------------------------------------------------- the app: local notifications (app/native/native.js, RORNative.remind) */
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const NATIVE = path.join(__dirname, '../../../app/native/native.js');
const skipApp = !fs.existsSync(NATIVE) && 'no app folder';
const NOW = new Date(2026, 11, 21, 12, 0, 0).getTime();   /* local noon, the clock the app sees */
const nine = (y, m, d) => new Date(y, m, d, 9, 0, 0).getTime();
const plainJ = (x) => JSON.parse(JSON.stringify(x));

function appWin(o) {
  o = o || {};
  const st = { display: o.display || 'granted', pending: (o.pending || []).map((id) => ({ id })), scheduled: [], cancelled: [], channels: [], asked: 0, calls: [] };
  const LN = {
    checkPermissions: () => Promise.resolve({ display: st.display }),
    requestPermissions: () => { st.asked++; st.display = o.grant === false ? 'denied' : 'granted'; return Promise.resolve({ display: st.display }); },
    getPending: () => Promise.resolve({ notifications: st.pending.slice() }),
    cancel: (a) => { st.calls.push('cancel'); a.notifications.forEach((n) => { st.cancelled.push(n.id); st.pending = st.pending.filter((p) => p.id !== n.id); }); return Promise.resolve(); },
    schedule: (a) => { st.calls.push('schedule'); a.notifications.forEach((n) => { st.scheduled.push(plainJ(Object.assign({}, n, { at: n.schedule.at.getTime() }))); st.pending = st.pending.filter((p) => p.id !== n.id).concat([{ id: n.id }]); }); return Promise.resolve({ notifications: [] }); },
    createChannel: (c) => { st.channels.push(c); return Promise.resolve(); },
    addListener: () => Promise.resolve({ remove() {} })
  };
  class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
  const win = { console: { log() {} }, Promise, JSON, Object, Array, String, RegExp, Error, Math, isFinite, setTimeout, Date: FakeDate,
    document: { documentElement: { classList: { add() {} }, getAttribute: () => null }, readyState: 'loading', addEventListener() {} },
    location: { pathname: '/ko/index.html' }, navigator: {}, addEventListener() {},
    fetch: () => Promise.reject(new Error('offline')), MutationObserver: class { observe() {} } };
  win.Storage = class {}; win.window = win;
  win.Capacitor = { isNativePlatform: () => true, getPlatform: () => o.platform || 'android', Plugins: { LocalNotifications: LN }, isPluginAvailable: () => false, registerPlugin: () => ({}) };
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(NATIVE, 'utf8'), win, { filename: 'native.js' });
  return { win, st, N: win.RORNative };
}
const entry = (src, last) => ({ src, every: R.LIST.find((x) => x.id === src).every, last });

test('브리지가 있으면 remind를 부른다', { skip: skipApp }, async () => {
  const { N } = appWin();
  assert.equal(typeof N.remind, 'function');
  assert.equal(typeof N.remindAsk, 'function');
  assert.deepEqual(plainJ(await N.remind([])), { ok: true, n: 0 });
  assert.equal(appWin().win.Capacitor.getPlatform(), 'android');
});

test('each source gets 7000 + its place in LIST, the renewal 7099, 09:00 local, the channel and the tap target', { skip: skipApp }, async () => {
  const { N, st } = appWin();
  const plan = R.LIST.map((it) => entry(it.id, NOW - 2 * DAY)).concat([{ src: 'youtube', renew: true, at: NOW + 40 * DAY }]);
  assert.deepEqual(plainJ(await N.remind(plan)), { ok: true, n: 9 });
  R.LIST.forEach((it, i) => assert.ok(st.scheduled.some((n) => n.id === 7000 + i && /(내보낼|저장할|캡처할) 때예요$/.test(n.body)), it.id));
  const renew = st.scheduled.find((n) => n.id === 7099);
  assert.equal(renew.body, '유튜브 기록 예약을 다시 할 때예요');
  assert.equal(new Date(renew.at).getHours(), 9);
  st.scheduled.forEach((n) => {
    assert.equal(n.title, 'ROR Labs');
    assert.equal(n.channelId, 'ror-mind');
    assert.equal(n.extra.url, '/ko/#mind-folder');
    assert.equal(new Date(n.at).getHours(), 9);
    assert.equal(new Date(n.at).getMinutes(), 0);
    ['우울증', '조울증', '공격적인 사람', '자기중심적', '나르시시즘', '진단', '위험군'].forEach((w) => assert.ok(!n.body.includes(w)));
    assert.ok(!/\d/.test(n.body), 'no counts in the text');
  });
  assert.deepEqual(st.channels.filter((c) => c.id === 'ror-mind').map((c) => [c.name, c.importance]), [['기록 알림', 3]]);
  await N.remind(plan);
  assert.equal(st.channels.filter((c) => c.id === 'ror-mind').length, 1, 'the channel is made once');
});

test('the fire day agrees with RORMindRemind.due: due at that moment, not due the minute before', { skip: skipApp }, async () => {
  const lasts = [NOW - 5 * DAY, NOW - 5 * DAY - 15 * 3600000, new Date(2026, 11, 20, 8, 0).getTime(), new Date(2026, 11, 20, 23, 30).getTime()];
  for (const last of lasts) {
    for (const it of R.LIST) {
      const { N, st } = appWin();
      await N.remind([entry(it.id, last)]);
      const at = st.scheduled[0].at, cons = { sources: { [it.id]: true } };
      assert.equal(new Date(at).getHours(), 9);
      assert.ok(at > NOW, 'in the future');
      assert.deepEqual(R.due({ [it.id]: last }, cons, at).map((x) => x.src), [it.id], it.id + ' is due when the notice comes');
      assert.deepEqual(R.due({ [it.id]: last }, cons, at - 24 * 3600000), [], it.id + ' was not due the day before');
    }
  }
});

test('never read, or already past: the next 09:00 from now', { skip: skipApp }, async () => {
  const { N, st } = appWin();
  await N.remind([entry('kakao', null), entry('whatsapp', NOW - 200 * DAY), { src: 'youtube', renew: true, at: NOW - 3 * DAY }]);
  assert.deepEqual(st.scheduled.map((n) => n.at), [nine(2026, 11, 22), nine(2026, 11, 22), nine(2026, 11, 22)]);
});

test('remind cancels pending ids in 7000..7099 that are not in the plan and leaves other ids alone', { skip: skipApp }, async () => {
  const { N, st } = appWin({ pending: [7000, 7001, 7004, 7099, 6999, 7100, 123456] });
  await N.remind([entry('kakao', NOW - 2 * DAY), entry('youtube', null)]);
  assert.deepEqual(st.cancelled.sort(), [7001, 7099]);
  assert.deepEqual(st.scheduled.map((n) => n.id).sort(), [7000, 7004]);
  assert.ok(st.calls.indexOf('cancel') < st.calls.indexOf('schedule'), 'cancel first');
});

test('remind([]) clears every pending id of ours, even without the notification permission', { skip: skipApp }, async () => {
  const { N, st } = appWin({ pending: [7000, 7003, 7099, 42], display: 'denied' });
  assert.deepEqual(plainJ(await N.remind([])), { ok: true, n: 0 });
  assert.deepEqual(st.cancelled.sort(), [7000, 7003, 7099]);
  assert.deepEqual(st.scheduled, []);
});

test('without the permission nothing is scheduled, nothing is asked, and the answer says why', { skip: skipApp }, async () => {
  for (const display of ['denied', 'prompt']) {
    const { N, st } = appWin({ display });
    assert.deepEqual(plainJ(await N.remind([entry('kakao', null)])), { ok: false, why: 'perm' });
    assert.deepEqual(st.scheduled, []);
    assert.equal(st.asked, 0, 'remind never prompts');
  }
});

test('remindAsk asks once when the permission is still open, never when it is decided', { skip: skipApp }, async () => {
  const a = appWin({ display: 'prompt' });
  assert.deepEqual(plainJ(await a.N.remindAsk()), { ok: true });
  assert.equal(a.st.asked, 1);
  assert.deepEqual(plainJ(await a.N.remindAsk()), { ok: true });
  assert.equal(a.st.asked, 1, 'granted: no second prompt');
  const d = appWin({ display: 'denied' });
  assert.deepEqual(plainJ(await d.N.remindAsk()), { ok: false, why: 'perm' });
  assert.equal(d.st.asked, 0);
  const n = appWin({ display: 'prompt', grant: false });
  assert.deepEqual(plainJ(await n.N.remindAsk()), { ok: false });
});

test('invalid entries are skipped, a bad list changes nothing', { skip: skipApp }, async () => {
  const { N, st } = appWin({ pending: [7000] });
  const good = entry('tiktok', NOW - DAY);
  const bad = [null, 5, 'kakao', {}, { src: 'myspace', every: 30, last: null }, { src: 'kakao', every: 0, last: null }, { src: 'kakao', every: 401, last: null },
    { src: 'kakao', every: 30.5, last: null }, { src: 'kakao', every: '30', last: null }, { src: 'kakao', every: 30, last: NaN }, { src: 'kakao', every: 30, last: '1' },
    { src: 'kakao', every: 30 }, { src: 'kakao', every: 30, last: Infinity }, { src: 'kakao', renew: true, at: 1 }, { src: 'youtube', renew: true },
    { src: 'youtube', renew: true, at: NaN }, { src: 'youtube', renew: 'yes', every: 60, last: null }];
  assert.deepEqual(plainJ(await N.remind(bad.concat([good]))), { ok: true, n: 1 });
  assert.deepEqual(st.scheduled.map((n) => n.id), [7005]);
  const before = st.cancelled.length;
  assert.deepEqual(plainJ(await N.remind('kakao')), { ok: false, why: 'bad' });
  assert.deepEqual(plainJ(await N.remind(null)), { ok: false, why: 'bad' });
  assert.deepEqual(plainJ(await N.remind(new Array(21).fill(good))), { ok: false, why: 'bad' });
  assert.equal(st.cancelled.length, before, 'a bad list leaves the old notices as they were');
  assert.deepEqual(plainJ(await N.remind(new Array(20).fill(good))), { ok: true, n: 1 });
});

test('the app: a failing plugin never throws into the page', { skip: skipApp }, async () => {
  const { N, win } = appWin();
  win.Capacitor.Plugins.LocalNotifications.schedule = () => Promise.reject(new Error('boom'));
  assert.deepEqual(plainJ(await N.remind([entry('kakao', null)])), { ok: false, why: 'bridge' });
});

test('the app: the ids and names in native.js follow RORMindRemind.LIST', { skip: skipApp }, () => {
  const src = fs.readFileSync(NATIVE, 'utf8');
  const ids = (src.match(/\{ id: '(\w+)', body: '/g) || []).map((x) => x.match(/'(\w+)'/)[1]);
  assert.deepEqual(ids, R.LIST.map((x) => x.id));
});
