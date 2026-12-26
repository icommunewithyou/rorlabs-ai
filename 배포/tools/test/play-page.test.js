/* 오늘의 촉 (site/play.html): what the site tells the player about the record it keeps, and whether the page keeps that word.
   The rules themselves are tested in play-core.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', '..', 'site');
const read = f => fs.readFileSync(path.join(SITE, f), 'utf8');
const GAME_SCRIPTS = ['ror-play-core.js', 'ror-play-view.js', 'ror-play-history.js', 'ror-play-guide.js', 'ror-play-ui.js', 'play-data.js'];

const policy = read('privacy.html');
const gameItem = (policy.match(/<li>「오늘의 촉」 게임 기록:[^<]*<\/li>/) || [''])[0];

test('privacy: a dated notice names the game record and the sections that changed', () => {
  const notices = policy.match(/<p class="eff">.*?<\/p>/gs) || [];
  const notice = notices.find(n => n.includes('오늘의 촉')) || '';
  assert.match(notice, /\(2번, 8번\)/);
  assert.match(notice, /2026년 12월 \d+일에 더했어요/);
  assert.match(notice, /서버로 보내지 않아요/);
});

test('privacy: section 2 says what the game keeps on the device, each part by name', () => {
  assert.ok(gameItem, 'a 「오늘의 촉」 게임 기록 item in the device list');
  assert.ok(policy.indexOf(gameItem) > policy.indexOf('<h2>2. 내 기기에만 있는 것</h2>') && policy.indexOf(gameItem) < policy.indexOf('<h2>3. 서버로 오는 것</h2>'));
  for (const part of ['모은 별', '연속으로 한 날 수', '마지막으로 마친 날짜', '연승 도전 최고 기록', '날마다의 답', '그때의 실제 비율', '3,660일', '「내 기록」', '해마다', '연승 도전에서 푼 문제', '하루 200문제', '6,000문제']) assert.ok(gameItem.includes(part), part);
});

test('privacy: the game record is not sent, not backed up, not encrypted, and the ways to remove it are named', () => {
  assert.match(gameItem, /서버로 보내지 않/);
  assert.match(gameItem, /백업 파일과 맡겨 둔 잠근 사본에 들어가지 않/);
  assert.match(gameItem, /암호화하지 않고/);
  assert.match(gameItem, /「기록 지우기」/);
  assert.match(gameItem, /"전부 삭제"/);
  const erase = (policy.match(/<li><b>지우기\.<\/b>.*?<\/li>/s) || [''])[0];
  assert.match(erase, /「오늘의 촉」[^.]*「기록 지우기」/);
});

test('the number of days in the policy is the number the rules keep', () => {
  const core = read('assets/ror-play-core.js');
  assert.match(core, /KEEP_DAYS = 3660\b/);
  assert.equal(Core.KEEP_DAYS, 3660);
  assert.match(gameItem, /가장 최근에 한 3,660일까지, 약 10년/);
});

test('the game sends nothing: no request, no beacon, no form and no outside address in its scripts', () => {
  for (const f of GAME_SCRIPTS) {
    const src = read('assets/' + f);
    assert.doesNotMatch(src, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Image\b|\.submit\s*\(|importScripts|serviceWorker/, f);
  }
  for (const f of ['ror-play-core.js', 'ror-play-view.js', 'ror-play-ui.js']) assert.doesNotMatch(read('assets/' + f).replace('http://www.w3.org/2000/svg', ''), /https?:\/\//, f);
});

test('play.html loads only the game, the shared back link and the site styles', () => {
  const page = read('play.html');
  const scripts = Array.from(page.matchAll(/<script src="([^"?]+)/g)).map(m => m[1]);
  assert.deepEqual(scripts, ['/assets/play-data.js', '/assets/ror-play-core.js', '/assets/ror-play-view.js', '/assets/ror-play-history.js', '/assets/ror-play-guide.js', '/assets/ror-play-ui.js', '/assets/ror-back.js']);
  assert.doesNotMatch(page, /https?:\/\/(?!rorlabs\.ai\/play\.html")/);
  assert.ok(page.includes('<a href="/privacy.html">개인정보처리방침</a>'));
});

test('the record can be removed from the game itself: a button in the page, hidden until the script is there to answer it', () => {
  const page = read('play.html'), ui = read('assets/ror-play-ui.js');
  assert.match(page, /<button type="button" id="playWipe" hidden>기록 지우기<\/button>/);
  assert.match(ui, /getElementById\('playWipe'\)/);
  assert.match(ui, /localStorage\.removeItem\(KEY\)/);
  assert.match(ui, /되돌릴 수 없어요/, 'the player is asked before the record goes');
});

test('"전부 삭제" removes the game record too, and says so in both languages', () => {
  const onboard = read('assets/ror-onboard.js');
  const list = (onboard.match(/\['ror-vault',[^\]]*\]\.forEach\(function\(k\)\{ls\(k,null\);\}\)/) || [''])[0];
  assert.ok(list.includes("'ror-play'"), 'ror-play in the delete list');
  assert.match(onboard, /delBody:'[^']*오늘의 촉 기록[^']*'/);
  assert.match(onboard, /delBody:'[^']*game record[^']*'/);
});

/* ---------------- the screens (ror-play-ui.js) run against a stand-in page: real rules and statistics, a made-up
   storage and clock, and a view that only remembers what it was asked to show */
