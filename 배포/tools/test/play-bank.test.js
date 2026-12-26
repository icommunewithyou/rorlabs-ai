/* 오늘의 촉: the question bank (tools/play-bank.js): one subject of a captured statistics table becomes one share
   question per group of people the table has a row for. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Bank = require('../play-bank.js');

const HEAD = ['행정구역별(1)', '특성별(1)', '특성별(2)'];
const table = rows => ({ tblId: 'T', grid: [HEAD.concat(['2026', '2026', '2026', '2026']), HEAD.concat(['2) 계', '매우  불안', '약간 불안', '안전']), ['', '', '', '', '', '', '']].concat(rows) });
const ROWS = [
  ['전국', '전체', '계', '100.0', '10.0', '18.4', '71.6'],
  ['', '성별', '남자', '100.0', '4.1', '10.2', '85.7'],
  ['', '', '여자', '100.0', '15.8', '26.5', '57.7'],
  ['', '연령', '13∼19세', '100.0', '9.0 *', '20.0', '71.0'],
  ['', '', '20∼29세', '100.0', '12.0', '21.5', '66.5'],
  ['', '', '60∼64세', '100.0', '8.0', '17.0', '75.0'],
  ['', '', '65세이상', '100.0', '7.0', '15.5', '77.5'],
  ['', '세대구분', '1인가구', '100.0', '11.0', '19.0', '70.0'],
  ['', '', '2세대가구', '100.0', '9.0', '18.0', '73.0'],
  ['', '혼인상태', '미 혼', '100.0', '12.5', '22.0', '65.5'],
  ['', '가구소득', '100만원 미만', '100.0', '9.0', '17.0', '74.0'],
  ['', '연령*성별', '20∼29세*여자', '100.0', '21.0', '33.3', '45.7'],
  ['', '', '60세 이상*남자', '100.0', '3.0', '-', '88.0'],
  ['서울특별시', '전체', '계', '100.0', '50.0', '50.0', '0.0'],
  ['', '성별', '남자', '100.0', '50.0', '50.0', '0.0']
];
const TOPIC = { key: 'night', area: 'M6', table: 'T', cols: ['매우 불안', '약간 불안'], ask: '밤길이 불안하다는 사람은?', text: '밤길이 불안하다고 답한 사람의 비율', pop: '13세 이상' };
const made = (topic, rows) => Object.fromEntries(Bank.topicStats(Object.assign({}, TOPIC, topic), table(rows || ROWS), '국가데이터처').map(s => [s.group, s]));

test('a row of the table is a group of people, named the way the question says it', () => {
  const who = (kind, label) => { const g = Bank.groupOf(kind, label); return g && [g.slug, g.who]; };
  assert.deepEqual(who('전체', '계'), ['all', null]);
  assert.deepEqual(who('성별', '여자'), ['f', '여자']);
  assert.deepEqual(who('연령', '20∼29세'), ['a20', '20대']);
  assert.deepEqual(who('연령', '13∼19세'), ['a13t19', '13~19세']);
  assert.deepEqual(who('연령', '19~29세'), ['a19t29', '19~29세']);
  assert.deepEqual(who('연령', '13∼18세'), ['a13t18', '13~18세']);
  assert.deepEqual(who('연령', '30∼34세'), ['a30t34', '30~34세']);
  assert.deepEqual(who('연령', '80세 이상'), ['a80p', '80세 이상']);
  assert.deepEqual(who('경제활동상태', '취 업'), ['work', '일하는 사람(취업자)']);
  assert.deepEqual(who('연령', '80세이상'), ['a80p', '80세 이상']);
  assert.deepEqual(who('연령*성별', '60세 이상*남자'), ['a60pm', '60세 이상 남자']);
  assert.deepEqual(who('세대구분', '1인가구'), ['solo', '1인 가구로 사는 사람']);
  assert.deepEqual(who('혼인상태', '배우자 있음'), ['married', '배우자가 있는 사람']);
  assert.deepEqual(who('동·읍면부', '읍면부'), ['rural', '읍·면 지역에 사는 사람']);
  [['연령', '60∼64세'], ['연령', '70세이상'], ['가구소득', '100만원 미만'], ['교육정도', '대졸이상'], ['혼인상태', '이 혼'], ['직업', '사 무']]
    .forEach(([k, l]) => assert.equal(Bank.groupOf(k, l), null, k + ' ' + l));
});

test('a subject gives one question per group, its value the sum of the answer columns as the page shows them', () => {
  const s = made();
  assert.deepEqual(Object.keys(s).sort(), ['a20', 'a20f', 'a65p', 'all', 'f', 'm', 'single', 'solo']);
  assert.deepEqual([s.all.value, s.f.value, s.m.value, s.a20f.value], [28.4, 42.3, 14.3, 54.3]);
  assert.deepEqual(s.f, {
    id: 's-b-night-f', topic: 'night', group: 'f', label: '여자', area: 'M6', text: '여자 가운데 밤길이 불안하다고 답한 사람의 비율 (13세 이상 조사)', value: 42.3, unit: '%', year: 2026,
    org: '국가데이터처', measure: 'share', dim: null, who: '여자', ask: '밤길이 불안하다는 사람은?'
  });
  assert.equal(s.all.who, '13세 이상', 'the whole row is asked of the people the table counts');
  assert.equal(s.all.text, '13세 이상 가운데 밤길이 불안하다고 답한 사람의 비율');
});

test('a group with a cell the page marks as uncertain, or with none, is not asked', () => {
  const s = made();
  assert.equal(s.a13t19, undefined, 'the starred cell');
  assert.equal(s.a60pm, undefined, 'the empty cell');
  assert.ok(made({ cols: ['안전'] }).a13t19, 'the same row is asked when the columns used are sound');
});

test('only the nation-wide rows are read', () => {
  assert.equal(made().m.value, 14.3);
  assert.equal(Object.values(made()).filter(q => q.value === 100).length, 0);
});

test('a subject counted among a part of the people names that part, and leaves out the groups that would read badly', () => {
  const s = made({ of: '가구주', pop: '19세 이상 가구주' });
  assert.equal(s.f.who, '여자 가구주');
  assert.equal(s.a20f.text, '20대 여자 가구주 가운데 밤길이 불안하다고 답한 사람의 비율 (19세 이상 가구주 조사)');
  const old = made({ pre: '60세 이상', pop: '60세 이상', groups: ['all', 'm', 'f'] });
  assert.deepEqual([old.all.who, old.m.who, old.f.who], ['60세 이상', '60세 이상 남자', '60세 이상 여자']);
  assert.equal(s.all.who, '19세 이상 가구주');
  assert.equal(s.solo, undefined);
  assert.equal(s.single, undefined);
});

test('a subject can name the only groups it is asked of', () => {
  assert.deepEqual(Object.keys(made({ groups: ['all', 'm', 'f'] })).sort(), ['all', 'f', 'm']);
});

test('the whole-population row is left to the statistic written by hand when there is one', () => {
  assert.equal(made({ same: 's-night-walk-uneasy' }).all, undefined);
  assert.ok(made({ same: 's-night-walk-uneasy' }).f);
});

test('a column that is not there, or is there twice, stops the build', () => {
  assert.throws(() => made({ cols: ['아주 불안'] }), /column "아주 불안" is in the table 0 times/);
  const twice = table(ROWS);
  twice.grid[1] = HEAD.concat(['계', '약간 불안', '약간 불안', '안전']);
  assert.throws(() => Bank.topicStats(TOPIC, twice, 'x'), /is in the table/);
  assert.throws(() => made({ cols: ['계', '안전'] }), /more than 100/);
});

test('a table of two years, or without numbers, is refused', () => {
  const two = table(ROWS);
  two.grid[0] = HEAD.concat(['2024', '2024', '2026', '2026']);
  assert.throws(() => Bank.topicStats(TOPIC, two, 'x'), /more than one year/);
  assert.throws(() => Bank.topicStats(TOPIC, { tblId: 'T', grid: [HEAD, HEAD] }, 'x'), /no row of numbers/);
});

/* ---------------- the bank as built: tools/data/play/bank-2026.json over the captured tables */
const DATA = path.join(__dirname, '..', 'data', 'play');
const bank = JSON.parse(fs.readFileSync(path.join(DATA, 'bank-2026.json'), 'utf8'));
const Data = require('../../site/assets/play-data.js');
const Core = require('../../site/assets/ror-play-core.js');
const capture = id => JSON.parse(fs.readFileSync(path.join(DATA, 'tables-2026', '101_' + id + '.json'), 'utf8'));

