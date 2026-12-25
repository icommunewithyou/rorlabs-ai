'use strict';
/* '위험 자세히' for 사고: road crashes are not in it (they are in 교통), and the sex-and-age step has its own words. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const risk = read('site/assets/ror-risk.js');
const grab = re => { const m = risk.match(re); assert.ok(m, String(re)); return m[1]; };

test('the accident window says road crashes are left out and where they are counted', () => {
  const t = grab(/accT:'([^']*)'/), p = grab(/accP:'([^']*)'/);
  assert.ok(t.includes('교통사고') && /제외/.test(t), t);
  assert.ok(p.includes("‘교통’ 항목") && p.includes('일하다'), p);
});
test('it is drawn for the accident area of the Korean page only, before the sample and the answered parts split', () => {
  const at = risk.indexOf("if(k==='M2'&&KO){body.appendChild(el('div','rk-h',esc(L.accT)))"), split = risk.indexOf('if(!r.stage){');
  assert.ok(at > -1 && at < split);
  assert.equal((risk.match(/accT:/g) || []).length, 1);
});
test('the sex-and-age step reads in plain words in both languages', () => {
  const f = [...risk.matchAll(/injury:(function\(x\)\{.*?\}),?\r?\n/g)].map(m => (0, eval)('(' + m[1] + ')'));
  assert.equal(f.length, 2);
  assert.equal(f[0]({ from: 45, to: 54, sex: 'f' }), '나이·성별 · 45~54세 여성');
  assert.equal(f[0]({ from: 75, sex: 'm' }), '나이·성별 · 75세 이상 남성');
  assert.equal(f[0]({ from: 15, to: 24, sex: 'all' }), '나이 · 15~24세');
  assert.equal(f[1]({ from: 45, to: 54, sex: 'f' }), 'Age and sex · 45-54 female');
  assert.equal((risk.match(/injury:'[^']+'/g) || []).length, 2);
});
test('the area line of the accident window does not name traffic: only the life-safety grade is used there', () => {
  assert.match(read('api/engine.js'), /e\.M2 = gd\(3, 5\);\s+\/\* 사고: life-safety grade \*\//);
  assert.equal(grab(/districtM2:'([^']*)'/), '사는 지역의 생활안전 등급(행정안전부 지역안전지수)을 반영해요. 교통 등급은 넣지 않았어요.');
  assert.ok(risk.includes("if(k==='M2'&&s.f==='district'&&Q.districtM2)return Q.districtM2;"));
});
test('the browser engine lets out the band and the sex, never the ratio', () => {
  assert.match(read('web-src/ror-core.js'), /injury:\['from','to','sex'\]/);
});