const { page, Core, Data, NOON, TODAY, byId } = require('./play-fake-page.js');

function fiveOf(make) { return JSON.stringify({ v: 1, stars: 0, streak: 1, lastDone: TODAY, best: 0, days: { [TODAY]: [0, 1, 2, 3, 4].map(make) }, years: {} }); }

test('a first visit asks the day\'s first question and five answers reach the result, saved each time', () => {
  const p = page();
  assert.equal(p.last().kind, 'slide');
  assert.equal(p.last().o.stat.id, Core.dailySet(Data.stats, TODAY)[0].id);
  for (let i = 0; i < 5; i += 1) assert.ok(p.answer(), 'answer ' + i);
  assert.equal(p.calls.set, 5);
  assert.equal(Core.isDone(p.record(), TODAY), true);
  assert.ok(p.button('연승 도전') && p.button('결과 복사'));
});

test('a record of a newer version is left as it is, and the day can still be played to its end', () => {
  const p = page({ stored: '{"v":2,"more":true}' });
  for (let i = 0; i < 5; i += 1) assert.ok(p.answer(), 'answer ' + i + ' is taken');
  assert.equal(p.asked.length, 5, 'no question is asked twice');
  assert.equal(p.calls.set, 0);
  assert.equal(p.store['ror-play'], '{"v":2,"more":true}');
  assert.ok(p.button('연승 도전'), 'the result is shown');
});

test('without storage the five answers still reach the result', () => {
  const p = page({ getThrows: true, setThrows: true });
  for (let i = 0; i < 5; i += 1) assert.ok(p.answer(), 'answer ' + i);
  assert.ok(p.button('연승 도전'));
  assert.ok(p.texts().some(t => t.includes('읽지 못했어요')));
});

test('a record that could not be read is never written over', () => {
  const p = page({ getThrows: true });
  for (let i = 0; i < 5; i += 1) p.answer();
  assert.equal(p.calls.set, 0);
});

test('stored answers that name a statistic of the wrong kind, or none, do not break the result', () => {
  const duelOnly = Core.duelPool(Data.stats)[0].id, slideOnly = Core.slidePool(Data.stats)[0].id;
  assert.ok(!byId[duelOnly].ask && !byId[slideOnly].name, 'the two kinds are told apart by their short question');
  const asSlides = page({ stored: fiveOf(() => ({ t: 's', id: duelOnly, g: 1, s: 0 })) });
  assert.ok(asSlides.button('연승 도전'));
  assert.ok(!asSlides.texts().some(t => /undefined/.test(t)));
  const asDuels = page({ stored: fiveOf(() => ({ t: 'd', a: slideOnly, b: 's-gone', p: 'a', s: 2 })) });
  assert.ok(asDuels.button('연승 도전'));
  assert.ok(!asDuels.texts().some(t => /undefined/.test(t)));
});

test('연승 도전 keeps each win as it happens, so leaving in the middle loses nothing', () => {
  const p = page({ stored: fiveOf(() => ({ t: 'd', a: 's-gone', b: 's-gone2', p: 'a', s: 0 })) });
  p.button('연승 도전').click();
  assert.equal(p.last().kind, 'duel');
  p.answer();
  assert.equal(p.record().best, 1, 'one right answer is a run of one, stored at once');
  p.answer();
  assert.equal(p.record().best, 2);
  const q = p.last();
  q.o.onNext(q.o.onAnswer(q.o.a, q.o.b, q.o.a.value >= q.o.b.value ? 'b' : 'a'));
  assert.ok(p.texts().some(t => t.includes('2연승에서 멈췄어요')));
  assert.ok(p.texts().some(t => t.includes('새 최고 기록')), 'a best made during the run is still called new at its end');
});

