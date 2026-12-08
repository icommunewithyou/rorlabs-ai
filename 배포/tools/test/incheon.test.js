'use strict';
/* Incheon's new districts (2026-07-01) borrow the former district's statistics; the old names keep scoring as before. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const E = require('../../api/engine.js');
const RORDistricts = require('../../site/assets/kr-districts.js');
const wrn = require('../../api/wrn.js');
const GROUPS = require('../../api/visit-groups.js');
const { rekeyIncheon, withoutSplit } = require('../rekey-hotspots.js');
const { place } = require('../hotspot-geo.js');

const SIDO = '인천광역시';
const PAIRS = [['제물포구', '동구'], ['영종구', '중구'], ['서해구', '서구'], ['검단구', '서구']];
const BASE = { age: 40, sex: 'f' };
const stripSgg = (r) => JSON.parse(JSON.stringify(r, (k, v) => (k === 'sgg' ? undefined : v)));

test('the alias table is exact', () => {
  assert.deepStrictEqual(E.KR_ALIAS, {
    '인천광역시|제물포구': '동구', '인천광역시|영종구': '중구', '인천광역시|서해구': '서구', '인천광역시|검단구': '서구'
  });
  assert.strictEqual(E.districtKey(SIDO, '제물포구'), SIDO + '|동구');
  assert.strictEqual(E.districtKey(SIDO, '연수구'), SIDO + '|연수구');
  assert.strictEqual(E.districtKey(SIDO, ''), null);
  assert.strictEqual(E.districtKey(SIDO, null), null);
});

test("new Incheon districts borrow the former district's statistics", () => {
  for (const [neu, old] of PAIRS) {
    const a = E.stage1(Object.assign({ sido: SIDO, sgg: neu }, BASE)), b = E.stage1(Object.assign({ sido: SIDO, sgg: old }, BASE));
    assert.deepStrictEqual(stripSgg(a), stripSgg(b), neu + ' = ' + old);
    assert.strictEqual(E.districtEffect(SIDO, neu).level, 'district', neu);
    assert.strictEqual(E.healthEffect(SIDO, neu).level, 'district', neu);
    assert.strictEqual(E.hazardEffect(SIDO, neu).level, 'district', neu);
  }
});

test('old Incheon names still score as before', () => {
  const RD = require('../../api/region-data.js'), HD = require('../../api/health-data.js'), FD = require('../../api/fire-data.js');
  for (const g of ['중구', '동구', '서구']) {
    assert.strictEqual(E.districtKey(SIDO, g), SIDO + '|' + g);
    assert.ok(RD.d[SIDO + '|' + g], 'region ' + g);
    assert.ok(HD.d[SIDO + '|' + g], 'health ' + g);
    assert.ok(FD.d[SIDO + '|' + g], 'fire ' + g);
    assert.strictEqual(E.districtEffect(SIDO, g).level, 'district', g);
    assert.strictEqual(E.healthEffect(SIDO, g).level, 'district', g);
    assert.strictEqual(E.hazardEffect(SIDO, g).level, 'district', g);
    assert.strictEqual(E.districtEffect(SIDO, g).src, RD.d[SIDO + '|' + g]);
  }
});

/* the table as the builder makes it, before the split (the file on disk is already split) */
const hotspot = () => withoutSplit(JSON.parse(JSON.stringify(require('../../site/assets/hotspot-data.js'))));

test('the hotspot table is split by place', () => {
  const src = hotspot(), before = JSON.stringify(src.d[SIDO + '|서구']);
  const d = rekeyIncheon(src, RORDistricts.find);
  assert.strictEqual(JSON.stringify(src.d[SIDO + '|서구']), before, 'input not mutated');
  assert.strictEqual(JSON.stringify(d.d[SIDO + '|서구']), before, 'old key unchanged');
  for (const g of ['서해구', '검단구']) {
    for (const p of d.d[SIDO + '|' + g].top) assert.strictEqual(RORDistricts.find(p[4], p[5]).sgg, g, p[0]);
  }
  assert.strictEqual(d.d[SIDO + '|서해구'].n + d.d[SIDO + '|검단구'].n, d.d[SIDO + '|서구'].n);
  for (const g of ['제물포구', '영종구']) assert.deepStrictEqual(d.d[SIDO + '|' + g], { n: 0, ocrn: 0, dth: 0, top: [] }, g);
  for (const g of ['서해구', '검단구']) assert.ok(!('prev' in d.d[SIDO + '|' + g]), g + ' has no prev');
  assert.ok(d.d[SIDO + '|중구'] && d.d[SIDO + '|동구']);
});

