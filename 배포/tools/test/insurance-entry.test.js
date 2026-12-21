'use strict';
/* Ways into the 보험금 점검 page, and the texts that say what it is not. Korean site only. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const risk = () => read('site/assets/ror-risk.js');

function stringObjects(src) {
  const start = src.indexOf('var L=KO?{');
  assert.ok(start >= 0, 'L object');
  let i = start + 'var L=KO?'.length, depth = 0, mid = -1, end = -1, q = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === "'" || c === '"') { q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { if (mid < 0) { mid = i; i = src.indexOf('{', i) - 1; } else { end = i; break; } } }
  }
  return { ko: src.slice(start, mid + 1), en: src.slice(mid + 1, end + 1) };
}
const sheetLine = needle => {
  const src = risk();
  const body = src.slice(src.indexOf('function factSections'), src.indexOf('function build('));
  return body.split('\n').find(l => l.includes(needle));
};

test('Korean strings carry the claims-check title and both sentences; English ones do not', () => {
  const { ko, en } = stringObjects(risk());
  assert.ok(ko.includes("insT:'보험금 점검'"));
  assert.ok(ko.includes('보험금을 청구할 때 회사 쪽 사정으로 덜 받거나 늦게 받는 길과 보험사별 공시 숫자를 먼저 보세요.'));
  assert.ok(ko.includes('보험금을 받을 때 생기는 세 가지 문제와 보험사별 공시 숫자예요.'));
  assert.ok(!en.includes('insT') && !en.includes('insP'));
});

test('the M1 sheet links to the life table, reading healthIns, only on the Korean site', () => {
  const line = sheetLine('/insurance.html"');
  assert.ok(line, 'M1 link');
  assert.match(line, /k==='M1'&&KO/);
  assert.match(line, /healthIns/);
  assert.ok(line.includes('보험금 점검 보기 →'));
});

test('the M3 sheet opens the car-insurance table, reading carIns, only on the Korean site', () => {
  const line = sheetLine('/insurance.html#auto');
  assert.ok(line, 'M3 link');
  assert.match(line, /k==='M3'&&KO/);
  assert.match(line, /carIns/);
});

test('the sitemap lists the page', () => {
  assert.ok(read('site/sitemap.xml').includes('<loc>https://rorlabs.ai/insurance.html</loc>'));
});

test('terms section 7 says what the page is, with a dated change line', () => {
  const t = read('site/terms.html');
  const s7 = t.slice(t.indexOf('<h2>7.'), t.indexOf('<h2>8.'));
  assert.ok(s7.includes('보험금 점검 화면은 생명보험협회·손해보험협회·금융감독원 공시 숫자를 같은 기준으로 옮긴 정보예요. 어느 회사나 상품을 추천하거나 가입을 권하지 않고, 보험사의 광고 여부와 상관없어요.'));
  assert.match(t, /<p class="eff">[^<]*보험금 점검 화면이 무엇이고 무엇이 아닌지 적었어요\(7번\)/);
});

test('the business page keeps ads out of the table', () => {
  assert.ok(read('site/business.html').includes('보험사의 광고 여부는 보험금 점검 표에 아무 영향을 주지 않으며, 그 화면에는 광고를 싣지 않아요.'));
});

test('the inquiry draft describes the page and asks about it', () => {
  const q = read('docs/질의서-금융광고.md');
  const s32 = q.slice(q.indexOf('### 3-2'), q.indexOf('### 3-3'));
  assert.ok(s32.includes('"보험금 점검" 화면'));
  assert.ok(s32.includes('열 이름을 누르거나 정렬 메뉴에서 골라야만'));
  const q6 = q.slice(q.indexOf('6. 3-2'), q.indexOf('\n7.', q.indexOf('6. 3-2')));
  assert.ok(q6.includes('보험금 점검'));
});

test('the English site (staywith.tech) is built without the page and its data', () => {
  const s = read('kvm4/setup.py');
  const lines = s.split('\n');
  const i = lines.findIndex(l => l.includes("'/downturn.html'") && l.includes('os.remove(E + f)'));
  assert.ok(i >= 0, 'downturn line');
  const next = lines[i + 1] || '';
  ['/insurance.html', '/assets/ror-insurance.js', '/assets/ror-insurers.js', '/assets/insurers-data.js']
    .forEach(f => assert.ok(next.includes(`'${f}'`), f));
  assert.ok(next.includes('os.remove(E + f)') && next.includes('# 보험금 점검은 rorlabs.ai 전용'));
});
