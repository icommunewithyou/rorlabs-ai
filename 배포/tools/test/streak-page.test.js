/* Run: node --test tools/test — the page part of ror-streak.js, and where it meets the list (ror-actions.js),
   the weekly summary (ror-week.js) and the backup (ror-onboard.js). Each file runs for real against a small stand-in for the page. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../../site/assets/ror-streak.js');

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8').replace(/\r\n/g, '\n');
const onboard = read('assets/ror-onboard.js');
const plain = (x) => JSON.parse(JSON.stringify(x));   /* the page modules run in their own realm: compare by value */
const DAY = 86400000;
const WK = () => S.weekOf(Date.now());
const back = (n) => new Date(Date.parse(WK() + 'T00:00:00Z') - n * 7 * DAY).toISOString().slice(0, 10);
const byId = (id) => S.REPEATS.find((r) => r.id === id);
const AREA_FIRST = (area) => S.REPEATS.find((r) => r.area === area);

/* ---- a small stand-in for the DOM: enough for el(), innerHTML, links and buttons */
function node(tag, cls, html) {
  const n = { tag, className: cls || '', children: [], attrs: {}, style: {}, hidden: false, _html: html == null ? '' : String(html),
    get innerHTML() { return this._html; }, set innerHTML(v) { this._html = String(v); this.children = []; },
    appendChild(c) { if (c) { this.children.push(c); c.parent = this; } return c; },
    insertBefore(c, ref) { const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); if (c) c.parent = this; return c; },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; }, querySelector() { return null; },
    set textContent(v) { this._html = String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;'); this.children = []; }, get textContent() { return text(this); } };
  return n;
}
const html = (n) => !n ? '' : '<' + n.tag + (n.href ? ' href="' + n.href + '"' : '') + (n.rel ? ' rel="' + n.rel + '"' : '') + (n.target ? ' target="' + n.target + '"' : '') + '>' + n.innerHTML + n.children.map(html).join('') + '</' + n.tag + '>';
const text = (n) => html(n).replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const all = (n, out) => { out = out || []; if (n) { out.push(n); n.children.forEach((c) => all(c, out)); } return out; };
const buttons = (n) => all(n).filter((x) => x.tag === 'button');
const press = (n, label) => { const b = buttons(n).find((x) => text(x) === label); assert.ok(b, 'button ' + label + ' in: ' + text(n)); b.onclick(); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* files: which page scripts run, in this order, in one window */
function setup(o) {
  o = o || {};
  const store = plain(o.stored || {}), toasts = [], stories = [], opened = [], keep = { n: 0 }, nav = node('div');
  const state = Object.assign({ s1: null, s2: null, r1: null, r2: null, list: [], vault: null, plain: false, locked: false }, o.state);
  const I = { state, el: node, esc, toast: (m) => toasts.push(m), close() {},
    T: { addDone: '내 할 일에 담았어요', addDup: '이미 담겨 있어요', listTitle: '내 할 일', listEmpty: '아직 담은 것이 없어요.', listNote: '이 목록은 이 브라우저에만 저장돼요.', listBtn: '할 일', restored: '되살렸어요' },
    open(build) { const m = node('div', 'ob-m'); opened.push(m); build(m); return m; },
    ls(k, v) { if (v === undefined) return store[k] === undefined ? null : plain(store[k]); if (v === null) delete store[k]; else store[k] = plain(v); },
    sealed: { get: () => [], update: (name, fn) => Promise.resolve(fn([])), wipe() {} }, api: () => Promise.resolve({ items: [] }) };
  const doc = { documentElement: { lang: o.lang || 'ko' }, visibilityState: 'visible', head: { appendChild() {} }, addEventListener() {}, dispatchEvent() {},
    querySelector: (q) => (q === '.nav .wrap' ? nav : null), createElement: () => ({}) };
  const win = { document: doc, location: { hash: '', pathname: '/', search: '' }, history: { replaceState() {} }, setTimeout, clearTimeout,
    RORLabs: { _: I, openStories: (i, vs, opts) => stories.push({ vs, opts }), openUnlock() {} } };
  if (o.keep !== false) win.RORKeep = { changed: () => { keep.n++; } };
  win.window = win;
  vm.createContext(win);
  for (const f of o.files || ['ror-streak.js']) vm.runInContext(read('assets/' + f), win, { filename: f });
  return { win, I, state, store, toasts, stories, opened, keep, nav, St: win.RORStreak, last: () => opened[opened.length - 1] };
}
const SCORE = (top) => ({ idx: 500, top: top || ['M5', 'M1'], mi: {}, version: '1' });
const doneNow = (title) => ({ id: '', kind: 'note', title: title || 'x', note: '', area: '', added: Date.now(), done: true, doneAt: Date.now() });

/* ---------------- RORStreak on the page */
test('get(): a broken stored record reads as the empty one; nothing is written for it', () => {
  const p = setup({ stored: { 'ror-streak': 'x' }, keep: false });
  assert.deepEqual(plain(p.St.get()), { weeks: [], best: 0, badges: [], goal: null, past: [], kept: null });
});

test('onListChange: a list item done this week fills this week, saves it, and tells the locked copy once', () => {
  const p = setup();
  p.St.onListChange([doneNow()]);
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
  assert.equal(p.store['ror-streak'].best, 1);
  const n = p.keep.n;
  assert.ok(n >= 1, 'RORKeep.changed was called');
  p.St.onListChange([doneNow()]);
  assert.equal(p.keep.n, n, 'nothing changed: no new save, no new call');
  p.St.onListChange([]);
  assert.deepEqual(p.store['ror-streak'].weeks, [], 'undone in the same week: the week is open again');
  assert.equal(p.keep.n, n + 1);
});

test('onListChange without RORKeep on the page does not throw', () => {
  const p = setup({ keep: false });
  p.St.onListChange([doneNow()]);
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
});

test('a badge earned shows a toast once', () => {
  const p = setup({ stored: { 'ror-streak': { weeks: [back(3), back(2), back(1)], best: 3 } } });
  p.St.onListChange([doneNow()]);
  assert.deepEqual(p.store['ror-streak'].badges, [4]);
  assert.equal(p.toasts.length, 1);
  assert.match(p.toasts[0], /4주/);
  p.St.onListChange([doneNow('y'), doneNow()]);
  assert.equal(p.toasts.length, 1);
  const en = setup({ lang: 'en', stored: { 'ror-streak': { weeks: [back(3), back(2), back(1)], best: 3 } } });
  en.St.onListChange([doneNow()]);
  assert.match(en.toasts[0], /4-week badge/);
  assert.ok(!/[가-힣]/.test(en.toasts[0]));
});

test('goal(): settles first, so last week’s goal is in past before this week’s is picked', () => {
  const first = AREA_FIRST('M5');
  const p = setup({ stored: { 'ror-streak': { weeks: [back(1)], best: 1, goal: { wk: back(1), id: first.id, doneAt: 5, skipped: [] } } } });
  const g = p.St.goal(['M5']);
  const s = p.store['ror-streak'];
  assert.deepEqual(s.past, [{ wk: back(1), id: first.id }]);
  assert.equal(s.goal.wk, WK());
  assert.notEqual(s.goal.id, first.id, 'a goal of the last 4 weeks is skipped');
  assert.equal(g.repeat.id, s.goal.id);
  assert.equal(g.done, false);
  assert.equal(g.filled, false);
  assert.equal(g.count, 1, 'last week still counts while this week is open');
  assert.equal(plain(p.St.goal(['M5'])).repeat.id, g.repeat.id, 'the same goal all week');
});

test('goal(): follows the biggest area; "filled" says whether a list item filled the week', () => {
  const p = setup({ state: { list: [doneNow()] } });
  const g = p.St.goal(['M6']);
  assert.equal(g.repeat.area, 'M6');
  assert.equal(g.done, false);
  assert.equal(g.filled, true);
  assert.equal(g.count, 1);
  assert.deepEqual(Object.keys(g).sort(), ['count', 'done', 'filled', 'repeat']);
});

test('markGoal and swapGoal: done fills the week, undone empties it again, swap picks another', () => {
  const p = setup();
  const g = p.St.goal(['M5']);
  p.St.markGoal(true);
  assert.ok(p.store['ror-streak'].goal.doneAt > 0);
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
  const d = p.St.goal(['M5']);
  assert.equal(d.done, true); assert.equal(d.filled, true); assert.equal(d.count, 1);
  p.St.markGoal(false);
  assert.equal(p.store['ror-streak'].goal.doneAt, 0);
  assert.deepEqual(p.store['ror-streak'].weeks, []);
  p.St.swapGoal(['M5']);
  const s = p.St.goal(['M5']);
  assert.notEqual(s.repeat.id, g.repeat.id);
  assert.deepEqual(p.store['ror-streak'].goal.skipped, [g.repeat.id]);
});

test('a page load that only rolls the week over saves quietly: the locked copy is not woken', () => {
  const first = AREA_FIRST('M5');
  const p = setup({ files: ['ror-streak.js', 'ror-actions.js'], stored: { 'ror-streak': { weeks: [back(1)], best: 1, goal: { wk: back(1), id: first.id, doneAt: 5, skipped: [] } } } });
  assert.deepEqual(p.store['ror-streak'].past, [{ wk: back(1), id: first.id }], 'rolled over on load');
  assert.equal(p.store['ror-streak'].goal, null);
  assert.equal(p.keep.n, 0, 'no RORKeep.changed on load');
  p.St.goal(['M5']);
  assert.equal(p.store['ror-streak'].goal.wk, WK());
  assert.equal(p.keep.n, 0, 'picking the goal for the summary is not a change by the visitor');
  p.St.markGoal(true);
  assert.equal(p.keep.n, 1, '"했어요" wakes it');
});

test('goal(): an open goal no longer offered is picked again; a done one shows as done, with no source', async () => {
  const open = setup({ stored: { 'ror-streak': { goal: { wk: WK(), id: 'r-gone', doneAt: 0, skipped: [] } } } });
  const g = open.St.goal(['M5']);
  assert.ok(g && byId(g.repeat.id), 'a goal that is offered');
  assert.equal(open.store['ror-streak'].goal.id, g.repeat.id);
  const p = await summary({ state: { r1: SCORE(['M5']), plain: true }, stored: { 'ror-streak': { weeks: [WK()], best: 1, goal: { wk: WK(), id: 'r-gone', doneAt: Date.now() - 1000, skipped: [] } } } });
  assert.equal(p.hold, true);
  const t = text(p.bd);
  assert.ok(t.includes('이번 주 목표를 했어요') && t.includes('이번 주 채웠어요') && t.includes('연속 1주'), t);
  assert.ok(!t.includes('출처') && !html(p.bd).includes('href='), 'no source link');
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
  assert.deepEqual(buttons(p.bd).map(text), ['아직이에요']);
  press(p.bd, '아직이에요');
  assert.ok(byId(p.store['ror-streak'].goal.id), 'picked again from the offered goals');
  assert.deepEqual(p.store['ror-streak'].weeks, []);
  assert.deepEqual(buttons(p.bd).map(text), ['했어요', '다른 일로']);
  const en = setup({ lang: 'en', stored: { 'ror-streak': { goal: { wk: WK(), id: 'r-gone', doneAt: Date.now() - 1000, skipped: [] } } } });
  assert.equal(en.St.goal(['M5']).repeat.en, 'You did this week’s goal');
});

test('line(): streak, longest and badges in both languages', () => {
  const p = setup({ stored: { 'ror-streak': { weeks: [back(4), back(3), back(2), back(1)], best: 6, badges: [4] } } });
  assert.equal(p.St.line(true), '연속 4주 · 가장 길었던 기록 6주 · 4주 배지');
  assert.equal(p.St.line(false), '4-week streak · Longest: 6 weeks · 4-week badge');
  const q = setup();
  assert.equal(q.St.line(true), '연속 0주 · 가장 길었던 기록 0주');
  assert.equal(q.St.line(false), '0-week streak · Longest: 0 weeks');
  const r = setup({ stored: { 'ror-streak': { weeks: [back(1)], best: 1, badges: [4, 12] } } });
  assert.equal(r.St.line(false), '1-week streak · Longest: 1 week · 4-week badge, 12-week badge');
  assert.equal(r.St.line(true), '연속 1주 · 가장 길었던 기록 1주 · 4주 배지, 12주 배지');
});

test('adopt(): weeks are joined, nothing is lost; no streak in the backup leaves the record as it was', () => {
  const p = setup({ stored: { 'ror-streak': { weeks: [back(5), back(4)], best: 2, badges: [] } } });
  const before = plain(p.store['ror-streak']);
  p.St.adopt(undefined); p.St.adopt(null);
  assert.deepEqual(p.store['ror-streak'], before);
  p.St.adopt({ weeks: [back(3), back(2)], best: 7, badges: [4] });
  assert.deepEqual(p.store['ror-streak'].weeks, [back(5), back(4), back(3), back(2)]);
  assert.equal(p.store['ror-streak'].best, 7);
  assert.deepEqual(p.store['ror-streak'].badges, [4]);
});

test('the streak module sends nothing anywhere', () => {
  const src = read('assets/ror-streak.js');
  assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|I\.api\(|\.api\(|WebSocket/.test(src));
  assert.ok(!src.includes('console.log'));
});

/* ---------------- the list (ror-actions.js) */
test('ticking a list item tells RORStreak, and this week is stored', () => {
  const p = setup({ files: ['ror-streak.js', 'ror-actions.js'] });
  p.win.RORActions.addNote('글 제목', '');
  p.win.RORActions.openList();
  press(p.last(), '했어요');
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
  assert.match(text(p.last()), /연속 1주 · 가장 길었던 기록 1주/);
  press(p.last(), '아직이에요');
  assert.deepEqual(p.store['ror-streak'].weeks, []);
});

/* the list window's rows, by title: its buttons */
const rowOf = (m, title) => all(m).find((x) => x.tag === 'li' && text(x).startsWith(title));
const pressIn = (m, title, label) => { const li = rowOf(m, title); assert.ok(li, 'row ' + title + ' in: ' + text(m)); press(li, label); };

test('deleting a done item keeps this week filled, even after another item is ticked and unticked', () => {
  const p = setup({ files: ['ror-streak.js', 'ror-actions.js'] });
  p.win.RORActions.addNote('첫째', '');
  p.win.RORActions.addNote('둘째', '');
  p.win.RORActions.openList();
  pressIn(p.last(), '첫째', '했어요');
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
  const n = p.keep.n;
  pressIn(p.last(), '첫째', '×');
  assert.equal(p.state.list.length, 1);
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()], 'the deleted item still fills the week');
  assert.deepEqual(p.store['ror-streak'].kept, { wk: WK(), n: 1 });
  assert.equal(p.keep.n, n + 1, 'the locked copy hears of it');
  pressIn(p.last(), '둘째', '했어요');
  pressIn(p.last(), '둘째', '아직이에요');
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
  assert.match(text(p.last()), /연속 1주/);
});

