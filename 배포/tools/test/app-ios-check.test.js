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

/* 2026-12-25, run 51694696992: the app was open and in front, but the Mac's graphics had restarted and the whole virtual screen,
   the clock too, stayed one flat colour; Settings did not open either. That says nothing about the app. */
const BLANK = 'the screen is empty or still shows the logo';
const tries = (results, works) => {
  const seen = { opened: 0, asked: 0, restarted: 0 };
  return { seen, steps: { open: async () => results[seen.opened++], screenWorks: async () => { seen.asked++; return works; }, restart: async () => { seen.restarted++; } } };
};
const result = (...problems) => ({ problems, warnings: [] });

test('a phone whose own screen has stopped is started again, and the app is checked on it once more', async () => {
  const { openUntilSure } = await load();
  const t = tries([result(BLANK), result()], false);
  const r = await openUntilSure(t.steps);
  assert.deepStrictEqual(r.problems, []);
  assert.match(r.warnings[0], /screen has stopped/);
  assert.deepStrictEqual(t.seen, { opened: 2, asked: 1, restarted: 1 });
});

test('an empty app on a phone that does show Settings is the app’s fault: it fails at once', async () => {
  const { openUntilSure } = await load();
  const t = tries([result(BLANK), result()], true);
  assert.deepStrictEqual((await openUntilSure(t.steps)).problems, [BLANK]);
  assert.deepStrictEqual(t.seen, { opened: 1, asked: 1, restarted: 0 });
});

test('any other fault fails at once, also next to an empty screen', async () => {
  const { openUntilSure } = await load();
  for (const problems of [['the app closed by itself'], [BLANK, 'the app closed by itself'], ['STARTUP JS ERROR', BLANK]]) {
    const t = tries([result(...problems), result()], false);
    assert.deepStrictEqual((await openUntilSure(t.steps)).problems, problems);
    assert.deepStrictEqual(t.seen, { opened: 1, asked: 0, restarted: 0 });
  }
});

test('a phone that stops again does not pass: the check says that it could not look', async () => {
  const { openUntilSure } = await load();
  const t = tries([result(BLANK), result(BLANK)], false);
  const r = await openUntilSure(t.steps);
  assert.strictEqual(r.problems.length, 1);
  assert.match(r.problems[0], /could not be checked/);
  assert.deepStrictEqual(t.seen, { opened: 2, asked: 2, restarted: 1 });
});

test('what a blank app looks like to openUntilSure is what judge says', async () => {
  const { judge } = await load();
  assert.deepStrictEqual(judge(GOOD, true, 0).problems, [BLANK]);
});

test('Settings over an empty page is a changed picture; the clock alone is not', async () => {
  const { changed } = await load();
  const sharp = require('node:module').createRequire(path.join(REPO, 'app', 'package.json'))('sharp');
  const picture = (boxes) => sharp({ create: { width: 402, height: 874, channels: 3, background: '#fff' } })
    .composite(boxes.map(([left, top, width, height]) => ({ input: { create: { width, height, channels: 3, background: '#555' } }, left, top }))).png().toBuffer();
  const [empty, clock, settings] = await Promise.all([picture([]), picture([[40, 20, 60, 18]]), picture([[20, 100, 360, 90], [20, 220, 360, 90]])]);
  assert.strictEqual(await changed(empty, empty), false);
  assert.strictEqual(await changed(empty, clock), false);
  assert.strictEqual(await changed(empty, settings), true);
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
