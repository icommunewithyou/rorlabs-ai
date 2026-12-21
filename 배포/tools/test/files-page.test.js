/* Run: node --test tools/test — the record vault (ror-files.js) against a small stand-in for the page:
   what is kept, where the original goes, the confirm screen, and the three ways in (file, paste, picture).
   The Korean page reads with ror-read.js; this site's English page keeps its general rules. Sample texts are made up here. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8').split('\r').join('');
const filesSrc = read('assets/ror-files.js'), readSrc = read('assets/ror-read.js'), onboard = read('assets/ror-onboard.js');
const pages = { ko: read('ko/index.html'), en: read('index.html') };
const tick = () => new Promise(r => setTimeout(r, 10));
const eq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);   /* the page module runs in its own realm, so what it makes is compared by value */
const FOLDER = 'RORLabs records';

function node(tag, cls, html) {
  let h = html == null ? '' : String(html);
  const n = { tag, className: cls || '', children: [], attrs: {}, style: {}, hidden: false, value: '', listeners: {},
    appendChild(c) { if (c) this.children.push(c); return c; }, remove() {}, click() { if (this.onclick) this.onclick(); },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; }, addEventListener(k, f) { this.listeners[k] = f; },
    querySelector(q) { return q === '.ob-body' ? all(this).find(x => /\bob-body\b/.test(x.className)) || null : null; } };
  Object.defineProperty(n, 'innerHTML', { enumerable: true, get() { return h; }, set(v) { h = String(v); n.children = []; } });   /* as on a page: new markup replaces the children */
  Object.defineProperty(n, 'textContent', { set(v) { n.innerHTML = String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;'); n.children = []; }, get() { return text(n); } });
  return n;
}
const all = (n) => [n].concat(...n.children.map(all));
const html = (n) => '<' + n.tag + '>' + n.innerHTML + n.children.map(html).join('') + '</' + n.tag + '>';
const text = (n) => html(n).replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const button = (m, label) => all(m).find(x => x.tag === 'button' && text(x) === label);
const press = (m, label) => { const b = button(m, label); assert.ok(b, 'button "' + label + '" in: ' + text(m).slice(0, 300)); return b.onclick(); };

function folder(pathName, log, removed) {
  const d = { kind: 'directory', name: pathName.replace(/\/$/, '') || '문서', made: [], dirs: {}, files: {},
    getDirectoryHandle(n, o) { if (!d.dirs[n]) { if (!o || !o.create) return Promise.reject(new Error('NotFound')); d.dirs[n] = folder(pathName + n + '/', log, removed); d.made.push(n); } return Promise.resolve(d.dirs[n]); },
    getFileHandle(n, o) {
      if (!(n in d.files)) { if (!o || !o.create) return Promise.reject(new Error('NotFound')); d.files[n] = new Uint8Array(0); }
      return Promise.resolve({ kind: 'file', name: n, getFile: () => Promise.resolve(file(n, d.files[n])),
        createWritable: () => Promise.resolve({ write(u8) { d.files[n] = u8; log.push([pathName + n, Buffer.from(u8).toString()]); return Promise.resolve(); }, close: () => Promise.resolve() }) });
    },
    removeEntry(n) { removed.push(pathName + n); delete d.files[n]; return Promise.resolve(); },
    entries() { const list = Object.keys(d.files).map(n => [n, { kind: 'file', getFile: () => Promise.resolve(file(n, d.files[n])) }]); return (async function* () { for (const e of list) yield e; })(); },
    queryPermission: () => Promise.resolve('granted'), requestPermission: () => Promise.resolve('granted') };
  return d;
}
function file(name, body) { const u8 = typeof body === 'string' ? new Uint8Array(Buffer.from(body)) : (body || new Uint8Array(0)); return { name, size: u8.length, type: '', arrayBuffer: () => Promise.resolve(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)) }; }

/* the Stage 2 form of each page, as ror-onboard.js gives it */
const S2 = {
  ko: [{ k: 'credit', t: '신용점수', f: [['credit', 'KCB(올크레딧) 신용점수 (0~1000)', 'num', '']] },
    { k: 'tax', t: '소득·직장', f: [['annualIncome', '연소득 (만 원)', 'num', ''], ['tenure', '지금 직장 재직 기간 (년)', 'num', '']] },
    { k: 'bank', t: '은행·증권', f: [['deposits', '예·적금 잔액 (만 원)', 'num', ''], ['invest', '금융투자 평가액 (만 원)', 'num', ''], ['derivCoin', '옵션·선물·코인 평가액 (만 원)', 'num', '']] },
    { k: 'nhis', t: '건강', f: [['chronicN', '진단받은 만성질환 수', 'sel', ['없음', '1개', '2개', '3개 이상']]] },
    { k: 'mobility', t: '운전', f: [['carYears', '자동차보험 가입경력', 'sel', ['1년 미만', '1~2년', '2~3년', '3년 이상', '운전 안 함']]] }],
  en: [{ k: 'credit', t: 'Credit', f: [['credit', 'Credit score (0–1000)', 'num', '']] }, { k: 'bank', t: 'Banking', f: [['deposits', 'Deposits & savings ($)', 'num', '']] }]
};

function setup(o) {
  o = o || {};
  const lang = o.lang || 'ko';
  const stored = Object.assign({}, o.stored), opened = [], toasts = [], opfsWrites = [], opfsRemoved = [], folderWrites = [], folderRemoved = [], ocrCalls = [], winOpened = [];
  const state = { key: o.key === null ? null : {}, locked: false, s1: o.s1 === undefined ? { age: 40 } : o.s1, s2: o.s2 || null };
  const api = { state, stored, opened, toasts, opfsWrites, opfsRemoved, folderWrites, folderRemoved, ocrCalls, winOpened, setups: 0, computed: 0, persisted: 0 };
  const opfsRoot = folder('', opfsWrites, opfsRemoved);
  if (o.opfs) { opfsRoot.dirs.ror = folder('ror/', opfsWrites, opfsRemoved); Object.assign(opfsRoot.dirs.ror.files, o.opfs); }
  const I = { state, el: node, toast: (m) => toasts.push(m), close() {}, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    T: { s2Groups: S2[lang] },
    open(build) { const m = node('div', 'ob-m'); opened.push(m); build(m); return m; },
    ls(k, v) { if (v === undefined) return stored[k] === undefined ? null : stored[k]; if (v === null) delete stored[k]; else stored[k] = v; },
    b64: (u8) => Buffer.from(u8).toString('base64'), unb64: (s) => new Uint8Array(Buffer.from(s, 'base64')),
    num: (v) => (v === '' || v == null || isNaN(+v) ? null : +v),
    mkNum(ph, val, onin) { const n = node('input'); n.value = val == null ? '' : val; n.type = 'number'; n.oninput = (v) => { n.value = v; onin(String(v), n); }; return n; },
    mkSel(opts, val, onch) { const s = node('select'); s.opts = opts; s.value = val == null ? '' : String(val); s.onpick = (v) => { s.value = String(v); onch(String(v), s); }; return s; },
    setS2(v) { state.s2 = v; }, persist() { api.persisted++; }, computeStage2() { api.computed++; } };
  const head = node('head'); head.appendChild = (s) => { setTimeout(() => s.onload && s.onload(), 0); return s; };   /* a script tag "loads" at once */
  const doc = { documentElement: { lang }, head, body: node('body'), listeners: {}, createElement: (t) => node(t), addEventListener(k, f) { doc.listeners[k] = f; },
    querySelector: (q) => { const top = opened[opened.length - 1]; if (!top) return null; if (q === '.ob-ov') return top; const c = { '.fv-vault': /\bfv-vault\b/, '.fv-guide': /\bfv-guide\b/ }[q]; return c ? all(top).find(x => c.test(x.className)) || null : null; }, visibilityState: 'visible' };
  const subtle = { encrypt: (a, k, u8) => Promise.resolve(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)), decrypt: (a, k, u8) => Promise.resolve(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)) };
  const win = { document: doc, navigator: { storage: { getDirectory: () => Promise.resolve(opfsRoot), persisted: () => Promise.resolve(false) } },
    crypto: { subtle, getRandomValues: (a) => a }, RORLabs: { _: I, engine: {}, openSetup() { api.setups++; }, openUnlock() { api.setups++; } },
    ROROcr: { toText(f) { ocrCalls.push(f.name); return o.ocrFails ? Promise.reject(new Error('ocr-load')) : Promise.resolve(o.ocrText || ''); } },
    open(u, t, f) { winOpened.push([u, t, f]); }, showDirectoryPicker: () => (o.pickFails ? Promise.reject(Object.assign(new Error('refused'), { name: o.pickFails })) : Promise.resolve(api.parent)),
    Object, JSON, Math, Date, Array, Promise, Uint8Array, TextEncoder, TextDecoder, Set, String, Number, isFinite, isNaN, parseFloat, setTimeout, RegExp, Error, File: function (parts, name) { return file(name, parts[0]); } };
  win.window = win; win.crypto.subtle = subtle;
  vm.createContext(win);
  vm.runInContext('var crypto=window.crypto,navigator=window.navigator,document=window.document,indexedDB=undefined;', win);
  vm.runInContext(readSrc, win); vm.runInContext(filesSrc, win);
  api.R = win.RORFiles; api.F = win.RORFiles._test; api.doc = doc; api.win = win;
  api.parent = folder('', folderWrites, folderRemoved);
  api.last = () => opened[opened.length - 1];
  api.saved = () => (stored['ror-files'] ? JSON.parse(Buffer.from(stored['ror-files'], 'base64').subarray(12).toString()) : null);
  return api;
}
const rec = (o) => Object.assign({ id: 'f1', name: 'score.pdf', size: 3, source: 'kcb_nice', at: 1, how: 'file', values: {}, inFolder: false }, o);
const oldStore = (list) => Buffer.concat([Buffer.alloc(12), Buffer.from(JSON.stringify(list))]).toString('base64');
const SCORE = 'KCB 신용점수는 742점 입니다', BALANCE = '예금 잔액 5,000,000원';