test('연승 도전 keeps every pair it asked under today, with the side picked and whether it was right', () => {
  const p = page({ stored: fiveOf(() => ({ t: 'd', a: 's-gone', b: 's-gone2', p: 'a', s: 0 })) });
  p.button('연승 도전').click();
  const first = p.last().o, big = q => q.a.value >= q.b.value ? 'a' : 'b';
  p.answer();
  assert.deepEqual(p.record().runs[TODAY], [{ t: 'd', a: first.a.id, b: first.b.id, p: big(first), s: 1 }], 'stored as it is answered');
  const second = p.last().o, wrong = big(second) === 'a' ? 'b' : 'a';
  second.onNext(second.onAnswer(second.a, second.b, wrong));
  assert.deepEqual(p.record().runs[TODAY][1], { t: 'd', a: second.a.id, b: second.b.id, p: wrong, s: 0 }, 'the miss that ended the run too');
  assert.equal(p.record().best, 1);
  assert.equal(p.record().days[TODAY].length, 5, 'the day\'s five are as they were');
  p.button('다시 도전').click();
  p.answer();
  assert.equal(p.record().runs[TODAY].length, 3, 'a second run of the day goes on under the same day');
});

test('an answer of 연승 도전 given after midnight goes under the new day, and one from another window is kept', () => {
  const p = page({ stored: fiveOf(() => ({ t: 'd', a: 's-gone', b: 's-gone2', p: 'a', s: 0 })) });
  p.button('연승 도전').click();
  p.answer();
  const other = JSON.parse(p.store['ror-play']);
  other.best = 9;
  other.runs[TODAY].push({ t: 'd', a: 's-fires', b: 's-wildfires', p: 'a', s: 1 });
  p.store['ror-play'] = JSON.stringify(other);
  p.answer();
  assert.equal(p.record().runs[TODAY].length, 3, 'what the other window stored meanwhile is still there');
  assert.equal(p.record().best, 9);
  p.clock.now = NOON + 86400000;
  p.answer();
  assert.equal(p.record().runs[TODAY].length, 3);
  assert.equal(p.record().runs['2026-12-27'].length, 1, 'the day it was answered on, not the day the run began');
});

test('the button under the page asks first, then removes the record and starts again', () => {
  const p = page();
  assert.equal(p.wipe.hidden, false, 'shown once the script runs');
  p.answer(); p.answer();
  assert.equal(p.record().days[TODAY].length, 2);
  p.wipe.click();
  assert.ok(p.texts().some(t => t.includes('되돌릴 수 없어요')));
  assert.equal(p.calls.remove, 0, 'nothing is removed by the first press');
  p.button('그대로 두기').click();
  assert.equal(p.record().days[TODAY].length, 2);
  assert.equal(p.last().o.stat ? 'slide' : 'duel', 'slide', 'back at the third question');
  p.wipe.click();
  p.button('모두 지우기').click();
  assert.equal(p.calls.remove, 1);
  assert.equal(p.store['ror-play'], undefined);
  assert.equal(p.last().o.stat.id, Core.dailySet(Data.stats, TODAY)[0].id, 'the first question again');
});

test('a record of a newer version can be removed too', () => {
  const p = page({ stored: '{"v":2}' });
  p.wipe.click();
  p.button('모두 지우기').click();
  assert.equal(p.store['ror-play'], undefined);
  p.answer();
  assert.equal(p.calls.set, 1, 'and the next answer is saved again');
});

test('the made-up example writes nothing, offers no copy of its made-up result and hides the remove button', () => {
  const p = page({ search: '?sample=years', stored: '{"v":1,"stars":7,"streak":0,"lastDone":null,"best":0,"days":{},"years":{}}' });
  assert.ok(p.texts().some(t => t.includes('예시 화면')));
  assert.equal(p.button('결과 복사'), undefined);
  assert.equal(p.wipe.hidden, true);
  p.button('연승 도전').click();
  p.answer();
  assert.equal(p.calls.set, 0);
  assert.equal(p.record().stars, 7);
});

test('a question already answered today is not asked again after the statistics change', () => {
  const set = Core.dailySet(Data.stats, TODAY);
  const stored = JSON.stringify({ v: 1, stars: 3, streak: 0, lastDone: null, best: 0, years: {},
    days: { [TODAY]: [{ t: 's', id: set[2].id, g: 50, s: 1 }, { t: 'd', a: set[3].a, b: set[3].b, p: 'a', s: 2 }] } });
  const p = page({ stored });
  assert.equal(p.last().kind, 'slide');
  assert.notEqual(p.last().o.stat.id, set[2].id);
  p.answer();
  assert.ok(![set[3].a, set[3].b].includes(p.last().o.a.id) && ![set[3].a, set[3].b].includes(p.last().o.b.id));
});

