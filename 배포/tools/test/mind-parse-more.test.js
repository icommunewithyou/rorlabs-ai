/* 마음·관계 SNS 분석: Meta (Instagram, Facebook, Threads), YouTube, TikTok, blog and screen-time files, and which
   entries of an export ZIP are worth opening. Invented content only. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const P = require('../../site/assets/ror-mind-parse2.js');
const M = require('../../site/assets/ror-mind.js');

const FIX = path.join(__dirname, 'fixtures', 'mind');
const read = (name) => fs.readFileSync(path.join(FIX, name), 'utf8');
const json = (name) => JSON.parse(read(name));
const U = (d, h, m) => Date.UTC(2026, 11, d, h, m);
const SALT = 'c2FsdHNhbHRzYWx0c2FsdA==';
const moji = (s) => Buffer.from(s, 'utf8').toString('latin1');
const days = (msgs) => new Set(msgs.map((m) => new Date(m.t).toDateString())).size;

/* ---------------------------------------------------------------- the shared module */
test('the new parsers extend RORMindParse and keep the KakaoTalk ones', () => {
  const base = require('../../site/assets/ror-mind-parse.js');
  assert.equal(P, base, 'one namespace');
  ['parseMeta', 'parseYouTube', 'parseTikTok', 'parseBlog', 'units', 'zipPlan', 'fixMeta', 'stamp'].forEach((f) => assert.equal(typeof P[f], 'function', f));
  assert.equal(typeof P.parseKakao, 'function');
  assert.equal(P.ME, '\u0001me');
});

/* ---------------------------------------------------------------- Meta */
test('display names that are also object words ("constructor", "__proto__") are names like any other', () => {
  const odd = ['constructor', '__proto__', 'toString', 'hasOwnProperty'];
  const j = { participants: odd.concat(['김하늘']).map((name) => ({ name })),
    messages: odd.concat(['김하늘']).map((who, i) => ({ sender_name: who, timestamp_ms: U(1, 10, i), content: '안녕하세요 ' + i })) };
  const r = P.parseMeta(j);
  assert.deepEqual(r.names.slice().sort(), odd.concat(['김하늘']).sort());
  assert.equal(r.messages.length, 5);
  assert.equal(Object.getPrototypeOf({}), Object.prototype, 'nothing leaked into Object.prototype');
  const second = { participants: [{ name: 'valueOf' }], messages: [{ sender_name: 'valueOf', timestamp_ms: U(2, 10, 0), content: '또 만나요' }] };
  const merged = P.units('instagram', [{ text: JSON.stringify(j) }, { text: JSON.stringify(second) }]);
  assert.equal(merged.length, 1, 'one thread in two files');
  assert.deepEqual(merged[0].names.slice().sort(), odd.concat(['김하늘', 'valueOf']).sort());
  const rows = M.toRows(r, '김하늘', SALT, []);
  assert.equal(rows.reduce((n, x) => n + x.them.n, 0), 4, 'every other name counts as a partner');
});

test('broken Korean from a Meta export comes back', () => {
  assert.equal(P.fixMeta('ì\x95\x88ë\x85\x95'), '안녕');
  assert.equal(P.fixMeta(moji('고마워요')), '고마워요');
  assert.equal(P.fixMeta('plain text'), 'plain text');
  assert.equal(P.fixMeta('이미 한글'), '이미 한글', 'a string that is not latin-1 stays as it is');
  assert.equal(P.fixMeta('caf\u00e9'), 'caf\u00e9', 'bytes that are not UTF-8 stay as they are');
  assert.equal(P.fixMeta(null), '');
});

test('an Instagram inbox thread: names and words fixed, oldest first, t straight from timestamp_ms', () => {
  const r = P.parseMeta(json('meta-inbox.json'));
  assert.equal(r.source, 'instagram');
  assert.equal(r.room, '이바다');
  assert.deepEqual(r.names, ['이바다', '김하늘']);
  assert.deepEqual(r.messages.map((m) => m.text), ['점심 먹었어요?', '안녕', '고마워요 우리 또 봐요']);
  assert.deepEqual(r.messages.map((m) => m.who), ['이바다', '김하늘', '김하늘']);
  assert.deepEqual(r.messages.map((m) => m.t), [U(1, 3, 5), U(1, 3, 10), U(2, 14, 30)]);
  assert.equal(r.me, undefined, 'who is me is asked, as for a chat');
  assert.equal(P.parseMeta(json('meta-inbox.json'), 'facebook').source, 'facebook');
});

