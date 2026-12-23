/* the law table: one checked source (tools/data/law/changes.json), built into api/law-data.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const SRC = require('../data/law/changes.json');
const B = require('../build-law.js');
const TAX = require('../data/law/research-verify-tax.json').tables;

const copy = () => JSON.parse(JSON.stringify(SRC));
const bad = (f) => { const t = copy(); f(t); return B.check(t).length > 0; };
const steps = (key) => SRC.series[key].map(x => [x.from, x.v]);

test('the built file is the checked table', () => {
  assert.deepEqual(B.check(SRC), []);
  assert.deepEqual(require('../../api/law-data.js'), SRC);
});
test('a series out of order, a bad month, an unknown status, or a final entry without a source is refused', () => {
  assert.ok(bad(t => t.series.npsRate.reverse()));
  assert.ok(bad(t => { t.series.npsRate[0].from = '2025-13'; }));
  assert.ok(bad(t => { t.series.npsRate[0].status = 'maybe'; }));
  assert.ok(bad(t => { delete t.series.npsRate[0].ref; }));
});
test('a mistyped tax bracket, a lost value or a lost series is refused', () => {
  assert.ok(bad(t => { t.tables.incomeTax[2].base_tax += 10000; }));
  assert.ok(bad(t => { t.tables.propertyTax.standard[1].progressive_deduction = 3000; }));
  assert.ok(bad(t => { t.series.jbt[1].v.rates2[3].rate = 0.016; }));
  assert.ok(bad(t => { delete t.series.npsRate[0].v; }));
  assert.ok(bad(t => { delete t.series.sewer; }));
});
test('the long-term care rate for 2027 waits until a person confirms it', () => {
  assert.equal(SRC.series.ltcRate.find(x => x.from === '2027-01').status, 'pending');
});
test('premium rates and limits are the ones in the laws and notices', () => {
  assert.deepEqual(steps('npsRate'), [['2025-01', .09], ['2026-01', .095], ['2027-01', .10], ['2028-01', .105], ['2029-01', .11],
    ['2030-01', .115], ['2031-01', .12], ['2032-01', .125], ['2033-01', .13]]);
  assert.deepEqual(steps('npsCeil'), [['2025-01', 6170000], ['2025-07', 6370000], ['2026-07', 6590000]]);
  assert.deepEqual(steps('npsFloor'), [['2025-01', 390000], ['2025-07', 400000], ['2026-07', 410000]]);
  assert.deepEqual(steps('nhiRate'), [['2025-01', .0709], ['2026-01', .0719]]);
  assert.deepEqual(steps('nhiCap'), [['2025-01', 4504170], ['2026-01', 4591740]]);
  assert.deepEqual(steps('ltcRate'), [['2025-01', .009182], ['2026-01', .009448], ['2027-01', .009994]]);
});
test('the bracket tables are the ones read from the law', () => {
  const T = SRC.tables, dec = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / 100]));
  assert.deepEqual(T.incomeTax, TAX.income_tax_basic_rate.rows);
  assert.deepEqual(T.propertyTax, { standard: TAX.property_tax.standard, one_home_special: TAX.property_tax.one_home_special });
  const lt = TAX.longterm_deduction_current;
  assert.deepEqual(T.ltTable1, dec(lt.table1));
  assert.deepEqual(T.ltOneHome, { holding: dec(lt.table2_holding), residence: dec(lt.table2_residence) });
  const jbt = (from) => SRC.series.jbt.find(x => x.from === from).v;
  assert.deepEqual(jbt('2026-01').rates2, TAX.jbt_2026.rates_2_or_fewer);
  assert.deepEqual(jbt('2026-01').rates3, TAX.jbt_2026.rates_3_or_more);
  assert.deepEqual(jbt('2027-01').rates2, TAX.jbt_2027.rates_2_or_fewer_2027);
  assert.deepEqual(jbt('2027-01').rates3, TAX.jbt_2027.rates_3_or_more_2027_and_all_2028);
  assert.deepEqual(jbt('2028-01').rates2, jbt('2028-01').rates3);
});
test('the visitor lists are complete', () => {
  assert.deepEqual(SRC.items.map(i => i.id), ['nps', 'nhi', 'ltc', 'jbt', 'cgt', 'card', 'rent', 'car', 'toll', 'sewer']);
  assert.equal(SRC.soon.length, 12);
  assert.equal(SRC.maybe.length, 11);
});
test('the device gets the table without source notes', () => {
  const m = require('../../api/model.js')._bundle();
  assert.equal(m.RORLaw.read, '2026-12-23');
  assert.equal(m.RORLaw.series.npsRate[0].ref, undefined);
  assert.ok(Object.values(m.RORLaw.series).every(s => s.every(x => x.ref === undefined)));
  assert.equal(m.RORLaw.base, undefined);
});
