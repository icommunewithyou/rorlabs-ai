/* A file shared to the Android app (Task C2): the app picks the rorlabs/sns/<source> folder with ShareSniff.java, which
   must follow the same rules as the page's RORMindParse.detect and zipPlan. One case list drives both sides:
   fixtures/mind/detect-cases.json here, and a byte-identical copy that ShareSniffTest (JUnit) reads. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../site/assets/ror-mind-parse2.js');

const CASES_PATH = path.join(__dirname, 'fixtures', 'mind', 'detect-cases.json');
const APP = path.join(__dirname, '../../../app/android/app/src');
const APP_CASES = path.join(APP, 'test', 'resources', 'detect-cases.json');
const JAVA = path.join(APP, 'main', 'java', 'ai', 'rorlabs', 'app');
const CASES = JSON.parse(fs.readFileSync(CASES_PATH, 'utf8'));
const FILES = CASES.filter((c) => !c.entries);
const ZIPS = CASES.filter((c) => c.entries);
const SOURCES = ['kakao', 'whatsapp', 'instagram', 'facebook', 'youtube', 'tiktok', 'blog', 'screentime'];
const BANNED = ['우울증', '조울증', '공격적인 사람', '자기중심적', '나르시시즘', '진단', '위험군'];
const noApp = !fs.existsSync(APP) && 'no app folder';

test('the shared case list covers every source the page reads, ZIPs, and files that are no export', () => {
  for (const s of SOURCES) assert.ok(FILES.some((c) => c.expected === s), 'a file case for ' + s);
  assert.ok(FILES.filter((c) => c.expected === null).length >= 3, 'files that are no export');
  for (const n of ['my-blog-notes.txt', 'random.txt']) assert.ok(FILES.some((c) => c.name === n && c.expected === null), n);
  assert.ok(FILES.some((c) => /\.jpg$/.test(c.name) && c.expected === null), 'an image');
  assert.ok(ZIPS.length >= 8 && ZIPS.some((c) => c.expected === null), 'ZIP cases, some unknown');
});

test('the page detects every file case as the list says', () => {
  for (const c of FILES) assert.equal(P.detect(c.name, c.head), c.expected, c.name + ' → ' + c.expected);
});

/* ZIP cases run through the page's own routing (RORMind._ui.zipSource) in mind-page.test.js */

test('the app keeps a byte-identical copy of the case list for ShareSniffTest', { skip: noApp }, () => {
  assert.ok(fs.existsSync(APP_CASES), APP_CASES);
  assert.ok(fs.readFileSync(APP_CASES).equals(fs.readFileSync(CASES_PATH)), 'the two detect-cases.json files differ');
});

test('what the app says about a shared file is plain, kind and uses no banned words', { skip: noApp }, () => {
  const src = fs.readFileSync(path.join(JAVA, 'RorFolderPlugin.java'), 'utf8');
  const said = [...src.matchAll(/TOAST_\w+\s*=\s*"([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(said.slice().sort(), ['이 파일은 읽을 수 없어요', '파일을 저장하지 못했어요', '파일이 너무 커요'].sort());
  for (const s of said) {
    assert.match(s, /요$/, s);
    for (const b of BANNED) assert.ok(!s.includes(b), s + ' has ' + b);
  }
  assert.ok(!/Log\.[a-z]\(|System\.out|printStackTrace/.test(src), 'the folder plugin logs nothing');
  for (const f of ['ShareReceiver.java', 'FolderDocs.java', 'RorUsagePlugin.java', 'UsageJob.java', 'UsageWorker.java', 'UsageMath.java', 'UsageFile.java', 'BlogUrl.java']) {
    assert.ok(!/Log\.[a-z]\(|System\.out|printStackTrace/.test(fs.readFileSync(path.join(JAVA, f), 'utf8')), f + ' logs nothing');
  }
  const zipCode = ['RorFolderPlugin.java', 'ShareReceiver.java', 'ZipNames.java', 'ShareSniff.java'].map((f) => fs.readFileSync(path.join(JAVA, f), 'utf8')).join('\n');
  assert.ok(!/ZipInputStream|ZipFile|Inflater/.test(zipCode), 'a shared ZIP is never inflated: only its names are read');
});

test('the manifest takes shared exports into the one app window', { skip: noApp }, () => {
  const xml = fs.readFileSync(path.join(APP, 'main', 'AndroidManifest.xml'), 'utf8');
  const main = /<activity[\s\S]*?<\/activity>/.exec(xml)[0];
  assert.match(main, /android:launchMode="singleTask"/, 'one instance, so a share while running reaches onNewIntent');
  for (const a of ['android.intent.action.SEND', 'android.intent.action.SEND_MULTIPLE']) assert.ok(main.includes('"' + a + '"'), a);
  for (const t of ['text/plain', 'application/zip', 'application/json', 'text/xml', 'application/octet-stream']) assert.ok(main.includes('android:mimeType="' + t + '"'), t);
  const tags = [...xml.matchAll(/<uses-permission\b[^>]*>/g)].map((m) => m[0]);
  const name = (tag) => /android:name="([^"]+)"/.exec(tag)[1];
  const perms = tags.filter((x) => !/tools:node="remove"/.test(x)).map(name).sort();
  assert.deepEqual(perms, ['android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION', 'android.permission.INTERNET',
    'android.permission.PACKAGE_USAGE_STATS', 'android.permission.POST_NOTIFICATIONS'], 'only usage access is new (screen time, Task C3)');
  assert.match(tags.find((x) => name(x) === 'android.permission.PACKAGE_USAGE_STATS'), /tools:ignore="ProtectedPermissions"/);
  assert.deepEqual(tags.filter((x) => /tools:node="remove"/.test(x)).map(name), ['android.permission.FOREGROUND_SERVICE'], 'WorkManager\'s foreground-service permission is taken out again');
  for (const no of ['QUERY_ALL_PACKAGES', 'ACCESS_BACKGROUND_LOCATION', 'BIND_ACCESSIBILITY_SERVICE']) assert.ok(!perms.some((x) => x.endsWith(no)), no);
  assert.ok(!/<service\b[^>]*BIND_ACCESSIBILITY_SERVICE/.test(xml), 'no accessibility service');
});
