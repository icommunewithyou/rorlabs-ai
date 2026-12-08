'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const week = require('../../api/week.js');

const DAY = 86400000;
const KST = 'Asia/Seoul';
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const at = (iso) => Date.parse(iso);
function setup(opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'week-'));
  dirs.push(dir);
  const clock = { t: at('2026-12-09T10:00:00+09:00') };
  const open = (o) => week.init(dir, Object.assign({ now: () => clock.t, tz: KST, versions: { engine: '3.1.0', model: 'm1' } }, o || opts));
  return { dir, clock, open, w: open() };
}
const entry = (over) => Object.assign({ k: '호우주의보', a: '강남구', fam: false, t: '특보' }, over);

test('record keeps 14 days and 40 entries', () => {
  const { w, clock } = setup();
  const start = clock.t;
  clock.t = start - 20 * DAY; w.record('a', entry({ a: 'old' }));
  clock.t = start - 10 * DAY; w.record('a', entry({ a: 'mid' }));
  clock.t = start;
  w.record('a', entry({ a: 'new' }));
  assert.deepStrictEqual(w.recent('a', 30).map(e => e.a), ['new', 'mid']);
  for (let i = 0; i < 50; i++) { clock.t = start + i; w.record('b', entry({ a: 'p' + i })); }
  const all = w.recent('b', 30);
  assert.strictEqual(all.length, 40);
  assert.strictEqual(all[0].a, 'p49');
  assert.strictEqual(all[39].a, 'p10');
});

test('recent returns 7 days newest first', () => {
  const { w, clock } = setup();
  const start = clock.t;
  clock.t = start - 8 * DAY; w.record('a', entry({ a: 'eight' }));
  clock.t = start - 3 * DAY; w.record('a', entry({ a: 'three' }));
  clock.t = start - 1 * DAY; w.record('a', entry({ a: 'one', fam: true }));
  clock.t = start;
  const got = w.recent('a');
  assert.deepStrictEqual(got.map(e => e.a), ['one', 'three']);
  assert.deepStrictEqual(Object.keys(got[0]).sort(), ['a', 'at', 'fam', 'k', 't']);
  got[0].a = 'changed';
  assert.strictEqual(w.recent('a')[0].a, 'one');
});

test('unknown id gives []', () => {
  assert.deepStrictEqual(setup().w.recent('nobody'), []);
});

test('isoWeek follows the local time zone', () => {
  const ms = at('2026-12-07T00:30:00+09:00');
  assert.strictEqual(week.isoWeek(ms, KST), '2026-W50');
  assert.strictEqual(week.isoWeek(ms, 'America/New_York'), '2026-W49');
  assert.strictEqual(week.isoWeek(at('2027-01-01T12:00:00+09:00'), KST), '2026-W53');
  assert.strictEqual(setup().w.isoWeek(ms, KST), '2026-W50');
});

test('due is true from 08:00 to 21:00 local and false outside', () => {
  const { w } = setup();
  assert.strictEqual(w.due(at('2026-12-06T23:00:00+09:00')), false);
  assert.strictEqual(w.due(at('2026-12-07T07:59:00+09:00')), false);
  assert.strictEqual(w.due(at('2026-12-07T08:00:00+09:00')), true);
  assert.strictEqual(w.due(at('2026-12-08T10:00:00+09:00')), true);
  assert.strictEqual(w.due(at('2026-12-07T21:30:00+09:00')), false);
});

test('plan skips subs without the week topic and weeks with nothing', () => {
  const { w, clock } = setup();
  clock.t = at('2026-12-02T10:00:00+09:00');                 /* last week: W49 */
  w.record('a', entry()); w.record('a', entry({ fam: true })); w.record('a', entry({ fam: true }));
  w.record('b', entry()); w.record('empty', entry());
  clock.t = at('2026-11-25T10:00:00+09:00'); w.record('quiet', entry());   /* two weeks back */
  clock.t = at('2026-12-09T10:00:00+09:00');
  const out = w.plan([
    { id: 'a', lang: 'ko', topics: { week: true } },
    { id: 'b', lang: 'en', topics: { week: false } },
    { id: 'c', lang: 'ko', topics: {} },
    { id: 'quiet', lang: 'ko', topics: { week: true } },
    { id: 'none', lang: 'ko', topics: { week: true } },
  ]);
  assert.deepStrictEqual(out, [{ id: 'a', lang: 'ko', n: 1, f: 2, changed: false }]);
});

test('plan ignores this week and counts only last ISO week', () => {
  const { w, clock } = setup();
  clock.t = at('2026-12-08T09:00:00+09:00'); w.record('a', entry());     /* this week */
  clock.t = at('2026-12-09T10:00:00+09:00');
  assert.deepStrictEqual(w.plan([{ id: 'a', lang: 'ko', topics: { week: true } }]), []);
});