test('deleting an open item, or one done in an earlier week, keeps nothing', () => {
  const old = Object.assign(doneNow('지난주'), { doneAt: Date.parse(back(1) + 'T12:00:00Z') });
  const p = setup({ files: ['ror-streak.js', 'ror-actions.js'], state: { list: [old] } });
  p.win.RORActions.addNote('열린 일', '');
  p.win.RORActions.openList();
  pressIn(p.last(), '열린 일', '×');
  pressIn(p.last(), '지난주', '×');
  assert.equal(p.state.list.length, 0);
  assert.deepEqual(plain(p.St.get()).kept, null);
  assert.deepEqual(plain(p.St.get()).weeks, []);
});

test('unticking an item still on the list opens the week again when nothing else fills it', () => {
  const p = setup({ files: ['ror-streak.js', 'ror-actions.js'] });
  p.win.RORActions.addNote('하나', '');
  p.win.RORActions.openList();
  pressIn(p.last(), '하나', '했어요');
  pressIn(p.last(), '하나', '아직이에요');
  assert.deepEqual(p.store['ror-streak'].weeks, []);
  assert.equal(p.store['ror-streak'].kept, null);
});

test('the list window shows the streak line first, escaped, in English on the English page', () => {
  const p = setup({ files: ['ror-streak.js', 'ror-actions.js'], stored: { 'ror-streak': { weeks: [back(1)], best: 3, badges: [] } } });
  p.win.RORActions.openList();
  const body = p.last().children[0];
  assert.match(text(body), /^내 할 일 연속 1주 · 가장 길었던 기록 3주/);
  const en = setup({ lang: 'en', files: ['ror-streak.js', 'ror-actions.js'] });
  en.win.RORActions.openList();
  assert.match(text(en.last()), /0-week streak · Longest: 0 weeks/);
});