test('Threads posts are all mine', () => {
  const r = P.parseMeta(json('threads.json'));
  assert.equal(r.source, 'instagram');
  assert.equal(r.me, P.ME);
  assert.deepEqual(r.names, [P.ME]);
  assert.equal(r.messages.length, 3);
  assert.ok(r.messages.every((m) => m.who === P.ME));
  assert.equal(r.messages[0].text, '오늘은 조용한 하루였어요');
  assert.equal(r.messages[0].t, U(3, 12, 0));
});

test('a thread split over message_1 and message_2 is one conversation', () => {
  const a = json('meta-inbox.json');
  const older = { participants: a.participants, title: a.title,
    messages: [{ sender_name: moji('이바다'), timestamp_ms: U(1, 2, 0), content: moji('오랜만이에요') }] };
  const out = P.units('instagram', [{ name: 'inbox/sea_123/message_1.json', text: JSON.stringify(a) },
    { name: 'inbox/sea_123/message_2.json', text: JSON.stringify(older) }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].messages.length, 4);
  assert.equal(out[0].messages[0].text, '오랜만이에요');
  assert.deepEqual(out[0].names, ['이바다', '김하늘']);
});

/* ---------------------------------------------------------------- YouTube */
test('YouTube comments are all mine; watch history is kept apart as times only', () => {
  const r = P.parseYouTube([{ name: 'my-comments.html', text: read('youtube-comments.html') },
    { name: 'watch-history.json', text: read('youtube-watch.json') }]);
  assert.equal(r.source, 'youtube');
  assert.equal(r.me, P.ME);
  assert.equal(r.messages.length, 3);
  assert.ok(r.messages.every((m) => m.who === P.ME));
  assert.deepEqual(r.messages.map((m) => m.t), [U(1, 3, 4) + 5000, U(2, 15, 30), U(3, 23, 59)]);
  assert.equal(r.messages[0].text, '정말 맛있어 보여요 & 따라 해 볼게요');
  assert.deepEqual(r.watch, [Date.UTC(2026, 11, 1, 2, 50, 0, 123), U(2, 15, 0), U(3, 23, 40), U(4, 10, 0)]);
  assert.ok(r.watch.every((t) => typeof t === 'number'), 'times only');
});

test('YouTube comments and live chat in the newer CSV form', () => {
  const csv = 'Comment ID,Channel ID,Comment Create Timestamp,Price,Parent Comment ID,Post ID,Video ID,Comment Text\n' +
    'c1,ch,2026-12-01T03:04:05.000+00:00,0,,,v1,"{""text"":""좋은 영상이에요, 고마워요""}"\n' +
    'c2,ch,2026-12-02T15:30:00+00:00,0,,,v2,"{""takeoutSegments"":[{""text"":""두 줄\\n""},{""text"":""댓글""}]}"\n';
  const chat = 'Live Chat ID,Channel ID,Live Chat Create Timestamp,Price,Video ID,Live Chat Text\n' +
    'l1,ch,2026-12-03T12:00:00Z,0,v3,"{""text"":""안녕하세요""}"\n';
  const r = P.parseYouTube([{ name: 'comments.csv', text: csv }, { name: 'live chats.csv', text: chat }]);
  assert.deepEqual(r.messages.map((m) => m.text), ['좋은 영상이에요, 고마워요', '두 줄\n댓글', '안녕하세요']);
  assert.deepEqual(r.messages.map((m) => m.t), [U(1, 3, 4) + 5000, U(2, 15, 30), U(3, 12, 0)]);
  assert.deepEqual(r.watch, []);
});

