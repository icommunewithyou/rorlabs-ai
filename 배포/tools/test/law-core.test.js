'use strict';
/* The browser core (web-src/ror-core.js with the two law modules and the engine inlined) run as the page runs it, unobfuscated:
   the page gets the law result and short lists, never the tables, and the rule changes are counted from the Korean month. */
require('./law-pin.js').install();   /* the table the expected numbers were written for */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '../..');
const BUILT = path.join(ROOT, 'site/assets/ror-core.js');
const snapshot = () => ({ text: fs.readFileSync(BUILT, 'utf8'), at: fs.statSync(BUILT).mtimeMs });
const before = snapshot();
const { assemble } = require('../build-public.js');
const E = require('../../api/engine.js');
const MODEL = require('../../api/model.js');

const P = { age: 58, sex: 'm', occ: 0, house: 1, income: 363, health: 1, housing: 0, sido: '부산광역시', sgg: '해운대구', country: 'KR', assets: { dep: 1000 } };
const US = { age: 40, sex: 'm', occ: 0, house: 1, income: 5000, health: 1, housing: 0, country: 'US', fx: 1, regionCat: 2,
  assets: { dep: 3000, stock: 4000, deriv: 500, coin: 500 } };
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 0, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };
const deepFreeze = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(deepFreeze); Object.freeze(x); } return x; };
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));   /* out of the vm's realm */

/* an answer of GET /api/model for a model of our own, sealed as api/model.js does it */
function seal(bundle) {
  const t = 'test-nonce', key = crypto.createHash('sha256').update(MODEL.SALT + t, 'utf8').digest(), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv), ct = Buffer.concat([c.update(JSON.stringify(bundle), 'utf8'), c.final()]);
  return { v: 'test', t, d: Buffer.concat([iv, ct, c.getAuthTag()]).toString('base64') };
}
const without = (name) => { const b = { ...MODEL._bundle() }; delete b[name]; return seal(b); };

/* one page load: the facade as the page scripts get it. payload null = no answer from the server; at = the clock */
async function load({ payload = MODEL.payload(), at } = {}) {
  const loaded = [], handlers = {};
  const box = {
    atob, TextEncoder, TextDecoder, Uint8Array, Promise, AbortController, setTimeout, clearTimeout, crypto: crypto.webcrypto,
    localStorage: { getItem: () => null, setItem() {} },
    fetch: () => (payload ? Promise.resolve({ ok: true, json: () => Promise.resolve(payload) }) : Promise.reject(new Error('offline'))),
    document: { currentScript: { getAttribute: () => 'page.js' }, createElement: () => ({ addEventListener(n, fn) { handlers[n] = fn; } }),
      head: { appendChild: (s) => loaded.push(s) } },
  };
  box.window = box;
  if (at) box.at = Date.parse(at);
  vm.createContext(box);
  if (at) vm.runInContext('var Real=Date;Date=class extends Real{constructor(...a){if(a.length)super(...a);else super(at);}static now(){return at;}};delete this.at;var at=' + box.at + ';', box);
  const keys = Object.keys(box);
  vm.runInContext(assemble(), box);
  for (let i = 0; i < 200 && !loaded.length; i++) await new Promise((r) => setTimeout(r, 5));
  const engine = box.ROREngine;
  assert.ok(engine, 'the page scripts find the engine');
  handlers.load();
  await new Promise((r) => setTimeout(r, 5));
  return { E: engine, box, keys };
}

test('the build inlines the law modules before the engine, and asking for the source writes nothing', () => {
  const src = assemble(), at = (f) => src.indexOf(fs.readFileSync(path.join(ROOT, 'api', f), 'utf8'));
  assert.ok(at('law-tax.js') > 0 && at('law-tax.js') < at('law-calc.js') && at('law-calc.js') < at('engine.js'));
  assert.ok(!src.includes('/*@ENGINE@*/'));
  assert.deepEqual(snapshot(), before);
});

