'use strict';
/* The circle in the middle of the Korean home page opens the screen of the overall index (site/assets/ror-total.js),
   not the card that happens to pass behind it. Real page, real browser core, real page scripts (real-page.js). */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./real-page.js');
const ENGINE = require('../../api/engine.js');

const SITE = path.join(__dirname, '..', '..', 'site'), read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const ME = { sido: '부산광역시', sgg: '해운대구', age: 58, sex: 'm', occ: 0, hours: 2, house: 1, income: 363, health: 1, housing: 0, country: 'KR', assets: { dep: 1000, stock: 0, deriv: 0, coin: 0 } };
const SCRIPTS = ['ror-law.js', 'ror-sealed.js', 'ror-onboard.js', 'ror-risk.js', 'ror-total.js', 'ror-hero.js'];
const visit = (store) => P.open({ page: 'ko/index.html', at: '2026-12-24T03:00:00Z', scripts: SCRIPTS, store: store || {} });
const dialog = (p) => p.doc.querySelector('.ob-m');
const show = (p) => { p.win.RORLabs.openTotal(); return dialog(p); };
const button = (m, words) => m.querySelectorAll('button').find((b) => b.textContent.trim() === words);
const wonOf = (p, r, k) => p.win.RORLabs._.T.curr(r.el * r.shares[k]);

