'use strict';
/* The Korean home page and the result it holds, always the same thing: own numbers from the moment there is a result,
   the sample again once the data is locked. And stage 2 saved from its form keeps the SNS numbers.
   Real page, real browser core, real page scripts (real-page.js). */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./real-page.js');
const ASK = require('../../site/assets/ror-ask.js');

const PAGE = 'ko/index.html', AT = '2026-12-24T03:00:00Z';
const ME = { sido: '부산광역시', sgg: '해운대구', age: 58, sex: 'm', occ: 0, hours: 2, house: 1, income: 363, health: 1, housing: 0, country: 'KR', assets: { dep: 1000, stock: 0, deriv: 0, coin: 0 } };
const SCRIPTS = ['ror-law.js', 'ror-sealed.js', 'ror-onboard.js', 'ror-week.js', 'ror-hero.js', 'ror-mine.js', 'ror-risk.js', 'ror-future.js', 'ror-ask.js'];
const none = { change: null, enough: false };
const SNS = { use: { change: 1.2, enough: true }, night: { change: 1.2, enough: true }, harsh: none, burden: none, care: none, width: none };

const settle = () => new Promise((r) => setTimeout(r, 80));   /* the tile of the week is written after the day's record */
const visit = async (store) => { const p = await P.open({ page: PAGE, at: AT, scripts: SCRIPTS, store: store || {} }); await settle(); return p; };
const dialog = (p) => p.doc.querySelector('.ob-m');
function press(p, words) {
  const b = dialog(p).querySelectorAll('button').find((x) => x.textContent.trim() === words);
  assert.ok(b, 'no button "' + words + '" in: ' + dialog(p).textContent.slice(0, 200));
  b.onclick();
}
const closeWindow = (p) => dialog(p).querySelector('.ob-x').onclick();
async function until(p, words) {
  for (let i = 0; i < 200; i++) { if (dialog(p) && dialog(p).textContent.includes(words)) return; await new Promise((r) => setTimeout(r, 5)); }
  throw new Error('never shown: ' + words);
}
/* what the first screen says, in every place that can say it */
const SPOTS = ['.score .num', '.score .inc', '.score .rank', '#mine .mine-top', '.hero .lead', '#today .sec-head [data-onboard]', '.t-score', '.t-story', '.t-ask', '.t-future', '#shareCard', '.fut-out'];
const screen = (p) => ({ ...Object.fromEntries(SPOTS.map((s) => [s, p.text(s)])), graph: p.doc.querySelector('.t-score svg').getAttribute('aria-label'), futSample: p.doc.getElementById('fSample').hidden, sample: p.doc.querySelector('.score .smp').hidden });
/* the 8 questions, filled in with ME and answered to the end */
function answerAll(p, as) {
  const R = p.win.RORLabs, I = R._;
  I.state.s1 = { ...(as || ME) }; I.hydrate(); I.state.s1 = null; I.state.r1 = null;   /* the form starts filled in, nothing is answered yet */
  R.openOnboard();
  for (let i = 0; i < 8; i++) dialog(p).querySelector('.ob-ft .pri').onclick();
}

test('a result closed with × is on the page all the same, and 미래의 나 agrees with it', async () => {
  const p = await visit(), own = screen(await visit({ 'ror-s1': ME })), I = p.win.RORLabs._;
  Object.assign(I.state, { skipVault: true, plain: true });
  answerAll(p);
  await until(p, I.T.resTitle);
  closeWindow(p); await settle();
  assert.equal(dialog(p), null);
  assert.deepEqual(screen(p), own);
});

test('answers finished but not saved (the sign-up window closed) are on the page as well', async () => {
  const p = await visit(), own = screen(await visit({ 'ror-s1': ME }));
  answerAll(p);
  closeWindow(p);
  for (const s of ['.score .num', '#today .sec-head [data-onboard]', '.fut-out', '.t-ask']) assert.equal(p.text(s), own[s]);
});

test('a first visitor who saves without a passphrase: the whole page is theirs, the tile of the week too', async () => {
  const p = await visit(), own = screen(await visit({ 'ror-s1': ME })), I = p.win.RORLabs._;
  answerAll(p);
  press(p, I.T.vSkip);
  await until(p, I.T.resTitle);
  press(p, I.T.apply); await settle();
  assert.deepEqual(screen(p), own);
});

