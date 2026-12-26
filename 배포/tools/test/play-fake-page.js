/* 오늘의 촉: the page scripts (ror-play-history.js, ror-play-ui.js) run against a made-up document, for the tests of
   what the page does (play-page.test.js, play-log.test.js). Not a test file itself. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Core = require('../../site/assets/ror-play-core.js');
const Data = require('../../site/assets/play-data.js');
const ASSETS = path.join(__dirname, '..', '..', 'site', 'assets');
const UI = fs.readFileSync(path.join(ASSETS, 'ror-play-ui.js'), 'utf8');
const HISTORY = fs.readFileSync(path.join(ASSETS, 'ror-play-history.js'), 'utf8');
const GUIDE_FILE = path.join(ASSETS, 'ror-play-guide.js');
const NOON = Date.UTC(2026, 11, 26, 3, 0, 0), TODAY = '2026-12-26';
const byId = Object.fromEntries(Data.stats.map(s => [s.id, s]));

function node(tag, cls, text, attrs) {
  const n = {
    tag, className: cls || '', attrs: Object.assign({}, attrs), children: [], on: {}, hidden: false, text: text === undefined || text === null ? '' : String(text),
    appendChild(c) { n.children.push(c); return c; },
    addEventListener(type, fn) { (n.on[type] = n.on[type] || []).push(fn); },
    setAttribute(k, v) { n.attrs[k] = String(v); }, getAttribute(k) { return k in n.attrs ? n.attrs[k] : null; },
    focus() { n.focused = (n.focused || 0) + 1; }, click() { (n.on.click || []).slice().forEach(fn => fn({ target: n })); },
    removeChild(c) { n.children = n.children.filter(x => x !== c); return c; },
    /* a dialog: shown above the page, and told when it is closed */
    showModal() { n.open = true; n.shown = (n.shown || 0) + 1; }, close() { n.open = false; (n.on.close || []).slice().forEach(fn => fn()); }
  };
  Object.defineProperty(n, 'textContent', { get: () => n.text, set(v) { n.text = String(v); n.children = []; } });
  return n;
}
function walk(n, out) { (out = out || []).push(n); n.children.forEach(c => walk(c, out)); return out; }

/* o: { stored (text or undefined), search, getThrows, setThrows } */
function page(o) {
  o = o || {};
  const store = {}, calls = { set: 0, remove: 0, copied: [] }, asked = [], said = [], onWindow = {};
  if (o.stored !== undefined) store['ror-play'] = o.stored;
  const root = node('main'), live = node('p'), wipe = node('button', '', '기록 지우기'), log = node('button', '', '내 기록');
  const guide = node('button', '', '게임 안내'), body = node('body');
  wipe.hidden = true; log.hidden = true; guide.hidden = true;
  const part = kind => opts => { asked.push({ kind, o: opts }); return { node: node('section', 'q-' + kind), heading: node('h1') }; };
  const View = {
    /* noModal: a browser whose dialog cannot be shown as a modal one */
    el: (...a) => { const n = node(...a); if (o.noModal) { delete n.showModal; delete n.close; } return n; },
    stars: n => node('span', 'pl-stars', '', { 'aria-label': '별 ' + n + '개' }), dateWords: k => k, copy: (text) => { calls.copied.push(text); },
    score: () => node('div'), rank: () => node('section'), season: () => node('section'), rings: () => node('section'),
    slide: part('slide'), duel: part('duel')
  };
  const window = {
    RORPlayCore: Core, RORPlayData: Data, RORPlayView: View, location: { search: o.search || '' }, scrollTo() {},
    addEventListener(type, fn) { onWindow[type] = fn; },
    localStorage: {
      getItem(k) { if (o.getThrows) throw new Error('no storage'); return k in store ? store[k] : null; },
      setItem(k, v) { if (o.setThrows) throw new Error('full'); calls.set += 1; store[k] = String(v); },
      removeItem(k) { calls.remove += 1; delete store[k]; }
    }
  };
  const document = { body, getElementById: id => ({ play: root, playLive: live, playWipe: wipe, playLog: log, playGuide: guide })[id] || null };
  const clock = { now: o.now || NOON };
  const context = vm.createContext({ window, document, Date: { now: () => clock.now } });
  if (!o.noHistory) vm.runInContext(HISTORY, context);
  if (!o.noGuide) vm.runInContext(fs.readFileSync(GUIDE_FILE, 'utf8'), context);
  vm.runInContext(UI, context);
  const p = {
    root, wipe, log, guide, body, live, store, calls, asked, said, clock, onWindow,
    sheet: () => body.children[0] || null,
    inputs: () => walk(root).filter(n => n.tag === 'input'),
    last: () => asked[asked.length - 1],
    texts: () => walk(root).map(n => n.text).filter(Boolean),
    button: label => walk(root).find(n => n.tag === 'button' && n.text.indexOf(label) === 0),
    record: () => Core.read(store['ror-play']),
    /* answer the question on the screen (a slide with a guess of 50, a duel with the given side or the right one) and go on */
    answer(side) {
      const q = p.last();
      const res = q.kind === 'slide' ? q.o.onAnswer(q.o.stat, 50) : q.o.onAnswer(q.o.a, q.o.b, side || (q.o.a.value >= q.o.b.value ? 'a' : 'b'));
      if (res) q.o.onNext(res);
      return res;
    }
  };
  return p;
}
module.exports = { page, node, walk, Core, Data, NOON, TODAY, byId };