test('the page gets the law result and the lists, never the tables', async () => {
  const { E: B, box, keys } = await load({ at: '2027-01-15T03:00:00Z' });
  const r = B.stage1(P);
  assert.equal(r.law.sum, 108900);
  assert.deepEqual(plain(r.law), E.stage1({ ...P, asOf: '2027-01' }).law);
  const info = plain(B.lawInfo()), table = MODEL._bundle().RORLaw;
  assert.deepEqual(Object.keys(info).sort(), ['items', 'maybe', 'read', 'soon']);
  assert.equal(info.read, table.read);
  assert.equal(info.items.nps.name, '국민연금 보험료');
  assert.deepEqual(Object.keys(info.items), table.items.map((i) => i.id));
  for (const id in info.items) assert.deepEqual(Object.keys(info.items[id]), ['name', 'law', 'note']);
  assert.deepEqual(info.soon, table.soon.map(({ name, state, when }) => ({ name, state, when })));
  assert.deepEqual(info.maybe, table.maybe.map(({ name, who }) => ({ name, who })));
  assert.equal(info.series, undefined);
  /* what the page changes is its own copy */
  B.lawInfo().soon[0].name = 'x';
  assert.equal(B.lawInfo().soon[0].name, table.soon[0].name);
  /* nothing is left on window */
  assert.deepEqual(Object.keys(box).filter((k) => !keys.includes(k)), []);
  assert.equal(box.RORLaw, undefined);
  assert.equal(box.__rorParts, undefined);
});

test('the law steps reach the page without the engine’s own figures', async () => {
  const { E: B } = await load({ at: '2027-01-15T03:00:00Z' });
  const one = B.stage1(P), two = B.stage2(P, { ...SALE, carYears: 4 });
  const step = (tr, f) => (tr.M9 || []).find((s) => s.f === f);
  for (const s of [step(one.trace, 'law'), step(two.trace2, 'law2'), step(two.trace2, 'noFines')]) assert.deepEqual(plain(s.x), {});
  assert.doesNotMatch(JSON.stringify([one, two]), /"(err|raw|m9|lawV)":/);
});

test('the second stage gets the same month, and the same amounts as the engine with the full tables', async () => {
  const { E: B } = await load({ at: '2027-01-15T03:00:00Z' });
  const r = B.stage2(P, SALE), direct = E.stage2({ ...P, asOf: '2027-01' }, SALE);
  assert.equal(r.law.asOf, '2027-01');
  assert.deepEqual(plain(r.law), direct.law);
  assert.equal(r.idx, direct.idx);
  assert.deepEqual(plain(r.shared), direct.shared);
  /* every kind of item, so that nothing the model leaves out is missed */
  const ALL = { ...SALE, tollYear: 40, carKind: 1, carYm: 202705, carPrice: 3000, cardYear: 2400, transitYear: 100 };
  const S = { ...P, sido: '서울특별시', sgg: '서초구' };
  assert.deepEqual(plain(B.stage2(S, ALL).law), E.stage2({ ...S, asOf: '2027-01' }, ALL).law);
});

test('the month is the Korean one', async () => {
  for (const [at, ym] of [['2027-01-31T15:30:00Z', '2027-02'], ['2027-01-31T14:30:00Z', '2027-01'], ['2027-12-31T15:00:00Z', '2028-01']]) {
    const { E: B } = await load({ at });
    assert.equal(B.month(), ym);
    assert.equal(B.stage1(P).law.asOf, ym);
    assert.equal(B.stage2(P, {}).law.asOf, ym);
  }
});

test('a month the caller gives is kept', async () => {
  const { E: B } = await load({ at: '2027-05-15T03:00:00Z' });
  assert.equal(B.stage1({ ...P, asOf: '2027-01' }).law.asOf, '2027-01');
  assert.equal(B.stage2({ ...P, asOf: '2027-01' }, SALE).law.asOf, '2027-01');
});