test('without RORStreak the list still works', () => {
  const p = setup({ files: ['ror-actions.js'] });
  p.win.RORActions.addNote('글 제목', '');
  p.win.RORActions.openList();
  press(p.last(), '했어요');
  assert.equal(p.state.list[0].done, true);
  assert.equal(p.store['ror-streak'], undefined);
});

/* ---------------- the weekly summary (ror-week.js) */
async function summary(o) {
  const p = setup(Object.assign({ files: ['ror-streak.js', 'ror-actions.js', 'ror-week.js'] }, o));
  await p.win.RORWeek.open();
  const st = p.stories[p.stories.length - 1];
  const i = st.vs.findIndex((v) => v.card.goal || v.card.k === '이번 주 목표' || v.card.k === 'This week’s goal');
  const bd = node('div', 'ob-stb');
  const v = st.vs[i];
  bd.innerHTML = '<div class="ob-stv">' + v.v + '</div><div class="ob-stt">' + v.t + '</div><div class="ob-std">' + v.d + '</div>';
  const hold = st.opts.decorate(v, bd, () => { p.nexts = (p.nexts || 0) + 1; });
  return Object.assign(p, { st, v, bd, hold });
}

test('summary: an open goal shows the streak, its source as a link, the no-change note, "했어요" and "다른 일로"', async () => {
  const p = await summary({ state: { r1: SCORE(['M5']), plain: true } });
  const goal = byId(p.store['ror-streak'].goal.id);
  assert.equal(goal.area, 'M5');
  assert.equal(p.hold, true);
  const t = text(p.bd);
  assert.ok(t.includes('연속 0주') && t.includes(goal.ko) && t.includes('출처: ' + goal.org), t);
  assert.ok(t.includes('이건 지수를 바꾸지 않아요.'));
  assert.ok(html(p.bd).includes('href="' + goal.url + '"') && html(p.bd).includes('rel="noopener"') && html(p.bd).includes('target="_blank"'));
  assert.deepEqual(buttons(p.bd).map(text), ['했어요', '다른 일로']);
  assert.ok(!t.includes('이번 주 채웠어요'));
});

