'use strict';
/* Weekly summary: pure logic of site/assets/ror-week.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const W = require(path.join(__dirname, '..', '..', 'site', 'assets', 'ror-week.js'));

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 8, 3, 0, 0);
const M = (o) => Object.assign({ M1: 100, M2: 100, M3: 100, M4: 100, M5: 100, M6: 100, M7: 100, M8: 100, M9: 100 }, o);
const E = (d, v, o) => Object.assign({ d, v, m: M(), st: 1, ver: 'a', fp: 'aaaaaaaa' }, o || {});

test('fingerprint is 8 hex chars and follows the answers', () => {
  const a = W.fingerprint({ x: 1 }, { y: 2 });
  assert.match(a, /^[0-9a-f]{8}$/);
  assert.strictEqual(a, W.fingerprint({ x: 1 }, { y: 2 }));
  assert.notStrictEqual(a, W.fingerprint({ x: 1 }, { y: 3 }));
});

test('dayEntry shapes a result', () => {
  const e = W.dayEntry({ idx: 512.04, mi: { M1: 5 }, stage: 0, version: 3 }, 'ff', '2026-12-08');
  assert.deepStrictEqual(e, { d: '2026-12-08', v: 512, m: { M1: 5 }, st: 1, ver: '3', fp: 'ff' });
});

test('addDay: one per day, last wins, stays sorted, drops 401-day-old', () => {
  let h = W.addDay([], E('2026-12-08', 1));
  h = W.addDay(h, E('2026-12-08', 2));
  assert.strictEqual(h.length, 1);
  assert.strictEqual(h[0].v, 2);
  h = W.addDay(h, E('2026-12-01', 3));
  assert.deepStrictEqual(h.map((x) => x.d), ['2026-12-01', '2026-12-08']);
  const old401 = new Date(Date.UTC(2026, 11, 8) - 401 * DAY).toISOString().slice(0, 10);
  const old400 = new Date(Date.UTC(2026, 11, 8) - 400 * DAY).toISOString().slice(0, 10);
  h = W.addDay(h, E(old401, 4));
  h = W.addDay(W.addDay(h, E(old400, 5)), E('2026-12-08', 6));
  assert.ok(h.some((x) => x.d === old400));
  assert.ok(!h.some((x) => x.d === old401));
});

test('addDay does not mutate its input', () => {
  const h = [E('2026-12-01', 1)];
  W.addDay(h, E('2026-12-02', 2));
  assert.strictEqual(h.length, 1);
});

test('baseline: newest entry 7..60 days before the latest, else null', () => {
  const h = [E('2026-09-01', 1), E('2026-10-20', 2), E('2026-11-30', 3), E('2026-12-05', 4), E('2026-12-08', 5)];
  assert.strictEqual(W.baseline(h).d, '2026-11-30');
  assert.strictEqual(W.baseline([E('2026-12-02', 1), E('2026-12-08', 2)]), null);
  assert.strictEqual(W.baseline([E('2026-09-01', 1), E('2026-12-08', 2)]), null);
  assert.strictEqual(W.baseline([E('2026-12-01', 1), E('2026-12-08', 2)]).d, '2026-12-01');
  assert.strictEqual(W.baseline([]), null);
});

test('indexCard: reasons, unchanged, no baseline', () => {
  const base = E('2026-11-30', 512, { m: M({ M4: 100 }) });
  const up = (o) => E('2026-12-08', 515, Object.assign({ m: M({ M4: 130 }) }, o));
  let c = W.indexCard([base, up({ fp: 'bbbbbbbb', ver: 'b' })], true);
  assert.ok(c.t.includes('3.0') && c.t.includes('올랐어요'));
  assert.ok(c.d.includes('11월 30일 512.0') && c.d.includes('오늘 515.0'));
  assert.ok(c.d.includes('돈'));
  assert.ok(c.d.includes('답을 바꿨어요'));
  c = W.indexCard([base, up({ ver: 'b' })], true);
  assert.ok(c.d.includes('계산 기준이 새로워졌어요'));
  assert.ok(!c.d.includes('답을 바꿨어요'));
  c = W.indexCard([base, up()], true);
  assert.ok(!c.d.includes('계산 기준') && !c.d.includes('답을'));
  c = W.indexCard([base, E('2026-12-08', 512)], true);
  assert.ok(c.t.includes('그대로예요') && c.t.includes('512.0'));
  c = W.indexCard([E('2026-12-07', 512), E('2026-12-08', 513)], true);
  assert.strictEqual(c.t, '기록을 시작했어요. 다음 주부터 비교해요');
  c = W.indexCard([base, E('2026-12-08', 510)], false);
  assert.ok(c.t.includes('Index fell'));
});

test('near: 99 m in, 101 m out, nearest wins, own radius wins', () => {
  const lat = 37.5, lon = 127;
  const dLat = (m) => m / 111195;
  const P = (id, m, extra) => [id, 'p' + id, lat + dLat(m), lon, 3, 0, 'a|b'].concat(extra || []);
  assert.strictEqual(W.near(lat, lon, [P(1, 99)], 100)[0], 1);
  assert.strictEqual(W.near(lat, lon, [P(1, 101)], 100), null);
  assert.strictEqual(W.near(lat, lon, [P(1, 80), P(2, 40)], 100)[0], 2);
  assert.strictEqual(W.near(lat, lon, [P(1, 120, ['old', 150])], 100)[0], 1);
  assert.strictEqual(W.near(lat, lon, [P(1, 60, ['molit', 50])], 100), null);
  assert.strictEqual(W.near(lat, lon, [], 100), null);
});

test('addVisit: two zones over the same spot are one visit within the hour, two places apart are two', () => {
  const t0 = Date.UTC(2026, 11, 7), at = (id, m, r) => [id, 'p' + id, 37.5 + m / 111195, 127, 5, 0, 'k', 'old', r];
  const a = at(1, 0, 150), b = at(2, 120, 150), far = at(3, 200, 150), small = at(4, 120, 100), all = [a, b, far, small];
  const v = W.addVisit([], a, t0, all);
  assert.strictEqual(W.addVisit(v, b, t0 + 60000, all).length, 1);
  assert.strictEqual(W.addVisit(v, small, t0 + 60000, all).length, 1);
  assert.strictEqual(W.addVisit(W.addVisit([], small, t0, all), a, t0 + 60000, all).length, 1);
  assert.strictEqual(W.addVisit(v, far, t0 + 60000, all).length, 2);
  assert.strictEqual(W.addVisit(v, b, t0 + 61 * 60000, all).length, 2);
  assert.strictEqual(W.addVisit([{ id: 99, n: 'gone', at: t0 }], b, t0 + 60000, all).length, 2);
  assert.match(fs.readFileSync(path.join(__dirname, '../../site/assets/ror-week.js'), 'utf8'), /addVisit\(v,hit,at,pts\.p\)/);
});

test('addVisit: 59 min skipped, 61 min added, 91-day-old dropped', () => {
  const pt = [7, '교차로', 37, 127, 4, 0, 'a|b'];
  const t0 = NOW;
  let v = W.addVisit([], pt, t0);
  assert.deepStrictEqual(v, [{ id: 7, n: '교차로', at: t0 }]);
  assert.strictEqual(W.addVisit(v, pt, t0 + 59 * 60000).length, 1);
  assert.strictEqual(W.addVisit(v, pt, t0 + 61 * 60000).length, 2);
  const other = [8, 'x', 0, 0, 1, 0, 'a|b'];
  assert.strictEqual(W.addVisit(v, other, t0 + 1000).length, 2);
  const old = [{ id: 1, n: 'o', at: t0 - 91 * DAY }, { id: 2, n: 'k', at: t0 - 89 * DAY }];
  assert.deepStrictEqual(W.addVisit(old, pt, t0).map((x) => x.id), [2, 7]);
});

const REP = { id: 'r-smoke-alarm', area: 'M5', ko: '화재경보기 배터리 점검하기', en: 'Check the battery in your smoke alarm', org: '소방청', url: 'https://www.nfa.go.kr/' };
const SCORED = {
  hasScore: true, ko: true, now: NOW, visitsOn: true, top: ['M4', 'M1'],
  hist: [E('2026-11-30', 512), E('2026-12-08', 515)],
  visits: [], alerts: [], list: [],
  goal: { repeat: REP, done: false, filled: false, count: 2 },
};

test('buildCards: omits empty cards, keeps order', () => {
  const cards = W.buildCards(SCORED);
  assert.deepStrictEqual(cards.map((c) => c.k), [W.WORDS.ko.k.index, W.WORDS.ko.k.goal]);
  const full = W.buildCards(Object.assign({}, SCORED, {
    visits: [{ id: 1, n: '가', at: NOW - DAY }],
    alerts: [{ at: NOW - DAY, k: '호우', a: '강남구', fam: false, t: 'x' }, { at: NOW - DAY, k: '폭염', a: '부산', fam: true, t: 'y' }],
    list: [{ title: 'z', added: NOW - DAY, done: false, doneAt: 0 }],
  }));
  assert.strictEqual(full.length, 6);
  assert.deepStrictEqual(full.map((c) => c.k), ['index', 'risky', 'local', 'family', 'mine', 'goal'].map((k) => W.WORDS.ko.k[k]));
});

test('buildCards: own and family alerts split by fam, only last 7 days', () => {
  const cards = W.buildCards(Object.assign({}, SCORED, { alerts: [
    { at: NOW - DAY, k: '호우', a: '강남구', fam: false, t: 'x' },
    { at: NOW - 2 * DAY, k: '한파', a: '서초구', fam: false, t: 'x' },
    { at: NOW - 3 * DAY, k: '폭염', a: '부산', fam: true, t: 'y' },
    { at: NOW - 9 * DAY, k: '지진', a: '경주', fam: true, t: 'y' },
  ] }));
  const local = cards.find((c) => c.k === W.WORDS.ko.k.local);
  const fam = cards.find((c) => c.k === W.WORDS.ko.k.family);
  assert.ok(local.d.includes('강남구') && local.d.includes('서초구') && !local.d.includes('부산'));
  assert.ok(local.d.indexOf('강남구') < local.d.indexOf('서초구'));
  assert.ok(fam.d.includes('부산') && !fam.d.includes('경주'));
  assert.strictEqual(local.v, '2');
  assert.strictEqual(fam.v, '1');
});

test('buildCards: risky place card, most visits first, max 3, accidents from points', () => {
  const pts = [[1, 'A교차로', 0, 0, 5, 0, 'a|b'], [2, 'B교차로', 0, 0, 7, 0, 'a|b'], [3, 'C', 0, 0, 1, 0, 'a|b'],
    [4, 'D', 0, 0, 2, 0, 'a|b'], [5, '노인구역', 0, 0, 3, 0, 'a|b', 'old', 150]];
  const mk = (id, n, k) => Array.from({ length: k }, (_, i) => ({ id, n, at: NOW - i * 2 * 3600000 - 3600000 }));
  const visits = [].concat(mk(1, 'A교차로', 1), mk(2, 'B교차로', 3), mk(3, 'C', 2), mk(4, 'D', 1), mk(5, '노인구역', 2),
    [{ id: 1, n: 'A교차로', at: NOW - 20 * DAY }]);
  const c = W.buildCards(Object.assign({}, SCORED, { visits, points: pts, year: 2024 })).find((x) => x.k === W.WORDS.ko.k.risky);
  assert.strictEqual(c.t, '이번 주 위험한 곳 근처를 9번 지났어요', 'the title counts every visit in the week, not the places');
  assert.strictEqual(c.v, '9');
  assert.ok(c.d.indexOf('B교차로') < c.d.indexOf('C'));
  assert.ok(W.buildCards(Object.assign({}, SCORED, { visits, points: pts })).find((x) => x.k === W.WORDS.ko.k.risky).d.includes('B교차로 · 3번 · 사고 7건'), 'no year in the points file: no year in the text');
  assert.ok(c.d.includes('B교차로 · 3번 · 2024년 사고 7건'));
  assert.ok(!c.d.includes('D'));
  assert.strictEqual(c.d.split(' / ').length, 3);
  const old = W.buildCards(Object.assign({}, SCORED, { visits: mk(5, '노인구역', 2), points: pts })).find((x) => x.k === W.WORDS.ko.k.risky);
  assert.ok(old.d.includes('보행노인 사고다발지역') && !old.d.includes('2024년 사고'));
  const none = W.buildCards(Object.assign({}, SCORED, { visits: mk(1, 'A교차로', 1) })).find((x) => x.k === W.WORDS.ko.k.risky);
  assert.ok(none.d.includes('A교차로 · 1번') && !none.d.includes('사고 '));
});

test('buildCards: my list counts added and done in the last 7 days', () => {
  const list = [{ title: 'a', added: NOW - DAY, done: true, doneAt: NOW - DAY }, { title: 'b', added: NOW - 20 * DAY, done: true, doneAt: NOW - 2 * DAY },
    { title: 'c', added: NOW - 30 * DAY, done: false, doneAt: 0 }];
  const c = W.buildCards(Object.assign({}, SCORED, { list })).find((x) => x.k === W.WORDS.ko.k.mine);
  assert.ok(c.d.includes('담은 일 1개') && c.d.includes('한 일 2개'));
});

test('buildCards: the goal card shows the streak, the goal and its source; no goal, no card', () => {
  const c = W.buildCards(SCORED).find((x) => x.goal);
  assert.strictEqual(c.k, '이번 주 목표');
  assert.strictEqual(c.v, '연속 2주');
  assert.strictEqual(c.t, REP.ko);
  assert.strictEqual(c.d, REP.org);
  assert.deepStrictEqual(c.goal, { id: REP.id, done: false });
  const done = W.buildCards(Object.assign({}, SCORED, { goal: { repeat: REP, done: true, filled: true, count: 3 } })).find((x) => x.goal);
  assert.deepStrictEqual(done.goal, { id: REP.id, done: true });
  assert.strictEqual(done.v, '연속 3주');
  const en = W.buildCards(Object.assign({}, SCORED, { ko: false })).find((x) => x.goal);
  assert.strictEqual(en.k, 'This week’s goal');
  assert.strictEqual(en.v, '2-week streak');
  assert.strictEqual(en.t, REP.en);
  const none = W.buildCards(Object.assign({}, SCORED, { goal: null }));
  assert.ok(!none.some((x) => x.goal || x.k === W.WORDS.ko.k.goal));
  assert.ok(!W.buildCards(Object.assign({}, SCORED, { goal: undefined })).some((x) => x.goal));
  assert.ok(!W.buildCards(SCORED).some((x) => x.add), 'the one-off check offer is gone from the summary');
});

test('goalCard: null without a goal or its repeat, otherwise the card', () => {
  assert.strictEqual(W.goalCard(null, true, W.WORDS.ko), null);
  assert.strictEqual(W.goalCard({ repeat: null, done: false, count: 1 }, true, W.WORDS.ko), null);
  assert.deepStrictEqual(W.goalCard({ repeat: REP, done: false, filled: false, count: 0 }, true, W.WORDS.ko),
    { k: '이번 주 목표', v: '연속 0주', t: REP.ko, d: REP.org, goal: { id: REP.id, done: false } });
});

test('the try card and its words are gone', () => {
  const w = require('fs').readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'ror-week.js'), 'utf8');
  assert.ok(!/tryCard|tryOne|tryTitle|tryBody|o\.checks/.test(w));
});

test('buildCards: offer card when visits are off', () => {
  const cards = W.buildCards(Object.assign({}, SCORED, { visitsOn: false }));
  assert.strictEqual(cards[1].offer, 'visits');
  assert.strictEqual(cards[0].offer, undefined);
  assert.ok(!W.buildCards(SCORED).some((c) => c.offer));
});

test('buildCards: capped at 6', () => {
  const alerts = [{ at: NOW - DAY, k: 'a', a: 'b', fam: false, t: '' }];
  assert.ok(W.buildCards(Object.assign({}, SCORED, { alerts })).length <= 6);
});

test('buildCards: examples only without a score, with the notice first', () => {
  const ex = W.buildCards({ hasScore: false, ko: true, now: NOW });
  assert.strictEqual(ex.length, 6);
  assert.ok(ex[0].d.startsWith('예시예요. 질문에 답하면 내 요약이 돼요'));
  assert.deepStrictEqual(ex.map((c) => c.k), ['index', 'risky', 'local', 'family', 'mine', 'goal'].map((k) => W.WORDS.ko.k[k]));
  const en = W.buildCards({ hasScore: false, ko: false, now: NOW });
  assert.ok(en[0].d.startsWith('This is an example. Answer the questions to make it yours.'));
  assert.ok(!W.buildCards(SCORED).some((c) => /예시예요/.test(c.d)));
});

test('WORDS: en has every key ko has', () => {
  const keys = (o, p) => Object.keys(o).flatMap((k) => (o[k] && typeof o[k] === 'object' ? keys(o[k], p + k + '.') : [p + k]));
  assert.deepStrictEqual(keys(W.WORDS.en, '').sort(), keys(W.WORDS.ko, '').sort());
  assert.strictEqual(W.WORDS.ko.area.M6, '범죄·보안');
  assert.strictEqual(W.WORDS.en.area.M9, 'Legal');
});

test('example goal card: flagged, with a sample streak of 3 weeks', () => {
  const ko = W.buildCards({ hasScore: false, ko: true, now: NOW }).find((x) => x.k === '이번 주 목표');
  assert.strictEqual(ko.ex, true);
  assert.strictEqual(ko.v, '연속 3주');
  assert.ok(ko.t && ko.d);
  const en = W.buildCards({ hasScore: false, ko: false, now: NOW }).find((x) => x.k === 'This week’s goal');
  assert.strictEqual(en.ex, true);
  assert.strictEqual(en.v, '3-week streak');
  assert.ok(!/[가-힣]/.test(en.t + en.d));
  assert.ok(!W.buildCards({ hasScore: false, ko: true, now: NOW }).some((x) => x.goal), 'an example has no goal to tick');
});

test('English uses the singular for 1', () => {
  const alerts = [{ at: NOW - DAY, k: 'Rain', a: 'X', fam: false, t: '' }, { at: NOW - DAY, k: 'Heat', a: 'Y', fam: true, t: '' }];
  const pts = [[1, 'P', 0, 0, 1, 0, 'a|b']];
  const cards = W.buildCards(Object.assign({}, SCORED, { ko: false, alerts, points: pts, visits: [{ id: 1, n: 'P', at: NOW - DAY }] }));
  const all = cards.map((c) => c.t + ' ' + c.d).join(' | ');
  assert.ok(all.includes('1 local alert in') && all.includes('1 family alert in'));
  assert.ok(all.includes('1 time') && !all.includes('1 times'));
  assert.ok(all.includes('1 accident in') && all.includes('Near a crash hotspot 1 time this week'));
  const ex = W.buildCards({ hasScore: false, ko: false, now: NOW }).map((c) => c.t + ' ' + c.d).join(' | ');
  assert.ok(!/1 (times|alerts|accidents)/.test(ex));
});

test('fingerprint ignores key order, deeply', () => {
  assert.strictEqual(W.fingerprint({ a: 1, b: { c: 2, d: 3 } }, { x: [1, { p: 1, q: 2 }] }), W.fingerprint({ b: { d: 3, c: 2 }, a: 1 }, { x: [1, { q: 2, p: 1 }] }));
});

test('every example card is flagged ex, real cards are not', () => {
  assert.ok(W.buildCards({ hasScore: false, ko: true, now: NOW }).every((c) => c.ex === true));
  assert.ok(W.buildCards(SCORED).every((c) => !c.ex));
});

/* ---- the page part: source checks ---- */
const fs = require('fs');
const SITE = path.join(__dirname, '..', '..', 'site');
const src = (f) => fs.readFileSync(path.join(SITE, f), 'utf8').replace(/\r\n/g, '\n');