function loadRisk(lang) {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'ror-risk.js'), 'utf8');
  const R = { _: { T: {}, el() {}, esc: (s) => s }, engine: {} };
  const win = { RORLabs: R };
  vm.runInNewContext(src, { window: win, document: { documentElement: { lang }, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }), head: { appendChild() {} }, getElementById: () => null, querySelector: () => null }, setTimeout });
  return R;
}

test('a re-keyed hotspot entry reads without a last-year figure', () => {
  const m = { span: '2022~2024', prevYear: 2023 }, st = { n: 70 };
  for (const lang of ['ko', 'en']) {
    const R = loadRisk(lang);
    assert.strictEqual(typeof R._hsP, 'function', lang);
    const t = R._hsP({ n: 2, ocrn: 20, dth: 3, top: [] }, m, st, '인천');
    assert.ok(!/undefined|NaN/.test(t), lang + ': ' + t);
    assert.ok(/2/.test(t));
    assert.ok(/\b1\b|1곳/.test(R._hsP({ n: 2, prev: 1, top: [] }, m, st, '인천')), lang + ' keeps prev when it is a number');
  }
});

test('Incheon warnings cover the new districts', () => {
  const all = { sido: SIDO, parts: null };
  for (const g of ['제물포구', '영종구', '서해구', '검단구', '서구']) assert.ok(wrn.covers(all, { sido: SIDO, sgg: g }), g);
  const ganghwa = { sido: SIDO, parts: ['강화'] };
  assert.strictEqual(wrn.covers(ganghwa, { sido: SIDO, sgg: '검단구' }), null);
  assert.ok(wrn.covers(ganghwa, { sido: SIDO, sgg: '강화군' }));
});

test('retired Incheon districts are still counted', () => {
  const k = GROUPS.koreaPlaces(E);
  assert.ok(k.districts['인천광역시 서구'], 'retired name stays known');
  assert.ok(k.districts['인천광역시 검단구'], 'new name known');
  assert.deepStrictEqual(k.districts['인천광역시 서구'], ['서구', SIDO, '인천광역시 서구']);
  assert.strictEqual(Object.keys(k.districts).length, 260, '230 current + 3 retired (중구·동구·서구) + 27 under 광주광역시·전라남도');
});

test('retired Incheon names are known to the engine and to the hotspot builders', () => {
  assert.deepStrictEqual(E.retiredDistricts(SIDO).slice().sort(), ['동구', '서구', '중구']);
  assert.deepStrictEqual(E.retiredDistricts('서울특별시'), []);
  for (const g of ['서구', '중구', '동구', '남구']) {
    const want = g === '남구' ? SIDO + '|미추홀구' : SIDO + '|' + g;
    assert.strictEqual(place({ mtrpl_lcgv_nm: '인천', basic_lcgv_nm: g }), want, g);
  }
  assert.throws(() => place({ mtrpl_lcgv_nm: '인천', basic_lcgv_nm: '없는구' }), /unknown 시군구/);
});

test('rekeyIncheon adds to a new key the source already has, and refuses to undercount', () => {
  const pt = (name, o, dth, idx, lat, lon) => [name, o, dth, idx, lat, lon];
  const src = hotspot();
  const g = '서해구', at = src.d[SIDO + '|서구'].top.find(p => RORDistricts.find(p[4], p[5]).sgg === g);
  src.d[SIDO + '|' + g] = { n: 1, ocrn: 5, dth: 0, prev: 0, top: [pt('직접', 5, 0, 99, 37.5, 126.6)] };
  const d = rekeyIncheon(src, RORDistricts.find);
  assert.strictEqual(d.d[SIDO + '|' + g].n, 1 + (at ? 1 : 0));
  assert.strictEqual(d.d[SIDO + '|' + g].top[0][0], '직접', 'sorted by index, capped');
  assert.strictEqual(d.d[SIDO + '|' + g].prev, 0, 'its own fields stay');
  const bad = hotspot(); bad.d[SIDO + '|서구'].n = 9;
  assert.throws(() => rekeyIncheon(bad, RORDistricts.find), /undercount/);
});

