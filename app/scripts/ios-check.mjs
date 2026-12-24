/* Opens the built app on a virtual iPhone (GitHub's macOS machine), reads its log and takes a picture of the screen.
   Usage: node scripts/ios-check.mjs <App.app built for the simulator> <folder for the log and the picture> [iOS major version]
   Exit 1 when the page did not open or drew nothing, a script failed at start or the app closed by itself. */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const APP_ID = 'ai.rorlabs.app';
const SIMCTL_MS = 480000;      /* a hung simulator must end here, with a message, not at the job's limit */
const OPEN_WAIT_MS = 180000;   /* the first start on a fresh virtual phone is slow */
const SETTLE_MS = 15000;       /* time for the first screen to draw before the first picture */
const DRAW_WAIT_MS = 240000;   /* a slow machine may need longer to draw: pictures are taken again until this has passed */
const DRAW_EVERY_MS = 5000;
const DRAWN = 0.8;             /* picture entropy: the logo-only start screen is under 0.1, a drawn page above 1.5 */
const FATAL = /STARTUP JS ERROR|ERROR: Unable to|WebView failed|WebView process terminated|FATAL ERROR/;
const BRIDGE = /bridge ready on ios/;
const LOADED = /WebView loaded/;

/** The newest iOS (of the wanted major version, if one is given) that has an iPhone ready to start. `list` is what `simctl list devices available -j` prints. */
export function pickPhone(list, major) {
  const version = (key) => (key.match(/\.iOS-(\d+)-(\d+)/) || []).slice(1).map(Number);
  const found = Object.entries(list.devices)
    .filter(([key]) => version(key).length && (!major || version(key)[0] === major))
    .sort(([a], [b]) => version(b)[0] - version(a)[0] || version(b)[1] - version(a)[1])
    .flatMap(([, devices]) => devices.filter((d) => d.isAvailable && /^iPhone/.test(d.name)));
  if (!found.length) throw new Error('no iPhone simulator' + (major ? ' with iOS ' + major : '') + ' on this machine');
  return found[0];
}

/** How much there is to see in a picture (0 = one flat colour). */
export async function entropy(file) {
  const { default: sharp } = await import('sharp');
  const small = await sharp(readFileSync(file)).resize(390, 844, { fit: 'cover' }).toBuffer();
  return (await sharp(small).stats()).entropy;
}

/** Takes pictures until one shows a drawn page, the time is up or the app has closed; returns what the last one showed. */
export async function pictureWhenDrawn(shoot, { wait = DRAW_WAIT_MS, every = DRAW_EVERY_MS, now = Date.now, sleep: pause = sleep, alive = () => true } = {}) {
  const end = now() + wait;
  for (;;) {
    const seen = await shoot();
    if ((seen !== null && seen >= DRAWN) || !alive() || now() >= end) return seen;
    await pause(every);
  }
}

/** What the app's log and picture say: problems fail the check, warnings are only shown. `seen` is null without a picture. */
export function judge(log, alive, seen) {
  const lines = log.split(/\r?\n/);
  const problems = [
    ...(alive ? [] : ['the app closed by itself']),
    ...(LOADED.test(log) ? [] : ['the page did not open']),
    ...(BRIDGE.test(log) ? [] : ['the app bridge did not start']),
    ...(seen === null ? ['no picture of the screen'] : seen < DRAWN ? ['the screen is empty or still shows the logo'] : []),
    ...lines.filter((l) => FATAL.test(l)),
  ];
  return { problems, warnings: lines.filter((l) => /\[error\]/.test(l)) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: SIMCTL_MS });

async function main([app, out, major]) {
  if (!app || !out) throw new Error('usage: ios-check.mjs <App.app> <output folder> [iOS major version]');
  mkdirSync(out, { recursive: true });
  const phone = pickPhone(JSON.parse(simctl('list', 'devices', 'available', '-j')), Number(major) || 0);
  console.log('phone: ' + phone.name + ' ' + phone.udid);
  const start = Date.now(), at = (what) => console.log(Math.round((Date.now() - start) / 1000) + 's ' + what);
  simctl('bootstatus', phone.udid, '-b'); at('phone started');
  simctl('install', phone.udid, app); at('app installed');

  let log = '', alive = true;
  const run = spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', phone.udid, APP_ID, '-AppleLanguages', '(ko)', '-AppleLocale', 'ko_KR']);
  for (const stream of [run.stdout, run.stderr]) stream.on('data', (d) => { log += d; });
  run.on('error', (e) => { log += '\n' + e.message; alive = false; });
  run.on('exit', () => { alive = false; });

  const end = Date.now() + OPEN_WAIT_MS;
  while (alive && Date.now() < end && !(LOADED.test(log) && BRIDGE.test(log))) await sleep(500);
  at('first screen waited for');
  await sleep(SETTLE_MS);
  const keepLog = () => writeFileSync(join(out, 'app.log'), log);
  keepLog();                   /* now too, in case the pictures take so long that the step is stopped */
  const picture = join(out, 'screen.png');
  const seen = await pictureWhenDrawn(async () => {
    try {
      simctl('io', phone.udid, 'screenshot', picture);
      const value = await entropy(picture);
      at('picture entropy: ' + value.toFixed(2));
      return value;
    } catch (e) { console.log('::warning::' + e.message); return null; }
  }, { alive: () => alive });
  keepLog();
  const result = judge(log, alive, seen);
  run.kill();

  for (const w of result.warnings.slice(0, 10)) console.log('::warning::' + w);
  for (const p of result.problems) console.log('::error::' + p);
  if (result.problems.length) { console.log(log.slice(-6000)); process.exitCode = 1; return; }
  console.log('the app opened its first screen');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.log('::error::' + e.message); process.exit(1); });
}
