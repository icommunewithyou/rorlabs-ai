/* the law table: one checked source (tools/data/law/changes.json), built into api/law-data.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const SRC = require('../data/law/changes.json');
const B = require('../build-law.js');
const { pinned } = require('./law-pin.js');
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
test('a missing, non-finite or impossible number is refused', () => {
  const jbt = (t) => t.series.jbt[1].v;
  const cases = {
    'bracket without rate': t => { delete t.tables.incomeTax[0].rate; },
    'bracket without base_tax': t => { delete t.tables.incomeTax[0].base_tax; },
    'npsRate 10': t => { t.series.npsRate[2].v = 10; },
    'npsRate null': t => { t.series.npsRate[2].v = null; },
    'cap as text': t => { t.series.nhiCap[0].v = '4504170'; },
    'card without a limit': t => { delete t.series.card[0].v.extraLow; },
    'heavy without a local rate': t => { delete t.series.heavy[1].v.localTwo; },
    'jbt without ratio': t => { delete jbt(t).ratio; },
    'jbt without a deduction': t => { delete jbt(t).one.away; },
    'jbt without rates3': t => { delete jbt(t).rates3; },
    'jbt without credit cap': t => { delete jbt(t).credit.cap; },
    'jbt without propRatio': t => { delete jbt(t).propRatio; },
    'empty wageDeduction': t => { t.tables.wageDeduction = {}; },
    'empty wageCredit limits': t => { t.tables.wageCredit.limits = []; },
    'empty ltTable1': t => { t.tables.ltTable1 = {}; },
    'no items': t => { t.items = []; },
    'no soon': t => { delete t.soon; },
    'no maybe': t => { t.maybe = []; },
  };
  for (const [name, f] of Object.entries(cases)) assert.ok(bad(f), name);
});
test('an items step and its series entry must agree about pending', () => {
  const step = (t) => t.items.find(i => i.id === 'ltc').steps[1];
  const waiting = () => pinned(SRC), refused = (f) => { const t = waiting(); f(t); return B.check(t).length > 0; };
  assert.deepEqual(B.check(waiting()), []);
  assert.ok(refused(t => { delete step(t).status; }));
  assert.ok(refused(t => { t.series.ltcRate[2].status = 'final'; }));
  assert.ok(refused(t => { t.items[0].steps[0].status = 'pending'; }));
  assert.ok(refused(t => { t.items[0].steps[0].status = 'maybe'; }));
  const both = waiting(); delete step(both).status; both.series.ltcRate[2].status = 'final';
  assert.deepEqual(B.check(both), []);
});
test('the car margin is an estimate with its basis, not a rule, and the basis stays on the server', () => {
  assert.equal(SRC.series.carMargin, undefined);
  assert.equal(SRC.assume.carMargin.v, 0.2);
  assert.match(SRC.assume.carMargin.basis, /2025-29.*18%.*원문 미확인/);
  assert.ok(bad(t => { delete t.assume.carMargin.basis; }));
  assert.ok(bad(t => { t.assume.carMargin.v = null; }));
  assert.ok(bad(t => { delete t.assume; }));
  assert.ok(bad(t => { t.series.carMargin = [{ from: '2026-07', v: 0.2, status: 'final', ref: 'x' }]; }));
  assert.deepEqual(require('../../api/model.js')._bundle().RORLaw.assume, { carMargin: { v: 0.2 } });
});
test('the visitor texts say what the law says', () => {
  const item = (id) => SRC.items.find(i => i.id === id), change = (id, from) => item(id).steps.find(s => s.from === from).change;
  assert.equal(change('cgt', '2027-01').basic, '10년 이상 산 1주택(30억 원 이하) 기본공제 250만 → 2,500만 원');
  assert.equal(change('jbt', '2027-01').oneLive, '1주택 공제 12억 → 14억 원(사는 집)'); assert.equal(change('jbt', '2027-01').eachAway, '부부가 각자 받는 공제 9억 → 6억 원(안 사는 집)');
  assert.equal(item('cgt').note, '2년 이상 가진 집으로 계산했어요. 필요경비와 다른 양도는 넣지 않았어요.');
  assert.equal(SRC.maybe.find(m => m.name === '조합 예탁금에 세금 매기기').who, '소득이 많고 조합 예금에 새로 드는 사람');
});
test('a step says one thing to everybody, or one thing for each situation the rule tells apart', () => {
  const at = (t, id, from) => t.items.find(i => i.id === id).steps.find(s => s.from === from), says = (f) => { const t = copy(); f(t); return B.check(t).join(); };
  assert.match(says(t => { at(t, 'cgt', '2028-01').change.four = 'x'; }), /cgt step 2028-01.*unknown situation four/);
  assert.match(says(t => { at(t, 'jbt', '2027-01').change.two = 'x'; }), /unknown situation two/);
  assert.match(says(t => { at(t, 'nps', '2027-01').change = { two: 'x' }; }), /unknown situation two/);
  assert.match(says(t => { at(t, 'toll', '2027-01').change = { rate: 'x' }; }), /unknown situation rate/);
  assert.match(says(t => { at(t, 'cgt', '2028-01').change.two = ''; }), /two: no text/); assert.match(says(t => { at(t, 'cgt', '2028-01').change.two = 5; }), /two: no text/);
  for (const change of ['', null, 5, [], ['x'], {}]) assert.ok(bad(t => { at(t, 'cgt', '2028-01').change = change; }), JSON.stringify(change));
  /* a situation the values call for may not be left out, or that person would read nothing */
  const lost = { cgt: { '2026-05': ['two', 'three', 'noLong'], '2027-01': ['basic', 'basicShared'], '2028-01': ['two', 'three', 'living', 'holding', 'limit'], '2029-01': ['two', 'three', 'living', 'noLong', 'limit'] },
    jbt: { '2027-01': ['oneLive', 'oneAway', 'coupleLive', 'eachAway', 'many', 'ratio', 'rates', 'credit', 'cap', 'toOne', 'toEach'], '2028-01': ['rates', 'credit', 'cap', 'toOne', 'toEach'] },
    car: { '2027-01': ['hy', 'ev', 'h2'], '2028-01': ['ev', 'h2'], '2029-01': ['ev', 'h2'] }, nps: { '2026-07': ['high', 'low'] }, nhi: { '2026-01': ['rate', 'cap'] }, ltc: { '2026-01': ['rate', 'cap'] } };
  for (const id in lost) for (const from in lost[id]) {
    assert.deepEqual(Object.keys(at(SRC, id, from).change).sort(), lost[id][from].slice().sort(), id + ' ' + from);
    for (const k of lost[id][from]) assert.match(says(t => { delete at(t, id, from).change[k]; }), new RegExp(id + ' step ' + from + '.*' + k + ': no text'));
  }
});
test('no text carries markup or is blank', () => {
  const item = (t) => t.items.find(i => i.id === 'cgt');
  const at = { 'item name': [t => item(t), 'name'], 'item law': [t => item(t), 'law'], 'item note': [t => item(t), 'note'], 'one text': [t => t.items.find(i => i.id === 'toll').steps[0], 'change'],
    'a situation': [t => item(t).steps[0].change, 'two'], 'soon name': [t => t.soon[0], 'name'], 'soon state': [t => t.soon[0], 'state'], 'soon when': [t => t.soon[0], 'when'], 'maybe name': [t => t.maybe[0], 'name'], 'maybe who': [t => t.maybe[0], 'who'] };
  for (const [name, [of, k]] of Object.entries(at)) {
    for (const v of ['<b>x</b>', 'a < b', 'a > b', ' ', '\u00a0\n', undefined, 5]) assert.ok(bad(t => { of(t)[k] = v; }), name + ' ' + JSON.stringify(v));
    assert.equal(bad(t => { of(t)[k] = ''; }), name !== 'item note', name);                    /* an item may have no note */
  }
});
test('one text for everybody is refused where the values tell people apart', () => {
  const plain = (id, from) => { const t = copy(); t.items.find(i => i.id === id).steps.find(s => s.from === from).change = '모두에게 하는 말'; return B.check(t).join(); };
  for (const [id, from] of [['cgt', '2026-05'], ['cgt', '2027-01'], ['cgt', '2028-01'], ['cgt', '2029-01'], ['jbt', '2027-01'], ['jbt', '2028-01'], ['car', '2027-01'], ['nps', '2026-07'], ['nhi', '2026-01'], ['ltc', '2026-01']])
    assert.match(plain(id, from), new RegExp(id + ' step ' + from + '.*one text for'), id + ' ' + from);
  for (const [id, from] of [['nps', '2027-01'], ['car', '2026-07'], ['card', '2027-01'], ['rent', '2027-01'], ['toll', '2028-01'], ['sewer', '2028-01']]) assert.equal(plain(id, from), '');
});
test('the long-term care rate for 2027 is waiting or confirmed, in the series and in its step alike', () => {
  const rate = SRC.series.ltcRate.find(x => x.from === '2027-01'), step = SRC.items.find(i => i.id === 'ltc').steps.find(x => x.from === '2027-01');
  assert.ok(['pending', 'final'].includes(rate.status), rate.status);
  assert.equal(step.status === 'pending', rate.status === 'pending');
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
  assert.equal(m.RORLaw.read, SRC.read);
  assert.equal(m.RORLaw.series.npsRate[0].ref, undefined);
  assert.ok(Object.values(m.RORLaw.series).every(s => s.every(x => x.ref === undefined)));
  assert.equal(m.RORLaw.base, undefined);
});