test('time stamps: ISO, mail dates, Takeout English and Korean, with or without a zone', () => {
  assert.equal(P.stamp('2026-12-01T03:04:05Z'), Date.UTC(2026, 11, 1, 3, 4, 5));
  assert.equal(P.stamp('2026-12-01 12:04:05 KST'), Date.UTC(2026, 11, 1, 3, 4, 5));
  assert.equal(P.stamp('2026-12-01T12:04:05+09:00'), Date.UTC(2026, 11, 1, 3, 4, 5));
  assert.equal(P.stamp('Tue, 01 Dec 2026 12:04:05 +0900'), Date.UTC(2026, 11, 1, 3, 4, 5));
  assert.equal(P.stamp('Dec 1, 2026, 12:04:05\u202fPM KST'), Date.UTC(2026, 11, 1, 3, 4, 5));
  assert.equal(P.stamp('2026. 12. 1. 오후 12:04:05 KST'), Date.UTC(2026, 11, 1, 3, 4, 5));
  assert.equal(P.stamp('2026. 12. 1. 오전 12:30:00 UTC'), Date.UTC(2026, 11, 1, 0, 30, 0));
  assert.equal(P.stamp('2026-12-01 12:04:05'), new Date(2026, 11, 1, 12, 4, 5).getTime(), 'no zone: local');
  assert.equal(P.stamp('2026-12-01 12:04:05', 'UTC'), Date.UTC(2026, 11, 1, 12, 4, 5));
  assert.equal(P.stamp('어제'), null);
  assert.equal(P.stamp('2026-13-45 99:00:00'), null);
});

/* ---------------------------------------------------------------- TikTok */
test('TikTok: comments mine, chats mine by the account name, watch history apart', () => {
  const r = P.parseTikTok(json('tiktok-user_data.json'));
  assert.equal(r.source, 'tiktok');
  assert.equal(r.me, P.ME);
  assert.deepEqual(r.messages.map((m) => m.text), ['귀여워요', '이거 어디예요?']);
  assert.ok(r.messages.every((m) => m.who === P.ME));
  assert.equal(r.messages[0].t, U(1, 13, 2), 'TikTok dates are UTC');
  assert.equal(r.watch.length, 3);
  assert.equal(r.chats.length, 1);
  const c = r.chats[0];
  assert.equal(c.source, 'tiktok');
  assert.equal(c.me, P.ME);
  assert.equal(c.room, 'sea_lee');
  assert.deepEqual(c.messages.map((m) => m.who), ['sea_lee', P.ME, 'sea_lee']);
  assert.deepEqual(c.names, ['sea_lee', P.ME]);
});

test('TikTok without an account name: who is me is asked', () => {
  const j = json('tiktok-user_data.json');
  delete j.Profile;
  const c = P.parseTikTok(j).chats[0];
  assert.equal(c.me, undefined);
  assert.deepEqual(c.names, ['sea_lee', 'sky_kim']);
});

/* ---------------------------------------------------------------- blog */
test('a blog RSS: every post mine, words without markup, times from the feed', () => {
  const r = P.parseBlog(read('blog-rss.xml'));
  assert.equal(r.source, 'blog');
  assert.equal(r.me, P.ME);
  assert.equal(r.room, 'https://blog.example.test/sky');
  assert.equal(r.messages.length, 3);
  assert.ok(r.messages.every((m) => m.who === P.ME));
  assert.equal(r.messages[0].text, '오늘은 조용한 하루였어요. 내일은 산책할래요 & 쉬어요.');
  assert.equal(r.messages[1].text, '친구와 저녁을 먹었어요');
  assert.deepEqual(r.messages.map((m) => m.t), [U(1, 12, 30), U(2, 14, 45), U(2, 23, 0)]);
});

test('an Atom feed reads the same way; something that is not a feed gives nothing', () => {
  const atom = '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>하늘</title><link href="https://b.example.test/"/>' +
    '<entry><title>글</title><published>2026-12-01T21:30:00+09:00</published><content type="html">&lt;p&gt;좋은 하루&lt;/p&gt;</content></entry></feed>';
  const r = P.parseBlog(atom);
  assert.equal(r.messages.length, 1);
  assert.equal(r.messages[0].text, '좋은 하루');
  assert.equal(r.messages[0].t, U(1, 12, 30));
  assert.equal(P.parseBlog('장보기 목록').messages.length, 0);
});

/* ---------------------------------------------------------------- own posts count as mine and nothing else */
test('own posts become rows with me set and no partners', () => {
  const r = P.parseBlog(read('blog-rss.xml'));
  const rows = M.toRows(r, r.me, SALT);
  assert.equal(rows.length, days(r.messages));
  assert.ok(rows.every((x) => x.src === 'blog' && x.meSet === true && x.them.n === 0));
  assert.equal(rows.reduce((n, x) => n + x.me.n, 0), 3);
  assert.ok(rows.every((x) => Object.keys(x.partners).length === 0));
});