test('plan includes changed when the version changed last week', () => {
  const { dir, clock, open } = setup();
  clock.t = at('2026-12-01T10:00:00+09:00'); open().flush();   /* first run: saved, no change */
  clock.t = at('2026-12-02T10:00:00+09:00');
  const w2 = open({ tz: KST, now: () => clock.t, versions: { engine: '3.2.0', model: 'm1' } });
  clock.t = at('2026-12-09T10:00:00+09:00');
  assert.deepStrictEqual(w2.plan([{ id: 'x', lang: 'en', topics: { week: true } }]), [{ id: 'x', lang: 'en', n: 0, f: 0, changed: true }]);
  clock.t = at('2026-12-16T10:00:00+09:00');                               /* the change is now two weeks old */
  assert.deepStrictEqual(w2.plan([{ id: 'x', lang: 'en', topics: { week: true } }]), []);
  assert.ok(dir);
});

test('markSent stops a second plan the same week, also after a reload', () => {
  const { w, clock, open } = setup();
  clock.t = at('2026-12-02T10:00:00+09:00'); w.record('a', entry());
  clock.t = at('2026-12-09T10:00:00+09:00');
  const subs = [{ id: 'a', lang: 'ko', topics: { week: true } }];
  assert.strictEqual(w.plan(subs).length, 1);
  w.markSent('a');
  assert.deepStrictEqual(w.plan(subs), []);
  w.flush();
  const again = open();
  assert.deepStrictEqual(again.plan(subs), []);
  assert.strictEqual(again.recent('a', 30).length, 1);
  clock.t = at('2026-12-16T10:00:00+09:00');                               /* next week the list is last week's */
  assert.deepStrictEqual(again.plan(subs), []);
});

test('markSent for an id with no records still remembers the week', () => {
  const { w, clock, open } = setup();
  clock.t = at('2026-12-02T10:00:00+09:00');
  const vChanged = open({ tz: KST, now: () => clock.t, versions: { engine: '9', model: 'm' } });
  clock.t = at('2026-12-09T10:00:00+09:00');
  const subs = [{ id: 'z', lang: 'ko', topics: { week: true } }];
  vChanged.markSent('z'); vChanged.flush();
  assert.deepStrictEqual(open({ tz: KST, now: () => clock.t, versions: { engine: '9', model: 'm' } }).plan(subs), []);
  assert.ok(w);
});

test('prune drops ids not in the set and drop removes one', () => {
  const { w, clock, open } = setup();
  for (const id of ['a', 'b', 'c']) w.record(id, entry());
  w.prune(new Set(['a', 'b']));
  assert.strictEqual(w.recent('c').length, 0);
  assert.strictEqual(w.recent('a').length, 1);
  w.drop('a');
  assert.strictEqual(w.recent('a').length, 0);
  w.flush();
  const again = open();
  assert.strictEqual(again.recent('a').length, 0);
  assert.strictEqual(again.recent('b').length, 1);
  assert.ok(clock);
});

test('a version change on start is remembered', () => {
  const { dir, clock } = setup({ versions: { engine: '3.1.0' } });
  const first = week.init(dir, { now: () => clock.t, tz: KST, versions: { engine: '3.1.0' } });
  assert.ok(!first.changedAt);
  first.flush();
  clock.t += 1000;
  const second = week.init(dir, { now: () => clock.t, tz: KST, versions: { engine: '3.2.0' } });
  assert.strictEqual(second.changedAt, clock.t);
  second.flush();
  clock.t += 1000;
  const third = week.init(dir, { now: () => clock.t, tz: KST, versions: { engine: '3.2.0' } });
  assert.strictEqual(third.changedAt, clock.t - 1000);
});

test('message gives the exact Korean and English copy', () => {
  assert.deepStrictEqual(week.message({ n: 2, f: 1, changed: true }, 'ko'),
    { t: '지난주 요약', b: '우리 동네 특보 2건 · 가족 특보 1건 · 계산 기준이 새로워졌어요', u: '/ko/#week', tag: 'week', topic: 'week' });
  assert.strictEqual(week.message({ n: 0, f: 0, changed: true }, 'ko').b, '계산 기준이 새로워졌어요');
  assert.strictEqual(week.message({ n: 0, f: 3, changed: false }, 'ko').b, '가족 특보 3건');
  assert.deepStrictEqual(week.message({ n: 2, f: 1, changed: true }, 'en'),
    { t: 'Last week', b: '2 warnings near you · 1 family warnings · The risk calculation was updated', u: '/#week', tag: 'week', topic: 'week' });
  assert.strictEqual(week.message({ n: 0, f: 0, changed: true }, 'fr').u, '/#week');
});

test('message uses the singular for one warning in English', () => {
  assert.strictEqual(week.message({ n: 1, f: 1, changed: false }, 'en').b, '1 warning near you · 1 family warning');
  assert.strictEqual(week.message({ n: 2, f: 3, changed: false }, 'en').b, '2 warnings near you · 3 family warnings');
  assert.strictEqual(week.message({ n: 1, f: 1, changed: false }, 'ko').b, '우리 동네 특보 1건 · 가족 특보 1건');
});
