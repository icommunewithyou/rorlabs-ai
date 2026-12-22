/* 마음·관계 SNS 분석, the screen part (ror-mind-ui.js): consent, the rorlabs/sns folder, reading a file on the
   device, the mind card and how the numbers reach the index. Runs against a small stand-in for the page.
   Invented conversations only. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const zlib = require('node:zlib');
const Sealed = require('../../site/assets/ror-sealed.js');
const M = require('../../site/assets/ror-mind.js');
const P_detect = (n, h) => require('../../site/assets/ror-mind-parse.js').detect(n, h);

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const FIX = fs.readFileSync(path.join(__dirname, 'fixtures', 'mind', 'kakao-pc.txt'), 'utf8');
const fixture = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', 'mind', n), 'utf8');
const BANNED = ['우울증', '조울증', '공격적인 사람', '자기중심적', '나르시시즘', '진단', '위험군'];
const OTHERS = '상대방이 쓴 말은 읽지 않아요. 보낸 시각과 길이만 써요.';
const OWN = '공공 통계가 아니라 내 기록의 변화로 계산했어요';
const tick = () => new Promise((r) => setTimeout(r, 15));
const plain = (x) => JSON.parse(JSON.stringify(x));

/* ---------------------------------------------------------------- a small page */
function node(tag) {
  const n = { tag, className: '', children: [], attrs: {}, style: {}, hidden: false, value: '', type: '', checked: false, disabled: false,
    parentNode: null, own: '', listeners: {},
    appendChild(c) { if (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = n; n.children.push(c); } return c; },
    removeChild(c) { const i = n.children.indexOf(c); if (i > -1) n.children.splice(i, 1); c.parentNode = null; return c; },
    setAttribute(k, v) { n.attrs[k] = String(v); }, getAttribute(k) { return k in n.attrs ? n.attrs[k] : null; },
    addEventListener(k, f) { (n.listeners[k] = n.listeners[k] || []).push(f); },
    click() { return n.onclick ? n.onclick() : undefined; }, remove() { if (n.parentNode) n.parentNode.removeChild(n); } };
  Object.defineProperty(n, 'firstChild', { get() { return n.children[0] || null; } });
  Object.defineProperty(n, 'textContent', { get() { return n.own + n.children.map((c) => c.textContent).join(''); },
    set(v) { n.own = String(v); n.children.forEach((c) => { c.parentNode = null; }); n.children = []; } });
  Object.defineProperty(n, 'innerHTML', { get() { throw new Error('innerHTML read'); }, set() { throw new Error('innerHTML written'); } });
  return n;
}
const all = (n) => [n].concat(...n.children.map(all));
const text = (n) => [n.own].concat(n.children.map(text)).join(' ').replace(/\s+/g, ' ').trim();
const byAct = (m, act) => all(m).find((x) => x.getAttribute('data-act') === act);
const press = (m, act) => { const b = byAct(m, act); assert.ok(b, 'no [data-act=' + act + '] in: ' + text(m).slice(0, 400)); return b.onclick(); };
const boxes = (m) => all(m).filter((x) => x.tag === 'input' && x.type === 'checkbox');

function blob(name, u8, mtime) {
  return { name, size: u8.length, lastModified: mtime || 1, type: '',
    slice(a, b) { return blob(name, u8.subarray(a, b === undefined ? u8.length : b), mtime); },
    arrayBuffer() { return Promise.resolve(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)); } };
}
const fileOf = (name, s, mtime) => blob(name, new Uint8Array(Buffer.from(s)), mtime);

function dirFake(name, log) {
  const d = { kind: 'directory', name, dirs: {}, files: {}, made: [],
    getDirectoryHandle(n, o) {
      if (!d.dirs[n]) { if (!o || !o.create) return Promise.reject(Object.assign(new Error('nf'), { name: 'NotFoundError' })); d.dirs[n] = dirFake(n, log); d.made.push(n); }
      return Promise.resolve(d.dirs[n]);
    },
    getFileHandle(n, o) {
      if (!(n in d.files)) { if (!o || !o.create) return Promise.reject(Object.assign(new Error('nf'), { name: 'NotFoundError' })); d.files[n] = { u8: new Uint8Array(0), mtime: 1 }; }
      return Promise.resolve({ kind: 'file', name: n, getFile: () => Promise.resolve(blob(n, d.files[n].u8, d.files[n].mtime)),
        createWritable: () => Promise.resolve({ write(b) { return b.arrayBuffer().then((ab) => { d.files[n] = { u8: new Uint8Array(ab), mtime: 2 }; log.push(name + '/' + n); }); }, close: () => Promise.resolve() }) });
    },
    entries() {
      const list = Object.keys(d.files).map((n) => [n, { kind: 'file', name: n, getFile: () => Promise.resolve(blob(n, d.files[n].u8, d.files[n].mtime)) }]);
      let i = 0;
      return { next: () => Promise.resolve(i < list.length ? { done: false, value: list[i++] } : { done: true, value: undefined }) };
    },
    queryPermission: () => Promise.resolve('granted'), requestPermission: () => Promise.resolve('granted') };
  return d;
}

async function setup(o) {
  o = o || {};
  const key = o.noVault ? null : await webcrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const stored = {}, opened = [], toasts = [], added = [], writes = [];
  const ls = (k, v) => { if (v === undefined) return k in stored ? JSON.parse(stored[k]) : null; if (v === null) delete stored[k]; else stored[k] = JSON.stringify(v); };
  Object.keys(o.ls || {}).forEach((k) => ls(k, o.ls[k]));
  const state = { s1: o.s1 === undefined ? { age: 40 } : o.s1, s2: o.s2 || null, r2: null, key, vault: key ? { salt: 'S1' } : null, locked: false };
  const sealed = Sealed.create({ ls, subtle: webcrypto.subtle, getKey: () => state.key, getVault: () => state.vault });
  const api = { reminded: [], blobs: [], stored, opened, toasts, added, writes, state, sealed, ls, recomputed: 0, setS2: 0, setups: 0, unlocks: 0 };
  const I = { state, ls, sealed, T: {}, toast: (t) => toasts.push(t), close() { const ov = api.ov; api.ov = null; if (ov && ov._cleanup) ov._cleanup(); },
    open(build) { I.close(); const ov = node('div'), m = node('div'); m.className = 'ob-m'; ov.appendChild(m); api.ov = ov; opened.push(m); build(m); return m; },
    setS2(v) { api.setS2++; state.s2 = v; },
    recompute() { api.recomputed++; state.r2 = state.s1 && state.s2 ? { stage: 2, s2: plain(state.s2) } : null; return state.r2; } };
  const doc = { documentElement: { lang: 'ko' }, head: node('head'), body: node('body'), listeners: {},
    createElement: (t) => node(t), addEventListener(k, f) { (doc.listeners[k] = doc.listeners[k] || []).push(f); } };
  const win = { document: doc, RORLabs: { _: I,
      openSetup(cb) { api.setups++; if (o.setupMakesVault) webcrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']).then((k) => { state.key = k; state.vault = { salt: 'S2' }; cb && cb(); }); },
      openUnlock(cb) { api.unlocks++; } },
    RORActions: { CHECKS: [{ id: 'lifeline109', area: 'M8', ko: '자살예방 상담전화 109 저장해 두기', org: '보건복지부', url: 'https://www.mohw.go.kr/' }], addItem: (x) => added.push(x) },
    crypto: { getRandomValues: (a) => webcrypto.getRandomValues(a), subtle: webcrypto.subtle },
    navigator: {}, TextDecoder, TextEncoder, Promise, JSON, Math, Date, Object, Array, String, Number, RegExp, Error, Uint8Array, ArrayBuffer,
    isFinite, isNaN, parseInt, parseFloat, setTimeout, clearTimeout, btoa, atob, console, DecompressionStream, escape };
  if (o.picker) win.showDirectoryPicker = o.picker;
  if (o.ocr) win.ROROcr = { toText: o.ocr };
  if (o.native) win.RORNative = { folder: o.native };
  if (o.remind || o.usage) win.RORNative = Object.assign(win.RORNative || {}, o.remind ? { remind: (x) => api.reminded.push(plain(x)) } : {}, o.usage ? { usage: o.usage === true ? () => null : o.usage } : {});
  win.Blob = class { constructor(parts, opt) { this.parts = parts; this.type = opt && opt.type; } };
  win.URL = { createObjectURL: (b) => { api.blobs.push(b); return 'blob:x' + api.blobs.length; }, revokeObjectURL() {} };
  win.listeners = {};
  win.addEventListener = (k, f) => { (win.listeners[k] = win.listeners[k] || []).push(f); };
  if (o.openRisk) win.RORLabs.openRisk = (k) => { api.risks = (api.risks || []).concat([k]); };
  win.window = win; win.self = win;
  vm.createContext(win);
  ['ror-mind-words.js', 'ror-mind-parse.js', 'ror-mind-parse2.js', 'ror-mind.js', 'ror-zip.js', 'ror-mind-remind.js', 'ror-mind-week.js', 'ror-mind-cap.js', 'ror-mind-ui.js'].forEach((f) => vm.runInContext(read('assets/' + f), win, { filename: f }));
  api.win = win; api.doc = doc; api.R = win.RORMind; api.U = win.RORMind._ui;
  api.close = () => I.close();
  api.last = () => opened[opened.length - 1];
  api.score = () => (doc.listeners['ror:score'] || []).forEach((f) => f({}));
  return api;
}

/* `days` days of a chat ending today: each day I write `mine` messages after a partner's message */
function chatRows(p, o) {
  o = Object.assign({ days: 80, mine: 5, text: '오늘 날씨 좋네요', src: 'kakao' }, o);
  const now = new Date(), msgs = [];
  for (let d = o.days - 1; d >= 0; d--) {
    for (let i = 0; i < o.mine; i++) {
      const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 10, i * 10).getTime();
      msgs.push({ t, who: '이바다', text: '네' }, { t: t + 60000, who: '나', text: o.text });
    }
  }
  return M.toRows({ source: o.src, names: ['이바다', '나'], messages: msgs }, '나', p.ls('ror-mind-salt'));
}
const consentOn = (p, sources) => p.R.setConsent(sources);
const pickMe = async (m, name, friends) => {
  press(m, 'me:' + name);
  (friends || []).forEach((f) => { const b = all(m).find((x) => x.getAttribute('data-friend') === f); assert.ok(b, 'friend box ' + f); b.checked = true; });
  return press(m, 'me-done');
};

/* ---------------------------------------------------------------- consent */
test('the consent screen starts with every source off and says what it reads', async () => {
  const p = await setup();
  p.R.consent();
  const m = p.last(), b = boxes(m);
  assert.ok(b.length >= 8, 'a switch per source');
  assert.ok(b.every((x) => x.checked === false), 'all off');
  const t = text(m);
  assert.ok(t.includes(OTHERS), 'others\' words are not read');
  assert.ok(t.includes(OWN), 'own-record line');
  assert.ok(t.includes('rorlabs/sns'), 'says where the originals are');
  ['kakao', 'whatsapp', 'screentime'].forEach((s) => assert.ok(b.some((x) => x.getAttribute('data-src') === s && !x.disabled), s));
});

test('agreeing keeps the consent and makes a 16-byte salt once', async () => {
  const p = await setup();
  p.R.consent();
  boxes(p.last()).find((x) => x.getAttribute('data-src') === 'kakao').checked = true;
  await press(p.last(), 'mind-agree');
  const c = p.ls('ror-mind-consent');
  assert.equal(c.sources.kakao, true);
  assert.ok(!c.sources.whatsapp);
  assert.equal(typeof c.at, 'number');
  const salt = p.ls('ror-mind-salt');
  assert.equal(Buffer.from(salt, 'base64').length, 16);
  await consentOn(p, { kakao: true, whatsapp: true });
  assert.equal(p.ls('ror-mind-salt'), salt, 'the salt stays');
});

test('turning a source off deletes its numbers and nothing else', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true, whatsapp: true });
  await p.sealed.set('mind', chatRows(p).concat(chatRows(p, { src: 'whatsapp' })));
  p.R.consent();
  const b = boxes(p.last());
  assert.equal(b.find((x) => x.getAttribute('data-src') === 'kakao').checked, true, 'shows what is on now');
  b.find((x) => x.getAttribute('data-src') === 'kakao').checked = false;
  await press(p.last(), 'mind-agree');
  const left = p.sealed.get('mind');
  assert.ok(left.length > 0);
  assert.ok(left.every((r) => r.src === 'whatsapp'));
});