test('summary: "했어요" stores the time on the goal, and the card shows "이번 주 채웠어요" and "아직이에요"', async () => {
  const p = await summary({ state: { r1: SCORE(['M5']), plain: true } });
  press(p.bd, '했어요');
  assert.ok(p.store['ror-streak'].goal.doneAt > 0);
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
  assert.equal(p.state.list.length, 0, 'the goal never goes on the list');
  const t = text(p.bd);
  assert.ok(t.includes('이번 주 채웠어요') && t.includes('연속 1주'), t);
  assert.deepEqual(buttons(p.bd).map(text), ['아직이에요']);
  press(p.bd, '아직이에요');
  assert.equal(p.store['ror-streak'].goal.doneAt, 0);
  assert.deepEqual(buttons(p.bd).map(text), ['했어요', '다른 일로']);
});

test('summary: a week filled by a list item says so while the goal is still open', async () => {
  const p = await summary({ state: { r1: SCORE(['M5']), plain: true, list: [doneNow()] } });
  const t = text(p.bd);
  assert.ok(t.includes('이번 주 채웠어요') && t.includes('연속 1주'), t);
  assert.deepEqual(buttons(p.bd).map(text), ['했어요', '다른 일로']);
});

test('summary: "다른 일로" shows another goal from the same rules', async () => {
  const p = await summary({ state: { r1: SCORE(['M5']), plain: true } });
  const before = p.store['ror-streak'].goal.id;
  press(p.bd, '다른 일로');
  const after = p.store['ror-streak'].goal.id;
  assert.notEqual(after, before);
  assert.ok(text(p.bd).includes(byId(after).ko));
  assert.ok(!text(p.bd).includes(byId(before).ko));
});

