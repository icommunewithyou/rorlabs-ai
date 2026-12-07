'use strict';
/* ror-family.js: what the family panel sends and what it shows. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const FILE = path.join(SITE, 'assets/ror-family.js');
const load = () => require(FILE);

test('the account card opens the family panel', () => {
  const account = read('assets/ror-account.js');
  assert.match(account, /RORFamily\.panel\(\)/);
  assert.match(account, /family:'가족'/);
  assert.match(account, /family:'Family'/);
  for (const page of ['ko/index.html', 'index.html']) assert.match(read(page), /ror-family\.js\?v=/, page);
});

test('a score is sent only when kept on the server', () => {
  const { snapOf } = load();
  assert.strictEqual(snapOf({ synced: null, r1: { idx: 61.6, top: ['M1', 'M2', 'M3', 'M4'] } }), null);
  assert.deepStrictEqual(snapOf({ synced: { t: 1 }, r1: { idx: 61.6, top: ['M1', 'M2', 'M3', 'M4'] } }), { score: 62, top: ['M1', 'M2', 'M3'] });
  assert.deepStrictEqual(snapOf({ synced: { t: 1 }, r1: { idx: 10, top: ['M9'] }, r2: { idx: 40.2, top: ['M4', 'M5'] } }), { score: 40, top: ['M4', 'M5'] });
  assert.strictEqual(snapOf({ synced: { t: 1 } }), null);
});

test('sent again only when it changed', () => {
  const { needsSnap } = load();
  assert.strictEqual(needsSnap({ score: 62 }, { score: 62 }, { score: true }), false);
  assert.strictEqual(needsSnap({ score: 62 }, { score: 63 }, { score: true }), true);
  assert.strictEqual(needsSnap({ score: 62 }, { score: 63 }, { score: false }), false);
  assert.strictEqual(needsSnap(null, { score: 63 }, { score: true }), true);
  assert.strictEqual(needsSnap({ top: ['M1'] }, { top: ['M1'] }, { top: true }), false);
  assert.strictEqual(needsSnap({ top: ['M1'] }, { top: ['M2'] }, { top: true }), true);
});

test('rows show only what came back, and what a member turned on', () => {
  const { rowsOf } = load();
  const view = { family: { max: 6, invites: 0, device: { on: false }, members: [
    { id: 'me1', me: true, creator: true, joined: 1, items: { alerts: true, score: false, top: true } },
    { id: 'mom', me: false, creator: false, joined: 2, items: { alerts: true, score: true, top: true },
      score: { idx: 62, band: 'watch', day: '2026-12-05' }, top: { mods: ['M3', 'M4', 'M1'], day: '2026-12-05' } },
    { id: 'bro', me: false, creator: false, joined: 3, items: { alerts: false, score: false, top: true }, top: { mods: ['M1'], day: '2026-12-05' } }
  ] } };
  const rows = rowsOf(view, { mom: '엄마' }, 'ko');
  const text = rows.map((r) => r.who + '|' + r.line).join('\n');
  assert.match(text, /엄마\|.*큰 위험: 교통, 돈, 건강/);
  assert.ok(!/bro\|.*지수/.test(text), 'no score line for a member without one');
  assert.ok(rows.some((r) => r.who === 'bro' && /큰 위험: 건강/.test(r.line)));
  assert.ok(!rows.some((r) => /지수/.test(r.line) && r.who === 'mom'), 'my score is off, so mom\'s is not shown');
  assert.ok(rows.some((r) => r.who === '엄마' && r.line === "엄마가 '종합 지수'를 켰어요. 켜면 서로 봐요." && r.offer === 'score'));
  const shown = rowsOf({ family: { members: [view.family.members[0], Object.assign({}, view.family.members[1], { items: { alerts: false, score: true, top: false } })] } }, {}, 'ko');
  assert.ok(shown.every((r) => !/큰 위험/.test(r.line)));
  const mine = JSON.parse(JSON.stringify(view)); mine.family.members[0].items.score = true;
  assert.ok(rowsOf(mine, { mom: '엄마' }, 'ko').some((r) => /지수 62 \(주의\) · 12월 5일/.test(r.line)));
  assert.deepStrictEqual(rowsOf({ family: null }, {}, 'ko'), []);
});

test('every word is text', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  assert.ok(!/innerHTML/.test(src));
  assert.ok(!/<script/i.test(src));
  assert.ok(src.split('\n').length < 450);
});

test('score and top offers stay locked until the score is kept on the server', () => {
  const { canTurnOn } = load();
  assert.strictEqual(canTurnOn('alerts', null), true);
  assert.strictEqual(canTurnOn('score', null), false);
  assert.strictEqual(canTurnOn('top', null), false);
  assert.strictEqual(canTurnOn('score', { t: 1 }), true);
  assert.strictEqual(canTurnOn('top', { t: 1 }), true);
});

test('the offer sentence takes the right particles for each name and item', () => {
  const { rowsOf } = load();
  const view = (id, items) => ({ family: { members: [{ id: 'me1', me: true, items: {} }, { id, me: false, items }] } });
  const line = (id, k) => rowsOf(view(id, { [k]: true }), {}, 'ko')[0].line;
  assert.strictEqual(line('엄마', 'score'), "엄마가 '종합 지수'를 켰어요. 켜면 서로 봐요.");
  assert.strictEqual(line('동생', 'alerts'), "동생이 '동네 특보·재난 알림'을 켰어요. 켜면 서로 봐요.");
  assert.strictEqual(line('mom', 'top'), "mom님이 '큰 위험 3가지'를 켰어요. 켜면 서로 봐요.");
  assert.match(rowsOf(view('mom', { score: true }), {}, 'en')[0].line, /^mom turned on “overall index”/);
});

test('counts, invite time and the join question read naturally', () => {
  const { WORDS } = load();
  assert.strictEqual(WORDS.en.count(1), '1 person');
  assert.strictEqual(WORDS.en.count(3), '3 people');
  assert.strictEqual(WORDS.ko.count(3), '3명');
  assert.strictEqual(WORDS.ko.joinAsk('', 2), '이 가족(2명)에 들어갈까요?');
  assert.strictEqual(WORDS.en.joinAsk('', 1), 'Join this family (1 person)?');
  assert.strictEqual(WORDS.ko.joinAsk('엄마', 2), '엄마님의 가족(2명)에 들어갈까요?');
  const d = new Date(2026, 11, 11, 15, 0);
  assert.strictEqual(WORDS.ko.until(d), '12월 11일 오후 3시까지, 한 번만 쓸 수 있어요.');
  assert.strictEqual(WORDS.en.until(d), 'Works once, until Dec 11, 3 PM.');
  assert.ok(WORDS.ko.joinNote && WORDS.en.joinNote);
  for (const k of ['none', 'off', 'other', 'net']) assert.ok(WORDS.ko.err[k] && WORDS.en.err[k], k);
});

test('privacy lists the family row', () => {
  const html = read('privacy.html');
  const row = (html.match(/<tr><td>가족 묶음.*?<\/tr>/s) || [''])[0];
  assert.ok(row, 'a 가족 묶음 row in the table');
  assert.match(row, /시·군·구/);
  assert.match(row, /바로 지/);
  const notices = html.match(/<p class="eff">.*?<\/p>/gs) || [];
  assert.ok(notices.some(n => /가족/.test(n) && /2026년 12월 8일/.test(n)), 'a dated notice about 가족');
});
