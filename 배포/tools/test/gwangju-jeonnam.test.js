'use strict';
/* 광주광역시 + 전라남도 → 전남광주통합특별시 (2026-07-01). Every 시·군·구 kept its name, so a place under the new 시·도 scores
   exactly as the same place under its former 시·도; a place saved under a former name keeps scoring as before. */
const test = require('node:test');
const assert = require('node:assert');
const E = require('../../api/engine.js');

const NEW = '전남광주통합특별시';
const GJ = '광주광역시', JN = '전라남도';
const GJ_GU = ['동구', '서구', '남구', '북구', '광산구'];
const JN_SG = ['목포시', '여수시', '순천시', '나주시', '광양시', '담양군', '곡성군', '구례군', '고흥군', '보성군', '화순군', '장흥군', '강진군',
  '해남군', '영암군', '무안군', '함평군', '영광군', '장성군', '완도군', '진도군', '신안군'];
const formerOf = (g) => (GJ_GU.includes(g) ? GJ : JN);
const ANSWERS = [{ age: 40, sex: 'f' }, { age: 72, sex: 'm', occ: 3 }, { age: 25, sex: 'm', occ: 1, income: 250 }];
/* the same result apart from which name of the 시·도 it carries */
const noSido = (r) => JSON.parse(JSON.stringify(r, (k, v) => (k === 'sido' ? undefined : v)));

test('the region list has the merged 시·도 and not the former two', () => {
  const names = Object.keys(E.KR_REGIONS);
  assert.strictEqual(names.length, 16);
  assert.ok(!names.includes(GJ) && !names.includes(JN));
  assert.strictEqual(names[4], NEW, 'in the former 광주광역시 slot');
  /* 행정코드 order: 5 시, then the 5 former 광주 구, then the 17 군 */
  assert.deepStrictEqual(E.regionList(NEW).map((r) => r.name), JN_SG.slice(0, 5).concat(GJ_GU, JN_SG.slice(5)));
  assert.deepStrictEqual(E.KR_MERGED, { [NEW]: { [GJ]: GJ_GU.join(' '), [JN]: JN_SG.join(' ') } });
  assert.deepStrictEqual(E.regionList(GJ), []);
});

test('each place maps back to exactly one former 시·도', () => {
  for (const g of GJ_GU.concat(JN_SG)) {
    assert.strictEqual(E.dataSido(NEW, g), formerOf(g), g);
    assert.strictEqual(E.districtKey(NEW, g), formerOf(g) + '|' + g, g);
    assert.strictEqual(E.districtKey(formerOf(g), g), formerOf(g) + '|' + g, 'saved under the former name: ' + g);
  }
  assert.strictEqual(E.dataSido(NEW, null), NEW);
  assert.strictEqual(E.dataSido(NEW, '없는구'), NEW);
  assert.strictEqual(E.dataSido('인천광역시', '동구'), '인천광역시');
  assert.strictEqual(E.districtKey('인천광역시', '제물포구'), '인천광역시|동구', 'the 인천 alias still applies');
  assert.strictEqual(E.currentSido(GJ), NEW);
  assert.strictEqual(E.currentSido(JN), NEW);
  assert.strictEqual(E.currentSido('서울특별시'), '서울특별시');
  assert.ok(E.sameSido(GJ, NEW) && E.sameSido(NEW, JN) && E.sameSido(GJ, JN) && E.sameSido(NEW, NEW));
  assert.ok(!E.sameSido(GJ, '서울특별시') && !E.sameSido(null, null) && !E.sameSido(NEW, ''));
  assert.deepStrictEqual(E.formerSidos(), [GJ, JN]);
});