test('the circle is a button of its own and opens the overall screen', async () => {
  const p = await visit(), b = p.doc.querySelector('.orb .orb-go');
  assert.equal(b.tagName.toLowerCase(), 'button'); assert.equal(b.getAttribute('aria-label'), '종합 지수 자세히 보기');
  b.on.click.forEach((f) => f({ preventDefault() {} }));
  assert.ok(dialog(p).textContent.includes('종합 안내')); assert.ok(!dialog(p).textContent.includes('위험 자세히'));
});
test('the button lies over the whole circle and takes the press, the words beside it do not', () => {
  const css = read('assets/ror-site.css'), rule = css.match(/\.tunnel \.orb-go\{[^}]*\}/)[0];
  for (const w of ['position:absolute', 'inset:0', 'border-radius:50%', 'pointer-events:auto', 'cursor:pointer']) assert.ok(rule.includes(w), w);
  assert.match(css, /\.tunnel \.orb-go:focus-visible\{[^}]*outline/);
  assert.match(css, /\.tunnel \.orb\{position:relative;/);
});
test('a drag that ends on the circle opens nothing', () => {
  const src = read('assets/ror-hero.js'), at = src.indexOf("'.orb-go'");
  assert.ok(at > 0); assert.match(src.slice(at, at + 500), /if\(isDragEnd\(e\)\)return;/);
  /* detail 0 = the keyboard: Enter after a drag that produced no click still opens it */
  assert.match(src, /function isDragEnd\(e\)\{var was=moved&&e\.detail!==0;moved=false;if\(was\)e\.preventDefault\(\);return was;\}/);
  assert.equal(src.split('if(isDragEnd(e))return;').length - 1, 2, 'the cards follow the same rule');
});
test('own result: index, grade, range, share of income, loss and rank are those of the result', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, r = I.cur(), t = show(p).textContent;
  assert.equal(r.stage, 1);
  for (const w of ['위험 지수 ' + Math.round(r.idx), I.T.grades[r.grade], Math.round(r.idxLo) + '~' + Math.round(r.idxHi), I.incPct(r) + '%', I.T.curr(r.el), I.rankOf(r.idx).toLocaleString('ko-KR') + '위']) assert.ok(t.includes(w), w);
  assert.ok(!t.includes('예시 인물')); assert.ok(button(dialog(p), '2단계에서 내 정보 더하기'));
});
test('no answers yet: the numbers are said to be the sample person\'s, and the 8 questions are offered', async () => {
  const p = await visit(), m = show(p);
  assert.ok(m.textContent.includes('예시 인물의 숫자예요. 질문 8개에 답하면 내 숫자로 바뀌어요.')); assert.ok(m.textContent.includes('위험 지수 96'));
  button(m, '질문 8개로 내 지수 보기').onclick(); assert.ok(dialog(p).querySelector('.ob-prog'));
});
test('locked: the sample, and the way to open it is the passphrase', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, salt = p.win.crypto.getRandomValues(new Uint8Array(16));
  Object.assign(I.state, { key: await I.deriveKey('여섯자이상구절', salt), vault: { salt: I.b64(salt) } });
  await I.vaultWrite(); I.vaultLock();
  const m = show(p);
  assert.ok(m.textContent.includes('예시 인물의 숫자예요. 잠금을 풀면 내 숫자로 바뀌어요.'));
  assert.equal(button(m, '질문 8개로 내 지수 보기'), undefined);
  button(m, '내 정보 열기').onclick(); assert.ok(dialog(p).querySelectorAll('input').length);
});
test('the nine areas are listed from the largest, each with its index, share and loss, and open their own screen', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, r = I.cur(), rows = show(p).querySelectorAll('.tt-row');
  const order = Object.keys(r.mi).sort((a, b) => r.mi[b] - r.mi[a]);
  assert.equal(rows.length, 9);
  rows.forEach((b, i) => {
    const k = order[i], t = b.textContent;
    for (const w of [I.T.mods[k], r.mi[k].toFixed(1), Math.round(r.shares[k] * 100) + '%', wonOf(p, r, k)]) assert.ok(t.includes(w), k + ' ' + w + ' in ' + t);
  });
  rows[0].onclick();
  assert.ok(dialog(p).textContent.includes('위험 자세히')); assert.ok(dialog(p).textContent.includes(I.T.mods[order[0]]));
  button(dialog(p), '9개 영역 한눈에').onclick(); assert.ok(dialog(p).textContent.includes('종합 안내'), 'and back');
});
test('the grade table has the bounds of the engine, and marks one grade: the one of the result', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, m = show(p), g = m.querySelectorAll('.tt-g');
  const bounds = p.win.RORLabs.totalGrades;
  assert.equal(bounds.length, 6); assert.equal(g.length, 6);
  bounds.forEach(([from, key], i) => {
    assert.equal(ENGINE.gradeOf(from), key); if (i) assert.equal(ENGINE.gradeOf(from - 0.1), bounds[i - 1][1]);
    assert.ok(g[i].textContent.includes(I.T.grades[key]));
  });
  const on = g.filter((x) => x.getAttribute('aria-current') === 'true');
  assert.equal(on.length, 1); assert.ok(on[0].textContent.includes(I.T.grades[I.cur().grade]));
});
test('it says what the rank is compared with, and leads to how the index is counted', async () => {
  const p = await visit(), m = show(p);
  assert.ok(m.textContent.includes('가상의 성인 1만 명')); assert.ok(m.textContent.includes('실제 이용자와 비교한 순위가 아니에요'));
  button(m, '계산 방법 보기').onclick(); assert.ok(dialog(p).textContent.includes(p.win.RORLabs._.T.whyTitle));
});
test('the page loads the screen, and the English page is as it was', () => {
  const load = (f) => read(f).match(/data-load="([^"]+)"/)[1];
  assert.match(load('ko/index.html'), /ror-risk\.js\?v=(\w+)\|\/assets\/ror-total\.js\?v=\1\|\/assets\/ror-hero\.js/);
  assert.ok(!load('index.html').includes('ror-total')); assert.ok(!read('index.html').includes('orb-go'));
});
test('nothing of the screen is stored or sent', () => {
  assert.doesNotMatch(read('assets/ror-total.js'), /fetch|XMLHttp|sendBeacon|localStorage|console|\.ls\(/);
});
test('the shown index never contradicts the grade or the share beside it', async () => {
  const p = await visit({ 'ror-s1': ME }), I = p.win.RORLabs._, real = I.cur();
  const at = (idx) => { I.cur = () => ({ ...real, idx, grade: ENGINE.gradeOf(idx) }); return show(p); };
  assert.ok(at(74.6).querySelector('h3').textContent.includes('위험 지수 74.6 · 안전'));
  assert.ok(at(99.6).querySelector('h3').textContent.includes('위험 지수 99.6 · 양호'));
  assert.ok(at(87.2).querySelector('h3').textContent.includes('위험 지수 87 · 양호'));
  for (let x = 40; x < 330; x += 0.1) {
    const idx = Math.round(x * 10) / 10, m = at(idx), sum = m.querySelector('.tt-sum').textContent.match(/지수 ([\d.]+) ÷ 12 → 연소득의 약 ([\d.]+)%/);
    assert.ok(Math.abs(sum[1] / 12 - sum[2]) <= 0.0501, sum[0]);
    const h = m.querySelector('h3').textContent.match(/지수 ([\d.]+) · (.+)$/);
    assert.equal(I.T.grades[ENGINE.gradeOf(+h[1])], h[2], h[0]);
  }
});
test('it opens at the title, not at a button far below', async () => {
  const p = await visit(), seen = [];
  const proto = Object.getPrototypeOf(p.doc.querySelector('.orb')), old = proto.focus;
  proto.focus = function () { seen.push(this); };
  try { show(p); } finally { proto.focus = old; }
  const last = seen[seen.length - 1];
  assert.equal(last, dialog(p).querySelector('h3')); assert.equal(last.getAttribute('tabindex'), '-1');
});
