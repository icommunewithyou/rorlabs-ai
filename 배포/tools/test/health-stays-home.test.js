/* Run: node --test tools/test — the health area (M1) stays on the device (2026-12-20).
   The health area's index comes from a person's answers about their health, so it may be health information (민감정보).
   It is shown on the device and counts toward the overall index, but it never leaves the device on its own:
   - the score kept on the server (POST /api/scores) holds no M1 index and no M1 factor;
   - the monthly visitor groups hold no M1 band, and the type that costs most is picked among the other eight;
   - the age statistics for "future me" have no M1;
   - family members see the top 3 risks among the other eight.
   The server refuses to keep M1 even when an old page still sends it, and what it kept before is cleared once. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const HEALTH = require('../../api/health-area.js');
const E = require('../../api/engine.js');
const GROUPS = require('../../api/visit-groups.js');
const VISITS = require('../../api/visits.js');
const cohortAges = require('../../api/cohort-ages.js');
const FAMILY = require('../../api/family.js');
const { groupOf } = require('../../site/assets/ror-visits.js');
const { snapOf } = require('../../site/assets/ror-family.js');

const MI = { M1: 90, M2: 40, M3: 30, M4: 20, M5: 15, M6: 10, M7: 8, M8: 6, M9: 4 };
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));

test('the shared helpers leave out the health area without changing what they were given', () => {
  const rec = { index_total: 61, index_modules: Object.assign({}, MI), factors: [{ aru: 'M1', share_bucket: '20-30' }, { aru: 'M2', share_bucket: '10-20' }] };
  const out = HEALTH.scoreWithoutHealth(rec);
  assert.equal(out.index_modules.M1, undefined);
  assert.equal(out.index_modules.M2, 40);
  assert.deepEqual(out.factors.map(f => f.aru), ['M2']);
  assert.equal(rec.index_modules.M1, 90, 'the original is not changed');
  assert.equal(HEALTH.hasHealth(rec), true);
  assert.equal(HEALTH.hasHealth(out), false);
  assert.deepEqual(HEALTH.topWithoutHealth(['M1', 'M4', 'M2']), ['M4', 'M2']);
});

test('the score a page sends to the server has no health area', () => {
  const s1 = { country: 'KR', age: 41, sex: 'f', sido: '서울특별시', sgg: '중구', occ: 'office', income: 300, health: 'chronic', dep: 0, invest: 'none', house: 'rent' };
  const r = E.stage1(s1);
  r.top = ['M1', 'M2', 'M3'];
  const p = E.serverPayload('0b6f5c8e-1d2a-4c3b-9e8f-7a6b5c4d3e2f', s1, r);
  assert.equal(p.index_modules.M1, undefined);
  assert.equal(Object.keys(p.index_modules).length, 8);
  assert.ok(p.factors.every(f => f.aru !== 'M1'));
  assert.equal(p.index_total, r.idx, 'the overall index still counts health');
});

test('the visitor groups a page sends have no health area', () => {
  const w = { RORLabs: { _: { state: { synced: { t: 1 }, s1: { country: 'KR', age: 41, sido: '서울특별시', sgg: '중구' }, r1: { idx: 61, mi: Object.assign({}, MI) } } } } };
  const g = groupOf(w);
  assert.equal(g.mi.M1, undefined);
  assert.equal(g.mi.M2, 40);
});

test('family members see the top risks among the other eight', () => {
  assert.deepEqual(snapOf({ synced: { t: 1 }, r1: { idx: 61.6, top: ['M1', 'M2', 'M3'], mi: Object.assign({}, MI) } }), { score: 62, top: ['M2', 'M3', 'M4'] });
  assert.deepEqual(snapOf({ synced: { t: 1 }, r1: { idx: 61.6, top: ['M1', 'M2', 'M3'] } }), { score: 62, top: ['M2', 'M3'] }, 'without the area indices the list is only filtered');
  assert.deepEqual(snapOf({ synced: { t: 1 }, r1: { idx: 61.6, top: ['M1'] } }), { score: 62 });
});

const groupsOf = () => { const kr = GROUPS.koreaPlaces(E); return GROUPS.make({ gradeOf: E.gradeOf, weightsOf: () => E.W, regions: { KR: kr.regions }, districts: { KR: kr.districts } }); };

test('a visitor group keeps no health band, and the biggest risk is one of the other eight', () => {
  const G = groupsOf();
  const g = G.group({ country: 'KR', region: '서울특별시', age: 41, idx: 61, mi: Object.assign({}, MI) });
  assert.equal(g.M1, null);
  assert.equal(g.t !== 'M1', true);
  const noHealth = Object.assign({}, MI); delete noHealth.M1;
  assert.ok(G.group({ country: 'KR', region: '서울특별시', age: 41, idx: 61, mi: noHealth }), 'a group without the health area is counted');
  assert.equal(GROUPS.DIMS.includes('M1'), false, 'nobody can ask for the health band');
});

test('visitor groups kept before lose their health band, and the counts are merged', () => {
  const G = groupsOf(), dir = tmp('health-visits-');
  const a = G.keyOf(Object.assign(G.group({ country: 'KR', region: '서울특별시', age: 41, idx: 61, mi: Object.assign({}, MI) }), { M1: 'high', t: 'M1' }));
  const b = G.keyOf(Object.assign(G.group({ country: 'KR', region: '서울특별시', age: 41, idx: 61, mi: Object.assign({}, MI) }), { M1: 'low', t: 'M1' }));
  assert.notEqual(a, b);
  fs.mkdirSync(path.join(dir, 'visit-groups'));
  fs.writeFileSync(path.join(dir, 'visit-groups', '2026-12.json'), JSON.stringify({ groups: { [a]: 2, [b]: 3 }, kinds: 2, over: 0 }));
  const v = VISITS.init(dir, { now: () => Date.UTC(2026, 11, 20, 3), tz: 'Asia/Seoul', gradeOf: E.gradeOf, weightsOf: () => E.W, places: { KR: GROUPS.koreaPlaces(E) } });
  const atStart = JSON.parse(fs.readFileSync(path.join(dir, 'visit-groups', '2026-12.json'), 'utf8'));
  assert.equal(Object.keys(atStart.groups).length, 1, 'cleared when the server starts, before anyone asks');
  const r = v.groups({ source: 'visitors', from: '2026-12', to: '2026-12' });
  assert.equal(r.n, 5);
  assert.equal(r.by.M1, undefined);
  assert.equal(r.by.t.M1, undefined, 'a biggest risk that was the health area is no longer said');
  v.flush();
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'visit-groups', '2026-12.json'), 'utf8'));
  assert.equal(Object.keys(saved.groups).length, 1);
  assert.equal(Object.values(saved.groups)[0], 5);
  assert.equal(saved.kinds, 1);
});

test('the age statistics have no health area', () => {
  const store = {};
  for (let i = 0; i < 60; i++) store['t' + i] = { ck: 'KR|40-49|서울특별시|office', index_total: 60, index_modules: Object.assign({}, MI) };
  for (let i = 0; i < 60; i++) { const m = Object.assign({}, MI); delete m.M1; store['u' + i] = { ck: 'KR|50-59|서울특별시|office', index_total: 60, index_modules: m }; }
  const bands = Object.values(cohortAges.ageMedians(Object.values(store), 'KR').bands);
  assert.ok(bands.length >= 2, 'records without the health area are counted');
  for (const b of bands) assert.equal(b.mi.M1, undefined);
});

test('the family store keeps no health area in the top risks, now or from before', () => {
  const dir = tmp('health-family-');
  let f = FAMILY.init(dir, { now: () => Date.UTC(2026, 11, 20, 3), gradeOf: E.gradeOf });
  const a = { key: 'ka', name: 'a' }, b = { key: 'kb', name: 'b' };
  assert.ok(f.create(a).ok);
  const inv = f.invite(a); assert.ok(f.join(b, inv.code, '198.51.100.9').ok);
  f.setItems(a, { score: true, top: true }); f.setItems(b, { score: true, top: true });
  assert.ok(!f.setSnap(a, { top: ['M1', 'M2', 'M3'] }).error);
  const seen = f.view(b).family.members.find(m => m.top);
  assert.deepEqual(seen.top.mods, ['M2', 'M3']);
  assert.ok(!f.setSnap(a, { top: ['M1'], score: 50 }).error, 'a top list of only health keeps the score');
  assert.equal(f.view(b).family.members.find(m => m.score && m.score.idx === 50).top, undefined);
  f.flush();
  /* a file written before this rule */
  const file = path.join(dir, 'family.json'), data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const fam of Object.values(data.families)) for (const m of fam.members) m.snap.top = { mods: ['M1', 'M4'], day: '2026-12-19' };
  fs.writeFileSync(file, JSON.stringify(data));
  f = FAMILY.init(dir, { now: () => Date.UTC(2026, 11, 20, 3), gradeOf: E.gradeOf });
  for (const m of f.view(b).family.members) if (m.top) assert.deepEqual(m.top.mods, ['M4']);
});