test('summary in English: the goal card words', async () => {
  const p = await summary({ lang: 'en', state: { r1: SCORE(['M5']), plain: true } });
  const goal = byId(p.store['ror-streak'].goal.id);
  const t = text(p.bd);
  assert.ok(t.includes('0-week streak') && t.includes(goal.en) && t.includes('Source: ') && t.includes('This doesn’t change your index.'), t);
  assert.deepEqual(buttons(p.bd).map(text), ['Done', 'Something else']);
  press(p.bd, 'Done');
  assert.ok(text(p.bd).includes('This week is done'));
  assert.deepEqual(buttons(p.bd).map(text), ['Not yet']);
});

test('summary without a score: examples only, no goal is picked, but a ticked item is still recorded', async () => {
  const p = setup({ files: ['ror-streak.js', 'ror-actions.js', 'ror-week.js'] });
  await p.win.RORWeek.open();
  const vs = p.stories[0].vs;
  assert.ok(vs.every((v) => v.card.ex));
  const ex = vs.find((v) => v.card.k === '이번 주 목표');
  assert.equal(ex.v, '연속 3주');
  assert.ok(!p.store['ror-streak'] || !p.store['ror-streak'].goal, 'no goal stored for an example');
  p.win.RORActions.addNote('글 제목', '');
  p.win.RORActions.openList();
  press(p.last(), '했어요');
  assert.deepEqual(p.store['ror-streak'].weeks, [WK()]);
});

