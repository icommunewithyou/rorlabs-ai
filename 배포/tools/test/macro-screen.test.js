'use strict';
/* '위험 자세히' for 돈: what a weaker won and dearer loans cost, and the one question about the floating loan. Real page. */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./real-page.js');

const ROOT = path.join(__dirname, '..', '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ME = { country: 'KR', age: 40, sex: 'm', occ: 0, income: 363, sido: '서울특별시', sgg: '서초구', house: 1, health: 1, housing: 0, assets: {} };
const settle = () => new Promise(r => setTimeout(r, 20));
const visit = async (s1, s2, page = 'ko/index.html', more = {}) => {
  const p = await P.open({ ...more, page, at: '2026-12-25T03:00:00Z', scripts: page === 'ko/index.html' ? ['ror-law.js', 'ror-onboard.js', 'ror-risk.js'] : ['ror-onboard.js', 'ror-risk.js'] });
  const S = p.win.RORLabs._; S.state.s1 = s1 || null; S.state.s2 = s2 || null; S.hydrate(); if (s1 && s2) S.state.r2 = S.recompute();
  await settle(); return p;
};
const words = (p, k = 'M4') => { p.win.RORLabs.openRisk(k); return p.doc.querySelector('.ob-m').textContent.replace(/\s+/g, ' '); };
const TITLE = '환율과 금리가 오르면';

test('the money window shows both parts, for a usual year and for the worst one', async () => {
  const p = await visit(ME), t = words(p), x = p.win.RORLabs._.state.r1.macro;
  assert.ok(t.includes(TITLE)); assert.ok(x.won.loss > 0 && x.loan.loss > 0);
  for (const v of [x.won.loss, x.won.worst, x.loan.loss, x.loan.worst]) assert.ok(t.includes(p.win.RORLabs._.T.curr(v)), String(v));
  assert.ok(/2008년/.test(t) && /2022년/.test(t)); assert.ok(t.includes('2000년(대출금리는 통계가 시작된 2001년)부터')); assert.ok(t.includes('어림'), 'the debt is a guess and is said to be one');
  assert.ok(t.includes('한국은행'), 'who published it');
});
test('the own answer is shown as the own answer, and none as no loan', async () => {
  const own = words(await visit(ME, { floatLoan: 30000 })); assert.ok(own.includes('내가 적은 잔액') && !own.includes('어림'), own.slice(0, 200));
  const none = words(await visit(ME, { floatLoan: 0 })); assert.ok(none.includes('변동금리 대출이 없어요'));
});
test('it is in no other window, and not on the English page', async () => {
  const p = await visit(ME);
  for (const k of ['M1', 'M5', 'M9']) assert.ok(!words(p, k).includes(TITLE), k);
  const en = words(await visit(null, null, 'index.html')); assert.ok(!/exchange rate|Bank of Korea/i.test(en));
});
test('before any answer it is the sample person’s, and says so', async () => {
  const t = words(await visit()); assert.ok(t.includes(TITLE)); assert.ok(t.includes('샘플 인물'));
});
test('an older saved model has no such numbers: the window opens without the section', async () => {
  const now = P.MODEL._bundle(), old = { ...now, RORCalib: { ...now.RORCalib } }; delete old.RORCalib.macro;
  const p = await visit(ME, { floatLoan: 30000 }, 'ko/index.html', { payload: P.seal(old) }), r = p.win.RORLabs._.state.r2;
  assert.equal(r.macro, undefined); assert.equal(r.idx, p.win.RORLabs._.state.r1.idx); assert.ok(!words(p).includes(TITLE));
});
test('the second stage asks for the floating loan, with zero as an answer', async () => {
  const p = await visit(ME), S = p.win.RORLabs._; S.open(m => { m.appendChild(S.el('div', 'ob-body')); S.renderForm(m); });
  const t = p.doc.querySelector('.ob-m').textContent; assert.ok(t.includes('변동금리 대출 잔액 (만 원, 없으면 0)')); assert.ok(t.includes('1년 안에 금리가 바뀌는 대출'));
});
test('the browser core passes the won amounts and names the Bank of Korea', async () => {
  const p = await visit(ME, { floatLoan: 30000 }), E = p.win.ROREngine || null, r = p.win.RORLabs._.state.r2;
  assert.equal(E, null); assert.deepEqual(Object.keys(r.macro).sort(), ['loan', 'loss', 'since', 'to', 'won']);
  assert.deepEqual(JSON.parse(JSON.stringify(r.trace2.M4.find(s => s.f === 'macro2').x)), { loss: r.macro.loss });
  assert.ok(read('api/model.js').includes("'macro.source'"));
});
test('a full rebuild of the calibration keeps it', () => {
  assert.match(read('tools/build-calibration.js'), /withMacro\(/);
});
