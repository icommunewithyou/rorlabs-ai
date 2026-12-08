'use strict';
/* District boundaries on the device (site/assets/kr-districts.js): lat/lon → 시·도 / 시·군·구, no network. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'site', 'assets', 'kr-districts.js');
const RORDistricts = require(FILE);
const { KR_REGIONS, regionList } = require('../../api/engine.js');

test('known places map to their district', () => {
  const cases = [
    ['서울시청', 37.5663, 126.9779, { sido: '서울특별시', sgg: '중구' }],
    ['강남구청', 37.5172, 127.0473, { sido: '서울특별시', sgg: '강남구' }],
    ['해운대', 35.1587, 129.1604, { sido: '부산광역시', sgg: '해운대구' }],
    ['수원시청', 37.2636, 127.0286, { sido: '경기도', sgg: '수원시' }],
    ['군위군청', 36.2428, 128.5728, { sido: '대구광역시', sgg: '군위군' }],
    ['세종시청', 36.4800, 127.2890, { sido: '세종특별자치시', sgg: '세종시' }],
    ['인천시청', 37.4563, 126.7052, { sido: '인천광역시', sgg: '남동구' }],
    ['전주시청', 35.8242, 127.1480, { sido: '전북특별자치도', sgg: '전주시' }],
    ['제주공항', 33.5104, 126.4914, { sido: '제주특별자치도', sgg: '제주시' }]
  ];
  for (const [name, lat, lon, want] of cases) {
    assert.deepEqual(RORDistricts.find(lat, lon), want, name);
  }
});

test("KR_REGIONS has Incheon's 2026 districts", () => {
  assert.equal(KR_REGIONS['인천광역시'], '제물포구 영종구 미추홀구 연수구 남동구 부평구 계양구 서해구 검단구 강화군 옹진군');
});

test('new Incheon districts are found', () => {
  const cases = [
    ['동인천역', 37.4752, 126.6327, '제물포구'],
    ['송림동', 37.4739, 126.6432, '제물포구'],
    ['운서역', 37.4925, 126.4935, '영종구'],
    ['인천공항 여객터미널', 37.4490, 126.4510, '영종구'],
    ['서구청', 37.5455, 126.6760, '서해구'],
    ['경서삼거리', 37.5524, 126.6502, '서해구'],
    ['검단우체국 부근', 37.6029, 126.6597, '검단구'],
    ['인천시청', 37.4563, 126.7052, '남동구']
  ];
  for (const [name, lat, lon, sgg] of cases) {
    assert.deepEqual(RORDistricts.find(lat, lon), { sido: '인천광역시', sgg }, name);
  }
});

test('points outside every district give null', () => {
  const cases = [
    ['sea', 34.0, 125.0],
    ['Tokyo', 35.68, 139.76],
    ['sea off Busan', 35.0, 129.5],
    ['NaN', NaN, 127]
  ];
  for (const [name, lat, lon] of cases) {
    assert.strictEqual(RORDistricts.find(lat, lon), null, name);
  }
});

test('every KR_REGIONS district is present exactly once', () => {
  const want = [];
  Object.keys(KR_REGIONS).forEach(sido => regionList(sido).forEach(r => want.push(sido + '|' + r.name)));
  const got = RORDistricts.pairs().map(p => p[0] + '|' + p[1]);
  assert.strictEqual(new Set(got).size, got.length, 'no duplicate pairs');
  assert.deepEqual(got.slice().sort(), want.slice().sort());
});

test('the file stays small', () => {
  assert.ok(fs.statSync(FILE).size < 600 * 1024, 'size ' + fs.statSync(FILE).size);
});

test('the module carries its version and source', () => {
  assert.strictEqual(typeof RORDistricts.version, 'string');
  assert.match(RORDistricts.source, /SGIS/);
  assert.match(RORDistricts.source, /admdongkor/);
});