test('answers given while locked are the result after the passphrase, not the old ones', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, salt = p.win.crypto.getRandomValues(new Uint8Array(16));
  const old = p.text('.score .num'), YOUNG = { ...ME, age: 30 }, right = (await visit({ 'ror-s1': YOUNG })).text('.score .num');
  assert.notEqual(right, old);
  Object.assign(I.state, { key: await I.deriveKey('여섯자이상구절', salt), vault: { salt: I.b64(salt) } });
  await I.vaultWrite(); I.vaultLock();
  answerAll(p, YOUNG);
  const pass = dialog(p).querySelectorAll('input')[0]; pass.value = '여섯자이상구절';
  press(p, I.T.vUnlock);
  await until(p, I.T.resTitle); await settle();
  assert.equal(p.text('.score .num'), right);
  assert.ok(dialog(p).textContent.includes(I.T.resIdx + ' ' + right), dialog(p).textContent.slice(0, 200));
});

test('while locked, the questions behind the why window ask for the passphrase first', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._;
  I.state.vault = { salt: 'x', iv: 'x', ct: 'x' }; I.vaultLock();
  p.win.RORLabs.openWhy();
  press(p, I.T.whyBtn);
  assert.ok(dialog(p).textContent.includes(I.T.vUnlockTitle), dialog(p).textContent.slice(0, 200));
});

test('locking also empties the line read out to screen readers', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, line = p.doc.querySelector('.mine-live');
  p.doc.querySelector('.mine-r').onclick();
  assert.match(line.textContent, /내 지수/);
  I.state.vault = { salt: 'x', iv: 'x', ct: 'x' }; I.vaultLock();
  assert.equal(line.textContent, '');
});

test('locking while a stage-2 score is on its way ends quietly on the sample', async () => {
  const p = await visit({ 'ror-s1': ME, 'ror-s2': { credit: 350, tenure: 0 } }), sample = await visit(), I = p.win.RORLabs._;
  const failed = [], note = (e) => failed.push(e);
  process.on('unhandledRejection', note);
  try {
    I.computeStage2(null, null);
    I.state.vault = { salt: 'x', iv: 'x', ct: 'x' }; I.vaultLock(); await settle();
  } finally { process.removeListener('unhandledRejection', note); }
  assert.deepEqual(failed.map(String), []);
  assert.equal(dialog(p), null);
  assert.equal(p.text('.score .num'), sample.text('.score .num'));
});

test('a stage-2 result closed with × is on the page', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, before = p.text('.score .num');
  Object.assign(I.state, { skipVault: true });
  I.setS2({ credit: 350, tenure: 0 });
  p.win.RORLabs.openStage2();
  press(p, I.T.s2Manual); press(p, I.T.s2Compute);
  await until(p, I.T.s2ResTitle);
  closeWindow(p);
  assert.notEqual(p.text('.score .num'), before, 'these answers move the index');
  assert.equal(p.text('.score .num'), String(Math.round(I.state.r2.idx)));
  assert.equal(p.text('#shareCard .num-big'), p.text('.score .num'));
});

test('a stage-1 result looked at again does not put stage-1 numbers on a page that has stage 2', async () => {
  const p = await visit({ 'ror-s1': ME, 'ror-s2': { credit: 350, tenure: 0 } }), I = p.win.RORLabs._, at = screen(p);
  assert.notEqual(Math.round(I.state.r1.idx), Math.round(I.state.r2.idx));
  p.win.RORLabs.openChooser();
  dialog(p).querySelectorAll('button').find((b) => b.textContent === I.T.chView).onclick();
  press(p, I.T.apply);
  assert.deepEqual(screen(p), at);
});

test('locking puts the sample back everywhere, without loading the page again', async () => {
  const p = await visit({ 'ror-s1': ME }), sample = screen(await visit()), I = p.win.RORLabs._;
  assert.notEqual(p.text('.score .num'), sample['.score .num']);
  I.state.vault = { salt: 'x', iv: 'x', ct: 'x' };
  I.vaultLock(); await settle();
  const now = screen(p);
  assert.match(now['.fut-out'], /잠금을 풀면 내 숫자로 바뀌어요/);
  const open = (s) => s.replace('질문 8개에 답하면', '잠금을 풀면');   /* the one sentence that differs: how to get one's own numbers */
  assert.deepEqual({ ...now, '.t-ask': open(now['.t-ask']) }, { ...sample, '.fut-out': open(sample['.fut-out']), '.t-ask': open(sample['.t-ask']) });
});

test('a locked backup put in place of open answers takes their numbers off the page', async () => {
  const p = await visit({ 'ror-s1': ME }), sample = screen(await visit()), I = p.win.RORLabs._;
  I.adoptBackup({ vault: { salt: 'x', iv: 'x', ct: 'x' } });
  for (const s of ['.score .num', '#today .sec-head [data-onboard]', '.t-score', '#shareCard']) assert.equal(p.text(s), sample[s]);
});

