/* Run: node --test tools/test — the mobile app's shell (app/): the bridge sends the page's own server calls to rorlabs.ai,
   and the copy made for the app (app/scripts/sync.mjs) holds files the app can really find. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');

const APP = path.join(__dirname, '../../../app');
const SITE = path.join(__dirname, '../../site');
const NATIVE = path.join(APP, 'native/native.js');
const skip = !fs.existsSync(NATIVE) && 'no app folder';

/* the page as the bridge meets it; asked holds what reached the real fetch */
function bridge(inApp) {
  const asked = [];
  const noop = () => {};
  const doc = { documentElement: { classList: { add: noop, contains: () => false }, dataset: {}, style: {}, getAttribute: () => null }, readyState: 'loading',
    addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, addEventListener: noop }), head: { appendChild: noop }, body: { appendChild: noop } };
  function Storage() {}
  Storage.prototype = { setItem: noop, removeItem: noop, clear: noop, getItem: () => null };
  const win = { document: doc, navigator: {}, location: { pathname: '/ko/index.html', href: 'https://localhost/ko/index.html' }, Storage, localStorage: new Storage(), sessionStorage: new Storage(),
    addEventListener: noop, console: { log: noop }, setTimeout, clearTimeout, Promise, URL, MutationObserver: class { observe() {} },
    matchMedia: () => ({ matches: false, addEventListener: noop }), HTMLAnchorElement: class { click() {} },
    fetch(...a) { asked.push(a); return Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); } };
  win.window = win;
  if (inApp) win.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(NATIVE, 'utf8'), win, { filename: 'native.js' });
  asked.length = 0;
  return { win, asked };
}

test('in the app a page’s /api call goes to rorlabs.ai with its options untouched', { skip }, () => {
  const { win, asked } = bridge(true), post = { method: 'POST', body: '{}' };
  win.fetch('/api/feed?sort=new&region=x', { cache: 'no-store' });
  win.fetch('/api/feed', post);
  win.fetch('/api/road-weather?sido=a&sgg=b');
  assert.deepEqual(asked.map(a => a[0]), ['https://rorlabs.ai/api/feed?sort=new&region=x', 'https://rorlabs.ai/api/feed', 'https://rorlabs.ai/api/road-weather?sido=a&sgg=b']);
  assert.equal(asked[1][1], post);
});
test('in the app the app’s own files and full addresses are asked for as written', { skip }, () => {
  const { win, asked } = bridge(true), request = { url: 'https://localhost/x' };
  const same = ['/native/version.json', '/assets/api/x.json', '/apis', 'https://rorlabs.ai/api/visits', request];
  same.forEach(a => win.fetch(a));
  assert.deepEqual(asked.map(a => a[0]), same);
});
test('in a browser the bridge leaves fetch alone', { skip }, () => {
  const { win, asked } = bridge(false);
  win.fetch('/api/feed');
  assert.deepEqual(asked.map(a => a[0]), ['/api/feed']);
});

/* the real sync script, run on a copy so app/www is not touched */
function synced(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ror-app-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(SITE, path.join(dir, '배포/site'), { recursive: true });
  for (const f of ['native', 'scripts', 'package.json']) fs.cpSync(path.join(APP, f), path.join(dir, 'app', f), { recursive: true });
  execFileSync(process.execPath, [path.join(dir, 'app/scripts/sync.mjs')], { stdio: 'pipe' });
  return path.join(dir, 'app/www');
}
test('the app’s picture reader asks for the language files by the names they have in the app', { skip }, async (t) => {
  const www = synced(t), lang = path.join(www, 'assets/ocr/lang');
  /* Android's build unpacks *.gz files and drops the ending, so none may go in */
  const packed = fs.readdirSync(www, { recursive: true }).filter(f => String(f).endsWith('.gz'));
  assert.deepEqual(packed, []);
  for (const l of ['kor', 'eng']) {
    const raw = zlib.gunzipSync(fs.readFileSync(path.join(SITE, 'assets/ocr/lang', l + '.traineddata.gz')));
    assert.ok(fs.readFileSync(path.join(lang, l + '.traineddata')).equals(raw), l);
  }
  let opt = null;
  const win = { setTimeout, clearTimeout, Promise, Error, Math };
  win.window = win;
  win.Tesseract = { createWorker(langs, oem, o) { opt = o; return Promise.resolve({ recognize: () => Promise.resolve({ data: { text: 'ok' } }), terminate: () => Promise.resolve() }); } };
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(www, 'assets/ror-ocr.js'), 'utf8'), win);
  assert.equal(await win.ROROcr.toText({ size: 5 }), 'ok');
  assert.equal(opt.gzip, false);
  assert.equal(opt.langPath, '/assets/ocr/lang');
});

/* 2026-12-26: 오늘의 촉 (play.html) came with the same bar as the other side pages, and the app's copy did not let it
   reach under the status bar: on an iPhone the bar's padding for the notch is 0 without viewport-fit=cover. */
test('every page of the app that has the side bar lets it pad for the status bar', { skip }, (t) => {
  const www = synced(t);
  const pages = fs.readdirSync(www).filter(f => f.endsWith('.html') && fs.readFileSync(path.join(www, f), 'utf8').includes('class="side-nav"'));
  assert.ok(pages.includes('play.html') && pages.includes('insurance.html'), 'the pages with the bar were found: ' + pages.join(', '));
  for (const f of pages) assert.match(fs.readFileSync(path.join(www, f), 'utf8'), /<meta name="viewport" content="[^"]*viewport-fit=cover"/, f);
});
