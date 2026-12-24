'use strict';
/* Ways into the 하락장 점검 page, and the texts that say what it is not. Korean site only. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const risk = () => read('site/assets/ror-risk.js');

/* the two string objects of ror-risk.js: `var L=KO?{ …Korean… }:{ …English… };` */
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

test('Korean strings carry the downturn title and both sentences; English ones do not', () => {
  const { ko, en } = stringObjects(risk());
  assert.ok(ko.includes("downT:'증시 하락장 점검'"));
  assert.ok(ko.includes('투자하고 계시면, 급락장에서 증권사 쪽 사정으로 더 잃는 길과 증권사별 공시 숫자를 먼저 보세요.'));
  assert.ok(ko.includes('급락장에서 계좌가 잃는 세 가지 길과 증권사별 공시 숫자예요.'));
  assert.ok(!en.includes('downT') && !en.includes('downP'));
});

test('the M4 sheet links to the page only on the Korean site', () => {
  const src = risk();
  const body = src.slice(src.indexOf('function factSections'), src.indexOf('function build('));
  const line = body.split('\n').find(l => l.includes('/downturn.html'));
  assert.ok(line, 'link in factSections');
  assert.match(line, /k==='M4'&&KO/);
  assert.ok(line.includes('증시 하락장 점검 보기 →'));
});

test('the sitemap lists the page', () => {
  assert.ok(read('site/sitemap.xml').includes('<loc>https://rorlabs.ai/downturn.html</loc>'));
});

test('terms section 7 says what the page is', () => {
  const t = read('site/terms.html');
  const s7 = t.slice(t.indexOf('<h2>7.'), t.indexOf('<h2>8.'));
  assert.ok(s7.includes('증시 하락장 점검 화면은 금융투자협회 공시 숫자를 같은 기준으로 옮긴 정보예요. 어느 회사나 상품을 추천하거나 가입을 권하지 않고, 증권사의 광고 여부와 상관없어요.'));
});

test('the business page keeps ads out of the table', () => {
  assert.ok(read('site/business.html').includes('증권사의 광고 여부는 증시 하락장 점검 표에 아무 영향을 주지 않으며, 그 화면에는 광고를 싣지 않아요'));
});

test('the inquiry draft describes the page and asks about it', () => {
  const q = read('docs/질의서-금융광고.md');
  const s32 = q.slice(q.indexOf('### 3-2'), q.indexOf('### 3-3'));
  const s4 = q.slice(q.indexOf('## 4.'));
  assert.ok(!s32.includes('사이트 안에서 상품을 비교하거나'));
  assert.ok(s32.includes('하락장 점검'));
  assert.ok(s4.includes('하락장 점검'));
});

test('the English site (staywith.tech) is built without the page and its data', () => {
  const s = read('kvm4/setup.py');
  const after = s.slice(s.indexOf("shutil.rmtree(E + '/ko')"), s.indexOf('# 3) '));
  ['downturn.html', 'assets/ror-downturn.js', 'assets/ror-brokers.js', 'assets/brokers-data.js']
    .forEach(f => assert.ok(after.includes(`'/${f}'`), f));
  const enMap = after.slice(after.indexOf("wr(E + '/sitemap.xml'"), after.indexOf("wr(E + '/robots.txt'"));
  assert.ok(enMap.length > 0 && !enMap.includes('downturn'), 'English sitemap has no downturn url');
});

test('the inquiry names both ways the reader can sort', () => {
  const q = read('docs/질의서-금융광고.md');
  const item8 = q.slice(q.indexOf('8. **"증시 하락장 점검"'), q.indexOf('### 3-3'));
  assert.ok(item8.includes('열 이름을 누르거나 정렬 메뉴에서 골라야만'));
});