/* ---------------------------------------------------------------- what is kept, and where */
test('a new record keeps values only: nothing is written to browser storage', async () => {
  const p = setup();
  await p.F.saveRecord(rec({ values: { credit: 742 } }), file('score.pdf', 'RAW'), false);
  assert.deepEqual(p.opfsWrites, []); assert.deepEqual(p.folderWrites, []);
  assert.equal(p.saved().files[0].values.credit, 742);
});
test('with a linked folder and a yes, the original goes into the folder as it is', async () => {
  const p = setup(); await p.F.linkFolder(p.parent);
  await p.F.saveRecord(rec({}), file('score.pdf', 'RAW'), true);
  assert.deepEqual(p.folderWrites, [[FOLDER + '/score.pdf', 'RAW']]);
  assert.equal(p.saved().files[0].inFolder, true);
  await p.F.saveRecord(rec({ id: 'f2' }), file('score.pdf', 'RAW2'), true);
  assert.equal(p.folderWrites[1][0], FOLDER + '/score (2).pdf', 'an original already there is not overwritten');
});
test('a new link makes the records folder and no ROR-vault, no encrypted copy, no manifest.enc', async () => {
  const p = setup(); await p.F.linkFolder(p.parent); await p.F.saveRecord(rec({}), file('a.pdf', 'x'), false);
  assert.deepEqual(p.parent.made, [FOLDER]);
  assert.deepEqual(p.parent.dirs[FOLDER].made, []);
  assert.ok(!p.folderWrites.some(w => /\.enc$/.test(w[0])));
  assert.ok(!/manifest\.enc/.test(filesSrc.replace(/\/\*[\s\S]*?\*\//g, '')), 'the code no longer names a manifest file');
});
test('the saved record holds no words from the document', async () => {
  const p = setup();
  await p.F.saveRecord(rec({ values: { credit: 742 }, from: '신용점수 742', text: '문서 전체', rows: [{ from: '신용' }] }), null, false);
  const saved = JSON.stringify(p.saved());
  assert.ok(!/신용|문서 전체/.test(saved)); assert.ok(/"credit":742/.test(saved));
  assert.deepEqual(Object.keys(p.saved().files[0]).sort(), ['at', 'how', 'id', 'inFolder', 'name', 'size', 'source', 'values']);
});
test('a skipped file is remembered and not offered again', async () => {
  const p = setup(); await p.F.linkFolder(p.parent);
  const dir = p.parent.dirs[FOLDER]; dir.files['old.png'] = new Uint8Array(10); dir.files['new.pdf'] = new Uint8Array(4);
  await p.F.skipFile('old.png', 10);
  assert.equal(p.F.isKnown('old.png', 10), true); assert.equal(p.F.isKnown('new.pdf', 4), false);
  eq((await p.F.scan()).map(f => f.name), ['new.pdf']);
  assert.deepEqual(p.saved().skipped, ['old.png|10']);
});
test('records saved the old way are still listed, and reading one again keeps its browser copy', async () => {
  const old = [{ id: 'fold', name: '원천징수.txt', size: 5, type: 'txt', source: 'hometax_income', at: 5, values: { annualIncome: 5000 }, stored: true }];
  const body = Buffer.concat([Buffer.alloc(12), Buffer.from('총급여 62,400,000')]);
  const p = setup({ stored: { 'ror-files': oldStore(old) }, opfs: { 'fold.enc': new Uint8Array(body) } });
  p.R.open(); await tick();
  assert.ok(text(p.last()).includes('원천징수.txt'));
  assert.ok(text(p.last()).includes('예전에 이 브라우저에 보관한 사본: 1개'));
  await press(p.last(), '다시 읽기'); await tick();
  assert.equal(p.F.last().rows.find(r => r.field === 'annualIncome').value, 6240);
  await p.F.last().save(false); await tick();
  assert.deepEqual(p.opfsRemoved, []); assert.deepEqual(p.opfsWrites, []);
  assert.equal(p.saved().files.length, 1); assert.equal(p.saved().files[0].stored, true); assert.equal(p.saved().files[0].values.annualIncome, 6240);
});
test('deleting a record removes the numbers, never a file in the visitor’s folder', async () => {
  const p = setup(); await p.F.linkFolder(p.parent); await p.F.saveRecord(rec({}), file('score.pdf', 'RAW'), true);
  p.R.open(); await tick(); await press(p.last(), '삭제'); await tick();
  assert.deepEqual(p.saved().files, []); assert.deepEqual(p.folderRemoved, []);
});
test('the backup carries the record list and restore brings it back', () => {
  const dl = onboard.slice(onboard.indexOf('function backupData('), onboard.indexOf('function restoreBackup('));
  assert.ok(dl.includes("files:ls('ror-files')||null"));
  const rs = onboard.slice(onboard.indexOf('function adoptBackup('), onboard.indexOf('function restoreBackup(') + 3000);
  assert.equal(rs.split("ls('ror-files',d.files);").length - 1, 1, 'the plain backup');
  assert.equal(rs.split("ls('ror-files',okFiles(d.files)?d.files:null);").length - 1, 1, 'the locked backup');
});
test('both pages load the reading rules and the picture reader before the vault', () => {
  for (const lang of ['ko', 'en']) {
    const list = /data-load="([^"]+)"/.exec(pages[lang])[1];
    assert.ok(list.indexOf('/assets/ror-read.js') > -1 && list.indexOf('/assets/ror-read.js') < list.indexOf('/assets/ror-files.js'), lang);
    assert.ok(list.indexOf('/assets/ror-ocr.js') > -1 && list.indexOf('/assets/ror-ocr.js') < list.indexOf('/assets/ror-files.js'), lang);
  }
});
test('the Korean catalogue comes from the reading rules: same sources, links and field names', () => {
  const p = setup(), R = require('../../site/assets/ror-read.js');
  eq(p.R.sources.map(s => [s.id, s.feeds, s.url]), R.sources.map(s => [s.id, s.fills, s.url]));
  assert.ok(!/var URLS=/.test(filesSrc), 'one list of links, in ror-read.js');
});

/* ---------------------------------------------------------------- three ways in */
test('pasted text goes through the same reader; the record is named "붙여넣은 글자" and keeps no file', async () => {
  const p = setup();
  p.R.addText(SCORE); await tick();
  const m = p.F.last(); assert.equal(m.rows.find(r => r.field === 'credit').value, 742);
  await m.save(false); await tick();
  assert.equal(p.state.s2.credit, 742);
  const r = p.saved().files[0]; assert.deepEqual([r.name, r.how, r.inFolder, r.source], ['붙여넣은 글자', 'paste', false, 'kcb_nice']);
  assert.ok(!/신용점수는/.test(JSON.stringify(p.stored)));
});
test('without a lock, paste and screenshot lead to making one, and nothing is applied', async () => {
  const p = setup({ key: null });
  p.R.addText(SCORE); p.R.addImage(file('shot.png', 'x'), 'shot.png'); await tick();
  assert.equal(p.setups, 2); assert.equal(p.state.s2, null); assert.deepEqual(p.ocrCalls, []); assert.equal(p.F.last(), null);
});
test('a picture is not read until the visitor says so, and the first time the download is announced', async () => {
  const p = setup({ ocrText: '올크레딧 신용점수 715점' });
  p.R.importFiles([file('shot.png', 'x')]); await tick();
  assert.deepEqual(p.ocrCalls, []);
  assert.match(text(p.last()), /약 \d+MB를 한 번 내려받아야/);
  await press(p.last(), '이 이미지 읽기'); await tick();
  assert.deepEqual(p.ocrCalls, ['shot.png']);
  const row = p.F.last().rows.find(r => r.field === 'credit');
  assert.deepEqual([row.value, row.check], [715, 'image']);
  assert.ok(/숫자를 하나씩 확인/.test(text(p.last())));
  p.R.importFiles([file('shot2.png', 'x')]); await tick();
  assert.ok(!/내려받아야/.test(text(p.last())), 'said once');
});
test('the size the screen announces for the picture reader matches the files this site serves', () => {
  const sources = fs.readFileSync(path.join(SITE, 'assets/ocr/SOURCES.md'), 'utf8');
  const bytes = (name) => +new RegExp('\\| ' + name.replace(/[.\/]/g, '\\$&') + ' \\| (\\d+) \\|').exec(sources)[1];
  /* what one device downloads: the two scripts, one engine file (the largest is counted) and the two language files */
  const total = bytes('tesseract.min.js') + bytes('worker.min.js') + bytes('core/tesseract-core-relaxedsimd-lstm.wasm.js') + bytes('lang/kor.traineddata.gz') + bytes('lang/eng.traineddata.gz');
  const said = +/약 (\d+)MB를 한 번/.exec(filesSrc)[1];
  assert.ok(Math.abs(said - total / 1048576) <= 1, 'screen says ' + said + ' MB, files are ' + (total / 1048576).toFixed(1) + ' MB');
});
test('when the picture cannot be read the confirm screen opens empty with the plain message', async () => {
  const p = setup({ ocrFails: true });
  p.R.addImage(file('shot.png', 'x'), 'shot.png'); await tick(); await press(p.last(), '이 이미지 읽기'); await tick();
  assert.ok(text(p.last()).includes('이 이미지를 읽지 못했어요. 글자를 붙여넣거나 숫자를 직접 적어 주세요.'));
  assert.ok(p.F.last().rows.every(r => r.value === '' || r.value == null));
});
test('a skipped picture from the folder is not offered again', async () => {
  const p = setup(); await p.F.linkFolder(p.parent);
  p.parent.dirs[FOLDER].files['shot.png'] = new Uint8Array(3);
  const found = await p.F.scan(); p.R.importFiles(found, { fromFolder: true }); await tick();
  await press(p.last(), '건너뛰기'); await tick();
  eq(await p.F.scan(), []);
});
test('pasting into the open vault reads a picture or text; pasting elsewhere does nothing', async () => {
  const p = setup(); const ev = (o) => ({ clipboardData: o, preventDefault() {}, target: { tagName: 'DIV' } });
  p.doc.listeners.paste(ev({ items: [], getData: () => SCORE })); await tick();
  assert.equal(p.F.last(), null, 'no vault on screen');
  p.R.open(); await tick();
  p.doc.listeners.paste(ev({ items: [], getData: () => SCORE })); await tick();
  assert.equal(p.F.last().rows.find(r => r.field === 'credit').value, 742);
});

/* ---------------------------------------------------------------- the confirm screen */
const model = (p, textIn, src, how, rows) => p.F.model({ name: 'x', size: 1, how: how || 'file', file: null }, { text: textIn, rows: rows || null }, src);
const row = (m, f) => m.rows.find(r => r.field === f);

test('each value shows the words it came from, as text and never as markup', async () => {
  const p = setup(); const m = model(p, '<img src=x onerror=alert(1)> ' + SCORE, 'kcb_nice');
  const n = p.F.rowNode(row(m, 'credit'), m);
  assert.ok(!/<img/i.test(html(n)), html(n)); assert.ok(text(n).includes('<img src=x onerror=alert(1)>'));
  assert.ok(text(n).includes('읽은 곳:'));
});
test('a file name with markup in it is shown as text', async () => {
  const p = setup(); p.R.importFiles([file('<b onclick=x>.txt', SCORE)]); await tick();
  assert.ok(!/<b onclick/.test(html(p.last())));
});
test('a guess is not applied until the visitor confirms or changes it', async () => {
  const p = setup(), record = '직장가입자 라마바 주식회사 2021.06.01', m = model(p, record, 'nhis_qual');
  assert.equal(row(m, 'tenure').check, 'guess'); assert.ok(row(m, 'tenure').value >= 5);
  eq(m.values(), {});
  m.touch('tenure', 5); eq(m.values(), { tenure: 5 });
  const n = p.F.rowNode(row(model(p, record, 'nhis_qual'), 'tenure'), m);
  assert.ok(text(n).includes('문서를 보고 짐작한 값이에요. 확인해 주세요.'));
  assert.ok(button(n, '네, 맞아요'));
});
test('an existing balance or income can be replaced or added to; other fields only replace', async () => {
  const p = setup({ s2: { deposits: 1000, credit: 700 } });
  const m = model(p, BALANCE + ' ' + SCORE, null);
  assert.equal(row(m, 'deposits').canAdd, true); assert.equal(row(m, 'credit').canAdd, false);
  assert.equal(m.values().deposits, 500);
  m.setMode('deposits', 'add'); assert.equal(m.values().deposits, 1500);
  m.setMode('credit', 'add'); assert.equal(m.values().credit, 742);
  const fresh = model(setup(), BALANCE, 'bank'); assert.equal(row(fresh, 'deposits').canAdd, false, 'nothing to add to');
});
test('the row shows what will change', async () => {
  const p = setup({ s2: { credit: 720 } }); const m = model(p, SCORE, 'kcb_nice');
  assert.ok(/지금 720/.test(text(p.F.rowNode(row(m, 'credit'), m))));
});
test('health and driving answers are not on the confirm screen: the reader offers nothing for them', async () => {
  const p = setup(); const m = model(p, '고혈압 당뇨병 ' + SCORE, null);
  assert.equal(row(m, 'chronicN'), undefined); assert.equal(row(m, 'carYears'), undefined);
  eq(m.rows.map(r => r.field).sort(), ['annualIncome', 'credit', 'deposits', 'derivCoin', 'invest', 'tenure']);
});
test('changing the source reads again but keeps what the visitor typed', async () => {
  const p = setup(); const m = model(p, SCORE + ' ' + BALANCE, 'kcb_nice');
  m.touch('credit', 750); m.setSource('bank');
  assert.equal(row(m, 'credit'), undefined); assert.equal(row(m, 'deposits').value, 500);
  m.setSource(''); assert.equal(row(m, 'credit').value, 750);
});
test('saving applies only confirmed values, merges into Stage 2 and keeps the applied numbers on the record', async () => {
  const p = setup({ s2: { tenure: 4, deposits: 100 } });
  const m = model(p, BALANCE, 'bank'); m.setMode('deposits', 'add');
  await m.save(false); await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(p.state.s2)), { tenure: 4, deposits: 600 });
  assert.deepEqual(p.saved().files[0].values, { deposits: 600 }); assert.equal(p.persisted, 1);
  assert.ok(p.toasts.includes('반영했어요'));
});
test('use previous records computes with what was confirmed, not newest-per-field', async () => {
  const p = setup({ s2: { deposits: 1500 }, stored: { 'ror-files': oldStore([{ id: 'a', name: 'a', at: 1, values: { deposits: 1000 } }, { id: 'b', name: 'b', at: 2, values: { deposits: 500 } }]) } });
  p.R.open(); await tick(); await press(p.last(), '이전 기록 이용하기'); await tick();
  assert.equal(p.state.s2.deposits, 1500); assert.equal(p.computed, 1);
});

