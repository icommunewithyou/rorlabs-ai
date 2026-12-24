/* the reminder for rules to re-check (tools/law-check.js) and the safety-rank table it watches. Every date is given:
   nothing here may start failing because time passed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');
const C = require('../law-check.js');
const { pinned } = require('./law-pin.js');

const ROOT = path.join(__dirname, '../..');
const RANK = '2027-01';

/* the real table with the facts these tests rest on pinned: it will be updated, the tests stay */
function table() {
  const t = pinned(require('../data/law/changes.json'));
  t.read = '2026-12-23';
  return t;
}
/* nothing but what the test puts in */
function bare(soon, series) { return { read: '2026-12-23', series: series || {}, items: table().items, soon: soon || [] }; }
const ids = (list, kind) => list.filter(x => !kind || x.kind === kind).map(x => x.id);
const soonIds = (when, today) => ids(C.due(bare([{ name: 'x', state: 's', when: when }]), today, RANK), 'pending');

test('a pending rule about to start is listed, with where to look it up', () => {
  const hit = C.due(table(), '2026-12-24', RANK).find(x => x.id === 'ltcRate');
  assert.equal(hit.kind, 'pending');
  assert.match(hit.text, /장기요양보험료/);
  assert.match(hit.text, /노인장기요양보험법 시행령/);
  assert.match(hit.text, /2027-01-01/);
});
test('it is not listed more than 60 days ahead, and stays listed once the day has passed', () => {
  assert.ok(!ids(C.due(table(), '2026-10-01', RANK)).includes('ltcRate'));
  assert.ok(!ids(C.due(table(), '2026-11-01', RANK)).includes('ltcRate'));
  assert.ok(ids(C.due(table(), '2026-11-02', RANK)).includes('ltcRate'));
  assert.ok(ids(C.due(table(), '2027-02-01', RANK)).includes('ltcRate'));
});
test('a confirmed rule is not listed', () => {
  const t = table();
  t.series.ltcRate.forEach(e => { e.status = 'final'; });
  assert.ok(!ids(C.due(t, '2026-12-24', RANK)).includes('ltcRate'));
});
test('announced rules: a day, a month, a year and no date', () => {
  assert.deepEqual(soonIds('2027-06-03', '2027-04-04'), ['x']);
  assert.deepEqual(soonIds('2027-06-03', '2027-04-03'), []);
  assert.deepEqual(soonIds('2027-01-31까지 인하', '2026-12-02'), ['x']);
  assert.deepEqual(soonIds('2027-01-31까지 인하', '2026-12-01'), []);
  assert.deepEqual(soonIds('2027년 4월 예정', '2027-01-31'), ['x']);    /* 1 April is 60 days on */
  assert.deepEqual(soonIds('2027년 4월 예정', '2027-01-30'), []);
  assert.deepEqual(soonIds('2027년', '2026-11-02'), ['x']);
  assert.deepEqual(soonIds('2027년', '2026-11-01'), []);
  assert.deepEqual(soonIds('시행일 미정', '2030-01-01'), []);
  assert.doesNotThrow(() => C.due(table(), '2030-01-01', RANK));
});
test('the table is stale more than 90 days after it was read', () => {
  assert.deepEqual(ids(C.due(bare(), '2027-03-23', '2027-03'), 'stale'), []);
  const hit = C.due(bare(), '2027-03-24', '2027-03');
  assert.deepEqual(ids(hit), ['read']);
  assert.equal(hit[0].kind, 'stale');
  assert.match(hit[0].text, /2026-12-23/);
});
test('the rank table is due 6 months after its month', () => {
  assert.ok(!ids(C.due(table(), '2027-06-30', RANK)).includes('rank'));
  const hit = C.due(table(), '2027-07-01', RANK).find(x => x.kind === 'rank');
  assert.equal(hit.id, 'rank');
  assert.match(hit.text, /2027-01/);
});
test('a date or month that is not one is refused', () => {
  assert.throws(() => C.due(table(), '2027-1-1', RANK));
  assert.throws(() => C.due(table(), '2027-01-01', undefined));
});