test('every question of the bank in the page is the value of its captured cells', () => {
  const page = Object.fromEntries(Data.stats.filter(s => s.topic && /^s-b-/.test(s.id)).map(s => [s.id, s]));
  let n = 0;
  bank.topics.forEach(topic => Bank.topicStats(topic, capture(topic.table), bank.org).forEach(q => {
    const s = page[q.id];
    assert.ok(s, q.id + ' is in the page');
    assert.deepEqual([s.value, s.who, s.ask, s.text, s.year, s.area, s.topic], [q.value, q.who, q.ask, q.text, q.year, q.area, q.topic], q.id);
    n += 1;
  }));
  assert.equal(n, Object.keys(page).length, 'and the page has no other');
});

test('values read by eye from the public page', () => {
  const v = id => Data.stats.find(s => s.id === id).value;
  /* 건강평가(13세 이상 인구), 2026: 20∼29세 매우좋다 28.3 + 좋은 편이다 50.9; 여자 11.1 + 42.8 */
  assert.equal(v('s-b-health-good-a20'), 79.2);
  assert.equal(v('s-b-health-good-f'), 53.9);
});

test('the bank has more than a thousand questions, every one with a short question, and no id twice', () => {
  const slides = Core.slidePool(Data.stats), ids = Data.stats.map(s => s.id);
  assert.ok(slides.length >= 1100, String(slides.length));
  assert.equal(new Set(ids).size, ids.length);
  slides.forEach(s => {
    assert.match(s.id, /^s-[a-z0-9-]+$/);
    assert.ok(s.who && s.who.length <= 40 && s.ask.length >= 2 && s.ask.length <= 40, s.id);
    assert.ok(s.value >= 0 && s.value <= 100, s.id);
  });
  Object.keys(Data.areas).forEach(area => assert.ok(slides.some(s => s.area === area), area));
});