test('another window finishing the day moves this one to the result, but not out of a run or the remove question', () => {
  const p = page();
  p.store['ror-play'] = fiveOf(() => ({ t: 'd', a: 's-gone', b: 's-gone2', p: 'a', s: 0 }));
  p.onWindow.storage({ key: 'ror-play' });
  assert.ok(p.button('연승 도전'));
  p.wipe.click();
  p.onWindow.storage({ key: 'ror-play' });
  assert.ok(p.button('모두 지우기'), 'the question stays on the screen');
});

/* ---------------- an open page of the Korean site (rorlabs.ai); the English site (staywith.tech) does not carry it */
const ROOT = path.join(__dirname, '..', '..');

test('the page is open to search: no robots meta, its own address as canonical, and a place in the sitemap', () => {
  const html = read('play.html');
  assert.doesNotMatch(html, /<meta name="robots"/);
  assert.ok(html.includes('<link rel="canonical" href="https://rorlabs.ai/play.html">'));
  assert.ok(read('sitemap.xml').includes('<loc>https://rorlabs.ai/play.html</loc>'));
  assert.match(read('robots.txt'), /Allow: \//);
});

test('the pilot label is gone from the page and from its styles', () => {
  assert.ok(!read('play.html').includes('시범 운영'));
  assert.ok(!read('assets/ror-play.css').includes('pl-pilot'));
});

test('the page has no inline handlers, and only the shared theme snippet is inline', () => {
  const html = read('play.html');
  assert.ok(!/\son[a-z]+=/i.test(html));
  const inline = html.match(/<script>[\s\S]*?<\/script>/g) || [];
  assert.equal(inline.length, 1);
  assert.match(inline[0], /ror-theme/);
  assert.doesNotMatch(html, /<style/);
});

test('the first screen of the Korean site leads to the game, the English one does not', () => {
  assert.ok(read('ko/index.html').includes('<a class="play-link" href="/play.html">'));
  assert.ok(!read('index.html').includes('play.html'));
});

test('the English site (staywith.tech) is built without the game and its files', () => {
  const lines = fs.readFileSync(path.join(ROOT, 'kvm4', 'setup.py'), 'utf8').split('\n');
  const line = lines.find(l => l.includes("'/play.html'") && l.includes('os.remove(E + f)')) || '';
  assert.ok(line.includes('# 오늘의 촉은 rorlabs.ai 전용'), 'a line that removes the game from the English copy');
  const listed = Array.from(line.matchAll(/'(\/[^']+)'/g)).map(m => m[1]);
  const assets = fs.readdirSync(path.join(SITE, 'assets')).filter(f => /^(ror-play|play-data)/.test(f)).map(f => '/assets/' + f);
  assert.deepEqual(listed.slice().sort(), ['/play.html'].concat(assets).sort(), 'every file of the game, and none that is not there');
  const src = lines.join('\n');
  const enMap = src.slice(src.indexOf("wr(E + '/sitemap.xml'"), src.indexOf("wr(E + '/robots.txt'"));
  assert.ok(enMap.length > 0 && !enMap.includes('play'), 'the English sitemap has no game address');
});

/* 2026-12-26: the way out read "← 돌아가기", which did not look like a way to close the game */
test('the bar says how to leave the game in so many words, and leaving goes back to where the player came from', () => {
  const page = read('play.html');
  assert.ok(page.includes('<a class="side-back pl-exit" href="/" data-back><span aria-hidden="true">✕</span>게임 나가기</a>'), 'a button that says 게임 나가기');
  assert.ok(!page.includes('← 돌아가기'));
  assert.ok(page.includes('/assets/ror-back.js'), 'the script that goes back in the history');
  assert.ok(page.indexOf('pl-exit') < page.indexOf('id="play"'), 'in the bar that stays at the top, on every screen of the game');
  assert.match(read('assets/ror-play.css'), /\.pl-exit span\{/);
});

test('the guide tells that leaving in the middle loses nothing', () => {
  const guide = read('assets/ror-play-guide.js');
  assert.match(guide, /「게임 나가기」/);
  assert.match(guide, /푼 문제까지 저장/);
  /* and it is true: an answer is saved as it is given, and the day goes on from there */
  const p = page();
  p.answer(); p.answer();
  const again = page({ stored: p.store['ror-play'] });
  assert.equal(Core.answersOf(again.record(), '2026-12-26').length, 2);
  assert.equal(again.last().kind, 'slide', 'the third question, not the first again');
});