test('the statistics see the former 시·도 names, in order', () => {
  const ds = E.dataSidos();
  assert.strictEqual(ds.length, 17);
  assert.deepStrictEqual(ds.slice(3, 6), ['인천광역시', GJ, JN]);
  assert.ok(!ds.includes(NEW));
  assert.deepStrictEqual(E.dataRegionList(GJ).map((r) => r.name), GJ_GU);
  assert.deepStrictEqual(E.dataRegionList(JN).map((r) => r.name), JN_SG);
  assert.deepStrictEqual(E.dataRegionList('서울특별시'), E.regionList('서울특별시'));
});

test('every place scores the same under the new and the former 시·도 name', () => {
  for (const g of GJ_GU.concat(JN_SG)) {
    for (const a of ANSWERS) {
      const n = E.stage1(Object.assign({ sido: NEW, sgg: g }, a)), o = E.stage1(Object.assign({ sido: formerOf(g), sgg: g }, a));
      assert.deepStrictEqual(noSido(n), noSido(o), g + ' ' + JSON.stringify(a));
    }
    assert.strictEqual(E.districtEffect(NEW, g).level, 'district', g);
    assert.strictEqual(E.healthEffect(NEW, g).level, 'district', g);
    assert.strictEqual(E.hazardEffect(NEW, g).level, 'district', g);
    assert.ok(E.courtEffect(NEW, g), 'court ' + g);
    assert.strictEqual(E.fraudEffect(40, NEW, g).agency, GJ_GU.includes(g) ? '광주' : '전남', g);
    assert.strictEqual(E.regionCat(NEW, g), E.regionCat(formerOf(g), g), 'region type ' + g);
  }
  assert.strictEqual(E.regionCat(NEW, '동구'), 2, 'a former 광역시 구');
  assert.strictEqual(E.regionCat(NEW, '목포시'), 3);
  assert.strictEqual(E.regionCat(NEW, '신안군'), 4);
});

test('the result carries the name the person chose', () => {
  const r = E.stage1({ sido: NEW, sgg: '광산구', age: 40, sex: 'f' });
  const steps = [].concat(...Object.values(r.trace || {}));
  const withSido = steps.filter((s) => s.x && s.x.sido);
  assert.ok(withSido.length > 0);
  for (const s of withSido) assert.strictEqual(s.x.sido, NEW, s.f);
});

test('only the merged 시·도 known: the former rows mixed by population', () => {
  const lo = (a, b) => Math.min(a, b), hi = (a, b) => Math.max(a, b);
  const between = (v, a, b, what) => assert.ok(v >= lo(a, b) - 1e-9 && v <= hi(a, b) + 1e-9, what + ' ' + v + ' not in [' + a + ', ' + b + ']');
  const f = E.fraudEffect(40, NEW, null), fg = E.fraudEffect(40, GJ, null), fj = E.fraudEffect(40, JN, null);
  between(f.rrRegion, fg.rrRegion, fj.rrRegion, 'fraud');
  assert.notStrictEqual(f.rrRegion, 1, 'not the national figure');
  const h = E.hazardEffect(NEW, null);
  assert.strictEqual(h.level, 'sido');
  between(h.rrD, E.hazardEffect(GJ, null).rrD, E.hazardEffect(JN, null).rrD, 'disaster');
  assert.strictEqual(E.districtEffect(NEW, null).level, 'sido');
  assert.strictEqual(E.healthEffect(NEW, null).level, 'sido');
  assert.ok(E.courtEffect(NEW, null));
  const w = 1396 / (1396 + 1780);
  assert.ok(Math.abs(E.sidoValue({ [GJ]: 1, [JN]: 0 }, NEW, null) - w) < 1e-12);
  assert.deepStrictEqual(E.sidoValue({ [GJ]: { g: [1, 3] }, [JN]: { g: [1, 3] } }, NEW, null), { g: [1, 3] });
  assert.strictEqual(E.sidoValue({ [GJ]: 1 }, NEW, null), null, 'a missing former row is not guessed');
  assert.strictEqual(E.sidoValue({ [GJ]: 1, [JN]: 2 }, NEW, '동구'), 1);
});

