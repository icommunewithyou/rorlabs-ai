/* Opens the built app on a virtual iPhone (GitHub's macOS machine), reads its log and takes a picture of the screen.
   Usage: node scripts/ios-check.mjs <App.app built for the simulator> <folder for the log and the picture>
   Exit 1 when the page did not open, a script failed at start or the app closed by itself. */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const APP_ID = 'ai.rorlabs.app';
const OPEN_WAIT_MS = 120000;   /* the first start on a fresh virtual phone is slow */
const SETTLE_MS = 15000;       /* time for the first screen to draw before the picture */
const FATAL = /STARTUP JS ERROR|ERROR: Unable to|WebView failed|WebView process terminated|FATAL ERROR/;
const BRIDGE = /bridge ready on ios/;
const LOADED = /WebView loaded/;

/** The newest iOS that has an iPhone ready to start. `list` is what `simctl list devices available -j` prints. */
export function pickPhone(list) {
  const version = (key) => (key.match(/\.iOS-(\d+)-(\d+)/) || []).slice(1).map(Number);
  const found = Object.entries(list.devices)
    .filter(([key]) => version(key).length)
    .sort(([a], [b]) => version(b)[0] - version(a)[0] || version(b)[1] - version(a)[1])
    .flatMap(([, devices]) => devices.filter((d) => d.isAvailable && /^iPhone/.test(d.name)));
  if (!found.length) throw new Error('no iPhone simulator on this machine');
  return found[0];
}

/** What the app's log says: problems fail the check, warnings are only shown. */
export function judge(log, alive) {
  const lines = log.split(/\r?\n/);
  const problems = [
    ...(alive ? [] : ['the app closed by itself']),
    ...(LOADED.test(log) ? [] : ['the page did not open']),
    ...(BRIDGE.test(log) ? [] : ['the app bridge did not start']),
    ...lines.filter((l) => FATAL.test(l)),
  ];
  return { problems, warnings: lines.filter((l) => /\[error\]/.test(l)) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

async function main([app, out]) {
  if (!app || !out) throw new Error('usage: ios-check.mjs <App.app> <output folder>');
  mkdirSync(out, { recursive: true });
  const phone = pickPhone(JSON.parse(simctl('list', 'devices', 'available', '-j')));
  console.log('phone: ' + phone.name + ' ' + phone.udid);
  simctl('bootstatus', phone.udid, '-b');
  simctl('install', phone.udid, app);

  let log = '', alive = true;
  const run = spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', phone.udid, APP_ID, '-AppleLanguages', '(ko)', '-AppleLocale', 'ko_KR']);
  for (const stream of [run.stdout, run.stderr]) stream.on('data', (d) => { log += d; });
  run.on('error', (e) => { log += '\n' + e.message; alive = false; });
  run.on('exit', () => { alive = false; });

  const end = Date.now() + OPEN_WAIT_MS;
  while (alive && Date.now() < end && !(LOADED.test(log) && BRIDGE.test(log))) await sleep(500);
  await sleep(SETTLE_MS);
  const result = judge(log, alive);
  simctl('io', phone.udid, 'screenshot', join(out, 'screen.png'));
  writeFileSync(join(out, 'app.log'), log);
  run.kill();

  for (const w of result.warnings.slice(0, 10)) console.log('::warning::' + w);
  for (const p of result.problems) console.log('::error::' + p);
  if (result.problems.length) { console.log(log.slice(-6000)); process.exitCode = 1; return; }
  console.log('the app opened its first screen');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.log('::error::' + e.message); process.exit(1); });
}