/* ---------------- the backup and delete-all (ror-onboard.js) */
function fnBody(src, name) {
  const i = src.indexOf('function ' + name + '(');
  assert.ok(i >= 0, name + ' exists');
  const open = src.indexOf('{', src.indexOf(')', i));
  let depth = 0, quote = null;
  for (let j = open; j < src.length; j++) {
    const c = src[j];
    if (quote) { if (c === '\\') j++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return src.slice(i, j + 1);
  }
  throw new Error(name + ' is not closed');
}
/* the backup functions of ror-onboard.js, run in the same window as ror-streak.js */
function withBackup(o) {
  const p = setup(o);
  const w = p.win, file = { data: null };
  Object.assign(w, { state: p.state, ls: p.I.ls, sealed: p.I.sealed, hydrate() {}, updateLockBadge() {}, toast: p.I.toast, T: p.I.T, openUnlock() {},
    applyToPage() {}, cur() {}, close() {}, persistSensitive() {}, E: { stage1: () => null, stage2: () => null }, draft: null, s2draft: null,
    FileReader: function () { this.readAsText = () => { this.result = JSON.stringify(file.data); this.onload(); }; } });
  w.document.createElement = () => ({ files: [{}], click() { this.onchange(); } });
  vm.runInContext(['okFiles', 'backupData', 'adoptBackup', 'restoreBackup'].map((n) => fnBody(onboard, n)).join('\n') +
    '\nwindow.__ob={backupData:backupData,adoptBackup:adoptBackup,restoreBackup:restoreBackup};', w);
  return Object.assign(p, { ob: w.__ob, restore: (d) => { file.data = d; w.__ob.restoreBackup(); } });
}
const OLD = () => ({ weeks: [back(6), back(5)], best: 2, badges: [], goal: null, past: [], kept: null });

test('backupData() carries the streak record', () => {
  const p = withBackup({ stored: { 'ror-streak': OLD() } });
  assert.deepEqual(plain(p.ob.backupData().streak), OLD());
});

test('adoptBackup (the locked copy) merges a streak: weeks joined, the longer best kept', () => {
  const p = withBackup({ stored: { 'ror-streak': OLD() } });
  p.ob.adoptBackup({ vault: { ct: 'x', salt: 's', iv: 'i' }, token: 't', list: [], streak: { weeks: [back(3), back(2)], best: 4, badges: [4] } });
  assert.deepEqual(p.store['ror-streak'].weeks, [back(6), back(5), back(3), back(2)]);
  assert.equal(p.store['ror-streak'].best, 4);
  assert.deepEqual(p.store['ror-streak'].badges, [4]);
});

test('adoptBackup without a streak (an older backup) leaves the stored record unchanged', () => {
  const p = withBackup({ stored: { 'ror-streak': OLD() } });
  p.ob.adoptBackup({ vault: { ct: 'x', salt: 's', iv: 'i' }, token: 't', list: [] });
  assert.deepEqual(p.store['ror-streak'], OLD());
});

test('restoreBackup (a plain backup file) merges a streak, and leaves it alone without one', () => {
  const p = withBackup({ stored: { 'ror-streak': OLD() } });
  p.restore({ v: 3, token: 't', list: [] });
  assert.deepEqual(p.store['ror-streak'], OLD());
  p.restore({ v: 3, token: 't', list: [], streak: { weeks: [back(2)], best: 1 } });
  assert.deepEqual(p.store['ror-streak'].weeks, [back(6), back(5), back(2)]);
  const q = withBackup({ stored: { 'ror-streak': OLD() } });
  q.restore({ v: 3, vault: { ct: 'x', salt: 's', iv: 'i' }, streak: { weeks: [back(1)] } });
  assert.deepEqual(q.store['ror-streak'].weeks, [back(6), back(5), back(1)], 'a locked backup file goes through adoptBackup');
});

test('a restore never takes this week away: a list without this week’s done item keeps it, through later changes', () => {
  const stored = { 'ror-streak': { weeks: [back(1), WK()], best: 2 } };
  const p = withBackup({ files: ['ror-streak.js', 'ror-actions.js'], stored, state: { list: [doneNow('여기서 한 일')] } });
  p.restore({ v: 3, token: 't', list: [] });
  assert.equal(p.state.list.length, 0);
  assert.deepEqual(p.store['ror-streak'].weeks, [back(1), WK()], 'an older backup (no streak) costs no streak');
  p.restore({ v: 3, token: 't', list: [], streak: { weeks: [back(2)], best: 1 } });
  assert.deepEqual(p.store['ror-streak'].weeks, [back(2), back(1), WK()]);
  p.win.RORActions.addNote('새 일', '');
  p.win.RORActions.openList();
  pressIn(p.last(), '새 일', '했어요');
  pressIn(p.last(), '새 일', '아직이에요');
  assert.deepEqual(p.store['ror-streak'].weeks, [back(2), back(1), WK()]);
  const q = withBackup({ files: ['ror-streak.js', 'ror-actions.js'], stored, state: { list: [doneNow('여기서 한 일')] } });
  q.ob.adoptBackup({ vault: { ct: 'x', salt: 's', iv: 'i' }, token: 't', list: [], streak: { weeks: [back(1)] } });
  assert.deepEqual(q.store['ror-streak'].weeks, [back(1), WK()], 'the locked copy and a device link keep it too');
  const r = withBackup({ files: ['ror-streak.js', 'ror-actions.js'] });
  r.restore({ v: 3, token: 't', list: [doneNow('백업에서 한 일')] });
  assert.deepEqual(r.store['ror-streak'].weeks, [WK()], 'a restored item done this week still fills it');
});

test('delete-all removes ror-streak; the streak goes nowhere but the backup', () => {
  const list = (onboard.match(/\[([^\]]*)\]\.forEach\(function\(k\)\{ls\(k,null\);\}\)/) || ['', ''])[1];
  assert.ok(list.includes("'ror-streak'"), list);
  for (const name of ['vaultWrite']) {
    if (onboard.indexOf('function ' + name + '(') < 0) continue;
    assert.ok(!/streak/i.test(fnBody(onboard, name)), name);
  }
  const lines = onboard.split('\n').filter((l) => /streak/i.test(l));
  assert.ok(lines.every((l) => /function (backupData|adoptBackup|restoreBackup)\(|'ror-streak'/.test(l)), 'streak only in the backup functions and the delete list');
  for (const f of ['ror-places.js', 'ror-feed.js', 'ror-account.js', 'ror-link.js', 'ror-family.js']) {
    if (!fs.existsSync(path.join(SITE, 'assets', f))) continue;
    assert.ok(!/streak/i.test(read('assets/' + f)), f);
  }
});

/* ---------------- the privacy page */
test('privacy: the dated notice names sections 2 and 3, and the locked copy is refreshed when the list or the weekly goal changes', () => {
  const pr = read('privacy.html');
  assert.ok(pr.includes('<p class="eff">이번 주 목표와 연속 기록(2번, 3번)은 2026년 12월 8일에 더했어요. 이 기기에만 남고 서버로 보내지 않아요. 백업 파일이나 잠근 사본을 쓰면 그 안에도 함께 들어가요. 잠근 사본을 켠 경우에는 할 일 목록·이번 주 목표가 바뀔 때에도 새 사본을 맡겨요.</p>'));
  assert.ok(pr.includes('<td>잠근 사본 맡겨 두기를 켰을 때와, 그 뒤 답을 저장하거나 할 일 목록·이번 주 목표가 바뀔 때마다</td>'));
  assert.ok(!pr.includes('그 뒤 답을 저장할 때마다<'), 'the old answers-only wording is gone');
  assert.ok(pr.includes('<li>할 일 목록, 이번 주 목표와 연속 기록,'));
});

/* ---------------- load order */
test('both pages load ror-streak.js right before ror-actions.js, at the current version', () => {
  for (const f of ['ko/index.html', 'index.html']) {
    const page = read(f);
    assert.match(page, /\/assets\/ror-streak\.js\?v=(\w+)\|\/assets\/ror-actions\.js\?v=\1\|/, f);
    assert.match(page, /ror-onboard\.js\?v=\w+\|.*ror-streak\.js/, f);
  }
});

/* ---------------- consent text for the locked copy (2026-12-08) */
test('turning on the locked copy says the weekly goal and streak are inside it', () => {
  const keep = read('assets/ror-keep.js');
  assert.ok(keep.includes('your to-do list, your weekly goal and streak, and your anonymous score number'), 'English');
  assert.ok(keep.includes('할 일 목록, 이번 주 목표와 연속 기록, 지수 기록의 무작위 번호'), 'Korean');
  assert.ok(!keep.includes('your to-do list and your anonymous score number'), 'old English wording gone');
});