/* ---- the score route: what an old page sends and what was kept before ---- */
const PORT = 38000 + Math.floor(Math.random() * 900);
const DIR = tmp('health-scores-');
const OLD = '1b6f5c8e-1d2a-4c3b-9e8f-7a6b5c4d3e2f', NEW = '2b6f5c8e-1d2a-4c3b-9e8f-7a6b5c4d3e2f';
let child;
function call(method, pathname, body) {
  const data = body === undefined ? null : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: pathname, method, headers: Object.assign({ 'X-Forwarded-For': '198.51.100.30', Origin: 'https://rorlabs.ai' }, data ? { 'Content-Type': 'application/json' } : {}) }, (res) => {
      const chunks = []; res.on('data', c => chunks.push(c));
      res.on('end', () => { let d = null; try { d = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { d = null; } resolve({ status: res.statusCode, data: d }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}
test.before(async () => {
  fs.writeFileSync(path.join(DIR, 'scores.json'), JSON.stringify({ [OLD]: { stage: 1, index_total: 61, index_modules: Object.assign({}, MI), index_band_95: [50, 70], factors: [{ aru: 'M1', share_bucket: '20-30' }, { aru: 'M2', share_bucket: '10-20' }], ck: 'KR|40-49|서울특별시|office', updated_at: '2026-12-19T00:00:00.000Z' } }));
  child = spawn(process.execPath, [path.join(__dirname, '..', '..', 'api', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DIR }), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { const r = await call('GET', '/api/health'); if (r.status === 200) return; } catch (e) { /* not listening yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});
test.after(() => { if (child) child.kill(); });

test('the server clears the health area it kept before, and does not keep it from an old page', async () => {
  const r = await call('POST', '/api/scores', { token: NEW, stage: 1, index_total: 61, index_modules: Object.assign({}, MI), index_band_95: [50, 70], factors: [{ aru: 'M1', share_bucket: '20-30', controllable: true }], cohort_key: { country: 'KR', age_band: '40-49', region: '서울특별시', occ: 'office' }, data_completeness: 0.45, source_mode: 'local', versions: { engine: E.VERSION } });
  assert.equal(r.status, 200);
  let kept = null;
  for (let i = 0; i < 40 && !kept; i++) {
    await new Promise(res => setTimeout(res, 100));
    try { const d = JSON.parse(fs.readFileSync(path.join(DIR, 'scores.json'), 'utf8')); if (d[NEW]) kept = d; } catch (e) { /* being written */ }
  }
  assert.ok(kept, 'the new score was saved');
  for (const tok of [OLD, NEW]) {
    assert.equal(kept[tok].index_modules.M1, undefined, tok);
    assert.ok(kept[tok].factors.every(f => f.aru !== 'M1'), tok);
  }
  assert.equal(kept[OLD].index_modules.M2, 40);
});
