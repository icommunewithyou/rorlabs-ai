'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const wrn = require('../../api/wrn.js');

const GANGNAM = { sido: '서울특별시', sgg: '강남구', role: 'home' };
const warning = (kind) => ({ kind: kind, name: kind + '경보', areas: [{ sido: '서울특별시', parts: ['강남구'] }] });
const sub = (id, places, extra) => Object.assign({ id: id, places: places, topics: { risk: true }, lang: 'ko' }, extra || {});
const family = (targets) => ({
  alertSources: () => [{ key: 'k1', name: '엄마', pushIds: ['s1'] }],
  alertTargets: (key) => key === 'k1' ? targets : []
});

test("a warning at a family member's home reaches the others", () => {
  const items = wrn.planFamily([warning('호우')], [sub('s1', [GANGNAM]), sub('r1', [])], family(['r1']));
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0].id, 'r1');
  assert.strictEqual(items[0].from, '엄마');
  assert.strictEqual(items[0].fam, true);
  assert.strictEqual(items[0].key, 'fam|호우경보|서울특별시|강남구|k1');
});

test('no home no alert', () => {
  const items = wrn.planFamily([warning('호우')], [sub('s1', [{ sido: '서울특별시', sgg: '강남구', role: 'work' }]), sub('r1', [])], family(['r1']));
  assert.strictEqual(items.length, 0);
});

test('gone device skipped', () => {
  assert.strictEqual(wrn.planFamily([warning('호우')], [sub('s1', [GANGNAM])], family(['r1'])).length, 0);
  assert.strictEqual(wrn.planFamily([warning('호우')], [sub('r1', [])], family(['r1'])).length, 0);
});

test("the sender's own alerts off does not matter", () => {
  const items = wrn.planFamily([warning('호우')], [sub('s1', [GANGNAM], { topics: { risk: false } }), sub('r1', [])], family(['r1']));
  assert.strictEqual(items.length, 1);
});

test('the message names the district', () => {
  const p = { w: warning('호우'), place: GANGNAM, from: '엄마', lang: 'ko' };
  const ko = wrn.familyMessage(p);
  assert.ok(ko.b.includes('가족 엄마의 집(서울 강남구)'));
  assert.strictEqual(ko.t, '호우경보 · 가족 엄마');
  const en = wrn.familyMessage(Object.assign({}, p, { lang: 'en' }));
  assert.ok(en.b.includes('family member'));
  assert.ok(en.b.includes('home ('));
});

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wrn-fam-'));
  const calls = [];
  const push = { list: () => [], deliver: async (id, data) => { calls.push({ id, data }); return 'sent'; } };
  return { w: wrn.init(dir, push, '', () => {}), calls };
}
const item = (kind) => ({ id: 'r1', lang: 'ko', key: 'fam|' + kind + '|x', w: warning(kind), place: GANGNAM, from: '엄마', fam: true });

test('three a day per device, once per warning', async () => {
  const a = setup();
  const res = await a.w.deliverFamily(['호우', '대설', '강풍', '태풍'].map(item), false);
  assert.strictEqual(a.calls.length, 3);
  assert.strictEqual(res.sent, 3);
  assert.strictEqual(res.cap, 1);
  const b = setup();
  const res2 = await b.w.deliverFamily([item('호우'), item('호우')], false);
  assert.strictEqual(b.calls.length, 1);
  assert.strictEqual(res2.dup, 1);
});
