'use strict';
/* "My own weights" saved before the legal area's weight went up (2026-12-24, Korea only): they were chosen next to the old
   weights, so they are turned into the new ones when read. Checked on the real page (real-page.js) and on the functions. */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./real-page.js');
const M = require('../../site/assets/ror-mine.js');
const E = require('../../api/engine.js');

const AT = '2026-12-24T03:00:00Z', KO = 'ko/index.html', EN = 'index.html';
const KR = { sido: '부산광역시', sgg: '해운대구', age: 58, sex: 'm', occ: 0, hours: 2, house: 1, income: 363, health: 1, housing: 0, country: 'KR', assets: { dep: 1000 } };
const US = { age: 61, sex: 'f', occ: 0, house: 1, income: 3000, health: 2, housing: 1, country: 'US', fx: 1, assets: { dep: 500, stock: 0, deriv: 0, coin: 0 } };
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 0, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };
const RESULT = { 'ror-s1': KR, 'ror-s2': SALE };
/* the weights before the change, both countries; the U.S. still has them */
const BEFORE = { M1: .35, M2: .095, M3: .145, M4: .205, M5: .01, M6: .109, M7: .043, M8: .032, M9: .011 };
const NOW = E.weights('KR'), pct = (w) => M.defaults(w), sum = (o) => M.AREAS.reduce((a, k) => a + o[k], 0);
const near = (a, b, eps) => assert.ok(Math.abs(a - b) < (eps || 1e-4), a + ' ≈ ' + b);
const site = (p) => +p.text('.mine-site .num'), mine = (p) => +p.text('.mine-me .num');
const open = (store, o) => P.open({ page: KO, at: AT, store, ...o });
/* health twice as heavy as before, chosen next to the old weights */
const CHOSEN = M.rebalance(pct(BEFORE), 'M1', 60);

test('the U.S. has the weights Korea had: the page asks for them there', () => {
  assert.deepEqual(E.weights('US'), BEFORE, 'when the U.S. weights change, ror-mine.js must keep these for Korean values without a mark');
  assert.ok(NOW.M9 / BEFORE.M9 > 1.6);
});
test('saved next to the old weights and never moved from them: my index is the site index', async () => {
  const p = await open({ ...RESULT, 'ror-myw': pct(BEFORE) });
  assert.ok(site(p) > 150, 'a large amount in the legal area: ' + site(p));
  assert.equal(mine(p), site(p));
});
test('a choice made then weighs each area as it did against the site', async () => {
  const p = await open({ ...RESULT, 'ror-myw': CHOSEN }), r = p.win.RORLabs._.cur();
  let up = 0, all = 0; M.AREAS.forEach((k) => { const x = CHOSEN[k] / BEFORE[k]; up += r.mi[k] * x; all += NOW[k] * x; });
  assert.equal(mine(p), Math.round(up / all));
});
test('reading writes nothing; a move saves with its mark, and what was saved is read as it is, however often', async () => {
  let store = { ...RESULT, 'ror-myw': CHOSEN };
  const first = await open(store); assert.deepEqual(first.store()['ror-myw'], CHOSEN);
  const s = first.doc.querySelectorAll('#mine input')[3]; s.value = '40'; s.oninput();
  const after = mine(first), saved = first.store()['ror-myw'];
  assert.deepEqual(Object.keys(saved), M.AREAS.concat('of')); near(sum(saved), 100);
  for (let i = 0; i < 3; i++) { const p = await open({ ...RESULT, 'ror-myw': saved }); assert.equal(mine(p), after); assert.deepEqual(p.store()['ror-myw'], saved); }
  /* a page from before reads the nine numbers and leaves the mark alone */
  const nine = { ...saved }; delete nine.of; assert.deepEqual(M.clean(saved), nine);
});
test('a device with an older saved model: nothing to turn there, and right again with the new one', async () => {
  const b = { ...P.MODEL._bundle() }; delete b.RORLaw;
  const c = JSON.parse(JSON.stringify(b.RORCalib)); c.W = c.meta.us.W; c.meta.F = c.meta.us.F; delete c.meta.us; b.RORCalib = c;
  const offline = { payload: null }, model = { ...P.seal(b), at: Date.parse(AT) };
  const p = await open({ 'ror-s1': KR, 'ror-m': model, 'ror-myw': pct(BEFORE) }, offline); assert.equal(mine(p), site(p));
  const s = p.doc.querySelectorAll('#mine input')[0], was = s.value; s.value = String(+was); s.oninput();
  assert.ok(Math.abs(mine(p) - site(p)) <= 1);
  const later = await open({ ...RESULT, 'ror-myw': p.store()['ror-myw'] }); assert.ok(Math.abs(mine(later) - site(later)) <= 2, mine(later) + ' and ' + site(later));
});
test('weights of the U.S. page stay as they are', async () => {
  const w = M.rebalance(pct(BEFORE), 'M9', 20), p = await P.open({ page: EN, at: AT, store: { 'ror-s1': US, 'ror-myw': w } });
  assert.equal(mine(p), Math.round(M.myIndex(p.win.RORLabs._.cur().mi, BEFORE, w)));
  assert.deepEqual(M.adopt(w, BEFORE, BEFORE), w);
});
test('a damaged or half-old value never stops the page', async () => {
  const w = pct(NOW), marks = [null, 0, 'x', [], {}, { M1: 1 }, { ...NOW, M9: 0 }, { ...NOW, M9: -1 }, { ...NOW, M9: 'x' }, { ...NOW, M9: null }];
  for (const of of marks) { const got = M.adopt({ ...w, of }, NOW, BEFORE); assert.deepEqual(got, M.clean(w), 'a mark that cannot be read: saved by this page, taken as it is · ' + JSON.stringify(of)); }
  for (const v of [null, 5, 'x', [], {}, { of: NOW }, { ...w, M4: null }, { ...w, M4: 1e9, of: NOW }]) assert.equal(M.adopt(v, NOW, BEFORE), null);
  for (const basis of [null, {}, { M1: .5 }]) assert.deepEqual(M.adopt(w, basis, BEFORE), M.clean(w), 'no weights to turn them into');
  const only = Object.fromEntries(M.AREAS.map((k) => [k, k === 'M9' ? 100 : 0])); assert.deepEqual(M.adopt(only, NOW, BEFORE), only);
  for (const v of ['x', { M1: 100 }, { ...w, of: 'x' }, { ...w, of: { M9: 'x' } }]) { const p = await open({ ...RESULT, 'ror-myw': v }); assert.equal(mine(p), site(p)); }
});