test('rekeying twice gives the same table', () => {
  const once = rekeyIncheon(hotspot(), RORDistricts.find);
  assert.deepStrictEqual(rekeyIncheon(withoutSplit(once), RORDistricts.find), once);
});

/* ---- the screens: ror-onboard.js and ror-places.js run in a vm against a small stand-in for the page ---- */
const SITE_DIR = path.join(__dirname, '..', '..', 'site');
const readSite = (f) => fs.readFileSync(path.join(SITE_DIR, f), 'utf8');

class FakeEl {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.className = ''; this._text = ''; this.attrs = {}; this.style = {}; this.on = {}; this.hidden = false; this.value = ''; this.parentNode = null; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); this.parentNode = null; }
  set innerHTML(h) { this.children = []; this._text = h; }
  get innerHTML() { return this._text; }
  set textContent(t) { this.children = []; this._text = String(t); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  get classList() {
    const self = this, toks = () => self.className.split(/\s+/).filter(Boolean);
    return { add(c) { if (!toks().includes(c)) self.className = toks().concat(c).join(' '); }, remove(c) { self.className = toks().filter((x) => x !== c).join(' '); }, contains: (c) => toks().includes(c) };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }
  removeEventListener() {}
  fire(t) { (this.on[t] || []).forEach((f) => f({ target: this })); }
  focus() {} scrollIntoView() {}
  matches(sel) { return sel.split(',').some((s) => { s = s.trim(); return s[0] === '.' ? this.classList.contains(s.slice(1)) : s.toLowerCase() === this.tagName.toLowerCase(); }); }
  queryAll(sel) { return this.children.flatMap((c) => (c.matches(sel) ? [c] : []).concat(c.queryAll(sel))); }
  querySelectorAll(sel) { return this.queryAll(sel); }
  querySelector(sel) { return this.queryAll(sel)[0] || null; }
  /* what a person can read: hidden parts left out */
  get visibleText() { return this.hidden ? '' : this._text + this.children.map((c) => c.visibleText).join(' '); }
}

function loadScreens(lang) {
  const body = new FakeEl('body'), store = {};
  const document = {
    documentElement: { lang }, body, head: new FakeEl('head'),
    createElement: (t) => new FakeEl(t), createTextNode: (t) => { const n = new FakeEl('#text'); n._text = t; return n; },
    querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.queryAll(s), getElementById: () => null,
    addEventListener() {}, removeEventListener() {}, activeElement: null, visibilityState: 'visible'
  };
  const win = {
    document, ROREngine: E, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    crypto: require('crypto').webcrypto, TextEncoder, TextDecoder, atob, btoa, console, JSON, Date, Math, Promise,
    history: { state: null, pushState() {}, back() {} }, location: { hash: '' }, navigator: { userAgent: 'node' },
    fetch: () => Promise.reject(new Error('offline')), requestAnimationFrame() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, innerWidth: 1200
  };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  vm.runInContext(readSite('assets/ror-onboard.js'), ctx);
  vm.runInContext(readSite('assets/ror-places.js'), ctx);
  return { win, I: win.RORLabs._, body, store };
}

/* the Stage 1 region step, as a person sees it with `saved` as their answer */
function openRegionStep(saved) {
  const s = loadScreens('ko');
  s.I.state.s1 = Object.assign({ age: 40, sex: 'm' }, saved);
  s.I.hydrate();
  s.win.RORLabs.openOnboard();
  const m = s.body.querySelector('.ob-m'), at = s.I.T.q.findIndex((q) => q.type === 'region');
  s.I.state.i = at + 1; assert.ok(m._onBack(), 'back to the region step');
  const selects = m.querySelectorAll('select'), next = m.querySelectorAll('button').find((b) => b.classList.contains('pri'));
  return { text: () => m.visibleText, next, sido: selects[0], sgg: selects[1] };
}