test('with the bank as it is, a year of days asks no share question twice, and a subject comes back no sooner than a week later', () => {
  [2027, 2028].forEach(year => {
    const seen = new Set(), last = {}, byId = Object.fromEntries(Data.stats.map(s => [s.id, s]));
    for (let t = Date.UTC(year, 0, 1), day = 0; t < Date.UTC(year + 1, 0, 1); t += 86400000, day += 1) {
      const key = new Date(t).toISOString().slice(0, 10);
      Core.dailySet(Data.stats, key).filter(q => q.type === 'slide').forEach(q => {
        const topic = byId[q.id].topic || q.id;
        assert.ok(!seen.has(q.id), key + ' asks ' + q.id + ' again');
        seen.add(q.id);
        if (last[topic] !== undefined) assert.ok(day - last[topic] >= 7, key + ' ' + topic);
        last[topic] = day;
      });
    }
  });
});

test('with the counts as they are, a year of days asks no pair of counts twice, and every count has a short name', () => {
  const counts = Core.duelPool(Data.stats);
  counts.forEach(s => assert.ok(typeof s.name === 'string' && s.name.length >= 2 && s.name.length <= 40, s.id));
  [2027, 2028].forEach(year => {
    const seen = new Set();
    for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += 86400000) {
      const key = new Date(t).toISOString().slice(0, 10);
      Core.dailySet(Data.stats, key).filter(q => q.type === 'duel').forEach(q => {
        const pair = [q.a, q.b].sort().join(' ');
        assert.ok(!seen.has(pair), key + ' asks ' + pair + ' again');
        seen.add(pair);
      });
    }
  });
});

test('the counts read from captured tables are the cells on the screen', () => {
  const grid = f => JSON.parse(fs.readFileSync(path.join(DATA, 'tables-2026', f + '.json'), 'utf8')).grid;
  const v = id => Data.stats.find(s => s.id === id).value;
  const num = s => Number(String(s).split(',').join(''));
  /* 범죄발생 및 검거현황 (전국), 2025, 발생건수: the rows carry their group only on its first line */
  const crime = grid('132_DT_132004_A001');
  assert.deepEqual([crime[0][3], crime[1][3]], ['2025', '발생건수 (건)']);
  const row = (a, b, c) => { let g = '', h = ''; return crime.find(r => { if (r[0]) { g = r[0]; h = ''; } if (r[1]) h = r[1]; return g === a && h === b && r[2] === c; }); };
  assert.equal(num(row('지능범죄', '사기', '소계')[3]), v('s-c-fraud'));
  assert.equal(num(row('절도범죄', '소계', '소계')[3]), v('s-c-theft'));
  assert.equal(num(row('폭력범죄', '폭행', '소계')[3]), v('s-c-assault'));
  assert.equal(num(row('기타범죄', '스토킹처벌법', '소계')[3]), v('s-c-stalking'));
  assert.equal(num(row('교통범죄', '교통사고외', '도로교통법(무면허운전)')[3]), v('s-c-unlicensed'));
  assert.equal(num(row('강력범죄', '강도', '소계')[3]), v('s-c-robbery'));
  /* 발화요인에 대한 월별 화재발생현황, 2025, 합계 */
  const fire = grid('156_DT_15601N_001'), sum = fire.find(r => r[0] === '합계');
  const cause = name => num(sum[fire[1].findIndex((c, i) => fire[0][i] === '2025' && c === name)]);
  assert.equal(cause('부주의'), v('s-f-careless'));
  assert.equal(cause('전기적요인'), v('s-f-electric'));
  assert.equal(cause('자연적요인'), v('s-f-natural'));
  assert.equal(cause('계'), v('s-fires'));
  /* 발화요인에 대한 장소별 화재발생현황, 2025, 계 */
  const place = grid('156_DT_15601N_006'), at = place[1].findIndex((c, i) => place[0][i] === '2025' && c === '계');
  const where = name => num(place.find(r => r[0] === name && r[1] === '소계')[at]);
  assert.equal(where('주거'), v('s-f-home'));
  assert.equal(where('자동차,철도차량'), v('s-f-vehicle'));
  assert.equal(where('교육시설'), v('s-f-school'));
});

