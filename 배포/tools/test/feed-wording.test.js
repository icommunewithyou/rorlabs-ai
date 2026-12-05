'use strict';
/* What the Korean pages say about the feed (2026-12-05). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const privacy = read('privacy.html'), terms = read('terms.html'), account = read('assets/ror-account.js'), feed = read('assets/ror-feed.js');
const text = (html) => html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');

test('sign-up: the ID is called the name other people see in the feed', () => {
  assert.match(account, /lead:'아이디는 피드에서 다른 사람에게 보이는 이름이에요/);
  assert.match(account, /idTaken:'이미 쓰고 있거나 쓸 수 없는 아이디예요'/);
  assert.match(account, /idTaken:'That ID is taken or can’t be used'/);
});

test('privacy policy: feed posts are listed as public, with what else is kept and when it is deleted', () => {
  assert.match(privacy, /<tr><td>피드 글:[^<]*아이디[^<]*<\/td><td>[^<]*<\/td><td>[^<]*공개돼요/);
  assert.match(privacy, /<tr><td>계정 정보:[^<]*피드[^<]*누구에게나 보여요/);
  assert.match(privacy, /<tr><td>IP 주소<\/td>.*글 수.*가입 수/);
  assert.match(privacy, /<li>피드에 쓴 글과 답글은[^<]*계정을 지우면[^<]*함께 지워져요/);
  assert.match(privacy, /피드는 가입하지 않아도 읽을 수 있어요/);
  assert.match(privacy, /피드에 대한 내용은 2026년 12월 5일에 더했고/);
});

test('terms: a section on feed posts, with reporting, automatic hiding, removal and the request to hide a post that harms your rights', () => {
  const at = terms.indexOf('<h2>9. 피드에 올리는 글</h2>');
  assert.ok(at > 0);
  const section = terms.slice(at, terms.indexOf('<h2>10. ', at));
  for (const need of [/누구에게나 보여요/, /링크·연락처·홍보/, /괴롭히거나/, /알 수 있는 다른 사람/, /인 척하는/, /ROR Labs의 조언이 아니고/, /미리 살펴보지 않으며/, /신고/, /자동으로 가려져요/, /쓰지 못하게 막을 수/, /임시조치/, /언제든 지울 수/])
    assert.match(section, need);
  const heads = Array.from(terms.matchAll(/<h2>(\d+)\. /g)).map(m => +m[1]);
  assert.deepStrictEqual(heads, heads.map((_, i) => i + 1));
  assert.match(terms, /<h2>14\. 연락처<\/h2>/);
  assert.match(terms, /피드 글·답글·신고를 보내는 것/);
  assert.match(terms, /피드에 대한 내용은 2026년 12월 5일에 더했고/);
});

test('no dashes in the visible Korean text of the two policies, and the feed asks for 15 or older on this site', () => {
  for (const doc of [privacy, terms]) assert.ok(!/[—–]/.test(text(doc)));
  assert.match(feed, /KR: '글쓰기는 만 15세 이상만 할 수 있어요\.'/);
  assert.match(feed, /KR: 'Posting is for people 15 or older\.'/);
});
