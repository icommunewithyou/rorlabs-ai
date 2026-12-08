'use strict';
/* 기상청 특보구역 (세분화 2026-06-01, warning_zone_detailed_guide_2.pdf) and the live t6 wording (e.g. "전남광주통합시(흑산도.홍도)")
   → which saved places a 경보 reaches. Result per place: 'exact' | 'part' | null. */
const test = require('node:test');
const assert = require('node:assert');
const wrn = require('../../api/wrn.js');

const hit = (text, sido, sgg) => {
  let best = null;
  wrn.parse(text).forEach(w => w.areas.forEach(a => {
    const c = wrn.covers(a, { sido: sido, sgg: sgg });
    if (c && (best === null || c.exact)) best = c.exact ? 'exact' : 'part';
  }));
  return best;
};
const IC = '인천광역시';

test('the merged 전남광주통합시 reaches places saved under 광주광역시 and 전라남도', () => {
  const t = 'o 호우경보 : 전남광주통합시';
  assert.strictEqual(hit(t, '광주광역시', '동구'), 'exact');
  assert.strictEqual(hit(t, '전라남도', '목포시'), 'exact');
  assert.strictEqual(hit(t, '경상남도', '창원시'), null);
  for (const name of ['전남광주통합특별시', '광주특별시']) assert.strictEqual(hit('o 호우경보 : ' + name, '전라남도', '여수시'), 'exact', name);
});

test('zones inside the merged region map to the right old province', () => {
  const t = 'o 호우경보 : 전남광주통합시(광주서부, 나주서북부)';
  assert.strictEqual(hit(t, '광주광역시', '광산구'), 'exact');
  assert.strictEqual(hit(t, '광주광역시', '동구'), null);
  assert.strictEqual(hit(t, '전라남도', '나주시'), 'part');
  assert.strictEqual(hit(t, '전라남도', '목포시'), null);
  const both = 'o 호우경보 : 전남광주통합시(광주동부)';
  for (const g of ['동구', '서구', '남구', '북구']) assert.strictEqual(hit(both, '광주광역시', g), 'exact', g);
  assert.strictEqual(hit(both, '전라남도', '목포시'), null);
});

test('the live text of 2026-12-08 19:30 maps island and split zones without alerting the whole province', () => {
  const t = 'o 강풍경보 : 서해5도(백령도.대청도), 경상북도(영덕, 포항, 울진평지, 경주동부), 전남광주통합시(흑산도.홍도)';
  assert.strictEqual(hit(t, IC, '옹진군'), 'part');
  assert.strictEqual(hit(t, IC, '강화군'), null);
  assert.strictEqual(hit(t, IC, '미추홀구'), null);
  assert.strictEqual(hit(t, '경상북도', '영덕군'), 'exact');
  assert.strictEqual(hit(t, '경상북도', '포항시'), 'exact');
  assert.strictEqual(hit(t, '경상북도', '울진군'), 'part');
  assert.strictEqual(hit(t, '경상북도', '경주시'), 'part');
  assert.strictEqual(hit(t, '경상북도', '안동시'), null);
  assert.strictEqual(hit(t, '전라남도', '신안군'), 'part');
  assert.strictEqual(hit(t, '전라남도', '목포시'), null);
  assert.strictEqual(hit(t, '광주광역시', '광산구'), null);
});

test('Incheon zones reach both the new and the old 구 names', () => {
  const north = 'o 호우경보 : 인천(인천북부)';
  for (const g of ['서해구', '검단구', '서구', '부평구', '계양구']) assert.strictEqual(hit(north, IC, g), 'exact', g);
  for (const g of ['미추홀구', '영종구', '강화군']) assert.strictEqual(hit(north, IC, g), null, g);
  const south = 'o 호우경보 : 인천(인천남부)';
  for (const g of ['제물포구', '동구', '미추홀구', '연수구', '남동구']) assert.strictEqual(hit(south, IC, g), 'exact', g);
  assert.strictEqual(hit(south, IC, '중구'), 'part');
  assert.strictEqual(hit(south, IC, '서해구'), null);
  const yj = 'o 호우경보 : 인천(인천영종)';
  assert.strictEqual(hit(yj, IC, '영종구'), 'exact');
  assert.strictEqual(hit(yj, IC, '중구'), 'part');
  assert.strictEqual(hit(yj, IC, '미추홀구'), null);
  assert.strictEqual(hit('o 호우경보 : 인천(남부)', IC, '미추홀구'), 'exact');
});

test('the older "인천" city zone reaches every city 구 but not the islands', () => {
  const t = 'o 호우경보 : 인천(인천, 강화)';
  for (const g of ['미추홀구', '서해구', '제물포구', '영종구', '서구', '중구']) assert.strictEqual(hit(t, IC, g), 'exact', g);
  assert.strictEqual(hit(t, IC, '강화군'), 'exact');
  assert.strictEqual(hit(t, IC, '옹진군'), null);
  const isl = 'o 호우경보 : 인천(연평도·우도)';
  assert.strictEqual(hit(isl, IC, '옹진군'), 'part');
  assert.strictEqual(hit(isl, IC, '강화군'), 'part');
});