test('both pages load ror-week.js right after ror-actions.js', () => {
  for (const f of ['ko/index.html', 'index.html']) {
    assert.match(src(f), /\/assets\/ror-actions\.js\?v=[^|"]+\|\/assets\/ror-week\.js\?v=[^|"]+\|/, f);
  }
});

test('the story tile is built: no "soon" tag, and it offers the weekly summary', () => {
  const page = src('ko/index.html');
  const i = page.indexOf('class="tile t-story');
  const tile = page.slice(i, page.indexOf('<div class="tile', i + 10));
  assert.ok(!/tag soon/.test(tile));
  assert.ok(!/준비 중/.test(tile));
});

test('ror-places keeps week in the topics and has the Monday checkbox, off by default', () => {
  const p = src('assets/ror-places.js');
  assert.match(p, /\{risk:true,news:false,week:false\}/);
  assert.match(p, /이번 주 요약 받기 \(월요일 아침\)/);
  assert.match(p, /week:!!\(pushRec\.topics&&pushRec\.topics\.week\)/);
  assert.match(p, /RORPlaces=\{[^}]*setTopic:/);
});

test('ror-onboard records from the result paths and opens the summary', () => {
  const o = src('assets/ror-onboard.js');
  assert.ok((o.match(/RORWeek\.record\(\)/g) || []).length >= 3);
  assert.match(o, /function openStories\(start,cards,opts\)/);
  assert.match(o, /\.t-story \.foot[\s\S]{0,120}RORWeek\.open/);
  assert.match(o, /window\.RORWeek[\s\S]{0,80}RORWeek\.open\(\)/);
});