/* ---------------------------------------------------------------- guide, integrity, wording */
test('the PDF reader comes only from this site, and nothing in the vault loads from another server', () => {
  const code = filesSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  eq(setup().F.pdfPaths, { main: '/assets/pdf/pdf.min.js', worker: '/assets/pdf/pdf.worker.min.js' });
  assert.ok(!/cdnjs|cloudflare|unpkg|jsdelivr/i.test(code), 'no CDN address');
  assert.ok(!/loadScript\(\s*['"]https?:/.test(code) && !/fetch\(/.test(code) && !/createObjectURL/.test(code), 'no outside script, no fetched worker');
  assert.ok(!/XLSX|xlsx\.full/.test(code), 'the old spreadsheet tool is gone');
});
/* stands in for the browser loading pdf.min.js: the script tag goes on the page, the library appears, onload fires */
function pdfStub(p, pagesText) {
  const seen = { scripts: [], docs: [], asked: [] };
  const lib = { GlobalWorkerOptions: {}, getDocument(opt) { seen.docs.push(opt); return { promise: Promise.resolve({ numPages: pagesText.length, destroy() { seen.destroyed = (seen.destroyed || 0) + 1; return Promise.resolve(); },
    getPage(n) { seen.asked.push(n); return Promise.resolve({ getTextContent: () => Promise.resolve({ items: [{ str: pagesText[n - 1], hasEOL: true }] }) }); } }) }; } };
  p.doc.head.appendChild = (n) => { if (n.tag === 'script') { seen.scripts.push({ src: n.src, type: n.type, integrity: n.integrity }); setTimeout(() => { p.win.pdfjsLib = lib; n.onload(); }, 0); } return n; };
  seen.lib = lib; return seen;
}
test('a PDF is read with the reader from this site: its worker is this site’s file and only the first 30 pages are read', async () => {
  const p = setup(), pagesText = []; for (let n = 1; n <= 40; n++) pagesText.push(n === 2 ? SCORE : n + '쪽');
  const seen = pdfStub(p, pagesText);
  p.R.importFiles([file('report.pdf', '%PDF-1.4 x')]); await tick(); await tick(); await tick();
  eq(seen.scripts, [{ src: '/assets/pdf/pdf.min.js', type: 'module' }]);
  assert.equal(seen.lib.GlobalWorkerOptions.workerSrc, '/assets/pdf/pdf.worker.min.js');
  assert.equal(seen.docs.length, 1);
  const opt = Object.assign({}, seen.docs[0]); delete opt.data;
  eq(opt, { isEvalSupported: false, disableFontFace: true, enableXfa: false, useWasm: false, useWorkerFetch: false });
  assert.equal(seen.asked.length, 30); assert.equal(Math.max(...seen.asked), 30);
  const M = p.F.last(); M.setSource('kcb_nice');
  assert.equal((M.rows.find(r => r.field === 'credit') || {}).value, 742);
  assert.equal(seen.destroyed, 1, 'the document is closed, so the reader lets go of the file');
});
test('when the PDF reader cannot be loaded the confirm screen opens empty with the plain message', async () => {
  const p = setup();
  p.doc.head.appendChild = (n) => { if (n.tag === 'script') setTimeout(() => n.onerror(new Error('net')), 0); return n; };
  p.R.importFiles([file('report.pdf', '%PDF-1.4 x')]); await tick(); await tick();
  assert.match(text(p.last()), /파일 읽기 도구를 불러오지 못했어요/);
});
test('an Excel file is not opened: no tool is loaded, and the screen says to save it as CSV or paste the text', async () => {
  for (const name of ['잔액.xlsx', 'old.xls']) {
    const p = setup(); let readIt = 0;
    p.R.importFiles([{ name, size: 2000, type: '', arrayBuffer() { readIt++; return Promise.resolve(new ArrayBuffer(8)); } }]); await tick(); await tick();
    assert.equal(readIt, 0, name + ' is not read');
    assert.equal(all(p.doc.head).filter(n => n.tag === 'script').length, 0);
    assert.ok(text(p.last()).includes('엑셀 파일은 여기서 읽지 못해요. CSV로 저장해서 넣거나 글자를 붙여넣어 주세요.'));
  }
});
test('Excel is no longer among the file kinds the vault offers, scans for, or lists for a Korean source', async () => {
  const code = filesSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(code, /inp\.accept=images\?'image\/png,image\/jpeg,image\/webp':'\.pdf,\.csv,\.json,\.txt,\.xml,\.png,\.jpg,\.jpeg,\.webp'/);
  const p = setup(); await p.F.linkFolder(p.parent);
  const dir = p.parent.dirs[FOLDER]; dir.files['a.xlsx'] = new Uint8Array(4); dir.files['b.xls'] = new Uint8Array(4); dir.files['c.csv'] = new Uint8Array(4);
  eq((await p.F.scan()).map(f => f.name), ['c.csv']);
  p.R.sources.forEach(s => assert.ok(s.types.indexOf('xlsx') < 0 && s.types.indexOf('xls') < 0, s.id));
  for (const s of p.R.sources) assert.ok(!/엑셀/.test(s.how), s.id + ' no longer tells the visitor to save as Excel');
});
test('the provider list opens each official page in a new tab without an opener', async () => {
  const p = setup(); p.R.cert(); await tick();
  const go = all(p.last()).filter(x => x.tag === 'button' && text(x) === '새 탭에서 열기');
  assert.ok(go.length >= 10); go[0].onclick();
  assert.equal(p.winOpened[0][0], 'https://www.hometax.go.kr/'); assert.match(p.winOpened[0][2], /noopener/); assert.match(p.winOpened[0][2], /noreferrer/);
  assert.ok(all(p.last()).some(x => x.tag === 'button' && text(x) === '앱에서 받기'), 'a source without a page says to use the app');
});
test('the vault says where the records stay and offers the three ways in', async () => {
  const p = setup(); p.R.open(); await tick();
  assert.ok(text(p.last()).includes('기록 원본은 내 폴더에 그대로 두세요. 이 기기 안에서 읽고, 확인한 숫자만 남겨요.'));
  ['파일 넣기', '글자 붙여넣기', '화면 캡처 넣기'].forEach(b => assert.ok(button(p.last(), b), b));
});
test('new wording gives no advice and promises nothing', () => {
  const ko = filesSrc.slice(filesSrc.indexOf('var X = KO ? {'), filesSrc.indexOf('  } : {', filesSrc.indexOf('var X = KO ? {'))) + readSrc;
  assert.ok(!/추천|권장|하셔야|해야 합니다|유리|불리|보장/.test(ko));
});

/* ---------------------------------------------------------------- limits, bad input, review findings carried over */
test('deleting a record: the screen says the applied numbers stay in Stage 2', async () => {
  const p = setup(); await p.F.saveRecord(rec({ values: { credit: 742 } }), null, false);
  p.R.open(); await tick();
  assert.match(text(p.last()), /이미 반영한 숫자는 2단계에서 직접 바꿀 때까지 남아요/);
});
test('coming back to the tab does not replace a confirm screen that is open', async () => {
  const p = setup(); await p.F.linkFolder(p.parent);
  p.parent.dirs[FOLDER].files['new.txt'] = new Uint8Array(Buffer.from('신용점수 701점'));
  p.R.cert(); await tick();
  const go = all(p.last()).find(x => x.tag === 'button' && /\bnv sm\b/.test(x.className)); assert.ok(go, 'a provider button'); go.onclick();
  p.R.addText(SCORE); await tick();
  const before = p.opened.length, m = p.F.last();
  p.doc.listeners.visibilitychange(); await tick(); await tick();
  assert.equal(p.opened.length, before, 'no new screen'); assert.equal(p.F.last(), m);
  p.R.open(); await tick(); const n = p.opened.length;
  p.doc.listeners.visibilitychange(); await tick(); await tick();
  assert.ok(p.opened.length > n, 'on the vault screen the new download is picked up');
});
test('reset drops the cached list, and restore and lock call it', async () => {
  const p = setup(); await p.F.saveRecord(rec({ name: 'old.pdf' }), null, false);
  p.stored['ror-files'] = oldStore({ files: [rec({ id: 'r9', name: 'restored.pdf' })], skipped: [] });
  p.R.reset(); p.R.open(); await tick();
  assert.match(text(p.last()), /restored\.pdf/); assert.ok(!/old\.pdf/.test(text(p.last())));
  const rs = onboard.slice(onboard.indexOf('function adoptBackup('), onboard.indexOf('function restoreBackup(') + 3000);
  assert.match(rs, /RORFiles\.reset\(\)/);
  assert.match(onboard.slice(onboard.indexOf('function vaultLock('), onboard.indexOf('function vaultLock(') + 400), /RORFiles\.reset\(\)/);
});
test('a restored record list is taken only when it is a base64 string, and a bad stored one does not stop the vault', async () => {
  const rs = onboard.slice(onboard.indexOf('function adoptBackup('), onboard.indexOf('function restoreBackup(') + 3000);
  assert.ok(!rs.includes("if(d.files)ls('ror-files',d.files);"), 'not written unchecked');
  assert.equal(rs.split('okFiles(d.files)').length - 1, 2);
  const p = setup({ stored: { 'ror-files': 12345 } });
  assert.doesNotThrow(() => p.R.open()); await tick();
  assert.match(text(p.last()), /아직 넣은 기록이 없어요/);
});
test('a stored list with broken entries shows the good ones and nothing else', async () => {
  const raw = '{"files":[null,7,{"name":5},{"id":"a","name":"ok.pdf","at":1,"values":{"constructor":1,"credit":700,"deposits":"x"}}],"skipped":[3,"a|1"]}';
  const p = setup({ stored: { 'ror-files': Buffer.concat([Buffer.alloc(12), Buffer.from(raw)]).toString('base64') } });
  p.R.open(); await tick();
  const t = text(p.last());
  assert.match(t, /ok\.pdf/); assert.match(t, /신용점수 700/); assert.ok(!/constructor|function/.test(t));
  eq(p.R.manifest(), [{ id: 'a', name: 'ok.pdf', size: 0, source: null, at: 1, how: 'file', values: { credit: 700 }, inFolder: false }]);
});
test('a file too large to read is refused before it is opened', async () => {
  const p = setup(); let readIt = 0;
  p.R.importFiles([{ name: 'big.pdf', size: 60 * 1024 * 1024, type: '', arrayBuffer() { readIt++; return Promise.resolve(new ArrayBuffer(0)); } }]); await tick();
  assert.equal(readIt, 0); assert.match(text(p.last()), /파일이 너무 커서 여기서 읽지 못해요/);
  assert.equal(p.F.limits.pdf, 50 * 1024 * 1024); assert.equal(p.F.limits.sheet, 10 * 1024 * 1024); assert.equal(p.F.limits.text, 2 * 1024 * 1024); assert.equal(p.F.limits.chars, 500000);
});
test('only the first part of a very long text is read', async () => {
  const p = setup();
  p.R.addText('x'.repeat(500001) + ' ' + SCORE); await tick();
  assert.equal((p.F.last().rows.find(r => r.field === 'credit') || {}).value || '', '');
});
test('copying the original into the folder is off until the visitor ticks it', async () => {
  const p = setup(); await p.F.linkFolder(p.parent);
  p.R.importFiles([file('score.txt', SCORE)]); await tick(); await tick();
  const box = all(p.last()).find(x => x.tag === 'input' && x.type === 'checkbox'); assert.ok(box, 'the copy box');
  assert.equal(!!box.checked, false);
});
test('a negative number typed on the confirm screen is not applied', async () => {
  const p = setup();
  p.R.addText(BALANCE); await tick();
  const m = p.F.last(); m.touch('deposits', '-50');
  assert.equal(m.values().deposits, undefined);
  m.touch('deposits', '250'); assert.equal(m.values().deposits, 250);
});
test('our CSV parser keeps commas, quotes and line breaks inside quoted cells, counts the separator outside quotes, and stops at the row limit', () => {
  const { F } = setup();
  eq(F.csvRows('거래일시,적요,잔액\r\n2026.11.30,"커피, 차","2,500,100"\r\n2026.11.15,"그가 ""안녕""",1800\n2026.11.01,"두\n줄",1000\n'),
    [['거래일시', '적요', '잔액'], ['2026.11.30', '커피, 차', '2,500,100'], ['2026.11.15', '그가 "안녕"', '1800'], ['2026.11.01', '두\n줄', '1000']]);
  eq(F.csvRows('a;b;c\n1;"x;y";3'), [['a', 'b', 'c'], ['1', 'x;y', '3']]);
  eq(F.csvRows('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  eq(F.csvRows(''), []);
  eq(F.csvRows('a,b\r1,2\r3,4'), [['a', 'b'], ['1', '2'], ['3', '4']]);
  assert.equal(F.csvRows(new Array(F.limits.rows + 500).join('1,2\n')).length, F.limits.rows);
});
test('adding a CSV file reads it without loading any script, with or without a byte-order mark', async () => {
  const csv = '거래일시,적요,잔액\n2026.11.30,급여,"25,001,000"\n2026.11.01,이체,"10,000,000"\n';
  for (const bytes of [Buffer.from('﻿' + csv), new TextEncoder().encode(csv)]) {
    const p = setup();
    p.R.importFiles([file('거래내역.csv', new Uint8Array(bytes))]); await tick(); await tick();
    assert.equal(all(p.doc.head).filter(n => n.tag === 'script').length, 0, 'no reader script is fetched for a CSV');
    const M = p.F.last();
    assert.equal(M.src && M.src.id, 'bank', 'the source is recognised');
    assert.equal((M.rows.find(r => r.field === 'deposits') || {}).value, 2500);
  }
});
test('a file that is not opened (Excel, or over the size limit) is not offered for copying into the folder either', async () => {
  for (const f of [{ name: '잔액.xlsx', size: 2000 }, { name: 'big.pdf', size: 60 * 1024 * 1024 }]) {
    const p = setup(); await p.F.linkFolder(p.parent); let readIt = 0;
    p.R.importFiles([Object.assign({ type: '', arrayBuffer() { readIt++; return Promise.resolve(new ArrayBuffer(8)); } }, f)]); await tick(); await tick();
    assert.equal(all(p.last()).filter(x => x.tag === 'input' && x.type === 'checkbox').length, 0, f.name + ': no copy box');
    await press(p.last(), '2단계에 반영'); await tick();
    assert.equal(readIt, 0, f.name + ' is never read'); assert.deepEqual(p.folderWrites, []);
  }
});
test('a folder that cannot be linked is said so; closing the picker says nothing', async () => {
  const p = setup({ pickFails: 'NotAllowedError' });
  p.R.open(); await tick(); await press(p.last(), '폴더 연결'); await tick();
  assert.ok(p.toasts.some(t => /그 폴더는 연결하지 못했어요/.test(t)), 'toasts: ' + p.toasts.join(' | '));
  const q = setup({ pickFails: 'AbortError' });
  q.R.open(); await tick(); await press(q.last(), '폴더 연결'); await tick();
  assert.deepEqual(q.toasts, []);
});
test('the folder hint does not send the visitor to a folder browsers refuse', async () => {
  const p = setup(); p.R.open(); await tick();
  const t = text(p.last());
  assert.ok(!/\(예: 문서\)/.test(t)); assert.match(t, /문서 안의 새 폴더/);
});
test('a PDF with text but no values points to a screenshot', async () => {
  const p = setup();
  p.win.pdfjsLib = { GlobalWorkerOptions: {}, getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: () => Promise.resolve({ getTextContent: () => Promise.resolve({ items: [{ str: '이 문서는 견본입니다. 각 칸의 설명은 다음 쪽을 보세요. '.repeat(3), hasEOL: true }] }) }) }) }) };
  p.R.importFiles([file('sample.pdf', '%PDF-1.4 x')]); await tick(); await tick(); await tick();
  assert.match(text(p.last()), /숫자가 그림 안에 있다면 그 화면을 캡처/);
});

/* ---------------------------------------------------------------- this site's English page */
test('the English page keeps its general catalogue and rules, and gains paste, screenshot and the same safeguards', async () => {
  const p = setup({ lang: 'en' });
  assert.ok(p.R.sources.some(s => s.id === 'bureau')); assert.ok(!p.R.sources.some(s => s.id === 'kcb_nice'));
  p.R.addText('credit score: 742'); await tick();
  assert.equal(p.F.last().rows.find(r => r.field === 'credit').value, 742);
  p.R.open(); await tick();
  ['Add files manually', 'Paste text', 'Add a screenshot'].forEach(b => assert.ok(button(p.last(), b), b));
  assert.match(text(p.last()), /RORLabs records/); assert.ok(!/StayWith/.test(filesSrc));
});

test('the privacy policy says how records are read: on the device, numbers and file name kept, tools from this site', () => {
  const privacy = read('privacy.html');
  assert.match(privacy, /<li>2단계에서 더 넣은 정보:[^<]*파일, 붙여 넣은 글, 화면 캡처로 넣은 기록은 내 기기에서 읽고 서버로 보내지 않아요\.[^<]*확인한 숫자와 파일 이름만[^<]*원본 파일은[^<]*요청할 때만[^<]*PDF와 화면 캡처를 읽는 도구는 이 사이트에서 내려받아요\.<\/li>/);
  assert.ok(!/<td>[^<]*cdnjs/.test(privacy), 'cdnjs is no longer among the companies that deliver something');
  assert.ok(!/<td>[^<]*(Google Fonts|jsDelivr)/.test(privacy), 'fonts and icons come from this site since 2026-12-21');
  assert.ok(privacy.includes('「' + FOLDER + '」'), 'the folder is called what the screen calls it');
  assert.match(privacy, /기록 읽기에 대한 내용은 2026년 12월 6일에 고쳤어요/);
  assert.ok(!/[—–]/.test(privacy.replace(/<[^>]*>/g, ' ')));
});

test('restoring a locked backup never leaves a record list from another lock behind', () => {
  const rs = onboard.slice(onboard.indexOf('function adoptBackup('), onboard.indexOf('function restoreBackup(') + 3000);
  const vault = rs.slice(rs.indexOf('function adoptBackup('), rs.indexOf('function restoreBackup('));
  /* the list in the browser is locked with the old key: with the vault replaced it can never be opened, so it goes, and the cached copy with it */
  assert.match(vault, /ls\('ror-files',okFiles\(d\.files\)\?d\.files:null\);if\(window\.RORFiles&&window\.RORFiles\.reset\)window\.RORFiles\.reset\(\);/);
});
