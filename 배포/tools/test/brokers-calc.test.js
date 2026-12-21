/* 하락장 점검 (downturn.html): the pure calculations shared by tools/build-brokers.js and the page.
   The interest rule follows the worked example on the KOFIA 신용거래융자 이자율 page. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const FILE = require.resolve('../../site/assets/ror-brokers.js');
const C = require(FILE);
const A = [[1, 7, 4], [8, 15, 5]];

test('interest matches the KOFIA worked example', () => {
  assert.equal(C.interest(A, '체차', 1e6, 7), 767);
  assert.equal(C.interest(A, '체차', 1e6, 15), 1863);
  assert.equal(C.interest(A, '소급', 1e6, 15), 2055);
});

test('rateOn uses the open-ended last range and returns null past a closed table', () => {
  assert.equal(C.rateOn([[1, 60, 8], [61, null, 9.5]], 200), 9.5);
  assert.equal(C.rateOn([[1, 60, 8], [61, null, 9.5]], 61), 9.5);
  assert.equal(C.rateOn(A, 16), null);
  assert.equal(C.interest(A, '체차', 1e6, 16), null);
  assert.equal(C.rateOn(null, 10), null);
  assert.equal(C.interest(null, '체차', 1e6, 10), null);
});

test('a firm with its own method (기타) gets no worked example', () => {
  assert.equal(C.interest(A, '기타', 1e6, 7), null);
});

test('median skips nulls', () => {
  assert.equal(C.median([3, null, 1, 2]), 2);
  assert.equal(C.median([4, 1, null, 2, 3]), 2.5);
  assert.equal(C.median([null]), null);
});

test('sortFirms: 가나다 by default, nulls last both ways, input untouched', () => {
  const f = [{ name: '다', x: 1 }, { name: '가', x: null }, { name: '나', x: 3 }];
  assert.deepStrictEqual(C.sortFirms(f, 'name', 'asc').map(r => r.name), ['가', '나', '다']);
  assert.deepStrictEqual(C.sortFirms(f, 'x', 'asc').map(r => r.name), ['다', '나', '가']);
  assert.deepStrictEqual(C.sortFirms(f, 'x', 'desc').map(r => r.name), ['나', '다', '가']);
  assert.equal(f[0].name, '다');
});

test('staleSources flags sources older than 150 days', () => {
  const s = { a: { asOf: '2026-07-01' }, b: { asOf: '2026-12-01' } };
  assert.deepStrictEqual(C.staleSources(s, '2026-12-21').map(x => x.key), ['a']);
  assert.deepStrictEqual(C.staleSources(s, '2026-11-28'), []);   /* 150 days exactly is not stale */
});

test('each situation points at columns a firm row has', () => {
  assert.deepStrictEqual(C.SITUATIONS, { credit: ['rate61', 'int60', 'method'], app: ['outage4'], report: ['buy', 'hold', 'sell'] });
});

test('the module touches no page, storage or network', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  assert.ok(!/document\.|localStorage|fetch\(|XMLHttpRequest|sendBeacon/.test(src));
});