test('a fixed conversation id keeps a later, overlapping feed from counting twice', () => {
  const r = P.parseBlog(read('blog-rss.xml'));
  const later = { source: 'blog', room: r.room, names: r.names, messages: r.messages.slice(1) };
  const conv = M.nameHash(SALT, 'blog|' + r.room);
  const b1 = M.createRowBuilder({ source: 'blog', meName: P.ME, salt: SALT, conv });
  r.messages.forEach(b1.add);
  const b2 = M.createRowBuilder({ source: 'blog', meName: P.ME, salt: SALT, conv });
  later.messages.forEach(b2.add);
  const all = M.upsert(b1.end(), b2.end());
  assert.equal(all.length, days(r.messages));
  assert.ok(all.every((x) => x.conv === conv));
});

/* ---------------------------------------------------------------- what kind of file is it */
test('detect: exact export names decide alone, otherwise the content must say', () => {
  assert.equal(P.detect('my-blog-notes.txt', '오늘 할 일'), null);
  assert.equal(P.detect('feed.xml', '<?xml?><rss version="2.0">'), 'blog');
  assert.equal(P.detect('blog.xml', '<?xml version="1.0"?><notes/>'), null);
  assert.equal(P.detect('a.xml', '<feed xmlns="http://www.w3.org/2005/Atom">'), 'blog');
  assert.equal(P.detect('instagram-me/your_instagram_activity/messages/inbox/sea_1/message_1.json', ''), 'instagram');
  assert.equal(P.detect('your_facebook_activity/messages/inbox/sea_1/message_2.json', ''), 'facebook');
  assert.equal(P.detect('message_1.json', read('meta-inbox.json').slice(0, 2048)), 'instagram');
  assert.equal(P.detect('message_1.json', read('meta-inbox.json').slice(0, 2048), 'facebook'), 'facebook', 'the folder says which Meta service');
  assert.equal(P.detect('message_1.json', '{}'), null);
  assert.equal(P.detect('threads_and_replies.json', read('threads.json').slice(0, 2048)), 'instagram');
  assert.equal(P.detect('user_data.json', ''), 'tiktok');
  assert.equal(P.detect('user_data_tiktok.json', ''), 'tiktok');
  assert.equal(P.detect('export.json', read('tiktok-user_data.json').slice(0, 2048)), 'tiktok');
  assert.equal(P.detect('watch-history.json', ''), 'youtube');
  assert.equal(P.detect('시청 기록.json', ''), 'youtube');
  assert.equal(P.detect('history.json', read('youtube-watch.json').slice(0, 2048)), 'youtube');
  assert.equal(P.detect('a.html', read('youtube-comments.html').slice(0, 2048)), 'youtube');
  assert.equal(P.detect('comments.csv', 'Comment ID,Channel ID,Comment Create Timestamp,Price'), 'youtube');
  assert.equal(P.detect('instagram.txt', 'hello'), null);
  assert.equal(P.detect('tiktok-notes.txt', 'hello'), null);
  assert.equal(P.detect('youtube.txt', 'hello'), null);
  assert.equal(P.detect('screentime/2026-12.json', ''), 'screentime');
  assert.equal(P.detect('2026-12.json', ''), null);
  assert.equal(P.detect('screentime-2026-12.json', read('screentime-2026-12.json')), 'screentime');
  assert.equal(P.detect('screentime.csv', 'app,min'), null);
});

test('the screen-time fixture reads into rows', () => {
  const rows = M.usageRows(json('screentime-2026-12.json'));
  assert.equal(rows.length, 3);
  assert.equal(rows[0].min, 50);
  assert.equal(rows[1].min, 45);
  assert.equal(rows[2].night, 30);
});

