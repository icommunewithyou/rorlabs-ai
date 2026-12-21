/* 마음·관계 SNS 분석: KakaoTalk and WhatsApp export parsers. Text in, messages out. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const P = require('../../site/assets/ror-mind-parse.js');

const FIX = path.join(__dirname, 'fixtures', 'mind');
const read = (name) => fs.readFileSync(path.join(FIX, name), 'utf8');
const stamp = (t) => {
  const d = new Date(t);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].join('-');
};
const MULTI = '반가워요\n이어지는 줄입니다\n두 번째 줄입니다';

const CASES = [
  { file: 'kakao-pc.txt', parse: P.parseKakao, source: 'kakao', room: '스터디방', count: 6 },
  { file: 'kakao-android.txt', parse: P.parseKakao, source: 'kakao', room: '스터디방', count: 5 },
  { file: 'kakao-ios.txt', parse: P.parseKakao, source: 'kakao', room: '스터디방', count: 5 },
  { file: 'whatsapp-android.txt', parse: P.parseWhatsApp, source: 'whatsapp', room: '', count: 5 },
  { file: 'whatsapp-ios.txt', parse: P.parseWhatsApp, source: 'whatsapp', room: '', count: 5 },
];

CASES.forEach((c) => {
  test(c.file + ': count, times, names, multi-line, system lines dropped', () => {
    const r = c.parse(read(c.file));
    assert.strictEqual(r.source, c.source);
    assert.strictEqual(r.room, c.room);
    assert.deepStrictEqual(r.names, ['이바다', '김하늘']);
    assert.strictEqual(r.messages.length, c.count);
    assert.strictEqual(stamp(r.messages[0].t), '2026-12-1-12-5');
    assert.strictEqual(stamp(r.messages[r.messages.length - 1].t), '2026-12-2-9-5');
    assert.strictEqual(r.messages[0].who, '이바다');
    assert.strictEqual(r.messages[0].text, '점심 먹었어요?');
    const multi = r.messages.filter((m) => m.text.indexOf('이어지는') >= 0);
    assert.strictEqual(multi.length, 1);
    assert.strictEqual(multi[0].text, MULTI);
    const texts = r.messages.map((m) => m.text).join('|');
    ['사진', '이모티콘', '들어왔습니다', '나갔습니다', '추가했습니다', '미디어 없음', '삭제되었습니다',
      '생략됨', '종단간'].forEach((bad) => assert.ok(texts.indexOf(bad) < 0, bad));
  });

  test(c.file + ': 오전 12:30 is half past midnight and counts as night', () => {
    const r = c.parse(read(c.file));
    const m = r.messages.filter((x) => x.text === '아직 안 잤어요')[0];
    assert.strictEqual(new Date(m.t).getHours(), 0);
    assert.strictEqual(new Date(m.t).getMinutes(), 30);
    assert.strictEqual(new Date(r.messages[0].t).getHours(), 12);   // 오후 12:05
    assert.strictEqual(new Date(r.messages.filter((x) => x.text === '안녕')[0].t).getHours(), 15);   // 오후 3:24
  });

  test(c.file + ': CRLF and a leading BOM parse the same', () => {
    const lf = read(c.file);
    const crlf = '\uFEFF' + lf.replace(/\n/g, '\r\n');
    assert.deepStrictEqual(c.parse(crlf), c.parse(lf));
  });

  test(c.file + ': pushing arbitrary pieces gives the same messages', () => {
    const text = read(c.file);
    const mk = c.source === 'kakao' ? P.createKakaoParser : P.createWhatsAppParser;
    const p = mk();
    for (let i = 0; i < text.length; i += 7) p.push(text.slice(i, i + 7));
    assert.deepStrictEqual(p.end(), c.parse(text));
  });
});

test('whatsapp room comes from the file name when given', () => {
  const r = P.parseWhatsApp(read('whatsapp-android.txt'), 'WhatsApp 채팅 - 스터디방.txt');
  assert.strictEqual(r.room, '스터디방');
});

test('a system line whose text has a colon is not a message', () => {
  const r = P.parseWhatsApp('2026. 12. 1. 오후 3:24 - 이바다님이 그룹 이름을 "스터디: 새"(으)로 변경했습니다.\n' +
    '2026. 12. 1. 오후 3:25 - 김하늘: 안녕\n');
  assert.strictEqual(r.messages.length, 1);
});

test('parser yields in chunks', () => {
  const body = read('kakao-android.txt').split('\n').slice(3).join('\n');
  let text = '';
  while (text.length < 3.2 * 1024 * 1024) text += body;
  const parts = P.chunks(text);
  assert.ok(parts.length >= 3, 'chunks: ' + parts.length);
  assert.strictEqual(parts.join(''), text);
  parts.forEach((part, i) => { if (i < parts.length - 1) assert.strictEqual(part.slice(-1), '\n'); });
  const once = P.parseKakao(text);
  const p = P.createKakaoParser();
  parts.forEach((part) => p.push(part));
  const viaChunks = p.end();
  assert.ok(once.messages.length > 1000);
  assert.strictEqual(viaChunks.messages.length, once.messages.length);
  assert.deepStrictEqual(viaChunks.names, once.names);
  assert.strictEqual(viaChunks.messages[once.messages.length - 1].t, once.messages[once.messages.length - 1].t);
});

test('chunks splits on line boundaries for a small size', () => {
  const parts = P.chunks('가나다\n라마바\n사아자', 4);
  assert.deepStrictEqual(parts, ['가나다\n', '라마바\n', '사아자']);
  assert.deepStrictEqual(P.chunks(''), []);
});

test('detect reads the file name and the first 2KB', () => {
  const head = (f) => read(f).slice(0, 2048);
  assert.strictEqual(P.detect('KakaoTalk_20261201.txt', head('kakao-pc.txt')), 'kakao');
  assert.strictEqual(P.detect('a.txt', head('kakao-android.txt')), 'kakao');
  assert.strictEqual(P.detect('b.txt', head('kakao-ios.txt')), 'kakao');
  assert.strictEqual(P.detect('c.txt', head('whatsapp-android.txt')), 'whatsapp');
  assert.strictEqual(P.detect('d.txt', head('whatsapp-ios.txt')), 'whatsapp');
  assert.strictEqual(P.detect('d.txt', '\uFEFF' + head('whatsapp-android.txt')), 'whatsapp');
  assert.strictEqual(P.detect('WhatsApp 채팅 - 스터디방.txt', ''), 'whatsapp');
  assert.strictEqual(P.detect('instagram-me-2026/messages/inbox/x/message_1.json', '{'), 'instagram');
  assert.strictEqual(P.detect('facebook-me.zip', ''), 'facebook');
  assert.strictEqual(P.detect('시청 기록.json', '['), 'youtube');
  assert.strictEqual(P.detect('user_data_tiktok.json', '{'), 'tiktok');
  assert.strictEqual(P.detect('feed.xml', '<?xml?><rss version="2.0">'), 'blog');
  assert.strictEqual(P.detect('screentime.csv', 'app,min'), 'screentime');
  assert.strictEqual(P.detect('notes.txt', '장보기 목록'), null);
});
