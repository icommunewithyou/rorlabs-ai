'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const S = require('../../api/cohort-groups.js');
const G = require('../../site/assets/ror-group.js');
const E = require('../../api/engine.js');
const { AGE_BANDS } = require('../../api/cohort-ages.js');

const now = (r) => { const n = E.currentSido(r); return n in E.KR_REGIONS ? n : ''; };
const rec = (band, region, occ, index, country) => ({ index_total: index === undefined ? 100 : index, ck: [country || 'KR', band, region, occ].join('|') });
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));

test('a group is a life stage, a place and a job; every one of them can be "all"', () => {
  const list = many(25, () => rec('25-34', '서울특별시', 'it')).concat(many(25, () => rec('25-34', '서울특별시', 'office')));
  const { groups } = S.groupStats(list, 'KR', now);
  assert.deepEqual(Object.keys(groups).sort(), ['25-34||', '25-34|서울특별시|', '||', '|서울특별시|'].sort(), 'each job group holds only 25');
  assert.equal(groups['25-34||'].n, 50);
});

test('49 people give nothing, and the number of people is rounded down to ten', () => {
  assert.deepEqual(S.groupStats(many(49, () => rec('85+', '', 'retired')), 'KR', now), { groups: {} });
  const list = many(108, () => rec('45-54', '부산광역시', 'self')).concat(many(3, () => rec('45-54', '제주특별자치도', 'self')));
  const { groups } = S.groupStats(list, 'KR', now), sent = JSON.stringify(groups);
  assert.equal(groups['45-54||self'].n, 110);
  assert.equal(groups['45-54|부산광역시|self'].n, 100);
  assert.ok(!sent.includes('제주') && !sent.includes('108') && !sent.includes('111'));
});

test('the nine deciles of the index, in whole numbers', () => {
  assert.deepEqual(S.groupStats(many(101, (i) => rec('55-64', '', 'home', 100 - i)), 'KR', now).groups['55-64||home'].q, [10, 20, 30, 40, 50, 60, 70, 80, 90]);
});

test('former province names count with today\'s; other countries and broken records do not count', () => {
  const list = many(20, () => rec('65-74', '광주광역시', 'home')).concat(many(20, () => rec('65-74', '전라남도', 'home')), many(10, () => rec('65-74', '전남광주통합특별시', 'home')),
    many(60, () => rec('65-74', '', 'home', 900, 'US')), [null, {}, { ck: 'KR|65-74||home', index_total: null }, rec('everyone', '', 'home')]);
  const { groups } = S.groupStats(list, 'KR', now);
  assert.equal(groups['65-74|전남광주통합특별시|home'].n, 50);
  assert.equal(groups['65-74||'].n, 50);
  assert.equal(groups['65-74||'].q[4], 100);
  for (const c of ['', 'K', 'KR|x', undefined]) assert.deepEqual(S.groupStats(list, c, now), { groups: {} });
});

test('a record saved under a former age band counts for every age only', () => {
  const { groups } = S.groupStats(many(50, () => rec('30-39', '', 'it')), 'KR', now);
  assert.deepEqual(Object.keys(groups).sort(), ['||', '||it']);
});

test('the page and the server name the groups alike, and job groups are in the order of the engine\'s answers', () => {
  assert.deepEqual(G.STAGES, AGE_BANDS);
  assert.deepEqual(G.OCCS, S.OCCS);
  const s1 = (occ, age) => ({ sido: '서울특별시', sgg: '서초구', age, sex: 'm', occ, hours: 2, house: 1, income: 400, health: 1, housing: 0, country: 'KR', assets: { dep: 0, stock: 0, deriv: 0, coin: 0 } });
  const label = (occ, age) => E.serverPayload('', s1(occ, age), E.stage1(s1(occ, age))).cohort_key;
  S.OCCS.forEach((o, i) => assert.equal(label(i, 40).occ, o));
  for (const [age, stage] of [[15, '15-24'], [24, '15-24'], [25, '25-34'], [44, '35-44'], [45, '45-54'], [64, '55-64'], [65, '65-74'], [84, '75-84'], [85, '85+'], [99, '85+']]) assert.equal(label(0, age).age_band, stage, String(age));
});

test('GET /api/cohort/groups through the server; an erased record leaves at once', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cohort-groups-')), port = 39000 + Math.floor(Math.random() * 900), base = 'http://127.0.0.1:' + port;
  const id = (i) => '11111111-1111-4111-8111-1111111111' + String(i).padStart(2, '0');
  fs.writeFileSync(path.join(dir, 'scores.json'), JSON.stringify(Object.fromEntries(many(50, (i) => [id(i), rec('25-34', '서울특별시', 'it')]))));
  const child = spawn(process.execPath, [path.join(__dirname, '../../api/server.js')], { env: { ...process.env, PORT: String(port), DATA_DIR: dir, PUSH_ADMIN_KEY: 'test-only-key' }, stdio: 'ignore' });
  t.after(() => child.kill());
  const get = async (q) => (await fetch(base + '/api/cohort/groups' + q)).json();
  for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/health'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
  assert.equal(Object.keys((await get('?country=KR')).groups).length, 8);
  assert.deepEqual(await get('?country=US'), { groups: {} });
  assert.deepEqual(await get(''), { groups: {} });
  await fetch(base + '/api/scores/' + id(0), { method: 'DELETE' });
  assert.deepEqual(await get('?country=KR'), { groups: {} });
});