/* ---------------------------------------------------------------- reading a file */
test('a chat file asks who I am, then keeps numbers only', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  const done = p.R.importFiles([fileOf('KakaoTalk_스터디방.txt', FIX)], { ask: true });
  await tick();
  const m = p.last();
  assert.ok(text(m).includes('이바다') && text(m).includes('김하늘'), 'the names, on screen only');
  await pickMe(m, '김하늘');
  await done;
  const rows = p.sealed.get('mind');
  assert.ok(rows.length >= 2);
  assert.ok(rows.every((r) => r.src === 'kakao' && r.meSet === true));
  const kept = JSON.stringify(p.stored);
  ['김하늘', '이바다', '스터디방', '점심', '반가워요'].forEach((w) => assert.ok(!kept.includes(w), w + ' is not kept'));
  const me = p.sealed.get('mind-me');
  assert.equal(me.length, 1);
  assert.equal(me[0].me, M.nameHash(p.ls('ror-mind-salt'), '김하늘'));
  assert.equal(me[0].src, 'kakao');
});

test('the same conversation again is not asked again and does not count twice', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  const first = p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  await tick(); await pickMe(p.last(), '김하늘'); await first;
  const before = plain(p.sealed.get('mind'));
  const n = p.opened.length;
  await p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  assert.equal(p.opened.length, n, 'no second question');
  assert.deepEqual(plain(p.sealed.get('mind')), before);
});

test('reading in small pieces gives the same numbers as one piece', async () => {
  const run = async (size) => {
    const p = await setup({ ls: { 'ror-mind-salt': 'c2FsdHNhbHRzYWx0c2FsdA==' } });
    await consentOn(p, { kakao: true });
    if (size) p.U.setChunk(size);
    const d = p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
    await tick(); await pickMe(p.last(), '김하늘'); await d;
    return plain(p.sealed.get('mind'));
  };
  assert.deepEqual(await run(7), await run(0));
});

test('without a chosen me nothing is counted and the card asks for one', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  const d = p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  await tick(); await press(p.last(), 'me-later'); await d;
  assert.deepEqual(p.sealed.get('mind'), []);
  const box = node('div');
  p.R.card(box);
  await tick();
  assert.ok(text(box).includes('이 대화에서 나를 골라 주세요'));
});

test('a file from a source that is off is not read', async () => {
  const p = await setup();
  await consentOn(p, { whatsapp: true });
  const out = await p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  assert.deepEqual(p.sealed.get('mind'), []);
  assert.equal(out[0].why, 'off');
});

/* ---------------------------------------------------------------- the index */
test('numbers that are enough reach stage 2, even with no other stage-2 input', async () => {
  const p = await setup({ s2: null });
  await consentOn(p, { kakao: true });
  await p.sealed.set('mind', chatRows(p));
  await p.R.update();
  assert.ok(p.state.s2 && p.state.s2.sns, 'SNS alone is stage-2 input');
  assert.equal(p.state.s2.sns.burden.enough, true);
  assert.equal(p.recomputed, 1);
  assert.ok(p.state.r2 && p.state.r2.stage === 2);
  p.score(); await tick();
  assert.equal(p.recomputed, 1, 'the score event does not loop');
  await consentOn(p, { kakao: false });
  await p.R.update();
  assert.equal(p.state.s2, null, 'gone with the numbers');
  assert.equal(p.recomputed, 2);
});

test('other stage-2 answers stay when SNS numbers come and go', async () => {
  const p = await setup({ s2: { credit: 742 } });
  await consentOn(p, { kakao: true });
  await p.sealed.set('mind', chatRows(p));
  await p.R.update();
  assert.equal(p.state.s2.credit, 742);
  assert.ok(p.state.s2.sns);
  await consentOn(p, {});
  await p.R.update();
  assert.deepEqual(plain(p.state.s2), { credit: 742 });
});

test('too little record changes nothing in the index', async () => {
  const p = await setup({ s2: { credit: 742 } });
  await consentOn(p, { kakao: true });
  await p.sealed.set('mind', chatRows(p, { days: 20 }));
  await p.R.update();
  assert.deepEqual(plain(p.state.s2), { credit: 742 });
  assert.equal(p.recomputed, 0);
});

/* ---------------------------------------------------------------- fix round 1 */
test('with no vault, agreeing stores nothing and opens the vault setup first', async () => {
  const p = await setup({ noVault: true });
  p.R.consent();
  boxes(p.last()).find((x) => x.getAttribute('data-src') === 'kakao').checked = true;
  await press(p.last(), 'mind-agree');
  assert.equal(p.setups, 1, 'vault setup opened');
  assert.equal(p.ls('ror-mind-consent'), null);
  assert.equal(p.ls('ror-mind-salt'), null);
  const out = await p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  assert.deepEqual(plain(out), []);
  assert.ok(!Object.keys(p.stored).some((k) => /^ror-(sealed-)?mind($|-me|-friends)/.test(k)), 'no mind list written: ' + Object.keys(p.stored));
});

test('once the vault is made, agreeing goes on and the lists are sealed', async () => {
  const p = await setup({ noVault: true, setupMakesVault: true });
  p.R.consent();
  boxes(p.last()).find((x) => x.getAttribute('data-src') === 'kakao').checked = true;
  await press(p.last(), 'mind-agree');
  await tick(); await tick();
  assert.equal(p.ls('ror-mind-consent').sources.kakao, true);
  const d = p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  await tick(); await pickMe(p.last(), '김하늘'); await d;
  assert.ok(p.stored['ror-sealed-mind'], 'sealed');
  assert.ok(!('ror-mind' in p.stored) && !('ror-mind-me' in p.stored), 'never in clear');
});

test('a locked vault asks to unlock before reading', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  p.state.key = null; p.state.locked = true;
  const out = await p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  assert.deepEqual(plain(out), []);
  assert.equal(p.unlocks, 1);
});

test('turning one source off moves the index at once', async () => {
  const p = await setup({ s2: null });
  await consentOn(p, { kakao: true, whatsapp: true });
  await p.sealed.set('mind', chatRows(p));
  await p.R.update();
  assert.ok(p.state.s2 && p.state.s2.sns);
  const n = p.recomputed;
  p.R.consent();
  boxes(p.last()).find((x) => x.getAttribute('data-src') === 'kakao').checked = false;
  await press(p.last(), 'mind-agree');
  await tick();
  assert.equal(p.state.s2, null, 'kakao numbers left the index without a separate update');
  assert.equal(p.recomputed, n + 1);
});

test('days past 186 are pruned before measuring', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  const rows = chatRows(p);
  const old = Object.assign({}, rows[0], { day: '2020-01-01' });
  await p.sealed.set('mind', rows.concat([old]));
  await p.R.update();
  assert.ok(!p.sealed.get('mind').some((r) => r.day === '2020-01-01'));
});

test('the pick-me window lets me mark each other person as a close friend, kept as a hash', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  const d = p.R.importFiles([fileOf('a.txt', FIX)], { ask: true });
  await tick();
  press(p.last(), 'me:김하늘');
  const friendBoxes = all(p.last()).filter((x) => x.getAttribute('data-friend'));
  assert.deepEqual(friendBoxes.map((x) => x.getAttribute('data-friend')), ['이바다'], 'only the others, one box each');
  assert.ok(text(p.last()).includes('친한 사이'));
  friendBoxes[0].checked = true;
  await press(p.last(), 'me-done'); await d;
  const f = p.sealed.get('mind-friends');
  assert.deepEqual(plain(f), [M.nameHash(p.ls('ror-mind-salt'), '이바다')]);
  assert.ok(p.sealed.get('mind').every((r) => r.me.harsh === null), 'a chat with close friends only counts no harsh words');
  assert.ok(!JSON.stringify(p.stored).includes('이바다'));
});

test('turning everything off also clears the friends and the salt', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  await p.sealed.set('mind-friends', ['abc']);
  await consentOn(p, {});
  assert.deepEqual(plain(p.sealed.get('mind-friends')), []);
  assert.equal(p.ls('ror-mind-salt'), null);
});

test('the SNS numbers go into state.s2 without resetting an open stage-2 form', async () => {
  const p = await setup({ s2: { credit: 742 } });
  await consentOn(p, { kakao: true });
  await p.sealed.set('mind', chatRows(p));
  await p.R.update();
  assert.ok(p.state.s2.sns);
  assert.equal(p.setS2, 0, 'setS2 resets the form draft');
});

/* ---------------------------------------------------------------- the card */
const MEAS = (o) => Object.assign({
  use: { now: 40, base: 30, change: 1 / 3, enough: true, why: '', from: 'messages' },
  night: { now: 0.2, base: 0.1, change: 1, enough: true, why: '', from: 'messages' },
  harsh: { now: 0.01, base: 0.01, change: 0, enough: true, why: '' },
  burden: { now: 0.12, base: 0.08, change: 0.5, enough: true, why: '' },
  care: { now: {}, base: {}, change: -0.1, enough: true, why: '' },
  width: { now: 3, base: 4, change: -0.25, enough: true, why: '' }
}, o);

test('the card has a row for each of the six measures', async () => {
  const p = await setup();
  const box = node('div');
  p.U.draw(box, MEAS({}), 0);
  const rows = all(box).filter((x) => /\bmc-row\b/.test(x.className));
  assert.equal(rows.length, 6);
  const t = text(box);
  assert.ok(t.includes('평소보다') && t.includes('늘었어요'));
  assert.ok(t.includes(OWN));
});

test('a big rise in burden signals offers the 109 line', async () => {
  const p = await setup();
  const box = node('div');
  p.U.draw(box, MEAS({}), 0);
  assert.ok(byAct(box, 'chk:lifeline109'), 'the 109 action');
  press(box, 'chk:lifeline109');
  assert.equal(p.added[0].id, 'lifeline109');
  const low = node('div');
  p.U.draw(low, MEAS({ burden: { now: 0.1, base: 0.08, change: 0.49, enough: true, why: '' } }), 0);
  assert.ok(!byAct(low, 'chk:lifeline109'));
  const thin = node('div');
  p.U.draw(thin, MEAS({ burden: { now: 0.2, base: 0.08, change: 1.5, enough: false, why: '기록이 60일보다 짧아요' } }), 0);
  assert.ok(!byAct(thin, 'chk:lifeline109'), 'not from a thin record');
  assert.ok(text(thin).includes('기록이 60일보다 짧아요'));
});

test('with no consent the card offers the consent screen', async () => {
  const p = await setup();
  const box = node('div');
  p.R.card(box);
  assert.ok(text(box).includes('내 SNS 기록으로 더 정확하게'));
  press(box, 'mind-consent');
  assert.ok(boxes(p.last()).length >= 8);
});

/* ---------------------------------------------------------------- the folder */
test('the web folder makes rorlabs/sns/<source> and leaves RORLabs records alone', async () => {
  const parent = dirFake('문서', []);
  const p = await setup({ picker: () => Promise.resolve(parent) });
  await p.R.folder.link();
  assert.deepEqual(parent.made, ['rorlabs']);
  const sns = parent.dirs.rorlabs.dirs.sns;
  assert.deepEqual(sns.made.slice().sort(), ['blog', 'facebook', 'instagram', 'kakao', 'screentime', 'tiktok', 'whatsapp', 'youtube']);
  assert.ok(!parent.dirs['RORLabs records']);
  assert.equal(p.R.folder.status(), 'granted');
});

test('a folder scan reads new files of sources that are on, once', async () => {
  const log = [], parent = dirFake('문서', log);
  const p = await setup({ picker: () => Promise.resolve(parent) });
  await consentOn(p, { kakao: true });
  await p.R.folder.link();
  await p.R.folder.write('kakao', 'chat.txt', fileOf('chat.txt', FIX));
  assert.deepEqual(log, ['kakao/chat.txt']);
  const found = await p.R.folder.scan();
  assert.equal(found.length, 1);
  assert.equal(found[0].src, 'kakao');
  const d = p.R.refresh({ ask: true });
  await tick(); await pickMe(p.last(), '김하늘'); await d;
  assert.ok(p.sealed.get('mind').length > 0);
  assert.equal((await p.R.folder.scan()).length, 0, 'read files are not offered again');
});