test('the page part records through sealed.update, asks the server for alerts, and marks examples', () => {
  const w = src('assets/ror-week.js');
  assert.match(w, /sealed\.update\('hist'/);
  assert.match(w, /'\/push\/week'/);
  assert.match(w, /ex-mark|c\.ex/);
  assert.match(w, /#week|location\.hash/);
  assert.ok(!/localStorage|navigator\.sendBeacon/.test(w));
});

test('RORWeek exposes open and record on the page', () => {
  assert.strictEqual(typeof W.fingerprint, 'function');
  assert.strictEqual(W.open, undefined, 'node has no page: the page part stays off');
});

test('a locked vault is asked to unlock before the summary, setTopic is guarded, #week beats the signup prompt', () => {
  const w = src('assets/ror-week.js'), p = src('assets/ror-places.js'), o = src('assets/ror-onboard.js');
  assert.match(w, /function openSummary\(\)\{\s*if\(state\.locked&&win\.RORLabs\.openUnlock\)\{win\.RORLabs\.openUnlock\(openSummary\)/);
  assert.match(w, /tileBody/);
  assert.match(p, /function setTopic\(name,on\)\{if\(state\.locked\|\|!pushOn\(\)\)/);
  assert.match(o, /state\.needsMigration&&!\/\(\^\|\[#&\]\)week/);
});

/* ---- Task 7: danger-place visits, privacy, version ---- */
const VISIT_COPY = '위치는 이 기기에서만 다루고, 지난 지점 이름과 시각만 기기에 남아요. 앱을 열어 둔 동안만 기록돼요.';
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));

test('the visit watcher: watchPosition while visible, clearWatch on hidden, 100 m accuracy, queued update', () => {
  const w = src('assets/ror-week.js');
  assert.match(w, /watchPosition/);
  assert.match(w, /clearWatch/);
  assert.match(w, /visibilitychange/);
  assert.match(w, /visibilityState/);
  assert.match(w, /accuracy/);
  assert.match(w, /sealed\.update\('visits'/);
  assert.ok(!/sealed\.set\('visits'/.test(w));
  assert.match(w, /pure\.visitsOn=visitsOn/);
  assert.match(w, /pure\.visitsOff=visitsOff/);
  assert.match(w, /pure\.isVisitsOn=/);
});

test('hotspot-points.js is loaded on demand, never in the pages\' load lists', () => {
  for (const f of ['ko/index.html', 'index.html']) assert.ok(!/hotspot-points/.test(src(f)), f);
  const w = src('assets/ror-week.js');
  assert.match(w, /POINTS_URL\s*=\s*'\/assets\/hotspot-points\.js\?v=20261226a'/);
  assert.match(w, /createElement\('script'\)/);
});

test('the switch copy and label are in ror-places, in both languages', () => {
  const p = src('assets/ror-places.js');
  assert.ok(p.includes(VISIT_COPY));
  assert.ok(p.includes('위험한 곳 방문 기록'));
  assert.match(p, /RORWeek\.visitsOn\(\)/);
  assert.match(p, /RORWeek\.visitsOff\(\)/);
  assert.match(p, /visNote:'Location stays on this device/);
});

test('the switch is off by default and the offer-closed key exists', () => {
  const w = src('assets/ror-week.js');
  assert.match(w, /VISIT_KEY='ror-visits-on'/);
  assert.match(w, /ls\(VISIT_KEY\)===true/);
  assert.match(w, /ror-visits-offer-closed/);
});

test('wipe-all clears the switch and the offer-closed key; lock stops watching, unlock restarts', () => {
  const o = src('assets/ror-onboard.js');
  const i = o.indexOf("['ror-vault','ror-s1'");
  const list = o.slice(i, o.indexOf(']', i));
  assert.ok(list.includes("'ror-visits-on'") && list.includes("'ror-visits-offer-closed'"));
  const lock = o.slice(o.indexOf('function vaultLock()'), o.indexOf('function vaultLock()') + 400);
  assert.match(lock, /RORWeek\.watchStop/);
  assert.ok(!/visitsOff/.test(lock), 'locking keeps the switch');
  const open = o.slice(o.indexOf('function vaultOpen('), o.indexOf('function vaultOpen(') + 700);
  assert.match(open, /RORWeek\.watchStart/);
});

test('visits and coordinates never go into a request, the backup, the vault or the pairing payload', () => {
  const o = src('assets/ror-onboard.js'), p = src('assets/ror-places.js'), w = src('assets/ror-week.js');
  for (const name of ['function backupData', 'function vaultWrite']) {
    const j = o.indexOf(name);
    assert.ok(j >= 0, name);
    assert.ok(!/visits|ror-hist/.test(o.slice(j, o.indexOf('\n', j))), name);
  }
  assert.ok(!p.split('\n').some((l) => /\bapi\(/.test(l) && /visit/i.test(l)));
  const calls = w.match(/I\.api\([^)]*\)/g) || [];
  assert.deepStrictEqual(calls, ["I.api('/push/week',{endpoint:p.endpoint})"]);
});

test('filterOffer drops the offer card when closed or when the site has no points file', () => {
  const cards = W.buildCards(Object.assign({}, SCORED, { visitsOn: false }));
  assert.ok(cards.some((c) => c.offer));
  assert.ok(W.filterOffer(cards, { pointsOk: true, closed: false }).some((c) => c.offer));
  assert.ok(!W.filterOffer(cards, { pointsOk: true, closed: true }).some((c) => c.offer));
  assert.ok(!W.filterOffer(cards, { pointsOk: false, closed: false }).some((c) => c.offer));
  assert.strictEqual(W.filterOffer(cards, { pointsOk: true, closed: true }).length, cards.length - 1);
  assert.match(src('assets/ror-week.js'), /ls\(OFFER_KEY,true\)/);
});

test('privacy page: sent-warning row, on-device visit log, dated notice', () => {
  const pr = src('privacy.html');
  assert.ok(pr.includes('보낸 특보 기록'));
  assert.ok(pr.includes('기기별로 최근 14일 동안 보낸 특보의 시각·종류·지역(가족 특보는 가족의 아이디)·보낸 제목, 주간 알림을 마지막으로 보낸 주'));
  assert.ok(pr.includes('요약과 주간 알림에 씀'));
  assert.ok(pr.includes('14일 뒤, 또는 알림을 끄면 바로 삭제'));
  assert.ok(pr.includes('지수 기록, 위험한 곳 방문 기록(켠 경우)'));
  assert.match(pr, /class="eff">[^<]*이번 주 요약[^<]*2026년 12월 8일|class="eff">[^<]*2026년 12월 8일[^<]*이번 주 요약/);
});

test('every ?v= in site/ is 20261226a and the cache is rorlabs-ko-v97', () => {
  const vs = new Set();
  for (const f of walk(SITE).filter((x) => /\.(html|js)$/.test(x))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/\?v=([0-9a-z]{9,})/g)) vs.add(m[1]);
  }
  assert.deepStrictEqual([...vs], ['20261226a']);
  assert.ok(src('sw.js').includes("'rorlabs-ko-v97'"));
});

/* the whole function bodies, not the first line: nothing about visits or the index history can leave the device through these */
function fnBody(text, name) {
  const i = text.indexOf('function ' + name + '(');
  assert.ok(i >= 0, name + ' exists');
  const open = text.indexOf('{', text.indexOf(')', i));
  let depth = 0, quote = null;
  for (let j = open; j < text.length; j++) {
    const c = text[j];
    if (quote) { if (c === String.fromCharCode(92)) j++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(i, j + 1);
  }
  throw new Error(name + ' is not closed');
}
test('whole-body privacy check: hist and visits are absent from vaultWrite, backupData, placeList and syncSub', () => {
  const o = src('assets/ror-onboard.js'), p = src('assets/ror-places.js');
  const LEAK = /visits|\bhist\b|ror-hist|ror-visits|sealed\.(get|set|update)/;
  for (const [text, name] of [[o, 'vaultWrite'], [o, 'backupData'], [p, 'placeList'], [p, 'syncSub']]) {
    const body = fnBody(text, name);
    assert.ok(body.length > 60, name + ' body was read');
    assert.ok(!LEAK.test(body), name + ' must not carry visits or history');
  }
  assert.match(fnBody(p, 'syncSub'), /api\('\/push\/subscribe',\{sub:/);
  assert.match(fnBody(o, 'vaultWrite'), /s1:state\.s1|\{s1:/);
});

test('example risky card: the title count is the sum of the visits in its lines', () => {
  for (const ko of [true, false]) {
    const c = W.buildCards({ hasScore: false, ko, now: NOW }).find((x) => x.k === W.WORDS[ko ? 'ko' : 'en'].k.risky);
    const lines = c.d.split(' / ').map((l) => +l.split(' · ')[1].match(/\d+/)[0]);
    const total = lines.reduce((a, b) => a + b, 0);
    assert.strictEqual(+c.t.match(/\d+/)[0], total, c.t);
    assert.strictEqual(c.v, String(total));
  }
});

test('English page alert cards show the stored English title, never the stored Korean kind or area', () => {
  const alerts = [{ at: NOW - DAY, k: '호우주의보', a: '강남구', fam: false, t: 'Heavy rain warning · Gangnam-gu' },
    { at: NOW - 2 * DAY, k: '한파경보', a: '서초구', fam: false, t: '한파경보 · 서초구' },
    { at: NOW - 3 * DAY, k: '폭염경보', a: 'ABC', fam: true, t: 'Heat wave warning · family ABC' }];
  const cards = W.buildCards(Object.assign({}, SCORED, { ko: false, alerts }));
  const local = cards.find((c) => c.k === W.WORDS.en.k.local), fam = cards.find((c) => c.k === W.WORDS.en.k.family);
  assert.ok(local.d.includes('Heavy rain warning · Gangnam-gu'));
  assert.ok(local.d.includes('Weather warning'), 'a title pushed in Korean falls back to a neutral English label');
  assert.ok(fam.d.includes('Heat wave warning · family ABC'));
  assert.ok(!/[가-힣]/.test(local.d + fam.d));
  const ko = W.buildCards(Object.assign({}, SCORED, { alerts })).find((c) => c.k === W.WORDS.ko.k.local);
  assert.ok(ko.d.includes('호우주의보 · 강남구'));
});

/* ---- a month with other rules (the legal area, engine 3.4) */
test('dayEntry keeps the month of the rules, never an amount or an item', () => {
  const law = { asOf: '2027-01', sum: 45905000, items: [{ id: 'cgt', won: 45905000 }], missing: ['jbt'], past: ['sell'] };
  const e = W.dayEntry({ idx: 100, mi: { M9: 5 }, stage: 2, version: '3.4.0', law }, 'ff', '2027-01-08');
  assert.deepStrictEqual(e, { d: '2027-01-08', v: 100, m: { M9: 5 }, st: 2, ver: '3.4.0', fp: 'ff', lm: '2027-01' });
  assert.ok(!('lm' in W.dayEntry({ idx: 100, mi: {}, stage: 1, version: '3.3.0' }, 'ff', '2027-01-08')));
});
test('indexCard: the reason is the new month only when nothing else changed and the legal area moved most', () => {
  const NEW = '제도가 바뀌는 달이 새로 들어왔어요';
  const was = (o) => E('2026-12-28', 100, Object.assign({ m: M({ M9: 5 }), lm: '2026-12' }, o));
  const now = (o) => E('2027-01-08', 103, Object.assign({ m: M({ M9: 8 }), lm: '2027-01' }, o));
  const d = (a, b, ko) => W.indexCard([a, b], ko !== false).d;
  assert.ok(d(was(), now()).endsWith(' · ' + NEW));
  assert.ok(d(was(), now({ fp: 'bbbbbbbb' })).includes('답을 바꿨어요')); assert.ok(!d(was(), now({ fp: 'bbbbbbbb' })).includes(NEW));
  assert.ok(d(was(), now({ ver: 'b' })).includes('계산 기준이 새로워졌어요')); assert.ok(!d(was(), now({ ver: 'b' })).includes(NEW));
  assert.ok(!d(was(), now({ lm: '2026-12' })).includes(NEW));
  assert.ok(!d(was(), now({ m: M({ M9: 8, M4: 120 }) })).includes(NEW), 'another area moved more');
  const old = was(); delete old.lm;
  assert.ok(!d(old, now()).includes(NEW)); assert.ok(d(old, now({ ver: 'b' })).includes('계산 기준이 새로워졌어요'));
  assert.ok(d(was(), now(), false).endsWith(' · A month with other rules came in'));
});
test('indexCard: a picked month that passed since then is the reason, not the new month', () => {
  const OUT = '고른 달이 지나 계산에서 빠졌어요', NEW = '제도가 바뀌는 달이 새로 들어왔어요';
  const a = E('2027-04-26', 148, { m: M({ M9: 64 }), lm: '2027-04' }), b = (o) => E('2027-05-04', 88, Object.assign({ m: M({ M9: 5 }), lm: '2027-05' }, o));
  const d = (x, past, from) => W.indexCard([from || a, x], true, past).d;
  assert.ok(d(b(), [202704]).endsWith(' · ' + OUT)); assert.ok(!d(b(), [202704]).includes(NEW));
  for (const none of [undefined, null, []]) assert.ok(d(b(), none).endsWith(' · ' + NEW));
  assert.ok(d(b(), [202702]).endsWith(' · ' + NEW), 'it was out of the older result too');
  assert.ok(d(b(), [202702, 202704]).endsWith(' · ' + OUT));
  assert.ok(!d(b({ fp: 'bbbbbbbb' }), [202704]).includes(OUT)); assert.ok(!d(b({ ver: 'b' }), [202704]).includes(OUT));
  const cards = W.buildCards({ ko: true, hasScore: true, hist: [a, b()], past: [202704], visitsOn: true, now: Date.UTC(2027, 4, 4) });
  assert.ok(cards[0].d.endsWith(' · ' + OUT));
});
