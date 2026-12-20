/* Run: node --test tools/test — offers for financial products (insurance, investment, loans) are carried as the
   financial company's own advertising, never as a recommendation (api/offers.js, assets/ror-offers.js).
   - Every offer says what kind it is; a financial one must carry the company's ad review number.
   - A financial offer may be narrowed by 시·도 only: no index, risk area, sex, age or income, so the service never picks
     people for a financial product by their risk or means (that would look like finding and steering customers).
   - No offer of any kind may be aimed by the health area index (M1): health is sensitive information.
   - The device applies the same rules again and hides an offer that breaks them: a filter is never loosened. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const OFFERS = require('../../api/offers.js');
const KR = require('../../api/kr-rules.js');
const { matches, textFor } = require('../../site/assets/ror-offers.js');

const fresh = () => OFFERS.init(fs.mkdtempSync(path.join(os.tmpdir(), 'offers-fin-')), { now: () => Date.UTC(2026, 11, 20, 3) });
const BASE = { company: '한빛생명', title: '실손보험 새 상품 안내', body: '한빛생명이 직접 안내하는 새 실손보험이에요. 자세한 내용은 한빛생명 사이트에서 확인하세요.', url: 'https://example.com/plan' };
const FIN = Object.assign({}, BASE, { kind: 'insurance', review: '생명보험협회 심의필 제2026-1234호' });
const ME = { idx: 300, areas: { M1: 80, M3: 40 }, sex: 'f', age: 41, income: 4800, sido: '서울특별시', sidos: ['서울특별시'] };

test('an offer must say what kind it is', () => {
  const o = fresh();
  assert.deepEqual(o.create(BASE), { error: 'kind', code: 400 });
  assert.deepEqual(o.create(Object.assign({}, BASE, { kind: 'crypto' })), { error: 'kind', code: 400 });
  assert.equal(o.create(Object.assign({}, BASE, { kind: 'general' })).ok, true);
});

test('a financial offer needs the company\'s ad review number, and shows it', () => {
  const o = fresh();
  for (const kind of ['insurance', 'investment', 'loan']) {
    assert.deepEqual(o.create(Object.assign({}, FIN, { kind, review: '' })), { error: 'review', code: 400 }, kind);
    assert.equal(o.create(Object.assign({}, FIN, { kind })).ok, true, kind);
  }
  const item = o.list().items[0];
  assert.equal(item.review, FIN.review);
  assert.equal(o.create(Object.assign({}, BASE, { kind: 'general', review: 'ignored here' })).ok, true);
  assert.equal(o.list().items[0].review, undefined, 'only a financial offer carries a review number');
});

test('a financial offer may be narrowed by 시·도 only', () => {
  const o = fresh();
  for (const filter of [{ idx: [0, 500] }, { area: 'M3', areaIdx: [10, 50] }, { sex: 'f' }, { age: [30, 50] }, { income: [0, 5000] }, { sido: ['서울특별시'], age: [30, 50] }]) {
    assert.deepEqual(o.create(Object.assign({}, FIN, { filter })), { error: 'finfilter', code: 400 }, JSON.stringify(filter));
  }
  assert.equal(o.create(Object.assign({}, FIN, { filter: { sido: ['서울특별시', '경기도'] } })).ok, true);
  assert.equal(o.create(FIN).ok, true, 'everyone who agreed');
});

test('no offer may be aimed by the health area index', () => {
  const o = fresh();
  assert.deepEqual(o.create(Object.assign({}, BASE, { kind: 'general', filter: { area: 'M1', areaIdx: [50, 100] } })), { error: 'health', code: 400 });
  assert.equal(o.create(Object.assign({}, BASE, { kind: 'general', filter: { area: 'M3', areaIdx: [10, 50] } })).ok, true);
});

test('the device shows a financial offer by 시·도 only, and hides one that breaks the rules', () => {
  assert.equal(matches({}, ME, 'insurance'), true);
  assert.equal(matches({ sido: ['서울특별시'] }, ME, 'loan'), true);
  assert.equal(matches({ sido: ['부산광역시'] }, ME, 'loan'), false);
  assert.equal(matches({ idx: [0, 1000] }, ME, 'investment'), false, 'a stray condition hides it instead of being skipped');
  assert.equal(matches({ age: [18, 120] }, ME, 'insurance'), false);
  assert.equal(matches({ age: [18, 120] }, ME, 'general'), true);
  assert.equal(matches({ area: 'M1', areaIdx: [0, 1000] }, ME, 'general'), false, 'health is never used to pick');
});

test('the card and the alert say whose advertising it is and that the service does not recommend it', () => {
  const t = textFor('ko');
  const line = t.fin('한빛생명', FIN.review);
  assert.match(line, /한빛생명/);
  assert.match(line, /추천|중개/);
  assert.ok(line.includes(FIN.review));
  const alert = KR.offerAlert(Object.assign({ id: 'x' }, FIN));
  assert.equal(alert.t, '(광고) 한빛생명');
  assert.ok(alert.b.includes(FIN.review));
  assert.match(textFor('en').fin('Hanbit Life', 'No. 1'), /Hanbit Life/);
});

test('the Korean notice puts the right particle after the company name', () => {
  const t = textFor('ko');
  assert.match(t.fin('한빛생명', 'x'), /한빛생명이 만들고/);
  assert.match(t.fin('하나카드', 'x'), /하나카드가 만들고/);
  assert.match(t.fin('ABC Life', 'x'), /ABC Life이\(가\) 만들고/);
});