test('own numbers come back after the lock is opened with its passphrase', async () => {
  const p = await visit({ 'ror-s1': ME }), own = screen(p), sample = screen(await visit()), I = p.win.RORLabs._, salt = p.win.crypto.getRandomValues(new Uint8Array(16));
  Object.assign(I.state, { key: await I.deriveKey('여섯자이상구절', salt), vault: { salt: I.b64(salt) } });
  await I.vaultWrite();
  I.vaultLock(); await settle();
  assert.equal(p.text('.score .num'), sample['.score .num']);
  assert.equal(p.text('.t-story'), sample['.t-story']);
  await I.vaultOpen('여섯자이상구절'); I.applyToPage(I.cur()); await settle();
  assert.deepEqual(screen(p), own);
});

test('stage 2 saved from its form keeps the SNS numbers in the result shown right after', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._;
  Object.assign(I.state, { vault: { salt: 'eA==' }, key: await p.win.crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) });
  I.state.s2 = { credit: 700, sns: SNS }; I.hydrate();
  const idx = I.state.r2.idx, steps = (r) => r.trace2.M8.filter((s) => /^sns/.test(s.f)).map((s) => s.f);
  assert.deepEqual([...steps(I.state.r2)], ['snsUse', 'snsNight']);
  p.win.RORLabs.openStage2();
  press(p, I.T.s2Manual); press(p, I.T.s2Compute);
  await until(p, I.T.s2ResTitle);
  assert.deepEqual([...steps(I.state.r2)], ['snsUse', 'snsNight']);
  assert.equal(I.state.r2.idx, idx, 'nothing was changed in the form');
});

test('the form takes the SNS numbers of the moment, not those it was opened with', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._;
  Object.assign(I.state, { skipVault: true });
  I.state.s2 = { credit: 700, sns: SNS }; I.hydrate();
  p.win.RORLabs.openStage2(); press(p, I.T.s2Manual);
  I.state.s2 = { credit: 700 };   /* the last source was turned off meanwhile */
  press(p, I.T.s2Compute);
  await until(p, I.T.s2ResTitle);
  assert.equal('sns' in I.state.s2, false);
});

/* ---- the particle after a number follows how its last digit is read: 0 1 3 6 7 8 end in a consonant ---- */
const AFTER = /(\d)(이면|면|이에요|예요|은|는|을|를|이|가)(?=[ .,]|$)/gm;
const CLOSED = { 이면: true, 면: false, 이에요: true, 예요: false, 은: true, 는: false, 을: true, 를: false, 이: true, 가: false };
const pieces = (e) => e.childNodes.flatMap((n) => (n.nodeType === 3 ? [n.nodeValue] : pieces(n)));   /* two boxes side by side are not one sentence */
const wrong = (text) => [...text.matchAll(AFTER)].filter((m) => CLOSED[m[2]] !== '013678'.includes(m[1])).map((m) => text.slice(Math.max(0, m.index - 12), m.index + 8));

test('the sentence below the circle: 지수 96이면, 지수 104면', async () => {
  const p = await visit(), I = p.win.RORLabs._;
  for (const [idx, says] of [[96, '96이면'], [104, '104면'], [100, '100이면'], [82, '82면'], [95, '95면'], [131, '131이면']]) {
    I.applyToPage({ ...I.cur(), stage: 1, idx });
    assert.ok(p.text('.hero .lead').includes('지수 ' + says + ' 연소득의'), p.text('.hero .lead'));
    assert.deepEqual(wrong(p.text('.t-score .foot')), []);
  }
});

test('the area windows and the answers never put the wrong particle after a number', async () => {
  let seen = 0;
  for (const age of [22, 31, 45, 58, 67, 74]) {
    const p = await visit({ 'ror-s1': { ...ME, age }, 'ror-s2': { credit: 350, tenure: 0 } }), F = p.win.RORLabs;
    for (const k of ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9']) {
      F.openRisk(k);
      const t = pieces(dialog(p)).join('\n');
      seen += [...t.matchAll(AFTER)].length;
      assert.deepEqual(wrong(t), [], k + ', age ' + age);
    }
  }
  assert.ok(seen >= 50, 'the sentences were on the screen: ' + seen);
});

test('ask: the index and its range are followed by the right word', () => {
  const W = ASK.wordsFor('ko');
  for (const now of [94, 95, 96, 100, 101, 102, 103, 107, 108, 109]) {
    const t = [W.future(2036, 90, 70, now, '₩3,500,000', now), W.accuracy(now, 70, now)].join(' ');
    assert.equal([...t.matchAll(AFTER)].length, 3, t);
    assert.deepEqual(wrong(t), []);
  }
});

/* ---- 미래의 나: one box each ---- */
test('the boxes of 미래의 나 are not drawn again inside themselves', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../site/assets/ror-site.css'), 'utf8');
  assert.match(css, /^\.fut-out>div\{background:/m);
  assert.doesNotMatch(css, /\.fut-out div\b/);
});