test('a split 시·군 zone reaches that 시·군 in part and nobody else in the province', () => {
  assert.strictEqual(hit('o 호우경보 : 경기도(파주서북부)', '경기도', '파주시'), 'part');
  assert.strictEqual(hit('o 호우경보 : 경기도(파주서북부)', '경기도', '수원시'), null);
  assert.strictEqual(hit('o 호우경보 : 충청북도(청주서부)', '충청북도', '청주시'), 'part');
  assert.strictEqual(hit('o 호우경보 : 충청북도(청주서부)', '충청북도', '충주시'), null);
  assert.strictEqual(hit('o 대설경보 : 강원도(고성산지, 인제산지)', '강원특별자치도', '고성군'), 'part');
  assert.strictEqual(hit('o 대설경보 : 강원도(고성산지, 인제산지)', '강원특별자치도', '속초시'), null);
  assert.strictEqual(hit('o 호우경보 : 세종(세종남부)', '세종특별자치시', '세종시'), 'part');
  assert.strictEqual(hit('o 호우경보 : 제주도(제주시북부)', '제주특별자치도', '제주시'), 'part');
  assert.strictEqual(hit('o 호우경보 : 제주도(제주시북부)', '제주특별자치도', '서귀포시'), null);
  assert.strictEqual(hit('o 강풍경보 : 전북자치도(군산어청도)', '전북특별자치도', '군산시'), 'part');
  assert.strictEqual(hit('o 강풍경보 : 충청남도(보령도서)', '충청남도', '보령시'), 'part');
});

test('a zone written with a bracket inside the bracket is read whole', () => {
  const t = 'o 호우경보 : 대구(대구(군위), 달성북부), 충청남도(보령(보령도서제외))';
  assert.strictEqual(hit(t, '대구광역시', '군위군'), 'exact');
  assert.strictEqual(hit(t, '대구광역시', '달성군'), 'part');
  assert.strictEqual(hit(t, '대구광역시', '수성구'), null);
  assert.strictEqual(hit(t, '충청남도', '보령시'), 'exact');
  assert.strictEqual(hit(t, '충청남도', '서산시'), null);
});

test('광역시 sub-zones list their 구', () => {
  assert.strictEqual(hit('o 호우경보 : 부산(부산중부)', '부산광역시', '동래구'), 'exact');
  assert.strictEqual(hit('o 호우경보 : 부산(부산중부)', '부산광역시', '해운대구'), null);
  assert.strictEqual(hit('o 호우경보 : 울산(울산서부)', '울산광역시', '울주군'), 'exact');
  assert.strictEqual(hit('o 호우경보 : 울산(울산서부)', '울산광역시', '중구'), null);
  assert.strictEqual(hit('o 호우경보 : 대구(대구중부)', '대구광역시', '수성구'), 'exact');
  assert.strictEqual(hit('o 호우경보 : 서울(서울서북권)', '서울특별시', '마포구'), 'exact');
  assert.strictEqual(hit('o 호우경보 : 서울동남권', '서울특별시', '강남구'), 'exact');
});

test('a regional zone that cannot be mapped still reaches the province in part', () => {
  assert.strictEqual(hit('o 호우경보 : 경기도(경기북부)', '경기도', '가평군'), 'part');
  assert.strictEqual(hit('o 호우경보 : 경기도(가평, 양평)', '경기도', '가평군'), 'exact');
  assert.strictEqual(hit('o 호우경보 : 경기도(가평, 양평)', '경기도', '수원시'), null);
});

test('a mountain or island zone reaches the 시·군 only in part', () => {
  assert.strictEqual(hit('o 대설경보 : 제주도(제주도산지)', '제주특별자치도', '제주시'), 'part');
  assert.strictEqual(hit('o 대설경보 : 제주도(제주도산지)', '제주특별자치도', '서귀포시'), 'part');
  assert.strictEqual(hit('o 대설경보 : 강원도(강원북부산지)', '강원특별자치도', '속초시'), 'part');
  assert.strictEqual(hit('o 강풍경보 : 인천(옹진)', IC, '옹진군'), 'part');
  assert.strictEqual(hit('o 강풍경보 : 인천(옹진)', IC, '강화군'), null);
});

test('a table zone written without its province is still found', () => {
  assert.strictEqual(hit('o 강풍경보 : 백령도.대청도', IC, '옹진군'), 'part');
  assert.strictEqual(hit('o 강풍경보 : 연평도·우도', IC, '강화군'), 'part');
  assert.strictEqual(hit('o 호우경보 : 인천북부', IC, '부평구'), 'exact');
  assert.strictEqual(hit('o 호우경보 : 인천북부', IC, '미추홀구'), null);
  assert.strictEqual(hit('o 강풍경보 : 추자도', '제주특별자치도', '제주시'), 'part');
  assert.strictEqual(hit('o 호우경보 : 부산중부', '부산광역시', '동래구'), 'exact');
});