test('a name that is only a property of every object is no 시·도', () => {
  for (const k of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.strictEqual(E.currentSido(k), k, k);
    assert.strictEqual(E.dataSido(k, '동구'), k, k);
    assert.deepStrictEqual(E.regionList(k), [], k);
    assert.deepStrictEqual(E.dataRegionList(k), [], k);
    assert.ok(!E.sameSido(k, NEW), k);
    assert.strictEqual(E.sidoValue({ [GJ]: 1, [JN]: 2 }, k, null), null, k);
  }
  const FEED = require('../../api/feed.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feed-proto-'));
  try {
    const f = FEED.init(dir, { regions: Object.keys(E.KR_REGIONS), current: E.currentSido });
    const post = { key: (1).toString(16).padStart(64, '0'), name: 'Ann_1', kind: 'tip', area: 'M3', text: 'I moved my commute thirty minutes earlier.', ip: '1.1.1.1', agree: true };
    for (const region of ['constructor', '__proto__', 'toString']) assert.deepStrictEqual(f.post(Object.assign({ region }, post)), { error: 'region' }, region);
    f.flush();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the merged 시·도 alone: a region type of its larger part, and fire counts added up', () => {
  assert.strictEqual(E.regionCat(NEW, null), 3, 'read as 전라남도, the larger former part');
  const FD = require('../../api/fire-data.js');
  const fire = E.hazardEffect(NEW, null).fire;
  for (const k of ['n', 'dead', 'inj']) assert.strictEqual(fire[k], FD.sido[GJ][k] + FD.sido[JN][k], k);
  const lo = Math.min(FD.sido[GJ].perCap, FD.sido[JN].perCap), hi = Math.max(FD.sido[GJ].perCap, FD.sido[JN].perCap);
  assert.ok(fire.perCap >= lo && fire.perCap <= hi, 'a rate stays a rate');
});