test('the saved answers do not get a month written into them', async () => {
  const { E: B } = await load();
  const s1 = deepFreeze({ ...P, assets: { dep: 1000 } }), s2 = deepFreeze({ ...SALE });
  B.stage1(s1);
  B.stage2(s1, s2);
  assert.equal('asOf' in s1, false);
  assert.equal('asOf' in s2, false);
});

test('a U.S. person gets the engine’s own result, with no law in it', async () => {
  const { E: B } = await load({ at: '2027-01-15T03:00:00Z' });
  for (const [r, direct] of [[B.stage1(US), E.stage1(US)], [B.stage2(US, { annualIncome: 70000, credit: 700 }), E.stage2(US, { annualIncome: 70000, credit: 700 })]]) {
    assert.equal(r.law, undefined);
    for (const k of ['idx', 'idxLo', 'idxHi', 'band', 'mi', 'm', 'el', 'shares', 'top']) assert.deepEqual(plain(r[k]), direct[k], k);
  }
  assert.equal(B.weights('US').M9, E.weights('US').M9);
  assert.equal(B.weights('KR').M9, B.W.M9);
  assert.notEqual(B.weights('US').M9, B.W.M9);
});

test('an older saved model has no law table: both stages work, with no law', async () => {
  const { E: B } = await load({ payload: without('RORLaw'), at: '2027-01-15T03:00:00Z' });
  const one = B.stage1(P), two = B.stage2(P, SALE);
  assert.ok(one.idx > 0 && two.idx > 0);
  assert.equal(one.law, undefined);
  assert.equal(two.law, undefined);
  assert.equal(B.lawInfo(), null);
  assert.ok(two.shared, 'the new answers are still kept out of what is sent');
});

test('with no model at all the page still starts', async () => {
  const { E: B } = await load({ payload: null });
  assert.ok(B.stage2(P, SALE).idx > 0);
  assert.equal(B.lawInfo(), null);
});

/* what the legal area named before the fines (commit c8ac4de: the civil suits only, and the court step) */
const BEFORE_FINES = ['법원행정처'];
test('the police are named among the sources for Korean people only', async () => {
  const { E: B } = await load({ at: '2027-01-15T03:00:00Z' });
  const names = (r, country) => [...new Set(plain(B.sources('M9', r.trace.M9, [], country)).join(' · ').split(' · '))];
  const one = B.stage1(P), us = B.stage1(US);
  assert.deepEqual(names(one, 'KR'), ['법원행정처', '경찰청']);
  /* not Korean, or not said: the English page never names them */
  for (const country of ['US', undefined, '', 'kr', 'JP']) assert.deepEqual(names(us, country), BEFORE_FINES, String(country));
  assert.deepEqual(names(one, undefined), BEFORE_FINES);
  /* the other areas do not depend on the country */
  for (const k of ['M1', 'M3', 'M4', 'M7']) assert.deepEqual(plain(B.sources(k, one.trace[k], [], 'KR')), plain(B.sources(k, one.trace[k])), k);
});

