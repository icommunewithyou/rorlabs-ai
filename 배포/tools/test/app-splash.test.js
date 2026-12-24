'use strict';
/* The start logo of the iPhone app. Its plugin (@capacitor/splash-screen, SplashScreen.swift) drops a hide() that comes
   before the logo has finished appearing, and answers as if it had worked: the logo then stays for good, with touches off. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const NATIVE = path.join(__dirname, '../../../app/native/native.js');
const SWIFT = path.join(__dirname, '../../../app/node_modules/@capacitor/splash-screen/ios/Sources/SplashScreenPlugin/SplashScreen.swift');
const skip = !fs.existsSync(NATIVE) && 'no app folder';

/* native.js on a loaded page with a clock of its own; the logo can be hidden from appearsAt (ms after the page) on */
function start(platform, appearsAt) {
  const noop = () => {}, timers = [], logo = { gone: null, asked: [] };
  let now = 0;
  const doc = { documentElement: { classList: { add: noop, contains: () => false }, dataset: {}, style: {}, getAttribute: () => null }, readyState: 'complete',
    addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, addEventListener: noop }), head: { appendChild: noop }, body: { appendChild: noop } };
  function Storage() {}
  Storage.prototype = { setItem: noop, removeItem: noop, clear: noop, getItem: () => null };
  const hide = () => { logo.asked.push(now); if (now >= appearsAt && logo.gone === null) logo.gone = now; return Promise.resolve(); };
  const win = { document: doc, navigator: {}, location: { pathname: '/ko/index.html', href: 'capacitor://localhost/ko/index.html' }, Storage, localStorage: new Storage(), sessionStorage: new Storage(),
    addEventListener: noop, console: { log: noop }, setTimeout: (fn, ms) => timers.push({ fn, at: now + (ms || 0) }), clearTimeout: noop, Promise, URL, MutationObserver: class { observe() {} },
    matchMedia: () => ({ matches: false, addEventListener: noop }), HTMLAnchorElement: class { click() {} }, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }),
    Capacitor: { isNativePlatform: () => true, getPlatform: () => platform, Plugins: { SplashScreen: { hide } } } };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(NATIVE, 'utf8'), win, { filename: 'native.js' });
  for (let steps = 0; timers.length; steps++) {
    assert.ok(steps < 100, 'the hide is repeated without end');
    timers.sort((a, b) => a.at - b.at);
    const next = timers.shift();
    now = next.at; next.fn();
  }
  return logo;
}

test('a normal start: the logo goes at once', { skip }, () => {
  for (const platform of ['ios', 'android']) assert.equal(start(platform, 0).gone, 150, platform);
});
test('iPhone, slow start: a hide that came too early is asked again, soon after the logo can go', { skip }, () => {
  for (const ready of [200, 900, 3000, 10000, 30000, 60000]) {
    const { gone } = start('ios', ready);
    assert.ok(gone !== null && gone <= Math.max(1000, ready * 2.2), 'ready at ' + ready + ', gone at ' + gone);
  }
});
test('the asking ends', { skip }, () => { assert.ok(start('ios', 0).asked.length <= 12); });
test('Android takes a hide at any time, so it is asked once', { skip }, () => { assert.deepEqual(start('android', 0).asked, [150]); });
test('the plugin still drops an early hide (when it no longer does, the repeating can go)', { skip: !fs.existsSync(SWIFT) && 'app packages not installed' }, () => {
  assert.match(fs.readFileSync(SWIFT, 'utf8'), /if !isVisible \{ return \}/);
});
