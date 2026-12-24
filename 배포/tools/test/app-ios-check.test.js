/* The iPhone check on GitHub: which virtual iPhone it starts, and what in the app's log counts as a failure (2026-12-24). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const REPO = path.join(__dirname, '..', '..', '..');
const load = () => import(pathToFileURL(path.join(REPO, 'app', 'scripts', 'ios-check.mjs')).href);
const phone = (name, udid) => ({ name, udid, isAvailable: true });
const DRAWN = 3;
const GOOD = [
  '⚡️  Loading app at capacitor://localhost...',
  '⚡️  [log] - [ror-native] bridge ready on ios',
  '⚡️  WebView loaded',
].join('\n');

test('the newest iOS with an iPhone is chosen, never an iPad, a watch or a device that cannot start', async () => {
  const { pickPhone } = await load();
  const devices = {
    'com.apple.CoreSimulator.SimRuntime.iOS-26-2': [phone('iPhone 17', 'OLD')],
    'com.apple.CoreSimulator.SimRuntime.iOS-26-10': [phone('iPad Air', 'PAD'), { ...phone('iPhone 16', 'OFF'), isAvailable: false }, phone('iPhone 17', 'NEW')],
    'com.apple.CoreSimulator.SimRuntime.watchOS-27-0': [phone('Apple Watch', 'WATCH')],
  };
  assert.strictEqual(pickPhone({ devices }).udid, 'NEW');
  assert.throws(() => pickPhone({ devices: {} }), /iPhone/);
  assert.strictEqual(pickPhone({ devices: { ...devices, 'com.apple.CoreSimulator.SimRuntime.iOS-18-6': [phone('iPhone 16', 'EIGHTEEN')] } }, 18).udid, 'EIGHTEEN');
  assert.throws(() => pickPhone({ devices }, 18), /iOS 18/);
});

test('an app that opened its page and its bridge passes', async () => {
  const { judge } = await load();
  assert.deepStrictEqual(judge(GOOD, true, DRAWN), { problems: [], warnings: [] });
});

test('a blank screen, a script error and an app that closed by itself each fail', async () => {
  const { judge } = await load();
  const count = (log, alive) => judge(log, alive, DRAWN).problems.length;
  assert.strictEqual(count('⚡️  Loading app at capacitor://localhost...\n⚡️  WebView loaded', true), 1);
  assert.strictEqual(count(GOOD.replace('⚡️  WebView loaded', ''), true), 1);
  assert.strictEqual(count(GOOD, false), 1);
  for (const bad of ['⚡️  ------ STARTUP JS ERROR ------', '⚡️  ERROR: Unable to load /public/index.html', '⚡️  WebView failed to load', '⚡️  WebView failed provisional navigation', '⚡️  WebView process terminated', '⚡️ ❌  Capacitor: FATAL ERROR'])
    assert.strictEqual(count(GOOD + '\n' + bad, true), 1, bad);
});

test('a start screen that never goes away, or an empty page, fails by its picture', async () => {
  const { judge, entropy } = await load();
  const splash = await entropy(path.join(REPO, 'app', 'ios', 'App', 'App', 'Assets.xcassets', 'Splash.imageset', 'splash-2732x2732.png'));
  assert.strictEqual(judge(GOOD, true, splash).problems.length, 1);
  assert.strictEqual(judge(GOOD, true, null).problems.length, 1);
});

/* 2026-12-24, run 51677208160: the app had opened, but the one picture was taken before the page had drawn (0.41). */
const pictures = (values) => {
  let time = 0, taken = 0;
  const shoot = async () => { time += 20; return values[Math.min(taken++, values.length - 1)]; };
  return { shoot, options: { wait: 100, every: 5, now: () => time, sleep: async (ms) => { time += ms; } }, taken: () => taken };
};

test('a page that is still drawing gets another picture, and the first drawn one ends the wait', async () => {
  const { pictureWhenDrawn } = await load();
  const p = pictures([0.05, null, 0.41, 6.04, 0.05]);
  assert.strictEqual(await pictureWhenDrawn(p.shoot, p.options), 6.04);
  assert.strictEqual(p.taken(), 4);
});

test('a screen that stays empty ends the wait and still fails, and an app that closed is not waited for', async () => {
  const { pictureWhenDrawn, judge } = await load();
  const empty = pictures([0.41]);
  const seen = await pictureWhenDrawn(empty.shoot, empty.options);
  assert.strictEqual(judge(GOOD, true, seen).problems.length, 1);
  assert.strictEqual(empty.taken(), 5); // at 20, 45, 70, 95 and 120 of the 100 allowed
  const closed = pictures([0.41]);
  await pictureWhenDrawn(closed.shoot, { ...closed.options, alive: () => false });
  assert.strictEqual(closed.taken(), 1);
});

test('a page that only logs an error is reported but does not fail the check', async () => {
  const { judge } = await load();
  const r = judge(GOOD + '\n⚡️  [error] - weather: 503', true, DRAWN);
  assert.deepStrictEqual(r.problems, []);
  assert.deepStrictEqual(r.warnings, ['⚡️  [error] - weather: 503']);
});

test('the workflow runs the check, keeps the picture and drops older waiting runs', () => {
  const yml = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'app-ios.yml'), 'utf8');
  assert.match(yml, /node scripts\/ios-check\.mjs/);
  assert.match(yml, /name: rorlabs-ios-screen/);
  assert.match(yml, /concurrency:\s*\n\s*group: [^\n]+\n\s*cancel-in-progress: false/); // never cuts off an upload that is running
  assert.deepStrictEqual(yml.match(/runs-on: [\w-]+/g), ['runs-on: macos-26-intel', 'runs-on: macos-15-intel']); // the arm64 machines are the scarce ones
});