test('a background scan never asks: the conversation waits for a chosen me', async () => {
  const parent = dirFake('문서', []);
  const p = await setup({ picker: () => Promise.resolve(parent) });
  await consentOn(p, { kakao: true });
  await p.R.folder.link();
  await p.R.folder.write('kakao', 'chat.txt', fileOf('chat.txt', FIX));
  const n = p.opened.length;
  await p.R.refresh();
  assert.equal(p.opened.length, n, 'no window opened');
  assert.deepEqual(p.sealed.get('mind'), []);
  assert.equal(p.R.pending(), 1);
});

test('the app bridge is used for the folder when it is there', async () => {
  const calls = [];
  const b64 = Buffer.from(FIX).toString('base64');
  const native = {
    status: () => { calls.push(['status']); return Promise.resolve({ ok: true }); },
    request: () => { calls.push(['request']); return Promise.resolve({ ok: true }); },
    list: (sub) => { calls.push(['list', sub]); return Promise.resolve({ ok: true, files: sub === 'kakao' ? [{ name: 'big.txt', path: 'sns/kakao/big.txt', size: 70e6, mtime: 4 }, { name: 'chat.txt', path: 'sns/kakao/chat.txt', size: FIX.length, mtime: 5 }] : [] }); },
    read: (pth) => { calls.push(['read', pth]); return Promise.resolve(/big/.test(pth) ? { ok: false, error: 'big' } : { ok: true, base64: b64, size: FIX.length, eof: true }); },
    write: (pth, data) => { calls.push(['write', pth, data]); return Promise.resolve({ ok: true }); }
  };
  const p = await setup({ native, picker: () => Promise.reject(new Error('the web picker is not used')) });
  await tick();
  assert.equal(p.R.folder.status(), 'granted', 'a folder the app already holds counts as chosen, with no picker');
  await consentOn(p, { kakao: true });
  await p.R.folder.link();
  assert.ok(calls.some((c) => c[0] === 'request'));
  await p.R.folder.write('kakao', 'x.txt', fileOf('x.txt', 'hi'));
  assert.deepEqual(calls.find((c) => c[0] === 'write'), ['write', 'sns/kakao/x.txt', Buffer.from('hi').toString('base64')]);
  const d = p.R.refresh({ ask: true });
  await tick(); await pickMe(p.last(), '김하늘'); await d;
  assert.ok(calls.some((c) => c[0] === 'list' && c[1] === 'kakao'));
  assert.ok(!calls.some((c) => c[0] === 'list' && c[1] === 'whatsapp'), 'sources that are off are not listed');
  assert.ok(calls.some((c) => c[0] === 'read' && c[1] === 'sns/kakao/chat.txt'));
  assert.ok(calls.some((c) => c[0] === 'read' && c[1] === 'sns/kakao/big.txt'), 'a file the app will not read ({ok:false}) is skipped, not thrown');
  assert.ok(p.sealed.get('mind').length > 0);
  assert.ok(!p.ls('ror-mind-seen').some((k) => k.indexOf('|70000000|') > 0), 'a file not read is offered again later');
});

/* app/native/native.js: RORNative.folder is the RorFolder plugin (Android), with every failure as {ok:false} */
const NATIVE = path.join(__dirname, '../../../app/native/native.js');
function nativeWin(platform, plugin, available) {
  const calls = [];
  const cls = { add() {} };
  const win = { console: { log() {} }, Promise, JSON, Object, Array, String, RegExp, Error, setTimeout,
    document: { documentElement: { classList: cls, getAttribute: () => null }, readyState: 'loading', addEventListener() {} },
    location: { pathname: '/ko/index.html' }, navigator: {}, addEventListener() {},
    fetch: () => Promise.reject(new Error('offline')), MutationObserver: class { observe() {} } };
  win.Storage = class {}; win.window = win;
  const P = {};
  if (plugin) P.RorFolder = plugin(calls);
  win.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform, Plugins: P, isPluginAvailable: (n) => n === 'RorFolder' ? available !== false && !!plugin : false, registerPlugin: (n) => (n === 'RorFolder' && plugin ? P.RorFolder : {}) };
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(NATIVE, 'utf8'), win, { filename: 'native.js' });
  return { win, calls };
}
test('the app bridge gives RORNative.folder from the RorFolder plugin, never throwing into the page', { skip: !fs.existsSync(NATIVE) && 'no app folder' }, async () => {
  const { win, calls } = nativeWin('android', (calls) => ({
    status: () => { calls.push(['status']); return Promise.resolve({ ok: true, uri: 'content://t' }); },
    request: () => { calls.push(['request']); return Promise.reject(new Error('activity gone')); },
    list: (o) => { calls.push(['list', o]); return Promise.resolve({ ok: true, files: [] }); },
    read: (o) => { calls.push(['read', o]); return Promise.resolve({ ok: false, error: 'big' }); },
    write: (o) => { calls.push(['write', o]); return Promise.resolve({ ok: true }); }
  }));
  const F = win.RORNative.folder;
  assert.ok(F, 'there is a folder bridge on Android');
  assert.deepEqual(plain(await F.status()), { ok: true, uri: 'content://t' });
  assert.deepEqual(plain(await F.request()), { ok: false, error: 'bridge' }, 'a rejected call comes back as {ok:false}');
  assert.deepEqual(plain(await F.list('kakao')), { ok: true, files: [] });
  assert.deepEqual(plain(await F.read('sns/kakao/x.txt')), { ok: false, error: 'big' });
  assert.deepEqual(plain(await F.write('sns/screentime/2026-12.json', 'e30=')), { ok: true });
  assert.deepEqual(plain(await F.read('sns/kakao/x.txt', 8, 16)), { ok: false, error: 'big' });
  assert.deepEqual(plain(calls), [['status'], ['request'], ['list', { source: 'kakao' }], ['read', { path: 'sns/kakao/x.txt', offset: 0, len: 8 << 20 }],
    ['write', { path: 'sns/screentime/2026-12.json', base64: 'e30=' }], ['read', { path: 'sns/kakao/x.txt', offset: 8, len: 16 }]]);
  assert.equal(nativeWin('ios', (c) => ({})).win.RORNative.folder, null, 'no folder bridge on iOS (the page falls back to a file upload)');
  assert.equal(nativeWin('android', (c) => ({}), false).win.RORNative.folder, null, 'an older APK without the plugin gives no folder bridge');
});

/* the app reads a folder file in pieces of at most 8 MB and the page puts them back together as one file */
test('a file from the app folder is read in chunks and joined into one blob of the same bytes', async () => {
  const bytes = Buffer.from(FIX), cut = [0, Math.floor(bytes.length / 3), Math.floor(bytes.length * 2 / 3), bytes.length];
  for (const realBlob of [false, true]) {
    const reads = [];
    const native = {
      status: () => Promise.resolve({ ok: true }),
      request: () => Promise.resolve({ ok: true }),
      list: (sub) => Promise.resolve({ ok: true, files: sub === 'kakao' ? [{ name: 'chat.txt', path: 'sns/kakao/chat.txt', size: bytes.length, mtime: 5 }] : [] }),
      read: (pth, offset, len) => {
        reads.push([offset, len]);
        const i = cut.indexOf(offset);
        if (i < 0 || i > 2) return Promise.resolve({ ok: false, error: 'range' });
        return Promise.resolve({ ok: true, base64: bytes.subarray(cut[i], cut[i + 1]).toString('base64'), size: bytes.length, eof: i === 2 });
      },
      write: () => Promise.resolve({ ok: true })
    };
    const p = await setup({ native });
    if (realBlob) p.win.Blob = require('node:buffer').Blob;
    await tick();
    await consentOn(p, { kakao: true });
    const found = await p.R.folder.scan();
    assert.equal(found.length, 1);
    const b = await found[0].get();
    assert.deepEqual(reads, [[0, 8 << 20], [cut[1], 8 << 20], [cut[2], 8 << 20]], 'three reads, each asking for one 8 MB piece');
    assert.equal(b.size, bytes.length);
    assert.equal(Buffer.from(await b.arrayBuffer()).toString('utf8'), FIX, (realBlob ? 'a real Blob' : 'the in-page blob') + ' holds the same bytes');
    assert.equal(Buffer.from(await b.slice(cut[1] - 3, cut[1] + 3).arrayBuffer()).toString('hex'), bytes.subarray(cut[1] - 3, cut[1] + 3).toString('hex'), 'a slice across two pieces is right');
  }
});

/* a file shared to the app (Task C2): the app saved it into rorlabs/sns/<source>/ and native.js fires 'ror-shared' */
const shared = (p, detail) => (p.win.listeners['ror-shared'] || []).forEach((f) => f({ detail }));
test('a file shared to the app is read from the folder and the 마음·관계 card opens', async () => {
  const b64 = Buffer.from(FIX).toString('base64'), calls = [];
  let files = [];
  const native = {
    status: () => Promise.resolve({ ok: true }), request: () => Promise.resolve({ ok: true }),
    list: (sub) => { calls.push(['list', sub]); return Promise.resolve({ ok: true, files: sub === 'kakao' ? files : [] }); },
    read: (pth) => { calls.push(['read', pth]); return Promise.resolve({ ok: true, base64: b64, size: FIX.length, eof: true }); },
    write: () => Promise.resolve({ ok: true }),
    ready: () => { calls.push(['ready']); return Promise.resolve(); }
  };
  const p = await setup({ native, openRisk: true });
  await tick();
  assert.ok(calls.some((c) => c[0] === 'ready'), 'the page tells the bridge it listens, so shares that waited come now');
  assert.equal((p.win.listeners['ror-shared'] || []).length, 1, 'one listener on window');
  await consentOn(p, { kakao: true });
  files = [{ name: 'KakaoTalkChats.txt', path: 'sns/kakao/KakaoTalkChats.txt', size: FIX.length, mtime: 9 }];
  calls.length = 0;
  shared(p, { source: 'kakao', path: 'sns/kakao/KakaoTalkChats.txt' });
  shared(p, { source: 'kakao', path: 'sns/kakao/KakaoTalkChats (2).txt' });
  for (let i = 0; i < 200 && !(p.risks || []).length; i++) await tick();
  await tick();
  assert.ok(calls.some((c) => c[0] === 'read' && c[1] === 'sns/kakao/KakaoTalkChats.txt'), 'the new file is read');
  assert.ok(calls.filter((c) => c[0] === 'list').length <= 2, 'two events close together make at most one more scan (a file saved after the first scan is not missed)');
  assert.deepEqual(p.risks, ['M8'], 'the 마음·관계 window (with the card) opens once');
  assert.equal(p.R.pending(), 1, 'no question pops up: the card asks who I am');
  assert.ok(p.toasts.some((t) => /저장했어요/.test(t)), 'says it was saved: ' + p.toasts.join(' | '));
});

test('a share with no folder linked yet opens the folder screen and asks to share again', async () => {
  const native = { status: () => Promise.resolve({ ok: false, error: 'none' }), request: () => Promise.resolve({ ok: true }),
    list: () => Promise.resolve({ ok: true, files: [] }), read: () => Promise.resolve({ ok: false }), write: () => Promise.resolve({ ok: true }) };
  const p = await setup({ native, openRisk: true });
  await tick();
  await consentOn(p, { kakao: true });
  const before = p.opened.length;
  shared(p, { error: 'none' });
  await tick();
  assert.ok(p.opened.length > before, 'a screen opened');
  assert.ok(text(p.last()).includes('rorlabs/sns 폴더'), 'the folder screen: ' + text(p.last()).slice(0, 200));
  assert.ok(byAct(p.last(), 'mind-link'), 'with the link button');
  const said = p.toasts[p.toasts.length - 1] || '';
  assert.match(said, /폴더를 연결/); assert.match(said, /다시 공유/); assert.match(said, /요$/);
  assert.ok(!(p.risks || []).length, 'no card: nothing was saved');
  shared(p, { source: 'nope', path: '../x' }); shared(p, null); shared(p, { source: 'kakao' });
  await tick();
  assert.ok(!(p.risks || []).length, 'a malformed note does nothing');
});

