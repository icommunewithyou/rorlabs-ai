/* 마음·관계 SNS, store disclosure (Task C5): the app's wording is held to the same banned-word list as the site,
   and the Usage Access disclosure exists where the person and the store reviewer read it. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..', '..');
const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const BANNED = ['우울증', '조울증', '공격적인 사람', '자기중심적', '나르시시즘', '진단', '위험군'];
const JAVA_DIR = path.join(ROOT, 'app', 'android', 'app', 'src', 'main', 'java', 'ai', 'rorlabs', 'app');

/* the text of every "..." literal in a Java file; comments are dropped first, so identifiers and comments never count */
function javaStrings(src) {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'\\])\/\/.*$/gm, '$1');
  return (code.match(/"(?:[^"\\\n]|\\.)*"/g) || []).join('\n');
}
function readmeSection() {
  const s = rd('app', 'README.md'), at = s.indexOf('## 마음·관계 (SNS)');
  if (at < 0) return '';
  const rest = s.slice(at + 4), next = rest.search(/\n## /);
  return next < 0 ? s.slice(at) : s.slice(at, at + 4 + next);
}
const javaAll = () => fs.readdirSync(JAVA_DIR).filter((f) => /\.java$/.test(f)).map((f) => [f, javaStrings(rd('app', 'android', 'app', 'src', 'main', 'java', 'ai', 'rorlabs', 'app', f))]);
const scope = () => [['app/native/native.js', rd('app', 'native', 'native.js')]]
  .concat(javaAll().map(([f, s]) => ['java ' + f + ' (string literals)', s]))
  .concat([['app/README.md (마음·관계 section)', readmeSection()], ['privacy.html', rd('배포', 'site', 'privacy.html')]]);

test('the Java string reader sees literals but not comments or identifiers', () => {
  const j = 'class A { int 진단 = 1; /* 위험군 */ String s = "고른 \\"문구\\""; // 우울증\n String t = "http://x"; }';
  const out = javaStrings(j);
  assert.ok(out.includes('고른') && out.includes('http://x'));
  ['진단', '위험군', '우울증'].forEach((w) => assert.ok(!out.includes(w), w));
  assert.ok(javaStrings('String s = "나르시시즘";').includes('나르시시즘'), 'a banned word inside a literal is seen');
});

test('the banned-word scope reaches native.js, Java literals, the README section and privacy.html', () => {
  const names = scope().map((x) => x[0]);
  assert.ok(names.includes('app/native/native.js') && names.includes('privacy.html'));
  assert.ok(names.some((n) => /^java RorUsagePlugin\.java/.test(n)) && names.some((n) => /^java UsageJob\.java/.test(n)));
  const sec = scope().find((x) => /README/.test(x[0]))[1];
  assert.ok(sec.length > 200, 'the README has a 마음·관계 (SNS) section to check');
});

test('no banned words in the app text, the README section or privacy.html', () => {
  scope().forEach(([f, s]) => BANNED.forEach((w) => assert.ok(!s.includes(w), f + ' has ' + w)));
});

test('the README explains Usage Access, the Play Data safety entries, the permission rationale and the build', () => {
  const s = readmeSection();
  assert.match(s, /PACKAGE_USAGE_STATS/);
  assert.match(s, /9개/);
  assert.match(s, /Data safety|데이터 보안/);
  assert.match(s, /암호화|잠긴/);
  assert.match(s, /제3자/);
  assert.match(s, /삭제/);
  assert.match(s, /GRADLE_USER_HOME/);
  assert.match(s, /testDebugUnitTest/);
  assert.match(s, /attrib -R \/S \/D/);
});

test('the consent screen says before the button what the app reads and that nothing is sent to us', () => {
  const ui = rd('배포', 'site', 'assets', 'ror-mind-ui.js');
  assert.ok(ui.includes('앱은 SNS 앱 9개의 하루 이용 시간만 읽어 내 폴더에 적어요. 우리 서버로 보내지 않아요.'));
});

test('privacy.html describes Usage Access and the blog feed fetch', () => {
  const pv = rd('배포', 'site', 'privacy.html');
  assert.match(pv, /<li>[^<]*이용 기록 접근[^<]*SNS 앱 9개[^<]*<\/li>/);
  assert.match(pv, /<li>[^<]*블로그[^<]*RSS[^<]*30일[^<]*서버로 보내지 않아요[^<]*<\/li>/);
});

test('every "서버로 보내지 않아요" about the screen time is followed by the sync qualifier', () => {
  const ui = rd('배포', 'site', 'assets', 'ror-mind-ui.js');
  const why = (ui.match(/usageWhy:'([^']*)'/) || [])[1] || '';
  const pv = (rd('배포', 'site', 'privacy.html').match(/<li>안드로이드 앱의[^<]*<\/li>/g) || []).join('\n');
  const texts = [['usageWhy', why], ['README section', readmeSection()], ['privacy.html app lines', pv]];
  texts.forEach(([name, s]) => {
    assert.ok(s.length > 0, name);
    let n = 0, at = -1;
    while ((at = s.indexOf('서버로 보내지 않아요', at + 1)) >= 0) {
      n += 1;
      assert.ok(/맞추기/.test(s.slice(at, at + 100)), name + ' #' + n + ' lacks the sync qualifier');
    }
    assert.ok(n > 0, name + ' says it');
  });
});

test('the Data safety notes mention the blog request from the phone to the person\'s own address', () => {
  assert.ok(readmeSection().split('\n').some((l) => /블로그/.test(l) && /직접 적/.test(l) && /요청/.test(l) && /네이버/.test(l)));
});
