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
  assert.strictEqual(P.detect('your_facebook_activity/messages/inbox/x/message_1.json', ''), 'facebook');
  assert.strictEqual(P.detect('시청 기록.json', '['), 'youtube');
  assert.strictEqual(P.detect('user_data_tiktok.json', '{'), 'tiktok');
  assert.strictEqual(P.detect('feed.xml', '<?xml?><rss version="2.0">'), 'blog');
  assert.strictEqual(P.detect('sns/screentime/2026-12.json', ''), 'screentime');
  assert.strictEqual(P.detect('screentime.csv', 'app,min'), null, 'a name alone is not enough');
  assert.strictEqual(P.detect('notes.txt', '장보기 목록'), null);
});

test('onMessage hands each message over and stores none', () => {
  CASES.forEach((c) => {
    const text = read(c.file);
    const got = [];
    const onMessage = (m) => got.push(m);
    const p = c.source === 'kakao' ? P.createKakaoParser({ onMessage }) : P.createWhatsAppParser('', { onMessage });
    for (let i = 0; i < text.length; i += 11) p.push(text.slice(i, i + 11));
    const r = p.end();
    const whole = c.parse(text);
    assert.deepStrictEqual(got, whole.messages, c.file);
    assert.deepStrictEqual(r.messages, []);
    assert.deepStrictEqual(r.names, whole.names);
    assert.strictEqual(r.room, whole.room);
  });
});

test('separators and times inside message text stay intact', () => {
  const k = P.parseKakao('2026년 12월 1일 화요일\n2026년 12월 1일 오후 3:24, 김하늘 : 메모 : 오후 3:24, 이바다 : 약속\n');
  assert.strictEqual(k.messages.length, 1);
  assert.strictEqual(k.messages[0].text, '메모 : 오후 3:24, 이바다 : 약속');
  const pc = P.parseKakao('--- 2026년 12월 1일 화요일 ---\n[김하늘] [오후 3:24] 회의는 [오후 4:00] 에\n');
  assert.strictEqual(pc.messages[0].text, '회의는 [오후 4:00] 에');
  const wa = P.parseWhatsApp('2026. 12. 1. 오후 3:24 - 김하늘: 시간: 3:24 - 약속\n');
  assert.strictEqual(wa.messages[0].text, '시간: 3:24 - 약속');
});

test('a WhatsApp 24-hour line reads the printed hour', () => {
  const r = P.parseWhatsApp('2026. 12. 1. 15:24 - 김하늘: 안녕\n[2026. 12. 2. 00:30:10] 이바다: 밤\n');
  assert.strictEqual(r.messages.length, 2);
  assert.strictEqual(new Date(r.messages[0].t).getHours(), 15);
  assert.strictEqual(new Date(r.messages[1].t).getHours(), 0);
});

test('a Kakao PC name that contains a closing bracket still parses', () => {
  const r = P.parseKakao('--- 2026년 12월 1일 화요일 ---\n[김 하늘 [팀장]] [오후 3:24] 안녕\n');
  assert.strictEqual(r.messages.length, 1);
  assert.strictEqual(r.messages[0].who, '김 하늘 [팀장]');
  assert.strictEqual(r.messages[0].text, '안녕');
});

test('a Kakao PC message before any date separator is dropped', () => {
  const r = P.parseKakao('스터디방 님과 카카오톡 대화\n저장한 날짜 : 2026-12-01 21:03:11\n\n' +
    '[김하늘] [오후 3:24] 날짜 없음\n--- 2026년 12월 2일 수요일 ---\n[이바다] [오전 9:05] 좋은 아침\n');
  assert.strictEqual(r.messages.length, 1);
  assert.strictEqual(r.messages[0].text, '좋은 아침');
});