test('a share with no folder and no service turned on opens the consent screen first', async () => {
  const native = { status: () => Promise.resolve({ ok: false, error: 'none' }), request: () => Promise.resolve({ ok: true }),
    list: () => Promise.resolve({ ok: true, files: [] }), read: () => Promise.resolve({ ok: false }), write: () => Promise.resolve({ ok: true }) };
  const p = await setup({ native, openRisk: true });
  await tick();
  shared(p, { error: 'none' });
  await tick();
  assert.ok(byAct(p.last(), 'mind-agree'), 'the consent screen: ' + text(p.last()).slice(0, 120));
  assert.match(p.toasts[p.toasts.length - 1] || '', /폴더를 연결/);
});

/* the same case list the app's ShareSniffTest runs: a ZIP is filed by the page's own routing */
test('a ZIP is filed by its entry names through the page routing, as the case list says', async () => {
  const p = await setup();
  const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'mind', 'detect-cases.json'), 'utf8')).filter((c) => c.entries);
  assert.ok(cases.length >= 12);
  for (const c of cases) assert.equal(p.U.zipSource(c.name, c.entries, null), c.expected, c.name + ' ' + c.entries.map((e) => e.name).join(','));
});

/* native.js keeps the app's share notes until the page says it listens, then fires one 'ror-shared' per note */
test('native.js hands shares over as ror-shared events only once the page listens', { skip: !fs.existsSync(NATIVE) && 'no app folder' }, async () => {
  let queue = [{ source: 'kakao', path: 'sns/kakao/a.txt' }];
  let ping = null;
  const { win, calls } = nativeWin('android', (calls) => ({
    status: () => Promise.resolve({ ok: true }),
    takeShared: () => { calls.push(['take']); const items = queue; queue = []; return Promise.resolve({ ok: true, items }); },
    addListener: (name, f) => { calls.push(['listen', name]); if (name === 'shared') ping = f; return Promise.resolve({ remove() {} }); }
  }));
  const fired = [];
  win.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
  win.dispatchEvent = (e) => { fired.push([e.type, plain(e.detail)]); return true; };
  assert.ok(calls.some((c) => c[0] === 'listen' && c[1] === 'shared'), 'listens to the plugin');
  assert.equal(typeof ping, 'function');
  ping({}); await tick();
  assert.deepEqual(fired, [], 'nothing fires before the page is ready');
  assert.ok(!calls.some((c) => c[0] === 'take'), 'and nothing is taken from the app');
  await win.RORNative.folder.ready();
  assert.deepEqual(fired, [['ror-shared', { source: 'kakao', path: 'sns/kakao/a.txt' }]], 'what waited (cold start) comes once ready');
  queue = [{ source: 'whatsapp', path: 'sns/whatsapp/b.txt' }, { source: 'whatsapp', path: 'sns/whatsapp/c.txt' }];
  ping({}); await tick();
  assert.deepEqual(fired.slice(1), [['ror-shared', { source: 'whatsapp', path: 'sns/whatsapp/b.txt' }], ['ror-shared', { source: 'whatsapp', path: 'sns/whatsapp/c.txt' }]], 'one event per file while running');
  const old = nativeWin('android', () => ({ status: () => Promise.resolve({ ok: true }) })).win;
  old.dispatchEvent = () => { throw new Error('no event from an older APK'); };
  await old.RORNative.folder.ready();
});

test('without a folder the screen offers a plain file upload', async () => {
  const p = await setup();
  assert.equal(p.R.folder.status(), 'none');
  await consentOn(p, { kakao: true });
  p.R.consent();
  await press(p.last(), 'mind-agree');
  await tick();
  assert.ok(byAct(p.last(), 'mind-upload'), 'upload');
  assert.ok(!byAct(p.last(), 'mind-link'), 'no folder button');
});

/* ---------------------------------------------------------------- the other services and export ZIPs */
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
/* entries: {name, data, deflate, declared}; returns the bytes and where each entry lies */
function makeZip(entries) {
  const locals = [], central = [], at = [];
  let offset = 0;
  entries.forEach((e) => {
    const data = Buffer.from(e.data), body = e.deflate ? zlib.deflateRawSync(data) : data, name = Buffer.from(e.name), method = e.deflate ? 8 : 0;
    const local = Buffer.concat([u32(0x04034b50), u16(20), u16(0x800), u16(method), u16(0), u16(0), u32(0), u32(body.length), u32(data.length), u16(name.length), u16(0), name, body]);
    central.push(Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0x800), u16(method), u16(0), u16(0), u32(0), u32(body.length),
      u32(e.declared || data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]));
    at.push([offset, offset + local.length]);
    locals.push(local);
    offset += local.length;
  });
  const cd = Buffer.concat(central);
  return { bytes: Buffer.concat([...locals, cd, u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cd.length), u32(offset), u16(0)]), at };
}
function spyFile(name, buf, log) {
  const make = (a, z) => ({ name, size: z - a, lastModified: 1, type: '',
    slice(s, e) { const from = a + (s || 0), to = a + (e === undefined ? z - a : Math.min(e, z - a)); log.push([from, to]); return make(from, to); },
    arrayBuffer() { return Promise.resolve(buf.buffer.slice(buf.byteOffset + a, buf.byteOffset + z)); } });
  return make(0, buf.length);
}
const moji = (s) => Buffer.from(s, 'utf8').toString('latin1');
/* an Instagram thread with `other`, 70 days of messages ending today, newest first like the export */
function thread(other, me) {
  me = me || '김하늘';
  const now = new Date(), messages = [];
  for (let d = 0; d < 70; d++) {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 10, 0).getTime();
    messages.push({ sender_name: moji(me), timestamp_ms: t + 60000, content: moji('오늘 날씨 좋네요') }, { sender_name: moji(other), timestamp_ms: t, content: moji('점심 먹었어요?') });
  }
  return JSON.stringify({ participants: [{ name: moji(other) }, { name: moji(me) }], messages, title: moji(other) });
}
const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await tick(); };
const kept = (p) => JSON.stringify(p.stored);

test('every service can be turned on now', async () => {
  const p = await setup();
  p.R.consent();
  const b = boxes(p.last());
  ['kakao', 'whatsapp', 'instagram', 'facebook', 'youtube', 'tiktok', 'blog', 'screentime'].forEach((s) =>
    assert.ok(b.some((x) => x.getAttribute('data-src') === s && !x.disabled), s));
  assert.ok(text(p.last()).includes('사진·동영상 빼고'), 'says to leave out photos and videos');
});

test('an Instagram ZIP: asked once who I am, each thread its own conversation, the media never read', async () => {
  const p = await setup();
  await consentOn(p, { instagram: true });
  const z = makeZip([{ name: 'your_instagram_activity/messages/inbox/sea_1/message_1.json', data: thread('이바다'), deflate: true },
    { name: 'your_instagram_activity/messages/inbox/sea_1/photos/a.jpg', data: Buffer.alloc(5000, 1) },
    { name: 'your_instagram_activity/messages/inbox/sun_2/message_1.json', data: thread('박해솔'), deflate: true }]);
  const log = [];
  const done = p.R.importFiles([spyFile('instagram-sky-2026.zip', z.bytes, log)], { ask: true });
  await until(() => p.opened.length > 0);
  await pickMe(p.last(), '김하늘');
  const out = await done;
  assert.equal(p.opened.length, 1, 'asked once: the second thread knows me already');
  assert.equal(out[0].ok, true);
  assert.equal(out[0].src, 'instagram');
  const rows = p.sealed.get('mind');
  assert.ok(rows.length >= 140);
  assert.ok(rows.every((r) => r.src === 'instagram' && r.meSet === true));
  assert.equal(new Set(rows.map((r) => r.conv)).size, 2);
  const [a, b] = z.at[1];
  const len = z.bytes.length;   /* the list read takes the last 64 KB, here the whole small file */
  assert.ok(!log.some(([x, y]) => y !== len && x < b && y > a), 'no slice reads the photo');
  ['김하늘', '이바다', '박해솔', '날씨', '점심'].forEach((w) => assert.ok(!kept(p).includes(w), w + ' is not kept'));
});

test('YouTube comments count as mine without asking; watch history alone counts nothing', async () => {
  const p = await setup();
  await consentOn(p, { youtube: true });
  const out = await p.R.importFiles([fileOf('my-comments.html', fixture('youtube-comments.html')), fileOf('watch-history.json', fixture('youtube-watch.json'))], { ask: true });
  assert.equal(p.opened.length, 0, 'nothing asked');
  assert.deepEqual(plain(out.map((r) => [r.src, r.why])), [['youtube', ''], ['youtube', 'unknown']]);
  const rows = p.sealed.get('mind');
  assert.ok(rows.every((r) => r.src === 'youtube' && r.meSet === true && r.them.n === 0));
  assert.equal(rows.reduce((n, r) => n + r.me.n, 0), 3);
  assert.ok(!kept(p).includes('맛있어'));
});

test('a blog feed read again, shorter, lands on the same rows', async () => {
  const p = await setup();
  await consentOn(p, { blog: true });
  const rss = fixture('blog-rss.xml');
  await p.R.importFiles([fileOf('feed.xml', rss)], { ask: true });
  const before = plain(p.sealed.get('mind'));
  const shorter = rss.replace(/<item>[\s\S]*?<\/item>\n/, '');
  await p.R.importFiles([fileOf('feed2.xml', shorter)], { ask: true });
  assert.deepEqual(plain(p.sealed.get('mind')), before);
  assert.ok(before.length > 0 && before.every((r) => r.src === 'blog'));
});

test('TikTok: comments and chats under the account name are mine, nothing asked', async () => {
  const p = await setup();
  await consentOn(p, { tiktok: true });
  const out = await p.R.importFiles([fileOf('user_data.json', fixture('tiktok-user_data.json'))], { ask: true });
  assert.equal(out[0].ok, true);
  assert.equal(p.opened.length, 0);
  const rows = p.sealed.get('mind');
  assert.equal(new Set(rows.map((r) => r.conv)).size, 2, 'the comments and the one chat');
  assert.ok(rows.some((r) => r.solo === true) && rows.some((r) => !r.solo), 'comments are solo, the chat is not');
  assert.equal(rows.reduce((n, r) => n + r.me.n, 0), 3);
  assert.ok(!kept(p).includes('sea_lee') && !kept(p).includes('귀여워요'));
});

test('a WhatsApp ZIP with media reads the chat inside', async () => {
  const p = await setup();
  await consentOn(p, { whatsapp: true });
  const z = makeZip([{ name: '_chat.txt', data: fixture('whatsapp-android.txt'), deflate: true }, { name: '00000012-PHOTO-2026-12-01.jpg', data: Buffer.alloc(3000, 2) }]);
  const done = p.R.importFiles([spyFile('WhatsApp Chat - 스터디방.zip', z.bytes, [])], { ask: true });
  await until(() => p.opened.length > 0);
  await pickMe(p.last(), '김하늘');
  const out = await done;
  assert.equal(out[0].ok, true);
  assert.ok(p.sealed.get('mind').every((r) => r.src === 'whatsapp' && r.meSet));
});

test('a ZIP that cannot be opened, or an entry too big, is said plainly', async () => {
  const p = await setup();
  await consentOn(p, { instagram: true });
  const out = await p.R.importFiles([fileOf('instagram-x.zip', '압축 파일이 아니에요')], { ask: true });
  assert.equal(out[0].why, 'zip');
  assert.equal(p.toasts[p.toasts.length - 1], '이 압축 파일은 열 수 없어요. 미디어 없이 JSON으로 다시 내보내 주세요.');
  const z = makeZip([{ name: 'messages/inbox/a_1/message_1.json', data: '{}', declared: 70 << 20 }]);
  const out2 = await p.R.importFiles([spyFile('instagram-y.zip', z.bytes, [])], { ask: true });
  assert.equal(out2[0].why, 'big');
  assert.ok(p.toasts[p.toasts.length - 1].includes('너무 큰 항목은 건너뛰었어요'));
});

test('a ZIP of a service that is off is not opened', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  const z = makeZip([{ name: 'user_data_tiktok.json', data: fixture('tiktok-user_data.json'), deflate: true }]);
  const log = [];
  const out = await p.R.importFiles([spyFile('TikTok_Data.zip', z.bytes, log)], { ask: true });
  assert.equal(out[0].why, 'off');
  assert.ok(!log.some(([a, b]) => b !== z.bytes.length && a < z.at[0][1] && b > z.at[0][0]), 'the entry is not read');
  assert.deepEqual(p.sealed.get('mind'), []);
});