/* the source list of the risk detail (site/assets/ror-risk.js), cut out and run with the core's sources */
const RISK = fs.readFileSync(path.join(ROOT, 'site/assets/ror-risk.js'), 'utf8');
test('the risk detail asks for the sources of the person’s country, and the English page never of Korea', async () => {
  const { E: B } = await load({ at: '2027-01-15T03:00:00Z' });
  const listed = (ko, country) => {
    const box = { E: B, KO: ko, L: { model: () => 'model' }, window: {}, trace: B.stage1(P).trace.M9, country };
    vm.runInNewContext(RISK.slice(RISK.indexOf('var AGENCY='), RISK.indexOf('/* health only:')) + '\nthis.out = sourcesFor("M9", trace, [], country);', box);
    return plain(box.out);
  };
  assert.deepEqual(listed(true, 'KR'), ['법원행정처', '경찰청', 'model']);
  assert.deepEqual(listed(false, 'US'), ['National Court Administration', 'model']);
  const call = /sourcesFor\(k,trace,r\.trace2&&r\.trace2\[k\],(.+?)\)\.forEach/.exec(RISK);
  assert.ok(call, 'the panel passes a country');
  const passed = (KO, st) => new Function('KO', 'st', 'return ' + call[1])(KO, st);
  assert.equal(passed(true, { s1: { country: 'KR' } }), 'KR');
  assert.equal(passed(true, { s1: null }), 'KR');                    /* the sample and locked answers on the Korean page */
  assert.equal(passed(true, { s1: { country: 'US' } }), 'US');
  for (const s1 of [null, { country: 'KR' }, { country: 'US' }]) assert.equal(passed(false, { s1 }), 'US');   /* both pages share the saved answers */
});

/* ---- what of the law result reaches the page ---- */
const LAW_KEYS = ['asOf', 'sum', 'used', 'over', 'items', 'missing', 'past'];
test('the law result carries the named fields only, so a field added in the engine stays there', () => {
  const core = fs.readFileSync(path.join(ROOT, 'web-src/ror-core.js'), 'utf8'), box = {};
  vm.runInNewContext(core.slice(core.indexOf('var SHOW={'), core.indexOf('function facade(')) + '\nthis.clean = clean;', box);
  const item = { id: 'nps', won: 1, day: '2027-01-01', change: 'c', total: 2 };
  const law = { asOf: '2027-01', sum: 1, used: 1, over: false, items: [{ ...item, raw: 3 }, { id: 'nhi', won: 2, day: '', change: '' }], missing: ['jbt'], past: ['car'], raw: 4, err: 5 };
  const out = plain(box.clean({ idx: 1, trace: {}, law: deepFreeze(law) })).law;
  assert.deepEqual(Object.keys(out), LAW_KEYS);
  assert.deepEqual(out.items, [item, { id: 'nhi', won: 2, day: '', change: '' }]);
  assert.deepEqual([out.missing, out.past], [['jbt'], ['car']]);
  assert.equal('law' in box.clean({ idx: 1, trace: {} }), false);
});
test('the page’s law result has exactly those fields in both stages', async () => {
  const { E: B } = await load({ at: '2027-01-15T03:00:00Z' });
  for (const r of [B.stage1(P), B.stage2(P, SALE)]) {
    assert.deepEqual(Object.keys(r.law), LAW_KEYS);
    for (const i of r.law.items) assert.ok(Object.keys(i).every((k) => ['id', 'won', 'day', 'change', 'total'].includes(k)), Object.keys(i).join());
  }
});

/* ---- one month for the form and the calculation ---- */
test('a month the calculation does not take is replaced for the form too', async () => {
  for (const [at, ym] of [['2025-06-15T03:00:00Z', '2027-01'], ['2025-12-31T14:00:00Z', '2027-01'], ['2025-12-31T15:00:00Z', '2026-01'], ['2101-03-01T00:00:00Z', '2027-01']]) {
    const { E: B } = await load({ at });
    assert.equal(B.month(), ym, at);
    assert.equal(B.stage1(P).law.asOf, ym, at);
    assert.equal(B.stage2(P, SALE).law.asOf, ym, at);
  }
});

test('the table of reasons shows the weights of the person’s own country', () => {
  const onboard = fs.readFileSync(path.join(ROOT, 'site/assets/ror-onboard.js'), 'utf8');
  const why = onboard.slice(onboard.indexOf('function openWhy('), onboard.indexOf('function openWhy(') + 2000);
  assert.match(why, /E\.weights\?E\.weights\(\(state\.s1\|\|exampleAnswers\(\)\)\.country\):E\.W/);
  assert.match(why, /W\[k\]\*100/);
  assert.doesNotMatch(why, /E\.W\[k\]/);
});