test('a rebuilt table without the former 광주·전남 rows stops the build', () => {
  const { assertMergedRows } = require('../alias-guard.js');
  const RD = require('../../api/region-data.js');
  assert.doesNotThrow(() => assertMergedRows(RD.d, E.KR_MERGED, 'region-data', RD.sido));
  const renamed = Object.fromEntries(Object.entries(RD.d).map(([k, v]) => [k.replace(/^(광주광역시|전라남도)\|/, NEW + '|'), v]));
  assert.throws(() => assertMergedRows(renamed, E.KR_MERGED, 'region-data'), /region-data lacks rows that KR_MERGED needs \(광주광역시\|동구/);
  const noSido = Object.assign({}, RD.sido); delete noSido[JN];
  assert.throws(() => assertMergedRows(RD.d, E.KR_MERGED, 'region-data', noSido), /\(전라남도\)/);
});

test('the population weights match the figures the fraud table was built from', () => {
  const FD = require('../../api/fraud-data.js');
  for (const [k, sido, pop] of [['광주', GJ, 1396], ['전남', JN, 1780]]) {
    const a = FD.agency[k];
    assert.strictEqual(a.sido, sido);
    const derived = (a.lossEok * 1e8) / a.perCap / 1000;
    assert.ok(Math.abs(derived - pop) / pop < 0.005, k + ' ' + derived);
  }
});

test('former names keep their rows in every table', () => {
  const RD = require('../../api/region-data.js'), HD = require('../../api/health-data.js'), FD = require('../../api/fire-data.js');
  for (const g of GJ_GU.concat(JN_SG)) {
    const k = formerOf(g) + '|' + g;
    assert.ok(RD.d[k] && HD.d[k] && FD.d[k], k);
  }
  for (const s of [GJ, JN]) assert.ok(RD.sido[s] && HD.sido[s] && FD.sido[s], s);
});

/* ---- around the engine: the feed, visits, alerts, offers and the boundary file use the same names */
const fs = require('fs');
const os = require('os');
const path = require('path');

test('the feed takes a former name and lists it under the merged one, also for posts kept from before', () => {
  const FEED = require('../../api/feed.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feed-gj-'));
  try {
    const REGIONS = Object.keys(E.KR_REGIONS), A = (1).toString(16).padStart(64, '0');
    const post = { key: A, name: 'Ann_1', kind: 'tip', area: 'M3', text: 'I moved my commute thirty minutes earlier.', ip: '1.1.1.1', agree: true };
    /* a post kept while 광주광역시 was still a region */
    const before = FEED.init(dir, { regions: REGIONS.concat([GJ]) });
    assert.strictEqual(before.post(Object.assign({ region: GJ }, post)).ok, true);
    before.flush();
    const f = FEED.init(dir, { regions: REGIONS, current: E.currentSido });
    assert.deepStrictEqual(f.list({}).items.map((p) => p.region), [NEW], 'kept, under the merged name');
    const r = f.post(Object.assign({ region: JN }, post, { text: 'A second thing that worked for me here.' }));
    assert.strictEqual(r.ok, true, JSON.stringify(r));
    assert.strictEqual(f.list({ region: NEW }).items.length, 2);
    assert.strictEqual(f.list({ region: GJ }).items.length, 2, 'a former name asks for the merged one');
    assert.deepStrictEqual(f.post(Object.assign({ region: '없는도' }, post)), { error: 'region' });
    f.flush();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a visitor under a former name is counted under the merged 시·도, the same 시·군·구', () => {
  const GROUPS = require('../../api/visit-groups.js');
  const K = GROUPS.koreaPlaces(E);
  assert.ok(K.regions.includes(NEW) && !K.regions.includes(GJ));
  assert.strictEqual(K.renamed[GJ], NEW);
  assert.strictEqual(K.renamed[JN + ' 목포시'], NEW + ' 목포시');
  assert.deepStrictEqual(K.districts[GJ + ' 동구'], ['동구', GJ, GJ + ' 동구'], 'what was counted before keeps its label');
  const G = GROUPS.make({ gradeOf: E.gradeOf, weightsOf: () => E.W, regions: { KR: K.regions }, districts: { KR: K.districts }, renamed: { KR: K.renamed } });
  const mi = {}; for (const k of Object.keys(E.W)) mi[k] = Math.round(E.W[k] * 80 * 10) / 10;
  const raw = (region, district) => ({ country: 'KR', region, district, age: 40, idx: 80, mi });
  for (const [region, district] of [[GJ, GJ + ' 동구'], [NEW, NEW + ' 동구']]) {
    const g = G.group(raw(region, district));
    assert.strictEqual(g.r, NEW, region);
    assert.strictEqual(g.d, NEW + ' 동구', region);
  }
  assert.strictEqual(G.group(raw(JN, JN + ' 동구')).d, '?', '동구 was never in 전라남도');
});

test('an operator alert to a 시·도 reaches places saved under the former and the merged names', async () => {
  const http = require('http'), crypto = require('crypto');
  const srv = http.createServer((q, r) => { q.resume(); r.writeHead(201); r.end(); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'push-gj-'));
  const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sub = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { endpoint: 'http://127.0.0.1:' + srv.address().port + '/p', keys: { p256dh: b64u(e.getPublicKey()), auth: b64u(crypto.randomBytes(16)) } }; };
  const rec = (sido, sgg) => ({ sub: sub(), places: [{ sido, sgg }], topics: { risk: true, news: false }, lang: 'ko', at: Date.now() });
  fs.writeFileSync(path.join(dir, 'push.json'), JSON.stringify({ a: rec(GJ, '동구'), b: rec(NEW, '동구'), c: rec(JN, '목포시'), d: rec('서울특별시', '동구') }));
  const push = require('../../api/push.js').init(dir, { sendTimeoutMs: 2000 });
  try {
    const who = async (sido, sgg) => (await push.broadcast({ topic: 'risk', title: 't', body: 'b', sido, sgg })).matched;
    assert.strictEqual(await who(NEW), 3);
    assert.strictEqual(await who(GJ), 3, 'a former name is the same 시·도 now');
    assert.strictEqual(await who(NEW, '동구'), 2);
    assert.strictEqual(await who('서울특별시', '동구'), 1);
    assert.deepStrictEqual(push.stats().places_by_sido, { [NEW]: 3, 서울특별시: 1 });
  } finally { srv.close(); push.flush && push.flush(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('weather warnings reach a place saved under the merged name', () => {
  const wrn = require('../../api/wrn.js');
  /* 기상청 t6 writes the merged area as "전남광주통합시" (2026-12-08) */
  const ws = wrn.parse('o 호우경보 : 전남광주통합시(흑산도.홍도)\no 대설경보 : 광주, 전라남도(목포)');
  const hits = (place) => ws.filter((w) => w.areas.some((a) => wrn.covers(a, place))).map((w) => w.kind);
  assert.deepStrictEqual(hits({ sido: NEW, sgg: '신안군' }), ['호우']);
  assert.deepStrictEqual(hits({ sido: JN, sgg: '신안군' }), ['호우'], 'saved under the former name: as before');
  assert.deepStrictEqual(hits({ sido: NEW, sgg: '목포시' }), ['대설']);
  assert.deepStrictEqual(hits({ sido: NEW, sgg: '광산구' }), ['대설']);
  assert.deepStrictEqual(hits({ sido: NEW, sgg: '여수시' }), []);
  assert.deepStrictEqual(hits({ sido: '서울특별시', sgg: '동구' }), []);
  /* only the merged 시·도 saved: a warning for a whole former province reaches, one for a part of it does not */
  assert.deepStrictEqual(hits({ sido: NEW, sgg: null }), ['대설'], '"광주" is all of the former 광주광역시');
  assert.deepStrictEqual(wrn.parse('o 폭염경보 : 전남광주통합시').filter((w) => w.areas.some((a) => wrn.covers(a, { sido: NEW }))).length, 1);
});

test('an offer for a former name still finds people under the merged one, and only its part', () => {
  const { matches, profileOf } = require('../../site/assets/ror-offers.js');
  const me = (sido, sgg) => profileOf({ sido, sgg }, null);
  assert.ok(matches({ sido: [GJ] }, me(NEW, '광산구')));
  assert.ok(!matches({ sido: [GJ] }, me(NEW, '목포시')), '목포 was never 광주광역시');
  assert.ok(matches({ sido: [JN] }, me(NEW, '목포시')));
  assert.ok(matches({ sido: [NEW] }, me(GJ, '동구')), 'saved under the former name');
  assert.ok(matches({ sido: [NEW] }, me(NEW, null)));
  assert.ok(!matches({ sido: [GJ] }, me(NEW, null)), 'which part is not known: not loosened');
  assert.ok(!matches({ sido: ['서울특별시'] }, me(NEW, '동구')));
});

test('the boundary file finds the merged 시·도 and 인천 new 구', () => {
  const D = require('../../site/assets/kr-districts.js');
  assert.match(D.version, /ver20261001/);
  const at = (lat, lon) => { const r = D.find(lat, lon); return r && r.sido + ' ' + r.sgg; };
  assert.strictEqual(at(35.1601, 126.8514), NEW + ' 서구', '광주 시청');
  assert.strictEqual(at(34.8110, 126.4630), NEW + ' 무안군', '남악');
  assert.strictEqual(at(34.7604, 127.6622), NEW + ' 여수시');
  assert.strictEqual(at(37.4920, 126.4930), '인천광역시 영종구');
  assert.strictEqual(at(37.5360, 126.6430), '인천광역시 서해구', '청라');
  assert.strictEqual(at(37.5990, 126.6680), '인천광역시 검단구');
  assert.strictEqual(at(37.4780, 126.6380), '인천광역시 제물포구', '송림동');
});