const metaZip = (a, b) => makeZip([{ name: 'messages/inbox/a_1/message_1.json', data: a, deflate: true }, { name: 'messages/inbox/b_2/message_1.json', data: b, deflate: true }]);

test('"later" on a ZIP of many threads asks once; the rest wait too', async () => {
  const p = await setup();
  await consentOn(p, { instagram: true });
  const z = metaZip(thread('이바다'), thread('박해솔'));
  const done = p.R.importFiles([spyFile('instagram-a.zip', z.bytes, [])], { ask: true });
  await until(() => p.opened.length > 0);
  await press(p.last(), 'me-later');
  const out = await done;
  assert.equal(p.opened.length, 1, 'no second window');
  assert.equal(out[0].why, 'noMe');
  assert.equal(p.R.pending(), 1);
  assert.deepEqual(p.sealed.get('mind'), []);
});

test('some threads read and one waiting is said so', async () => {
  const p = await setup();
  await consentOn(p, { instagram: true });
  const z = metaZip(thread('이바다'), thread('최가람', '윤슬기'));
  const done = p.R.importFiles([spyFile('instagram-b.zip', z.bytes, [])], { ask: true });
  await until(() => p.opened.length > 0);
  await pickMe(p.last(), '김하늘');
  await until(() => p.opened.length > 1);
  await press(p.last(), 'me-later');
  const out = await done;
  assert.equal(out[0].why, 'noMe');
  assert.ok(p.sealed.get('mind').length > 0, 'the first thread is kept');
  assert.equal(p.toasts[p.toasts.length - 1], '일부 대화를 읽었어요. 나를 고를 대화가 남았어요');
});

test('a file read from a folder is not read again even when it turns out to be another service', async () => {
  const log = [], parent = dirFake('문서', log);
  const p = await setup({ picker: () => Promise.resolve(parent) });
  await consentOn(p, { facebook: true, instagram: true });
  await p.R.folder.link();
  await p.R.folder.write('facebook', 'threads_and_replies.json', fileOf('threads_and_replies.json', fixture('threads.json')));
  await p.R.refresh({ ask: true });
  assert.ok(p.sealed.get('mind').length > 0);
  assert.ok(p.sealed.get('mind').every((r) => r.src === 'instagram' && r.solo === true), 'Threads posts are solo rows');
  assert.ok(p.ls('ror-mind-seen').every((k) => k.indexOf('facebook|') === 0), 'kept under the folder it came from');
  assert.equal((await p.R.folder.scan()).length, 0, 'not offered again');
});

/* a KakaoTalk PC export of a group room: each day 이바다 asks, I answer; from day `joinFrom` on 최새별 speaks too */
function kakaoGroup(days, joinFrom) {
  const lines = ['스터디방 카카오톡 대화', '저장한 날짜 : 2026-12-20 21:03:11', ''];
  for (let d = 1; d <= days; d++) {
    lines.push('--------------- 2026년 11월 ' + d + '일 ---------------');
    lines.push('[이바다] [오후 3:0' + (d % 10) + '] 오늘 뭐 해요?');
    lines.push('[김하늘] [오후 3:1' + (d % 10) + '] 공부해요');
    if (joinFrom && d >= joinFrom) lines.push('[최새별] [오후 4:00] 저도 왔어요');
  }
  return lines.join('\n') + '\n';
}
test('a group room exported again after a new member spoke is kept under the same conversation', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true });
  const done = p.R.importFiles([fileOf('KakaoTalk_a.txt', kakaoGroup(10))], { ask: true });
  await tick(); await pickMe(p.last(), '김하늘'); await done;
  const before = p.sealed.get('mind');
  assert.equal(before.length, 10);
  await p.R.importFiles([fileOf('KakaoTalk_b.txt', kakaoGroup(14, 12))], { ask: true });
  const rows = p.sealed.get('mind');
  assert.equal(rows.length, 14, 'no day twice');
  assert.deepEqual(Array.from(new Set(rows.map((r) => r.conv))), [before[0].conv]);
  assert.equal(rows.reduce((s, r) => s + r.me.n, 0), 14);
});

/* ---------------------------------------------------------------- words and wiring */
const mindFiles = () => fs.readdirSync(path.join(SITE, 'assets')).filter((f) => /^ror-mind.*\.js$/.test(f));
const privacySns = () => (read('privacy.html').match(/<(?:li|p)[^>]*>[^<]*SNS[\s\S]*?<\/(?:li|p)>/g) || []).join('\n');

const riskSns = () => read('assets/ror-risk.js').split('\n').filter((l) => /sns[A-Z]|snsChg|snsOwn/.test(l)).join('\n');
const readSns = () => read('assets/ror-read.js').split('\n').filter((l) => /id: 'sns'/.test(l)).join('\n');
test('no banned words in the mind files and the new privacy text', () => {
  assert.ok(mindFiles().includes('ror-mind-ui.js') && mindFiles().includes('ror-mind-parse2.js'));
  const p = privacySns();
  assert.ok(p.length > 0, 'privacy text about SNS');
  mindFiles().map((f) => [f, read('assets/' + f)]).concat([['privacy.html (SNS)', p], ['ror-risk.js (SNS)', riskSns()], ['ror-read.js (sns)', readSns()]]).forEach(([f, s]) => {
    BANNED.forEach((w) => assert.ok(!s.includes(w), f + ' has ' + w));
  });
});

test('the mind files put no markup on the page and fetch nothing', () => {
  mindFiles().forEach((f) => {
    const s = read('assets/' + f);
    ['innerHTML', 'insertAdjacentHTML', 'outerHTML', 'fetch(', 'eval(', 'XMLHttpRequest'].forEach((w) => assert.ok(!s.includes(w), f + ' has ' + w));
  });
});

test('both pages load the mind scripts and the ZIP reader in order, right after ror-files.js', () => {
  ['ko/index.html', 'index.html'].forEach((pg) => {
    const load = (read(pg).match(/data-load="([^"]*)"/) || [])[1].split('|').map((s) => s.replace(/\?.*$/, '').replace('/assets/', ''));
    const at = load.indexOf('ror-files.js');
    assert.deepEqual(load.slice(at, at + 10), ['ror-files.js', 'ror-mind-words.js', 'ror-mind-parse.js', 'ror-mind-parse2.js', 'ror-mind.js', 'ror-zip.js', 'ror-mind-remind.js', 'ror-mind-week.js', 'ror-mind-cap.js', 'ror-mind-ui.js'], pg);
  });
});

test('the area window names the six SNS steps and says they come from my own record', () => {
  const risk = read('assets/ror-risk.js');
  [['snsUse', '하루 SNS 이용'], ['snsNight', '밤 사용'], ['snsHarsh', '거친 말'], ['snsBurden', '마음 부담 신호'], ['snsCare', '상대에게 관심'], ['snsWidth', '관계 폭']]
    .forEach(([k, w]) => assert.match(risk, new RegExp(k + ":function\\(x\\)\\{return '" + w)));
  assert.ok(risk.includes(OWN));
  assert.match(risk, /k==='M8'[^;]*RORMind\.card\(body\)/);
});

test('the vault page no longer calls SNS "준비 중", and the page can recompute', () => {
  assert.ok(!/id: 'sns'[^\n]*준비 중/.test(read('assets/ror-read.js')));
  const onboard = read('assets/ror-onboard.js');
  assert.match(onboard, /recompute:recompute/);
  assert.match(onboard, /'ror-mind-consent','ror-mind-salt','ror-mind-seen'/, 'delete-all removes the mind keys');
});

test('the privacy policy names the SNS files, keeps them on the device and dates the change', () => {
  const pv = read('privacy.html');
  assert.match(pv, /SNS 내보낸 파일과 휴대폰 이용시간/);
  assert.match(pv, /여섯 측정값의 변화 비율은 2단계 답과 함께/, 'the change ratios kept with the stage-2 answers');
  assert.match(pv, /주간 리포트 캡처를 넣으면 그림은 이 기기 안에서만 읽고 보내거나 따로 저장하지 않아요/);
  assert.match(pv, /하루 3시간 기준/);
  assert.match(pv, /<p class="eff">[^<]*SNS[^<]*<\/p>/);
  const sec2 = pv.slice(pv.indexOf('<h2>2. 내 기기에만 있는 것</h2>'), pv.indexOf('<h2>3. 서버로 오는 것</h2>'));
  assert.match(sec2, /<li>마음·관계 SNS 기록[^<]*날짜별 숫자만[^<]*<\/li>/, 'listed among what stays on the device');
});

const snsLi = () => {
  const pv = read('privacy.html');
  const sec2 = pv.slice(pv.indexOf('<h2>2. 내 기기에만 있는 것</h2>'), pv.indexOf('<h2>3. 서버로 오는 것</h2>'));
  return (sec2.match(/<li>마음·관계 SNS 기록[^<]*<\/li>/) || [''])[0];
};
test('the privacy policy says plainly that the overall index sent to the server includes the SNS share, and offers use the value without it', () => {
  const li = snsLi();
  assert.match(li, /서버로 보내는 종합 지수[^.]*SNS 몫이 들어 있어요/);
  assert.match(li, /얼마나 바뀌었는지는 서버에서도 보일 수 있어요/);
  assert.match(li, /기업 제안 조건에는 SNS 기록을 뺀 종합 지수와 마음·관계 값을 써요/);
});

const SOURCES_KO = ['카카오톡', '왓츠앱', '인스타그램·스레드', '페이스북', '틱톡', '유튜브 기록', '블로그', '휴대폰 이용시간'];
test('the privacy policy and the vault list name every source the page reads, and that my own posts and comments are read too', () => {
  const li = snsLi();
  SOURCES_KO.forEach((w) => assert.ok(li.includes(w), 'privacy names ' + w));
  assert.match(li, /내가 쓴 글과 댓글/);
  assert.match(li, /그 단어는 이 기기에서 세기만 해요/);
  const how = (read('assets/ror-read.js').match(/id: 'sns'[^\n]*how: '([^']*)'/) || [])[1] || '';
  SOURCES_KO.forEach((w) => assert.ok(how.includes(w), 'vault list names ' + w));
  assert.match(how, /내가 쓴 글과 댓글/);
});

/* ---------------------------------------------------------------- reminders (Task A7) */
const DAY_MS = 86400000;
const band = (p) => all(p.doc.body).find((x) => x.className === 'mc-band');
const startup = async (o) => { const p = await setup(o); p.score(); await tick(); return p; };

test('a source never read shows the banner on a visit, 다음에 hides it for the rest of the day', async () => {
  const p = await setup({ ls: { 'ror-mind-consent': { sources: { kakao: true, youtube: true }, at: 1 } } });
  p.score(); await tick();
  const b = band(p);
  assert.ok(b, 'banner');
  assert.ok(text(b).includes('카카오톡') && text(b).includes('유튜브'));
  assert.ok(byAct(b, 'band-now') && byAct(b, 'band-later'));
  byAct(b, 'band-later').onclick();
  assert.equal(band(p), undefined);
  p.score(); await tick();
  assert.equal(band(p), undefined, 'not again today');
  p.ls('ror-mind-band', '2000-01-01'); p.score(); await tick();
  assert.ok(band(p), 'a later day shows it again');
});

test('no banner while the source was read within its cadence, without consent, or with the vault locked', async () => {
  const fresh = { 'ror-mind-consent': { sources: { kakao: true }, at: 1 }, 'ror-mind-last': { kakao: Date.now() - 29 * DAY_MS } };
  assert.equal(band(await startup({ ls: fresh })), undefined);
  assert.equal(band(await startup({})), undefined);
  const stale = { 'ror-mind-consent': { sources: { kakao: true }, at: 1 }, 'ror-mind-last': { kakao: Date.now() - 31 * DAY_MS } };
  assert.ok(band(await startup({ ls: stale })));
  assert.equal(band(await startup({ ls: stale, noVault: true })), undefined, 'no banner when the vault is not open');
});

test('지금 넣기 opens the folder screen', async () => {
  const p = await startup({ ls: { 'ror-mind-consent': { sources: { kakao: true }, at: 1 } } });
  const n = p.opened.length;
  byAct(band(p), 'band-now').onclick(); await tick(); await tick();
  assert.equal(p.opened.length, n + 1);
  assert.ok(text(p.last()).includes('rorlabs/sns'));
});

