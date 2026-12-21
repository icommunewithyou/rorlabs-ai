/* 하락장 점검: tools/build-brokers.js checks the hand-copied KOFIA figures and writes site/assets/brokers-data.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const B = require('../build-brokers.js');
const C = require('../../site/assets/ror-brokers.js');
const mini = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'brokers-mini.json'), 'utf8'));
const firm = (raw, name) => raw.firms.find(f => f.name === name);
const errs = raw => B.validate(raw).join('\n');

test('the fixture passes the checks', () => {
  assert.deepStrictEqual(B.validate(mini()), []);
});

test('a source that is not the association is refused', () => {
  const r = mini(); r.sources.credit.url = 'https://example.com/rates';
  assert.match(errs(r), /credit/);
});

test('a date that is not a date is refused', () => {
  const r = mini(); r.sources.ratings.asOf = '2026-13-40';
  assert.match(errs(r), /ratings/);
});

test('report ratings must add up to 100', () => {
  const r = mini(); firm(r, '가증권').ratings.sell = 5;
  assert.match(errs(r), /가증권/);
});

test('a rate outside 0–30% is refused', () => {
  const r = mini(); firm(r, '가증권').credit.rates[0][2] = 45;
  assert.match(errs(r), /가증권/);
});

test('a gap between rate periods is refused', () => {
  const r = mini(); firm(r, '가증권').credit.rates = [[1, 7, 4], [9, 15, 5]];
  assert.match(errs(r), /가증권/);
});

test('기타 is accepted as a method only with a note, and has no 60-day example', () => {
  const r = mini(); firm(r, '가증권').credit.method = '기타';
  assert.match(errs(r), /가증권/);
  firm(r, '가증권').notes = { credit: '고객그룹 및 종목군별 이자율 적용' };
  assert.deepStrictEqual(B.validate(r), []);
  const row = B.summarize(r).firms.find(f => f.name === '가증권');
  assert.equal(row.int60, null);
  assert.equal(row.rate61, 9.5);
  assert.equal(row.method, '기타');
});

test('a missing value needs a note saying why', () => {
  const r = mini(); delete firm(r, '나증권').notes.credit;
  assert.match(errs(r), /나증권/);
  const q = mini(); delete firm(q, '다&증권㈜').notes;
  assert.match(errs(q), /다&증권㈜/);
});

test('summarize: missing values stay missing and medians skip them', () => {
  const s = B.summarize(mini());
  const row = n => s.firms.find(f => f.name === n);
  assert.equal(row('나증권').rate61, null);
  assert.equal(row('나증권').int60, null);
  assert.equal(s.medians.rate61, (9.5 + 9.0) / 2);
  assert.equal(row('다&증권㈜').int60, C.interest(firm(mini(), '다&증권㈜').credit.rates, '소급', 1e7, 60));
  assert.equal(row('가증권').int60, C.interest(firm(mini(), '가증권').credit.rates, '체차', 1e7, 60));
  assert.equal(row('가증권').outage4, 4);
  assert.equal(row('가증권').per100k, 2.5);
  assert.equal(row('다&증권㈜').outage4, null);               /* a sum over fewer quarters would look better than it is */
  assert.equal(row('다&증권㈜').per100k, 2.7);                /* an average over the quarters there are stays comparable */
  assert.equal(row('나증권').buy, null);
});

test('render gives a file the page can load', () => {
  const js = B.render(B.summarize(mini()), 'brokers-mini.json');
  const box = {}; vm.runInNewContext(js, { self: box });
  assert.equal(box.RORBrokerData.firms.length, 3);
  assert.match(js, /^\/\* ROR Labs — 하락장 점검/);
  assert.ok(!/built/.test(js), 'the same figures give the same file');
});

test('the committed data file is the build of the latest copied figures', (t) => {
  const latest = B.latestRawFile();
  if (!latest) { t.skip('no figures copied yet'); return; }
  const raw = JSON.parse(fs.readFileSync(latest, 'utf8'));
  assert.deepStrictEqual(B.validate(raw), []);
  const want = B.render(B.summarize(raw), path.basename(latest));
  const have = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'brokers-data.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(have, want, 'run node tools/build-brokers.js');
});
