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
  assert.ok(rows.some((r) => r.who === '엄마' && r.line === "엄마가 '종합 지수'을 켰어요. 켜면 서로 봐요." && r.offer === 'score'));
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