test('reading a file records the time for its source, and turning the source off forgets it', async () => {
  const p = await setup();
  await consentOn(p, { kakao: true, whatsapp: true });
  const done = p.R.importFiles([fileOf('KakaoTalk_a.txt', FIX)], { ask: true });
  await tick(); await pickMe(p.last(), '김하늘'); await done;
  const last = p.ls('ror-mind-last');
  assert.ok(Math.abs(last.kakao - Date.now()) < 60000);
  assert.equal(last.whatsapp, undefined);
  await consentOn(p, { whatsapp: true });
  assert.equal(p.ls('ror-mind-last').kakao, undefined);
  await consentOn(p, {});
  assert.equal(p.ls('ror-mind-last'), null);
  assert.equal(p.ls('ror-mind-takeout'), null);
});

test('the folder screen gives the calendar file and the Takeout guide, built with textContent', async () => {
  const p = await setup({ ls: { 'ror-mind-consent': { sources: { kakao: true, youtube: true }, at: 1 } } });
  await p.R.consent(); await press(p.last(), 'mind-agree'); await tick(); await tick();
  const m = p.last(), t = text(m);
  assert.ok(t.includes('YouTube만') && t.includes('2개월마다') && t.includes('Drive') && t.includes('rorlabs/sns/youtube'));
  const link = byAct(m, 'takeout-open');
  assert.equal(link.href, 'https://takeout.google.com/');
  assert.equal(link.target, '_blank');
  assert.equal(link.rel, 'noopener');
  await press(m, 'mind-ics');
  assert.equal(p.blobs.length, 1);
  const ics = p.blobs[0].parts[0];
  assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('INTERVAL=60') && ics.includes('\r\n'));
  assert.equal(p.blobs[0].type, 'text/calendar;charset=utf-8');
});

test('예약했어요 records when the Takeout schedule was set; its renewal shows on day 351', async () => {
  const p = await setup({ ls: { 'ror-mind-consent': { sources: { youtube: true }, at: 1 } } });
  await p.R.consent(); await press(p.last(), 'mind-agree'); await tick(); await tick();
  await press(p.last(), 'takeout-done');
  assert.ok(Math.abs(p.ls('ror-mind-takeout') - Date.now()) < 60000);
  assert.ok(text(p.last()).includes('예약한 날'));
  const R = p.R;
  assert.deepEqual(plain(R.due({ youtube: Date.now() }, { sources: { youtube: true } }, Date.now() + 351 * DAY_MS, { takeout: p.ls('ror-mind-takeout') }))
    .filter((x) => x.renew).map((x) => x.src), ['youtube']);
});

test('the app gets the schedule after consent and imports; the web skips screentime when the app collects it', async () => {
  const p = await setup({ remind: true });
  await consentOn(p, { kakao: true, screentime: true });
  const plan = p.reminded[p.reminded.length - 1];
  assert.deepEqual(plan.map((x) => [x.src, x.every, x.last]), [['kakao', 30, null], ['screentime', 7, null]]);
  const q = await setup({ remind: true, usage: true });
  await consentOn(q, { kakao: true, screentime: true });
  assert.deepEqual(q.reminded[q.reminded.length - 1].map((x) => x.src), ['kakao']);
  const w = await setup({ usage: true, ls: { 'ror-mind-consent': { sources: { screentime: true }, at: 1 } } });
  w.score(); await tick();
  assert.equal(band(w), undefined, 'the app collects screentime');
});

/* ---------------------------------------------------------------- screen time and the blog feed through the app (RORNative.usage) */
function usageStub(o) {
  o = o || {};
  const calls = [];
  return { calls,
    status: () => { calls.push(['status']); return Promise.resolve(Object.assign({ ok: true, granted: false, on: false, linked: true, blog: '' }, o.status)); },
    request: () => { calls.push(['request']); return o.requestFails ? Promise.resolve({ ok: false, error: 'bridge' }) : Promise.resolve(Object.assign({ ok: true, granted: true, on: false, linked: true }, o.request)); },
    start: () => { calls.push(['start']); return Promise.resolve({ ok: true, granted: !!(o.status && o.status.granted), on: true, linked: true }); },
    stop: () => { calls.push(['stop']); return Promise.resolve({ ok: true }); },
    collectNow: () => { calls.push(['collectNow']); return Promise.resolve({ ok: true, days: 7 }); },
    setBlog: (url) => { calls.push(['setBlog', url]); return Promise.resolve({ ok: true, url }); } };
}
const srcBox = (m, s) => boxes(m).find((x) => x.getAttribute('data-src') === s);
const named = (u, k) => u.calls.filter((c) => c[0] === k);
const blogField = (m) => all(m).find((x) => x.tag === 'input' && x.getAttribute('data-act') === 'mind-blog-url');

test('the screentime row asks for usage access through the app; no button on the web', async () => {
  const u = usageStub();
  const p = await setup({ usage: u });
  p.R.consent();
  const m = p.last();
  assert.ok(text(m).includes('이용 기록 접근'), 'the button is there');
  await press(m, 'mind-usage');
  await tick();
  assert.equal(named(u, 'request').length, 1, 'request() opens the phone settings');
  assert.equal(named(u, 'start').length, 0, 'but nothing is turned on before 동의');
  assert.equal(srcBox(m, 'screentime').checked, true, 'asking for access ticks the screentime switch');
  assert.ok(p.toasts.some((x) => x.includes('이용 기록 접근을 켰어요')), p.toasts.join(' | '));
  const web = await setup();
  web.R.consent();
  assert.equal(byAct(web.last(), 'mind-usage'), undefined, 'no usage button without the app');
  assert.equal(byAct(web.last(), 'mind-blog'), undefined, 'no blog address field without the app');
  const old = await setup({ usage: true });   /* an app bridge without request(): nothing to press */
  old.R.consent();
  assert.equal(byAct(old.last(), 'mind-usage'), undefined);
});

test('refusing usage access leaves everything else working', async () => {
  const u = usageStub({ request: { granted: false } });
  const p = await setup({ usage: u });
  p.R.consent();
  const m = p.last();
  await press(m, 'mind-usage');
  await tick();
  assert.ok(p.toasts.some((x) => x.includes('다른 기록은 그대로 읽어요')), p.toasts.join(' | '));
  srcBox(m, 'kakao').checked = true;
  await press(m, 'mind-agree');
  assert.equal(p.ls('ror-mind-consent').sources.kakao, true, 'consent for the other services still goes through');
  const f = await setup({ usage: usageStub({ requestFails: true }) });
  f.R.consent();
  await press(f.last(), 'mind-usage');
  await tick();
  assert.ok(f.toasts.some((x) => x.includes('다른 기록은 그대로 읽어요')), 'a failed bridge call is said plainly too');
});

test('pressing the app buttons and then 나중에 leaves the app off and no blog address set', async () => {
  const u = usageStub({ status: { granted: true } });
  const p = await setup({ usage: u });
  p.R.consent();
  const m = p.last();
  await press(m, 'mind-usage');
  blogField(m).value = 'https://me.tistory.com/rss';
  await press(m, 'mind-blog');
  await press(m, 'mind-later');
  await tick();
  assert.equal(named(u, 'start').length, 0, 'not turned on');
  assert.deepEqual(named(u, 'setBlog').filter((c) => c[1] !== ''), [], 'no feed address given to the app');
  assert.equal(p.ls('ror-mind-consent'), null, 'no consent kept');
  p.R.consent();   /* the next visit starts clean: the address typed last time is not given on a later 동의 */
  srcBox(p.last(), 'blog').checked = true;
  await press(p.last(), 'mind-agree');
  await tick();
  assert.deepEqual(named(u, 'setBlog').filter((c) => c[1] !== ''), []);
});

test('동의 turns the app on for screentime and gives it the blog address; turning them off stops and clears', async () => {
  const u = usageStub();
  const p = await setup({ usage: u });
  await tick();
  u.calls.length = 0;   /* what the page told the app on opening (nothing on yet) */
  p.R.consent();
  const m = p.last();
  srcBox(m, 'screentime').checked = true;
  srcBox(m, 'kakao').checked = true;
  blogField(m).value = '  https://rss.blog.naver.com/me.xml ';
  await press(m, 'mind-blog');
  await tick();
  assert.equal(srcBox(m, 'blog').checked, true, 'giving an address ticks the blog switch');
  assert.ok(p.toasts.some((x) => x.includes('블로그 주소를 적어 두었어요')), p.toasts.join(' | '));
  await press(m, 'mind-agree');
  await tick();
  assert.equal(named(u, 'start').length, 1, 'screentime on: the app is turned on');
  assert.equal(named(u, 'request').length, 0, 'Settings is never opened by itself');
  assert.equal(named(u, 'stop').length, 0, 'nothing stopped while it is on');
  assert.deepEqual(named(u, 'setBlog'), [['setBlog', 'https://rss.blog.naver.com/me.xml']], 'the address goes to the app on 동의');
  assert.ok(p.toasts.some((x) => x.includes('"이용 기록 접근"을 켜야')), 'without access the person is told to press the button');
  await consentOn(p, { kakao: true });
  await tick();
  assert.ok(named(u, 'stop').length >= 1, 'stop() when screentime goes off');
  assert.deepEqual(named(u, 'setBlog').pop(), ['setBlog', ''], 'the blog address is cleared when the blog goes off');
});

test('a page that opens tells the app what is on (consent never saved, deleted, or the app reinstalled)', async () => {
  const u = usageStub();
  await setup({ usage: u });
  await tick();
  assert.ok(named(u, 'stop').length >= 1);
  assert.deepEqual(named(u, 'setBlog').pop(), ['setBlog', '']);
  assert.equal(named(u, 'start').length, 0);
  const v = usageStub();
  const q = await setup({ usage: v, ls: { 'ror-mind-consent': { sources: { screentime: true, blog: true }, at: 1 } } });
  await tick();
  assert.equal(named(v, 'stop').length, 0, 'on stays on');
  assert.equal(named(v, 'setBlog').length, 0);
  assert.equal(named(v, 'start').length, 1, 'an app that lost its switch (reinstalled) is turned on again');
  assert.ok(!q.toasts.some((x) => x.includes('"이용 기록 접근"을 켜야')), 'no nagging on every visit');
});

test('the blog row shows the address the app keeps and checks a new one on the page', async () => {
  const u = usageStub({ status: { blog: 'https://me.tistory.com/rss' } });
  const p = await setup({ usage: u });
  p.R.consent();
  const m = p.last();
  await tick();
  assert.equal(blogField(m).value, 'https://me.tistory.com/rss', 'the saved address is shown');
  for (const bad of ['https://evil.example/feed', 'http://me.tistory.com/rss', 'https://rss.blog.naver.com/me.xml?x', 'https://a.me.tistory.com/rss']) {
    blogField(m).value = bad;
    await press(m, 'mind-blog');
  }
  await tick();
  assert.equal(p.toasts.filter((x) => x.includes('RSS 주소만 받아요')).length, 4, p.toasts.join(' | '));
  blogField(m).value = '';
  await press(m, 'mind-blog');
  assert.ok(p.toasts.some((x) => x.includes('블로그 주소를 비웠어요')));
  await press(m, 'mind-agree');
  await tick();
  assert.deepEqual(named(u, 'setBlog').pop(), ['setBlog', ''], 'an emptied field forgets the address on 동의');
});

