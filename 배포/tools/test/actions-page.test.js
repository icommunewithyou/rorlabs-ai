/* Run: node --test tools/test — the page part of ror-actions.js against a small stand-in for the page, and the files around it.
   This site shows checks only: the second-stage rules here are set by hand, so no "index A → B" card is offered. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const A = require('../../site/assets/ror-actions.js');

const eq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);   /* the page module runs in its own realm, so its arrays are compared by value */
const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const actions = read('assets/ror-actions.js'), onboard = read('assets/ror-onboard.js'), risk = read('assets/ror-risk.js'), page = read('ko/index.html');
const FIRST = A.CHECKS[0];

function node(tag, cls, html) {
  return { tag, className: cls || '', innerHTML: html == null ? '' : String(html), children: [], attrs: {}, style: {}, hidden: false, isConnected: true,
    appendChild(c) { if (c) this.children.push(c); return c; }, insertBefore(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; }, querySelector() { return null; },
    set textContent(v) { this.innerHTML = String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;'); this.children = []; }, get textContent() { return text(this); } };
}
const html = (n) => !n ? '' : '<' + n.tag + (n.href ? ' href="' + n.href + '"' : '') + (n.rel ? ' rel="' + n.rel + '"' : '') + (n.target ? ' target="' + n.target + '"' : '') + '>' + n.innerHTML + n.children.map(html).join('') + '</' + n.tag + '>';
const text = (n) => html(n).replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const find = (n, act) => !n ? null : n.attrs && n.attrs['data-act'] === act ? n : n.children.map(c => find(c, act)).find(Boolean) || null;
const acts = (n, out) => { out = out || []; if (n && n.attrs && n.attrs['data-act']) out.push(n.attrs['data-act']); if (n) n.children.forEach(c => acts(c, out)); return out; };

function setup(o) {
  o = o || {};
  const stored = {}, nav = node('div'), opened = [];
  const state = { s1: null, s2: null, r1: null, r2: null, list: o.list || [] };
  const api = { state, stored, opened, toasts: [] };
  const I = { state, T: { addDone: '내 할 일에 담았어요', addDup: '이미 담겨 있어요', listTitle: '내 할 일', listEmpty: '아직 담은 것이 없어요.', listNote: '이 목록은 이 브라우저에만 저장돼요.', listBtn: '할 일' },
    el: node, esc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), toast: m => api.toasts.push(m), close() {},
    open(build) { const m = node('div', 'ob-m'); opened.push(m); build(m); return m; },
    ls(k, v) { if (v === undefined) return stored[k]; if (v === null) delete stored[k]; else stored[k] = JSON.parse(JSON.stringify(v)); } };
  const doc = { documentElement: { lang: o.lang || 'ko' }, addEventListener() {}, querySelector: (q) => (q === '.nav .wrap' ? nav : null) };
  const win = { document: doc, RORLabs: { _: I }, Object, JSON, Math, Date, Array, isFinite };
  win.window = win; vm.runInNewContext(actions, win);
  api.R = win.RORActions; api.nav = nav; api.html = html;
  api.last = () => opened[opened.length - 1];
  api.badge = () => nav.children[0];
  api.click = (root, act) => { const b = find(root, act); assert.ok(b, 'button ' + act); b.onclick(); };
  return api;
}
const result = (top) => ({ idx: 100, top: top || [FIRST.area] });

test('the hand-set effect table and its money line are gone from the answers script', () => {
  assert.ok(!/acts:\{M3:/.test(onboard) && !onboard.includes('function actFor') && !onboard.includes('actSave') && !onboard.includes('actPer'));
  assert.ok(!/\[18,31\]/.test(onboard) && !onboard.includes(' less a year') && !onboard.includes('resAct') && !onboard.includes('ob-act'));
});
test('the answers script hands the list to the actions module', () => {
  assert.ok(onboard.includes('window.RORActions.addNote(') && onboard.includes('window.RORActions.resultBlock('));
  assert.ok(/data=\{v:3,/.test(onboard) && onboard.includes('window.RORActions.adopt()'));
  assert.ok(!onboard.includes('function openList') && !onboard.includes('function updateListBadge'));
});
test('the module promises no number: no model line, no saving, no answer-changing buttons', () => {
  assert.ok(actions.includes('이건 지수를 바꾸지 않아요. 모델에 이 입력이 없기 때문이에요.') && actions.includes('This doesn’t change your index. The model has no input for it.'));
  assert.ok(!/모델에서는 지수|In our model|줄어요|less a year|Save \$|You will save/.test(actions));
  assert.ok(!actions.includes('—') && !actions.includes('console.log'));
});
test('an old list is adopted and saved in the new shape, and the badge counts open items', () => {
  const p = setup({ list: [['운전 시간 20% 줄이기', '연 ₩90만 줄어요'], ['글 제목', 'x']] });
  eq(p.state.list.map(x => [x.kind, x.note]), [['check', ''], ['note', 'x']]);
  eq(p.stored['ror-list'].map(x => x.title), ['운전 시간 20% 줄이기', '글 제목']);
  assert.equal(p.badge().hidden, false); assert.match(text(p.badge()), /2$/);
  assert.equal(setup().badge().hidden, true, 'an empty list shows no badge');
});
test('result screen: the checks of the biggest area that has any, each with its source link and the no-change sentence', () => {
  const p = setup(), b = p.R.resultBlock(result(['M0', FIRST.area]));
  assert.match(text(b), /가장 큰 영역에서 확인할 것/); assert.ok(text(b).includes(FIRST.ko) && text(b).includes(FIRST.org));
  assert.ok(text(b).includes('이건 지수를 바꾸지 않아요.'));
  assert.ok(p.html(b).includes('href="' + FIRST.url + '"') && p.html(b).includes('rel="noopener"') && p.html(b).includes('target="_blank"'));
  eq(acts(b).filter(a => !a.startsWith('chk:')), [], 'only "add this check" buttons');
  assert.equal(p.R.resultBlock(result(['M0'])), null, 'no checks for those areas: nothing is shown');
  assert.equal(p.R.resultBlock(null), null);
});
test('adding a check puts one item on the list; a second press says it is already there', () => {
  const p = setup(), b = p.R.resultBlock(result());
  p.click(b, 'chk:' + FIRST.id); p.click(b, 'chk:' + FIRST.id);
  eq(p.state.list.map(x => [x.id, x.kind, x.area, x.title, x.done]), [[FIRST.id, 'check', FIRST.area, FIRST.ko, false]]);
  assert.ok(p.toasts[0].includes('내 할 일에 담았어요')); assert.equal(p.toasts[1], '이미 담겨 있어요');
  assert.match(text(p.R.resultBlock(result())), /할 일 1개가 남아 있어요/);
});
test('area window: its checks, or nothing for an area without any', () => {
  const p = setup(), b = p.R.areaBlock(FIRST.area);
  assert.match(text(b), /할 수 있는 일/); assert.ok(text(b).includes(FIRST.ko));
  assert.equal(p.R.areaBlock('M0'), null);
});
test('list window: "했어요" moves an item to done with a date, "아직이에요" brings it back, × removes it', () => {
  const p = setup(); p.click(p.R.resultBlock(result()), 'chk:' + FIRST.id); p.R.addNote('글 제목', '성인의 38%');
  p.R.openList(); assert.match(text(p.last()), /남은 일.*글 제목.*성인의 38%/);
  p.click(p.last(), 'done:' + FIRST.id);
  assert.equal(p.state.list[0].done, true); assert.ok(p.state.list[0].doneAt > 0); assert.match(text(p.last()), /한 일.*이건 지수를 바꾸지 않아요/);
  assert.match(text(p.badge()), /1$/, 'done items are not counted');
  p.click(p.last(), 'undo:' + FIRST.id); assert.equal(p.state.list[0].done, false); assert.equal(p.state.list[0].doneAt, 0);
  p.click(p.last(), 'rm:글 제목'); eq(p.state.list.map(x => x.id), [FIRST.id]);
  eq(Object.keys(p.state.list[0]).sort(), ['added', 'area', 'done', 'doneAt', 'id', 'kind', 'note', 'title']);
});
test('feed notes are added by title once', () => {
  const p = setup(); p.R.addNote('글 제목', '성인의 38%'); p.R.addNote('글 제목', '다시');
  eq(p.state.list.map(x => [x.kind, x.title, x.note]), [['note', '글 제목', '성인의 38%']]);
});
test('a title or note from a backup file is shown as text, never as markup', () => {
  const p = setup({ list: [{ id: '', kind: 'note', title: '<img src=x onerror=1>', note: '<b>n</b>', area: '', added: 1, done: false, doneAt: 0 }] });
  p.R.openList(); const out = p.html(p.last());
  assert.ok(!out.includes('<img') && !out.includes('<b>n</b>') && out.includes('&lt;img'));
});
test('English wording when the page is English', () => {
  const p = setup({ lang: 'en' }), b = p.R.resultBlock(result());
  assert.match(text(b), /Checks for your biggest area/); assert.ok(text(b).includes(FIRST.en) && text(b).includes('This doesn’t change your index.'));
});
test('risk window asks the actions module for its block', () => { assert.ok(risk.includes('window.RORActions.areaBlock(k)')); });
test('the page loads the actions module after the answers and before the risk windows', () => {
  assert.match(page, /ror-onboard\.js\?v=(\w+)\|.*\/assets\/ror-actions\.js\?v=\1\|.*\/assets\/ror-risk\.js\?v=\1/);
});