/* ---- words ---- */
const soonText = (when, today) => C.due(bare([{ name: '어떤 변화', state: '검토 중이에요', when: when }]), today, RANK)[0].text;
test('only a whole date is counted in days', () => {
  for (const when of ['2027년', '2027년 4월 예정']) {
    const text = soonText(when, '2027-03-01');
    assert.match(text, /날짜는 아직 정해지지 않았어요/);
    assert.doesNotMatch(text, /남았어요|지났어요|오늘/);
  }
  assert.match(soonText('2027-01-01 예정', '2026-12-24'), /8일 남았어요/);
  assert.match(soonText('2027년 4월 14일', '2027-04-15'), /1일 지났어요/);
});
test('an announced rule gives its recorded state first, then asks what became of it', () => {
  const text = soonText('2027-01-01', '2026-12-24');
  assert.ok(text.startsWith('어떤 변화: 검토 중이에요. 지금 어떻게 됐는지 확인해 주세요.'), text);
  assert.doesNotMatch(text, /국가법령정보센터|확정됐는지/);
});
test('a date that cannot be read is reported, not left out', () => {
  for (const when of ['내년 봄', '2027-02-31', '2027년 13월', '2027.04.01', '', undefined]) {
    const list = C.due(bare([{ name: '어떤 변화', state: 's', when: when }]), '2026-12-24', RANK);
    assert.deepEqual(ids(list), ['어떤 변화'], String(when));
    assert.match(list[0].text, /날짜를 읽지 못했어요/);
  }
  assert.deepEqual(soonIds('미정', '2030-01-01'), []);
});
test('a read day that cannot be read counts as stale', () => {
  for (const read of ['2026-13-01', '2026-02-30', '어제', undefined]) {
    const list = C.due(Object.assign(bare(), { read: read }), '2026-12-24', RANK);
    assert.deepEqual(ids(list, 'stale'), ['read'], String(read));
    assert.doesNotMatch(list[0].text, /NaN/);
  }
});
test('the law table check takes only dates the reminder can read', () => {
  const B = require('../build-law.js');
  const bad = f => { const t = table(); f(t); return B.check(t); };
  assert.deepEqual(B.check(require('../data/law/changes.json')), []);
  for (const when of ['2027-04-14', '2027년', '2027년 4월 예정', '2027년 4월 14일', '2027-01-31까지 인하', '2027-01-01 예정', '시행일 미정', '미정'])
    assert.deepEqual(bad(t => { t.soon[0].when = when; }), [], when);
  for (const when of ['내년 봄', '2027-02-31', '2027년 13월', '2027년 2월 30일', '2027-04-14 또는 그 뒤', '', undefined])
    assert.match(bad(t => { t.soon[0].when = when; }).join(), /soon\[0\]\.when/, String(when));
  assert.match(bad(t => { t.read = '2026-02-31'; }).join(), /read: not a date/);
  assert.match(bad(t => { t.items[0].steps[0].day = t.items[0].steps[0].from + '-32'; }).join(), /bad step/);
});
test('a day that is not on the calendar is refused', () => {
  assert.throws(() => C.due(table(), '2027-02-31', RANK));
  assert.throws(() => C.due(table(), '2027-13-01', RANK));
  assert.throws(() => C.due(table(), '2027-01-01', '2027-13'));
  assert.doesNotThrow(() => C.due(table(), '2028-02-29', RANK));
});

/* ---- the command line: the date as an argument keeps these fixed ---- */
const cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'tools/law-check.js'), ...args], { encoding: 'utf8' });
test('the command prints the list and ends with 1 when something is due', () => {
  const r = cli('2030-01-01');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /법령 표를 읽은 지/);
  assert.match(r.stdout, /안전 순위 표/);
  /* what to do after looking, once */
  assert.equal(r.stdout.split('확인한 다음에 할 일').length, 2);
  for (const words of ['node tools/build-law.js', 'status', '"final"', 'read', 'npm run build:public', 'node tools/scale/population.js --json',
    'RANK_Q', 'site/assets/ror-onboard.js', 'RANK_MONTH', 'base.fines', 'node tools/law-base.js --write', 'node --test tools/test/law-docs.test.js',
    'site/ko/index.html', 'docs/rorlabs-site-manual.html', '배포해야']) assert.ok(r.stdout.includes(words), words);
});
test('it ends with 0 when nothing is due, and with 2 on a bad date', () => {
  const r = cli('2020-01-01');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /다시 확인할 항목이 없어요/);
  assert.ok(!r.stdout.includes('확인한 다음에 할 일'));
  assert.equal(cli('tomorrow').status, 2);
  assert.equal(cli('2027-02-31').status, 2);
});

/* ---- the rank table on the site ---- */
function siteTables() {
  const src = fs.readFileSync(path.join(ROOT, 'site/assets/ror-onboard.js'), 'utf8');
  const m = src.match(/var RANK_Q=KO\?(\[[^\]]*\])\s*:(\[[^\]]*\]);/);
  return { KR: JSON.parse(m[1]), US: JSON.parse(m[2]) };
}
test('the Korean rank table is what the population script gives', () => {
  const out = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'tools/scale/population.js'), '--json'], { encoding: 'utf8' }));
  assert.deepEqual(siteTables().KR, out.KR);
});
/* made with engine 3.0.0 and left as it is: the script gives other U.S. numbers since the 3.2 baseline */
test('the U.S. rank table is unchanged', () => {
  const us = siteTables().US;
  assert.equal(us.length, 101);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(us)).digest('hex'), 'd57bd22b9bc0ff631ff76b5db05ad2e48ff003e5ddd2f7c5c9ea4d98615fae6c');
});
