/* Run: node --test tools/test — the person's coordinates never leave the device: the district comes from a file on
   this site (assets/kr-districts.js), and no page or script talks to a map service about where the person is. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = path.join(__dirname, '..', '..', 'site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}
const TEXT = /\.(html|js|json|css|txt|xml|webmanifest|svg)$/i;
const siteFiles = walk(SITE).filter(f => TEXT.test(f));

test('no site file talks to OpenStreetMap about where the person is', () => {
  siteFiles.forEach(f => {
    const text = fs.readFileSync(f, 'utf8'), rel = path.relative(SITE, f).split(path.sep).join('/');
    assert.ok(!/nominatim/i.test(text), rel + ' names Nominatim');
    /* the one allowed mention: ror-risk.js links a public hotspot place from our own data to its map page when clicked */
    const left = text.replace(/https:\/\/www\.openstreetmap\.org\/\?mlat=/g, '');
    assert.ok(!/openstreetmap/i.test(left), rel + ' names OpenStreetMap');
    if (rel !== 'assets/ror-risk.js') assert.ok(!/openstreetmap/i.test(text), rel);
  });
});

test('the building finder has no location button', () => {
  const b = read('assets/ror-building.js');
  assert.ok(!/geolocation/.test(b));
  assert.ok(!b.includes('지금 위치로'));
});

test('the boundary file is not on first paint', () => {
  ['index.html', 'ko/index.html', 'sw.js'].forEach(f => assert.ok(!read(f).includes('kr-districts'), f));
});

test('places loads the boundary file by its versioned URL', () => {
  const places = read('assets/ror-places.js');
  const pageVer = (read('ko/index.html').match(/ror-places\.js\?v=([0-9a-z]+)/) || [])[1];
  assert.ok(pageVer, 'the page versions ror-places.js');
  assert.ok(places.includes("DISTRICTS_URL='/assets/kr-districts.js?v=" + pageVer + "'"));
});

/* run ror-places.js in a vm with a page that records every script it is asked to add */
function loadPlaces() {
  const added = [];
  const el = () => ({ style: {}, appendChild() {}, setAttribute() {} });
  const document = {
    documentElement: { lang: 'ko' },
    head: { appendChild(n) { if (n.src) added.push(n); } },
    querySelector: () => null, addEventListener() {},
    createElement: () => el(),
    visibilityState: 'visible'
  };
  const win = {
    RORLabs: { _: { state: {}, el, open() {}, close() {}, toast() {}, ls() { return null; } } },
    ROREngine: {}, document, navigator: { userAgent: 'node' }
  };
  win.window = win;
  vm.runInNewContext(read('assets/ror-places.js'), Object.assign(win, { document, navigator: win.navigator, innerWidth: 1200 }));
  return { win, added, geocode: win.RORPlaces.geocode };
}
const SEOUL = { latitude: 37.5665, longitude: 126.978 };
const flush = () => new Promise(r => setImmediate(r));

test('the boundary file loads once', async () => {
  const { win, added, geocode } = loadPlaces();
  const calls = [];
  const first = geocode(SEOUL), second = geocode({ latitude: 35.1796, longitude: 129.0756 });
  await flush();
  assert.equal(added.length, 1, 'two calls waiting on one load add one script');
  assert.equal(added[0].src, '/assets/kr-districts.js?v=' + (read('ko/index.html').match(/ror-places\.js\?v=([0-9a-z]+)/) || [])[1]);
  win.RORDistricts = { find(lat, lon) { calls.push([lat, lon]); return { sido: '서울특별시', sgg: '중구' }; } };
  added[0].onload();
  assert.deepEqual(JSON.parse(JSON.stringify(await first)), { sido: '서울특별시', sgg: '중구' });
  await second;
  await geocode({ latitude: 36, longitude: 127 });
  assert.equal(added.length, 1, 'later calls reuse it');
  assert.equal(calls.length, 3);
});

test('a failed boundary load is retried by the next call', async () => {
  const { win, added, geocode } = loadPlaces();
  const first = geocode(SEOUL);
  await flush();
  added[0].onerror();
  await assert.rejects(first);
  const second = geocode(SEOUL);
  await flush();
  assert.equal(added.length, 2, 'a new script is added after the failure');
  win.RORDistricts = { find: () => ({ sido: '서울특별시', sgg: '중구' }) };
  added[1].onload();
  assert.deepEqual(JSON.parse(JSON.stringify(await second)), { sido: '서울특별시', sgg: '중구' });
});

test('a point outside every district rejects with nomatch', async () => {
  const { win, geocode } = loadPlaces();
  win.RORDistricts = { find: () => null };
  await assert.rejects(geocode({ latitude: 10, longitude: 10 }), (e) => e === 'nomatch');
});

test('the policy names the privacy officer by role', () => {
  const p = read('privacy.html');
  assert.ok(p.includes('개인정보 보호 담당(대표) · rorlabs@naver.com'));
  assert.ok(!p.includes('Nominatim'));
});

test('the policy dates the change', () => {
  assert.ok(read('privacy.html').includes('2026년 12월 8일에 바꿨어요'));
});

test('the policy credits the boundary data', () => {
  const p = read('privacy.html');
  ['SGIS', '공공누리 제1유형', 'admdongkor', 'CC BY 4.0'].forEach(t => assert.ok(p.includes(t), t));
});