const RETIRED_KO = '인천 구가 2026년 7월에 바뀌었어요. 다시 골라 주세요.';
const BORROW_KO = (n, o) => n + '의 지역 통계는 아직 옛 ' + o + ' 자료를 써요.';

test('a retired saved district asks to pick again', () => {
  const r = openRegionStep({ sido: SIDO, sgg: '중구' });
  assert.ok(r.text().includes(RETIRED_KO), 'the retired line');
  assert.strictEqual(r.next.disabled, true, 'the step is not complete');
  r.sgg.value = '영종구'; r.sgg.fire('change');
  assert.ok(!r.text().includes(RETIRED_KO), 'the line goes once a listed district is chosen');
  assert.strictEqual(r.next.disabled, false, 'the step is complete');
  for (const g of ['동구', '서구']) assert.ok(openRegionStep({ sido: SIDO, sgg: g }).text().includes(RETIRED_KO), g);
});

test('a new district says its statistics are borrowed', () => {
  assert.ok(openRegionStep({ sido: SIDO, sgg: '제물포구' }).text().includes(BORROW_KO('제물포구', '동구')));
  assert.ok(openRegionStep({ sido: SIDO, sgg: '서해구' }).text().includes(BORROW_KO('서해구', '서구')));
  for (const [sido, sgg] of [[SIDO, '미추홀구'], ['서울특별시', '중구']]) {
    const r = openRegionStep({ sido, sgg });
    assert.ok(!r.text().includes('자료를 써요') && !r.text().includes(RETIRED_KO), sido + ' ' + sgg);
    assert.strictEqual(r.next.disabled, false, sgg + ' is complete');
  }
});

test('the place picker says the same', () => {
  const home = (lang, sgg, sido) => {
    const s = loadScreens(lang);
    s.store['ror-places'] = JSON.stringify({ home: { sido: sido || SIDO, sgg }, samples: [] });
    s.win.RORPlaces.open();
    return s.body.visibleText;
  };
  assert.ok(home('en', '검단구').includes('Statistics for 검단구 still use the former 서구 data.'));
  assert.ok(home('ko', '제물포구').includes(BORROW_KO('제물포구', '동구')));
  assert.ok(home('en', '서해구').includes('Statistics for 서해구 still use the former 서구 data.'));
  assert.ok(home('en', '중구').includes("Incheon's districts changed in July 2026. Please pick yours again."));
  assert.ok(home('ko', '동구').includes(RETIRED_KO));
  for (const [sido, sgg] of [[SIDO, '미추홀구'], ['서울특별시', '중구']]) {
    const t = home('en', sgg, sido);
    assert.ok(!t.includes('still use the former') && !t.includes('Please pick yours again'), sido + ' ' + sgg);
  }
});

/* ---- 광주광역시 + 전라남도 → 전남광주통합특별시 (2026-07-01): the same screens, one 시·도 level up ---- */
const MERGED = '전남광주통합특별시';
const MERGED_KO = (o) => '광주광역시와 전라남도가 2026년 7월 전남광주통합특별시로 합쳐졌어요. 지역 통계는 아직 옛 ' + o + ' 자료를 써요.';

test('an answer saved under 광주광역시 or 전라남도 opens under the merged 시·도, complete, with a note', () => {
  for (const [sido, sgg, old] of [['광주광역시', '광산구', '광주광역시'], ['전라남도', '순천시', '전라남도'], [MERGED, '북구', '광주광역시']]) {
    const r = openRegionStep({ sido, sgg });
    assert.strictEqual((r.sido.children.find((o) => o.selected) || {}).value, MERGED, sido);
    assert.ok(r.text().includes(MERGED_KO(old)), sido + ' ' + sgg);
    assert.strictEqual(r.next.disabled, false, sido + ' ' + sgg + ' is complete');
  }
  const s = loadScreens('ko');
  s.I.state.s1 = { age: 40, sex: 'm', sido: '전라남도', sgg: '여수시' };
  s.I.hydrate();
  assert.deepStrictEqual([s.I.state.s1.sido, s.I.state.s1.sgg], [MERGED, '여수시']);
});