test('a row named like something every object has is no group', () => {
  assert.equal(Bank.groupOf('성별', 'constructor'), null);
  assert.equal(Bank.groupOf('성별', 'toString'), null);
  assert.equal(Bank.groupOf('연령*성별', '20~29세*constructor'), null);
});

test('more values read by eye from the captured cells: two answers added, older people, heads of households', () => {
  const page = Object.fromEntries(require('../../site/assets/play-data.js').stats.map(s => [s.id, s]));
  const eye = {
    's-b-night-walk-m': [14.5, 2026, '남자'], 's-b-night-walk-f': [42.1, 2026, '여자'], 's-b-night-walk-a70': [29.8, 2026, '70대'],
    's-b-old-earning-all': [41.7, 2025, '60세 이상'], 's-b-old-earning-m': [52, 2025, '60세 이상 남자'], 's-b-old-earning-f': [32.9, 2025, '60세 이상 여자'],
    's-b-income-short-all': [51.7, 2025, '19세 이상 가구주'], 's-b-income-short-f': [57.3, 2025, '여자 가구주'], 's-b-income-short-a65p': [56.4, 2025, '65세 이상 가구주'],
    's-b-drives-all': [54.7, 2026, '19세 이상'], 's-b-drives-m': [70.2, 2026, '남자'], 's-b-drives-a70': [33.8, 2026, '70대']
  };
  Object.keys(eye).forEach(id => assert.deepEqual([page[id].value, page[id].year, page[id].who], eye[id], id));
});

test('the deaths by cause are the cells of the table screen set to the whole year, read apart from the first reading', () => {
  const cap = JSON.parse(fs.readFileSync(path.join(DATA, 'tables-2026', '101_DT_1B34E02.json'), 'utf8'));
  const page = Object.fromEntries(require('../../site/assets/play-data.js').stats.map(s => [s.id, s]));
  const num = s => Number(String(s).split(',').join(''));
  assert.deepEqual(cap.grid[0], ['사망원인별(104항목)', '성별', '2025']);
  assert.equal(cap.unit, '(단위: 명)');
  const row = name => { const r = cap.grid.filter(x => x[0] === name && x[1] === '계'); assert.equal(r.length, 1, name); return num(r[0][2]); };
  const rows = {
    'pneumonia': '폐렴 (J12-J18)', 'stroke': '뇌혈관 질환 (I60-I69)', 'lung-cancer': '기관, 기관지 및 폐의 악성신생물 (C33-C34)',
    'heart-attack': '허혈성 심장 질환 (I20-I25)', 'alzheimer': '알츠하이머병 (G30)', 'diabetes': '당뇨병 (E10-E14)',
    'liver-cancer': '간 및 간내 담관의 악성신생물 (C22)', 'colon-cancer': '결장, 직장 및 항문의 악성신생물 (C18-C21)', 'sepsis': '패혈증 (A40-A41)',
    'pancreas-cancer': '췌장의 악성신생물 (C25)', 'hypertension': '고혈압성 질환 (I10-I13)', 'liver-disease': '간 질환 (K70-K76)',
    'stomach-cancer': '위의 악성신생물 (C16)', 'copd': '만성 하기도 질환 (J40-J47)', 'transport': '운수사고 (V01-V99)',
    'breast-cancer': '유방의 악성신생물 (C50)', 'prostate-cancer': '전립선의 악성신생물 (C61)', 'falls': '낙상(추락) (W00-W19)',
    'leukemia': '백혈병 (C91-C95)', 'flu': '인플루엔자 (J09-J11)', 'tb': '호흡기 결핵 (A15-A16)', 'covid': '코로나19 (U07.1, U07.2, U10)',
    'smoke': '연기, 불 및 불꽃에 노출 (X00-X09)', 'poison': '유독성 물질에 의한 불의의 중독 및 노출 (X40-X49)'
  };
  const mine = Object.keys(page).filter(id => id.startsWith('s-d-'));
  assert.deepEqual(mine.map(id => id.slice(4)).sort(), Object.keys(rows).sort(), 'every count of deaths has its row');
  mine.forEach(id => { assert.equal(page[id].value, row(rows[id.slice(4)]), id); assert.equal(page[id].year, 2025); });
  assert.equal(row('계'), 362968);
});