/* ---------------------------------------------------------------- export ZIPs: what to open */
const E = (name, size) => ({ name, size: size || 100, offset: 0, method: 8 });
test('zipPlan opens only the inbox JSON, one group per thread, never the media', () => {
  const entries = [E('your_instagram_activity/messages/inbox/sea_1/message_1.json'), E('your_instagram_activity/messages/inbox/sea_1/message_2.json'),
    E('your_instagram_activity/messages/inbox/sea_1/photos/1.jpg', 5e6), E('your_instagram_activity/messages/inbox/sky_2/message_1.json'),
    E('your_instagram_activity/messages/inbox/sky_2/videos/2.mp4', 9e7), E('your_instagram_activity/threads/threads_and_replies.json'),
    E('media/posts/202612/a.jpg'), E('personal_information/personal_information/personal_information.json'), E('index.html')];
  const plan = P.zipPlan('instagram-sky-2026-12-21.zip', entries);
  assert.deepEqual(plan.groups.map((g) => [g.src, g.kind, g.entries.map((e) => e.name.split('/').slice(-2).join('/'))]), [
    ['instagram', 'whole', ['sea_1/message_1.json', 'sea_1/message_2.json']],
    ['instagram', 'whole', ['sky_2/message_1.json']],
    ['instagram', 'whole', ['threads/threads_and_replies.json']]]);
  assert.equal(plan.big, 0);
  const opened = [].concat(...plan.groups.map((g) => g.entries.map((e) => e.name)));
  assert.ok(!opened.some((n) => /\.(jpg|mp4|html)$/.test(n)));
});

test('zipPlan: which Meta service, TikTok, YouTube Takeout, chats and screen time', () => {
  const fb = P.zipPlan('facebook-sky-2026.zip', [E('your_facebook_activity/messages/inbox/a_1/message_1.json')]);
  assert.equal(fb.groups[0].src, 'facebook');
  const old = P.zipPlan('export.zip', [E('messages/inbox/a_1/message_1.json')], 'facebook');
  assert.equal(old.groups[0].src, 'facebook', 'the folder decides when the ZIP does not say');
  const none = P.zipPlan('export.zip', [E('messages/inbox/a_1/message_1.json')]);
  assert.equal(none.groups[0].src, null);
  const tk = P.zipPlan('TikTok_Data.zip', [E('user_data_tiktok.json'), E('Posts/1.mp4')]);
  assert.deepEqual(tk.groups.map((g) => [g.src, g.entries.length]), [['tiktok', 1]]);
  const yt = P.zipPlan('takeout-2026.zip', [E('Takeout/YouTube and YouTube Music/comments/comments.csv'),
    E('Takeout/YouTube and YouTube Music/history/watch-history.json'), E('Takeout/YouTube and YouTube Music/videos/v.mp4'),
    E('Takeout/YouTube 및 YouTube Music/실시간 채팅/실시간 채팅.csv'), E('Takeout/archive_browser.html')]);
  assert.deepEqual(yt.groups.map((g) => [g.src, g.entries.length]), [['youtube', 3]]);
  const wa = P.zipPlan('WhatsApp Chat - 스터디방.zip', [E('_chat.txt'), E('00000012-PHOTO-2026-12-01.jpg')]);
  assert.deepEqual(wa.groups.map((g) => [g.kind, g.entries[0].name]), [['text', '_chat.txt']]);
  const st = P.zipPlan('rorlabs.zip', [E('sns/screentime/2026-12.json'), E('sns/screentime/2026-11.json')]);
  assert.deepEqual(st.groups.map((g) => [g.src, g.kind]), [['screentime', 'usage'], ['screentime', 'usage']]);
});

test('zipPlan skips an entry bigger than the limit and says so', () => {
  const plan = P.zipPlan('instagram-sky.zip', [E('messages/inbox/a_1/message_1.json', 70 << 20), E('messages/inbox/b_1/message_1.json', 10)], null, 64 << 20);
  assert.equal(plan.groups.length, 1);
  assert.equal(plan.big, 1);
});

test('units: own posts are flagged mine, chats wait for a chosen me, empty files give nothing', () => {
  const tk = P.units('tiktok', [{ name: 'user_data.json', text: read('tiktok-user_data.json') }]);
  assert.equal(tk.length, 2);
  assert.ok(tk.every((u) => u.me === P.ME));
  const yt = P.units('youtube', [{ name: 'watch-history.json', text: read('youtube-watch.json') }]);
  assert.equal(yt.length, 0, 'watch history alone does not feed the measures in v1');
  assert.equal(P.units('blog', [{ name: 'a.xml', text: '<notes/>' }]).length, 0);
  const ig = P.units('instagram', [{ name: 'message_1.json', text: read('meta-inbox.json') }]);
  assert.equal(ig.length, 1);
  assert.equal(ig[0].me, undefined);
  assert.throws(() => P.units('instagram', [{ name: 'message_1.json', text: '{bad' }]));
});