test('the place picker reads a former name as the merged one', () => {
  const s = loadScreens('en');
  s.store['ror-places'] = JSON.stringify({ home: { sido: '광주광역시', sgg: '서구' }, work: { sido: '전라남도', sgg: '나주시' }, samples: [] });
  s.win.RORPlaces.open();
  const t = s.body.visibleText;
  assert.ok(t.includes(MERGED + ' 서구') && t.includes(MERGED + ' 나주시'), t.slice(0, 200));
  assert.ok(t.includes('Statistics here still use the former 광주광역시 data.'));
  assert.ok(t.includes('Statistics here still use the former 전라남도 data.'));
});

test('the result says which former 시·도 the statistics come from', () => {
  for (const lang of ['ko', 'en']) {
    const R = loadRisk(lang);
    R.engine.KR_ALIAS = E.KR_ALIAS; R.engine.dataSido = E.dataSido;
    const t = R._aliasNote({ level: 'district', sido: MERGED, sgg: '광산구' });
    assert.ok(t.includes('광주광역시') && /2026/.test(t), lang + ': ' + t);
    assert.strictEqual(R._aliasNote({ level: 'district', sido: '광주광역시', sgg: '광산구' }), '', 'a former name needs no note');
    assert.strictEqual(R._aliasNote({ level: 'district', sido: '서울특별시', sgg: '중구' }), '');
  }
});

/* ---- fix wave: learned samples, borrowed note on the result, rebuild guard ---- */
test('learning never suggests a retired 구 from samples saved before the split', () => {
  const s = loadScreens('ko');
  const at = (day, g) => ({ s: SIDO, g, t: new Date(2026, 5, day, 23, 0).getTime() });
  const days = [1, 2, 3, 4, 5, 6, 7, 8];
  const retiredOnly = s.win.RORPlaces.infer(days.map((d) => at(d, '서구')));
  assert.strictEqual(retiredOnly.homeOk, false, 'nothing to suggest from retired names alone');
  const mixed = s.win.RORPlaces.infer(days.map((d) => at(d, '서구')).concat(days.map((d) => at(d + 8, '서해구'))));
  assert.strictEqual(mixed.home.sgg, '서해구');
  assert.strictEqual(mixed.homeOk, true, 'the retired samples no longer split the vote');
  const other = s.win.RORPlaces.infer(days.map((d) => at(d, '미추홀구')));
  assert.strictEqual(other.home.sgg, '미추홀구', 'a normal 구 is untouched');
});

test('the result notes borrowed statistics on a district-level line', () => {
  const ko = loadRisk('ko'), en = loadRisk('en');
  ko.engine.KR_ALIAS = en.engine.KR_ALIAS = E.KR_ALIAS;
  assert.strictEqual(ko._aliasNote({ sido: SIDO, sgg: '서해구', level: 'district' }), '서해구의 지역 통계는 아직 옛 서구 자료를 써요.');
  assert.strictEqual(en._aliasNote({ sido: SIDO, sgg: '제물포구', level: 'district' }), 'Statistics for 제물포구 still use the former 동구 data.');
  for (const x of [{ sido: SIDO, sgg: '서해구', level: 'sido' }, { sido: SIDO, sgg: '서구', level: 'district' }, { sido: '서울특별시', sgg: '중구', level: 'district' }, null]) {
    assert.strictEqual(ko._aliasNote(x), '', JSON.stringify(x));
  }
});

test('the rebuild guard fails when an old 구 row is missing', () => {
  const { assertAliasRows } = require('../alias-guard.js');
  const all = {}; ['동구', '중구', '서구'].forEach((g) => { all[SIDO + '|' + g] = {}; });
  assert.doesNotThrow(() => assertAliasRows(all, E.KR_ALIAS, 'x'));
  const noSeo = Object.assign({}, all); delete noSeo[SIDO + '|서구'];
  assert.throws(() => assertAliasRows(noSeo, E.KR_ALIAS, 'fire-data'), /fire-data.*인천광역시\|서구/);
  assert.throws(() => assertAliasRows({}, E.KR_ALIAS), /동구.*중구.*서구|중구.*동구/);
  assert.doesNotThrow(() => assertAliasRows({}, {}));
  for (const f of ['region-data', 'fire-data', 'health-data']) assert.doesNotThrow(() => assertAliasRows(require('../../api/' + f + '.js').d, E.KR_ALIAS, f), f);
});