test('the app\'s per-device screen-time file is found in the folder and its rows keyed by that device', async () => {
  const DEV = 'Ab3dEf7hIj0lMn9p';
  const now = new Date(), day = (d) => { const x = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const body = JSON.stringify({ device: DEV, days: { [day(1)]: { 'com.kakao.talk': { min: 30, night: 10 } }, [day(0)]: {} } });
  const name = day(0).slice(0, 7) + '-' + DEV + '.json';
  assert.equal(P_detect('sns/screentime/' + name, body.slice(0, 2048)), 'screentime');
  const native = {
    status: () => Promise.resolve({ ok: true }),
    list: (sub) => Promise.resolve({ ok: true, files: sub === 'screentime' ? [{ name, path: 'sns/screentime/' + name, size: body.length, mtime: 9 }] : [] }),
    read: () => Promise.resolve({ ok: true, base64: Buffer.from(body).toString('base64'), size: body.length, eof: true })
  };
  const p = await setup({ native });
  await tick();
  await consentOn(p, { screentime: true });
  await p.R.refresh();
  const rows = p.sealed.get('mind').filter((r) => r.src === 'screentime');
  assert.deepEqual(rows.map((r) => [r.dev, r.day, r.min, r.night]).sort(), [[DEV, day(0), 0, 0], [DEV, day(1), 30, 10]].sort());
});

const SNS_JAVA = path.join(__dirname, '../../../app/android/app/src/main/java/ai/rorlabs/app/SnsPackages.java');
test('the app collects exactly the SNS apps the web adds up', { skip: !fs.existsSync(path.dirname(SNS_JAVA)) && 'no app folder' }, () => {
  const java = (fs.readFileSync(SNS_JAVA, 'utf8').match(/"[a-z0-9_.]+"/g) || []).map((s) => s.slice(1, -1)).filter((s) => s.indexOf('.') > 0);
  const day = {};
  java.forEach((pkg) => { day[pkg] = { min: 1, night: 1 }; });
  day['com.example.maps'] = { min: 100, night: 100 };
  const rows = M.usageRows({ device: 'Ab3dEf7hIj0lMn9p', days: { '2026-12-20': day } });
  assert.equal(java.length, 9);
  assert.deepEqual(plain(rows), [{ src: 'screentime', dev: 'Ab3dEf7hIj0lMn9p', day: '2026-12-20', min: 9, night: 9 }]);
});

test('native.js gives RORNative.usage from the RorUsage plugin, never throwing into the page', { skip: !fs.existsSync(NATIVE) && 'no app folder' }, async () => {
  const calls = [];
  const plug = {
    status: () => { calls.push(['status']); return Promise.resolve({ ok: true, granted: true, on: true, linked: true }); },
    request: () => { calls.push(['request']); return Promise.reject(new Error('gone')); },
    start: () => { calls.push(['start']); return Promise.resolve({ ok: true, on: true }); },
    stop: () => { calls.push(['stop']); return Promise.resolve({ ok: true }); },
    collectNow: () => { calls.push(['collectNow']); return Promise.resolve({ ok: true, days: 7 }); },
    setBlog: (o) => { calls.push(['setBlog', o]); return Promise.resolve(null); }
  };
  const mk = (platform, avail) => {
    const cls = { add() {} };
    const win = { console: { log() {} }, Promise, JSON, Object, Array, String, RegExp, Error, setTimeout,
      document: { documentElement: { classList: cls, getAttribute: () => null }, readyState: 'loading', addEventListener() {} },
      location: { pathname: '/ko/index.html' }, navigator: {}, addEventListener() {},
      fetch: () => Promise.reject(new Error('offline')), MutationObserver: class { observe() {} } };
    win.Storage = class {}; win.window = win;
    win.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform, Plugins: avail ? { RorUsage: plug } : {},
      isPluginAvailable: (n) => n === 'RorUsage' && !!avail, registerPlugin: (n) => (n === 'RorUsage' && avail ? plug : {}) };
    vm.createContext(win);
    vm.runInContext(fs.readFileSync(NATIVE, 'utf8'), win, { filename: 'native.js' });
    return win;
  };
  const U = mk('android', true).RORNative.usage;
  assert.ok(U, 'usage bridge on Android');
  assert.deepEqual(plain(await U.status()), { ok: true, granted: true, on: true, linked: true });
  assert.deepEqual(plain(await U.request()), { ok: false, error: 'bridge' });
  assert.deepEqual(plain(await U.start()), { ok: true, on: true });
  assert.deepEqual(plain(await U.stop()), { ok: true });
  assert.deepEqual(plain(await U.collectNow()), { ok: true, days: 7 });
  assert.deepEqual(plain(await U.setBlog('https://me.tistory.com/rss')), { ok: false, error: 'bridge' }, 'a non-object answer is a bridge failure');
  assert.deepEqual(plain(calls), [['status'], ['request'], ['start'], ['stop'], ['collectNow'], ['setBlog', { url: 'https://me.tistory.com/rss' }]]);
  assert.equal(mk('ios', true).RORNative.usage, null, 'no usage bridge on iOS');
  assert.equal(mk('android', false).RORNative.usage, null, 'an older APK without the plugin gives none');
});

test('RORMind.due and RORMind.ics are the pure rules from ror-mind-remind.js', async () => {
  const p = await setup();
  assert.equal(typeof p.R.due, 'function');
  assert.ok(p.R.ics({ sources: { kakao: true } }, Date.now()).includes('INTERVAL=30'));
});

/* ---------------------------------------------------------------- fix round 1 */
test('a ZIP that holds two sources records the import time for both', async () => {
  const p = await setup();
  await consentOn(p, { instagram: true, tiktok: true, youtube: true });
  const z = makeZip([{ name: 'your_instagram_activity/messages/inbox/sea_1/message_1.json', data: thread('이바다'), deflate: true },
    { name: 'user_data_tiktok.json', data: fixture('tiktok-user_data.json'), deflate: true }]);
  const done = p.R.importFiles([spyFile('export-all.zip', z.bytes, [])], { ask: true });
  await until(() => p.opened.length > 0);
  await pickMe(p.last(), '김하늘');
  await done;
  const last = p.ls('ror-mind-last');
  assert.ok(last.instagram && last.tiktok, JSON.stringify(last));
  assert.equal(last.youtube, undefined, 'a source that was not in the file is still due');
});

test('a ZIP read only in part still records the sources that were read', async () => {
  const p = await setup();
  await consentOn(p, { instagram: true, facebook: true });
  const first = p.R.importFiles([spyFile('instagram-a.zip', makeZip([{ name: 'your_instagram_activity/messages/inbox/sea_1/message_1.json', data: thread('이바다'), deflate: true }]).bytes, [])], { ask: true });
  await until(() => p.opened.length > 0);
  await pickMe(p.last(), '김하늘'); await first;
  p.ls('ror-mind-last', null);
  const z = makeZip([{ name: 'your_instagram_activity/messages/inbox/sea_1/message_1.json', data: thread('이바다'), deflate: true },
    { name: 'your_facebook_activity/messages/inbox/sun_2/message_1.json', data: thread('박해솔', '최나무'), deflate: true }]);
  const out = await p.R.importFiles([spyFile('export-both.zip', z.bytes, [])], { ask: false });
  assert.equal(out[0].ok, false, 'one group still waits for me: ' + out[0].why);
  assert.equal(out[0].why, 'noMe');
  const last = p.ls('ror-mind-last') || {};
  assert.ok(last.instagram, 'the source that was read is recorded: ' + JSON.stringify(last));
  assert.equal(last.facebook, undefined, 'the one that was not read is not');
});

test('the calendar button is not offered on a folder screen with nothing consented', async () => {
  const on = await setup({ ls: { 'ror-mind-consent': { sources: { kakao: true }, at: 1 } } });
  on.U.folderScreen();
  assert.ok(byAct(on.last(), 'mind-ics'), 'offered with a source on');
  const p = await setup();
  assert.equal(p.ls('ror-mind-consent'), null);
  const n = p.opened.length;
  p.U.folderScreen();
  assert.equal(p.opened.length, n + 1, 'the folder screen did open');
  assert.ok(byAct(p.last(), 'mind-upload'), 'it is the folder screen');
  assert.equal(byAct(p.last(), 'mind-ics'), undefined, 'and has no calendar button');
});

test('deleting all my data removes every ror-mind-* key the mind files write', () => {
  const onboard = read('assets/ror-onboard.js');
  const wipe = (onboard.match(/\['ror-vault'[^\]]*\]/) || [''])[0];
  const keys = {};
  ['ror-mind-ui.js', 'ror-mind-remind.js', 'ror-mind-sync.js'].forEach((f) => (read('assets/' + f).match(/'ror-mind-[a-z0-9-]+'/g) || []).forEach((k) => { keys[k] = 1; }));
  assert.ok(Object.keys(keys).length >= 6, Object.keys(keys).join());
  Object.keys(keys).forEach((k) => assert.ok(wipe.includes(k), k + ' is not wiped'));
});

/* ---------------------------------------------------------------- app reminders (Task C4) */
test('turning every source off tells the app to clear its reminders', async () => {
  const p = await setup({ remind: true });
  await consentOn(p, { kakao: true, whatsapp: true });
  assert.deepEqual(p.reminded[p.reminded.length - 1].map((x) => x.src), ['kakao', 'whatsapp']);
  await consentOn(p, { kakao: true });
  assert.deepEqual(p.reminded[p.reminded.length - 1].map((x) => x.src), ['kakao']);
  await consentOn(p, {});
  assert.deepEqual(p.reminded[p.reminded.length - 1], [], 'nothing on: remind([])');
});

test('opening the page tells the app its reminders once, even with the vault locked and no folder', async () => {
  const on = { 'ror-mind-consent': { sources: { kakao: true, youtube: true }, at: 1 }, 'ror-mind-last': { kakao: Date.now() - 3 * DAY_MS } };
  const p = await setup({ remind: true, noVault: true, ls: on });
  await tick(); await tick();
  assert.equal(p.reminded.length, 1, 'once on load');
  assert.deepEqual(p.reminded[0].map((x) => x.src), ['kakao', 'youtube']);
  assert.equal(p.reminded[0][0].last, on['ror-mind-last'].kakao);
  const q = await setup({ remind: true });
  await tick(); await tick();
  assert.equal(q.reminded.length, 0, 'nothing on: nothing to tell');
});

test('동의 asks the app for the notification permission once, only when a source is on', async () => {
  const p = await setup({ remind: true });
  let asked = 0;
  p.win.RORNative.remindAsk = () => { asked++; return Promise.resolve({ ok: true }); };
  p.R.consent();
  await press(p.last(), 'mind-agree'); await tick();
  assert.equal(asked, 0, 'nothing picked: no ask');
  p.R.consent();
  boxes(p.last()).find((b) => b.getAttribute('data-src') === 'kakao').checked = true;
  await press(p.last(), 'mind-agree'); await tick(); await tick();
  assert.equal(asked, 1);
  assert.deepEqual(p.reminded[p.reminded.length - 1].map((x) => x.src), ['kakao'], 'the plan goes out after the ask');
  const q = await setup({ remind: true });
  q.win.RORNative.remindAsk = () => Promise.reject(new Error('gone'));
  q.R.consent();
  boxes(q.last()).find((b) => b.getAttribute('data-src') === 'kakao').checked = true;
  await press(q.last(), 'mind-agree'); await tick(); await tick();
  assert.equal(q.ls('ror-mind-consent').sources.kakao, true, 'a failing ask does not stop the consent');
});

test('the page opens the folder screen for #mind-folder, the address the app notice carries', async () => {
  const p = await setup({ ls: { 'ror-mind-consent': { sources: { kakao: true }, at: 1 } } });
  const before = p.opened.length;
  p.win.location = { hash: '#mind-folder', pathname: '/ko/index.html', search: '' };
  (p.win.listeners.hashchange || []).forEach((f) => f({})); await tick(); await tick();
  assert.ok(p.opened.length > before, 'a screen opened');
  assert.ok(text(p.last()).includes('rorlabs/sns') || byAct(p.last(), 'mind-upload'), 'the folder screen');
  const off = await setup();
  const n = off.opened.length;
  off.win.location = { hash: '#mind-folder', pathname: '/ko/index.html', search: '' };
  (off.win.listeners.hashchange || []).forEach((f) => f({})); await tick(); await tick();
  assert.equal(off.opened.length, n, 'no source on: nothing opens');
  const other = await setup({ ls: { 'ror-mind-consent': { sources: { kakao: true }, at: 1 } } });
  const m = other.opened.length;
  other.win.location = { hash: '#else', pathname: '/ko/index.html', search: '' };
  (other.win.listeners.hashchange || []).forEach((f) => f({})); await tick();
  assert.equal(other.opened.length, m);
});

test('delete-all clears the app reminders before it wipes the keys', () => {
  const src = read('assets/ror-onboard.js');
  const i = src.indexOf('var done=function(){');
  assert.ok(i > 0);
  const body = src.slice(i, i + 400);
  assert.match(body, /RORNative[\s\S]{0,80}remind\(\[\]\)/);
  assert.ok(body.indexOf('remind([])') < body.indexOf('sealed.wipe()'));
});

/* ---------------------------------------------------------------- the phone's weekly report, from a screenshot */
const CAP = '일일 평균\n4시간 32분\n지난주보다 12% 증가\n카카오톡 5시간 15분\nYouTube 7시간';
const png = (name) => fileOf(name || 'IMG_0001.PNG', 'not really a picture', 5);
const field = (m, act) => { const n = byAct(m, act); assert.ok(n, 'no field ' + act); return n; };
const useRowsOf = (p) => (p.sealed.get('mind') || []).filter((r) => r.src === 'screentime');

test('a screenshot of the weekly report is read on the device, checked by the person, then kept as a week of days', async () => {
  const p = await setup({ ocr: () => Promise.resolve(CAP) });
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png()], { ask: true });
  await tick();
  const m = p.last(), t = text(m);
  assert.ok(t.includes('4시간 32분') && t.includes('12% 늘었어요'), 'shows what the phone said');
  assert.ok(t.includes('이 기기 안에서만'), 'says where it is read');
  assert.equal(field(m, 'week-h:kakao').value, '5'); assert.equal(field(m, 'week-m:kakao').value, '15');
  assert.equal(field(m, 'week-h:youtube').value, '7'); assert.equal(field(m, 'week-h:instagram').value, '');
  assert.equal(useRowsOf(p).length, 0, 'nothing is kept before 저장');
  field(m, 'week-h:youtube').value = '1'; field(m, 'week-m:youtube').value = '45';
  press(m, 'week-save');
  const out = await done;
  assert.equal(out[0].ok, true);
  const rows = useRowsOf(p);
  assert.equal(rows.length, 14);
  assert.deepEqual(plain([...new Set(rows.map((r) => r.dev + ' ' + r.min))]), ['week:kakao 45', 'week:youtube 15']);
  assert.ok(p.ls('ror-mind-last').screentime > 0, 'the weekly reminder starts over');
});

test('the picture is read twice, mixed and Korean only, and a doubtful time is marked', async () => {
  const langs = [];
  const p = await setup({ ocr: (b, l) => { langs.push(l ? plain(l) : null); return Promise.resolve(l ? '카카오톡 5시간 17분\n1111 1시간 3분' : '카카오톡 5시간 12분\nYouTube 1시간 32'); } });
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png()], { ask: true });
  await tick();
  assert.deepEqual(langs, [null, ['kor']]);
  assert.equal(field(p.last(), 'week-m:youtube').value, '3');
  assert.equal(text(p.last()).split('다시 확인해 주세요').length - 1, 1, 'kakao only');
  press(p.last(), 'week-later'); await done;
});

test('the same week put in again replaces the old numbers, even with smaller ones', async () => {
  const p = await setup({ ocr: () => Promise.resolve('카카오톡 7시간') });
  await consentOn(p, { screentime: true });
  for (const h of ['7', '3']) {
    const done = p.R.importFiles([png()], { ask: true });
    await tick();
    field(p.last(), 'week-h:kakao').value = h; field(p.last(), 'week-m:kakao').value = '30';
    field(p.last(), 'week-which').value = '0';
    press(p.last(), 'week-save');
    if (h === '3') { assert.equal(useRowsOf(p)[0].min, 64.3, 'asks before replacing'); assert.ok(text(p.last()).includes('한 번 더')); press(p.last(), 'week-save'); }
    await done;
  }
  assert.equal(useRowsOf(p).length, 7);
  assert.equal(useRowsOf(p)[0].min, 30);
});

test('a picture that cannot be read still opens the form; a form with nothing or too much is not kept', async () => {
  const p = await setup({ ocr: () => Promise.reject(new Error('ocr-load')) });
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png('a.jpg')], { ask: true });
  await tick();
  const m = p.last();
  assert.ok(text(m).includes('읽지 못했어요'));
  press(m, 'week-save');
  assert.ok(text(m).includes('시간을 하나 이상'));
  field(m, 'week-h:kakao').value = '200';
  press(m, 'week-save');
  assert.ok(text(m).includes('24시간'));
  field(m, 'week-h:kakao').value = '2.5';
  press(m, 'week-save');
  assert.equal(useRowsOf(p).length, 0);
  press(m, 'week-skip');
  assert.equal((await done)[0].why, 'skip');
  assert.equal(p.R.pending(), 0, 'a picture not wanted does not wait');
});

test('found while the page opens, a capture waits for the person: no reading, no window', async () => {
  let asked = 0;
  const p = await setup({ ocr: () => { asked++; return Promise.resolve(CAP); } });
  await consentOn(p, { screentime: true });
  const n = p.opened.length;
  await p.R.importFiles([Object.assign(png(), {})], {});
  assert.equal(asked, 0); assert.equal(p.opened.length, n);
  const box = node('div'); p.R.card(box); await tick();
  assert.ok(text(box).includes('확인할 이용시간 캡처가 1개'));
  const go = press(box, 'week-pick'); await tick();
  assert.equal(asked, 2, 'one picture, read twice');
  press(p.last(), 'week-save'); await go;
  assert.equal(useRowsOf(p).length, 14);
  assert.ok(!text(box).includes('확인할 이용시간 캡처'));
});

test('a capture is left alone when screen time is off, and a picture in another folder is not a capture', async () => {
  let asked = 0;
  const p = await setup({ ocr: () => { asked++; return Promise.resolve(CAP); } });
  await consentOn(p, { kakao: true });
  assert.equal((await p.R.importFiles([png()], { ask: true }))[0].why, 'off');
  await consentOn(p, { kakao: true, screentime: true });
  const d = { src: 'kakao', name: 'photo.png', size: 5, mtime: 1, get: () => Promise.resolve(png('photo.png')) };
  assert.equal((await p.R.importFiles([d], { ask: true }))[0].ok, false);
  assert.equal(asked, 0);
});

test('closing the window with × is the same as 나중에: the capture waits and the next file is read', async () => {
  const p = await setup({ ocr: () => Promise.resolve(CAP) });
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png('a.png'), png('b.png')], { ask: true });
  await tick(); p.close(); await tick();
  press(p.last(), 'week-save');
  assert.deepEqual(plain((await done).map((r) => r.why)), ['week', '']);
  assert.equal(p.R.pending(), 1);
});

test('three weeks put in at once each find their own week; a second screen of the same week adds its apps', async () => {
  const texts = ['카카오톡 7시간', '카카오톡 14시간', '카카오톡 21시간', '틱톡 7시간'];
  let i = 0;
  const p = await setup({ ocr: (b, l) => Promise.resolve(texts[l ? i++ : i]) });
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png('1.png'), png('2.png'), png('3.png'), png('4.png')], { ask: true });
  for (let k = 0; k < 4; k++) { await tick(); assert.ok(text(p.last()).includes((k + 1) + '/4 · ' + (k + 1) + '.png'));
    press(p.last(), 'week-save');
    if (k === 1 || k === 2) { assert.ok(text(p.last()).includes('그 앞 주로'), 'says it took an earlier week, and asks once'); press(p.last(), 'week-save'); }
  }
  await done;
  const sum = {}; useRowsOf(p).forEach((r) => { const k = r.dev + ' ' + r.min; sum[k] = (sum[k] || 0) + 1; });
  assert.deepEqual(sum, { 'week:kakao 60': 7, 'week:kakao 120': 7, 'week:kakao 180': 7, 'week:tiktok 60': 7 });
  assert.equal(new Set(useRowsOf(p).map((r) => r.day)).size, 21);
});

test('turned off or closed while the picture is being read: nothing opens, nothing is kept', async () => {
  let go; const slow = () => new Promise((r) => { go = () => r(CAP); });
  const p = await setup({ ocr: slow });
  await consentOn(p, { screentime: true });
  let done = p.R.importFiles([png()], { ask: true });
  await tick(); assert.ok(text(p.last()).includes('캡처를 읽고 있어요'));
  await consentOn(p, { kakao: true });
  const n = p.opened.length;
  go(); await tick(); go();
  assert.equal((await done)[0].why, 'off'); assert.equal(p.opened.length, n); assert.equal(useRowsOf(p).length, 0);
  await consentOn(p, { screentime: true });
  done = p.R.importFiles([png()], { ask: true });
  await tick(); p.close(); go(); await tick(); go();
  assert.equal((await done)[0].why, 'week');
});

test('closing the reading window ends the batch at once: nothing opens over what comes next', async () => {
  const p = await setup({ ocr: () => new Promise(() => {}) });   /* a reader that never comes back */
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png('1.png'), png('2.png')], { ask: true });
  await tick(); const n = p.opened.length;
  p.close();
  assert.deepEqual(plain((await done).map((r) => r.why)), ['week', 'week']);
  assert.equal(p.opened.length, n); assert.equal(p.R.pending(), 2);
  const box = node('div'); p.R.card(box); await tick();
  const b = byAct(box, 'week-pick'); b.onclick(); await tick();
  assert.equal(p.opened.length, n + 1, 'can be started again');
  p.close(); await tick();
  await consentOn(p, { kakao: true }); await tick();
  assert.ok(!text(box).includes('확인할 이용시간 캡처'), 'not offered while screen time is off');
});

test('a picture of one day says so and is kept only when the person presses save twice', async () => {
  const p = await setup({ ocr: () => Promise.resolve('오늘, 12월 23일\n카카오톡 1시간 12분') });
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png()], { ask: true }); await tick();
  assert.ok(text(p.last()).includes('하루치 화면 같아요'));
  press(p.last(), 'week-save');
  assert.ok(text(p.last()).includes('한 번 더')); assert.equal(useRowsOf(p).length, 0);
  press(p.last(), 'week-save'); await done;
  assert.equal(useRowsOf(p).length, 7);
});

test('a picture of a week is saved at once, without the one-day notice', async () => {
  const p = await setup({ ocr: () => Promise.resolve(CAP + '\n오늘 오후 3:12에 업데이트됨') });
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png()], { ask: true }); await tick();
  assert.ok(!text(p.last()).includes('하루치'));
  press(p.last(), 'week-save'); await done;
  assert.equal(useRowsOf(p).length, 14);
});

test('a week kept on another device is seen before it is replaced', async () => {
  const p = await setup({ ocr: () => Promise.resolve('카카오톡 14시간') });
  const wk = p.win.RORMindWeek.weeks(Date.now(), null)[0], other = p.win.RORMindWeek.rows(wk, 'week', { kakao: 420 }, 5);
  p.win.RORMindSync = { merged: (rows) => Promise.resolve(rows.concat(other)), push() {}, pull() {}, note() {}, row() {} };
  await consentOn(p, { screentime: true });
  const done = p.R.importFiles([png()], { ask: true }); await tick();
  assert.ok(text(p.last()).includes('저장한 기록 있음'));
  field(p.last(), 'week-which').value = '0'; field(p.last(), 'week-which').onchange();
  press(p.last(), 'week-save');
  assert.ok(text(p.last()).includes('한 번 더')); assert.equal(useRowsOf(p).length, 0);
  press(p.last(), 'week-save'); await done;
  assert.equal(useRowsOf(p)[0].min, 120);
});

test('a second tap while captures are read starts nothing, and a file from the app folder reaches the reader as a Blob', async () => {
  const got = [];
  const p = await setup({ ocr: (b) => { got.push(b); return Promise.resolve(CAP); } });
  await consentOn(p, { screentime: true });
  await p.R.importFiles([png()], {});
  const box = node('div'); p.R.card(box); await tick();
  const b = byAct(box, 'week-pick'), a1 = b.onclick(), a2 = b.onclick();
  assert.equal(a1, a2);
  await tick();
  assert.equal(got.length, 2, 'one picture, two readings');
  assert.ok(got.every((x) => x instanceof p.win.Blob));
  press(p.last(), 'week-save'); await a1;
});

test('the folder screen says how to capture the weekly report, but not where the app collects it', async () => {
  const p = await setup();
  await consentOn(p, { screentime: true });
  p.U.folderScreen();
  const t = text(p.last());
  assert.ok(t.includes('스크린 타임') && t.includes('디지털 웰빙') && t.includes('캡처'));
  const ok = () => Promise.resolve({ ok: true, granted: true, on: true });
  const q = await setup({ usage: { request: ok, status: ok, start: ok, stop: ok } });
  await consentOn(q, { screentime: true });
  q.U.folderScreen();
  assert.ok(!text(q.last()).includes('스크린 타임'));
});
