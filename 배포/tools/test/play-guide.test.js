/* 오늘의 촉 (site/play.html), 게임 안내: a button on the page opens a window that says what the game is, how it is
   played and how stars become a rank. Every number in it is read from the rules, so the two cannot drift apart. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { page, walk, Core, Data, TODAY } = require('./play-fake-page.js');

const SITE = path.join(__dirname, '..', '..', 'site');
const read = f => fs.readFileSync(path.join(SITE, f), 'utf8');
const textOf = n => walk(n).map(x => x.text).filter(Boolean).join(' | ');
const tab = (sheet, name) => walk(sheet).find(n => n.tag === 'button' && n.className.includes('pl-chip') && n.text === name);
const panels = sheet => walk(sheet).filter(n => n.className.includes('pl-guide-part'));

test('rules: the ladder names every rank with the stars it takes, and agrees with the rank a player is given', () => {
  const ladder = Core.ladder();
  assert.equal(ladder.length, 27);
  assert.deepEqual([ladder[0].name, ladder[0].stars], ['18급', 0]);
  assert.equal(ladder[17].name, '1급');
  assert.equal(ladder[18].name, '1단');
  assert.equal(ladder[26].name, '9단');
  ladder.forEach((rung, i) => {
    assert.equal(Core.rankOf(rung.stars).name, rung.name, rung.name);
    if (i) assert.equal(Core.rankOf(rung.stars - 1).name, ladder[i - 1].name, 'one star short of ' + rung.name);
  });
});

test('rules: the numbers the guide tells are the numbers answers are scored by', () => {
  const R = Core.RULES;
  R.slideStars.forEach(([within, stars], i) => {
    assert.equal(Core.scoreSlide(50 + within, 50).stars, stars, 'at ' + within);
    assert.equal(Core.scoreSlide(50 + within + 1, 50).stars, i + 1 < R.slideStars.length ? R.slideStars[i + 1][1] : 0, 'past ' + within);
  });
  const a = { id: 's-a', value: 100 }, close = { id: 's-b', value: 100 * R.duelHard - 1 }, far = { id: 's-c', value: 100 * R.duelHard };
  assert.equal(Core.scoreDuel('b', a, close).stars, 3);
  assert.equal(Core.scoreDuel('b', a, far).stars, 2);
  assert.equal(Core.scoreDuel('a', a, far).stars, 0);
  assert.equal(R.starsADay, 15);
  assert.deepEqual([R.slidesADay, R.duelsADay], [3, 2]);
  const line = miss => ({ year: 2026, days: R.seasonDays, miss });
  assert.equal(Core.seasonOf({ year: 2026, days: R.seasonDays - 1, miss: 1 }).dan, null, 'one day short');
  R.seasonSteps.forEach((step, i) => {
    assert.equal(Core.seasonOf(line(step)).dan, i + 2, 'at ' + step);
    assert.equal(Core.seasonOf(line(step + 0.1)).dan, i + 1, 'past ' + step);
  });
});

test('the page has the button in its bar, hidden until the script is there to answer it', () => {
  const html = read('play.html');
  assert.match(html, /<a class="home" href="\/">ROR Labs<\/a><button type="button" id="playGuide" class="pl-guide-btn" hidden>게임 안내<\/button><\/div><\/nav>/);
  assert.ok(html.indexOf('/assets/ror-play-guide.js') > html.indexOf('/assets/ror-play-view.js') && html.indexOf('/assets/ror-play-guide.js') < html.indexOf('/assets/ror-play-ui.js'));
  assert.equal(page().guide.hidden, false);
  assert.equal(page({ noGuide: true }).guide.hidden, true, 'no button that does nothing');
});

test('the button opens the guide above the page: a dialog with a name, three parts and the first one shown', () => {
  const p = page();
  assert.equal(p.sheet(), null, 'nothing before the press');
  p.guide.click();
  const sheet = p.sheet();
  assert.equal(sheet.tag, 'dialog');
  assert.equal(sheet.shown, 1, 'shown as a modal dialog');
  const h = walk(sheet).find(n => n.tag === 'h2');
  assert.equal(h.text, '오늘의 촉 안내');
  assert.equal(sheet.getAttribute('aria-labelledby'), h.getAttribute('id'));
  assert.deepEqual(walk(sheet).filter(n => n.className.includes('pl-chip')).map(n => n.text), ['개요', '하는 방법', '별과 등급']);
  assert.deepEqual(panels(sheet).map(n => n.hidden), [false, true, true]);
  assert.equal(tab(sheet, '개요').getAttribute('aria-pressed'), 'true');
  assert.equal(tab(sheet, '별과 등급').getAttribute('aria-pressed'), 'false');
});

test('a part is shown by its button, one at a time', () => {
  const p = page();
  p.guide.click();
  const sheet = p.sheet();
  tab(sheet, '별과 등급').click();
  assert.deepEqual(panels(sheet).map(n => n.hidden), [true, true, false]);
  assert.equal(tab(sheet, '별과 등급').getAttribute('aria-pressed'), 'true');
  assert.equal(tab(sheet, '개요').getAttribute('aria-pressed'), 'false');
  tab(sheet, '하는 방법').click();
  assert.deepEqual(panels(sheet).map(n => n.hidden), [true, false, true]);
});

test('the guide says what the game is and how a day goes, in the words of the screens', () => {
  const p = page();
  p.guide.click();
  const [about, how] = panels(p.sheet()).map(textOf);
  assert.match(about, /공공기관이 발표한 진짜 통계/);
  assert.match(about, /하루에 다섯 문제/);
  assert.match(about, /0시\(한국 시간\)/);
  assert.match(about, /18급에서 9단까지/);
  assert.match(about, /이 기기에만 저장/);
  const slides = Core.slidePool(Data.stats).length;
  assert.ok(about.includes('비율 문제만 ' + (Math.floor(slides / 100) * 100).toLocaleString('ko-KR') + '개가 넘'), 'the size of the bank as it is');
  assert.ok(slides >= 366 * Core.RULES.slidesADay, 'and it is true that none comes back within a year');
  assert.match(how, /별은 받지 않아요\. 최고 연승이 남고, 푼 문제는 내 기록에서 볼 수 있어요/, 'what 연승 도전 keeps, as it is');
  for (const word of ['비율 문제', '대결 문제', '이 숫자로 정하기', '더 많을 것 같은 쪽', '연승 도전', '내 기록', '1개월, 6개월, 1년', '기록 지우기', '결과 복사']) assert.ok(how.includes(word), word);
  assert.ok(how.includes('하루 세 문제') && how.includes('하루 두 문제'));
});

test('the guide tells the stars, the ranks and the season by the numbers of the rules', () => {
  const p = page(), R = Core.RULES, ladder = Core.ladder();
  p.guide.click();
  const rank = textOf(panels(p.sheet())[2]);
  const rows = walk(panels(p.sheet())[2]).filter(n => n.tag === 'li' && n.children[0] && n.children[0].className === 'pl-stars')
    .map(n => [n.children[0].getAttribute('aria-label'), n.children[1].text]);
  assert.deepEqual(rows, R.slideStars.map(([within, stars]) => ['별 ' + stars + '개', '실제와 ' + within + '%p 안']).concat([
    ['별 0개', '그보다 멀면 별이 없어요'],
    ['별 3개', '두 숫자의 차이가 ' + R.duelHard + '배가 안 되는 어려운 문제를 맞히면'], ['별 2개', '그 밖의 문제를 맞히면'], ['별 0개', '틀리면 별이 없어요']
  ]), 'each number of stars next to what earns it');
  assert.ok(rank.includes('하루에 많아야 별 ' + R.starsADay + '개'));
  for (const name of ['18급', '15급', '10급', '5급', '1급', '1단', '3단', '5단', '9단']) {
    const rung = ladder.find(r => r.name === name);
    assert.ok(rank.includes(name + ' | ' + (rung.stars ? '별 ' + rung.stars.toLocaleString('ko-KR') + '개' : '시작')), name + ': ' + rung.stars);
  }
  assert.ok(rank.includes('한 해에 ' + R.seasonDays + '일'));
  R.seasonSteps.forEach((step, i) => assert.ok(rank.includes((i + 2) + '단 | 평균 ' + step.toLocaleString('ko-KR') + '%p 안'), (i + 2) + '단'));
  assert.match(rank, /등급이 내려가지 않아요/);
  assert.match(rank, /작년의 나와 견줘요/);
});

test('the guide says where the player stands now, from the record on this device', () => {
  const fresh = page();
  fresh.guide.click();
  assert.ok(textOf(fresh.sheet()).includes('지금 18급이에요. 17급까지 별 8개 남았어요.'));
  const stars = Core.ladder().find(r => r.name === '10급').stars + 5;
  const old = page({ stored: JSON.stringify({ v: 1, stars, streak: 0, lastDone: null, best: 0, days: {}, years: {} }) });
  old.guide.click();
  const need = Core.rankOf(stars);
  assert.ok(textOf(old.sheet()).includes('지금 10급이에요. 9급까지 별 ' + (need.need - need.into) + '개 남았어요.'));
  const reached = walk(old.sheet()).filter(n => n.tag === 'li' && n.className.includes('is-done'));
  assert.ok(reached.every(n => n.children.some(c => c.className === 'pl-sr' && c.text === '지나온 등급')), 'said in words too, not by colour alone');
  const done = reached.map(n => n.children[0].text);
  assert.deepEqual(done, ['18급', '15급', '10급'], 'the rungs already reached are marked');
});

test('closing takes the guide away, and it can be opened again', () => {
  const p = page();
  p.guide.click();
  p.button = label => walk(p.sheet()).find(n => n.tag === 'button' && n.text === label);
  p.button('확인').click();
  assert.equal(p.sheet(), null);
  p.guide.click();
  assert.equal(p.body.children.length, 1, 'one window, not two');
  walk(p.sheet()).find(n => n.tag === 'button' && n.className.includes('pl-guide-x')).click();
  assert.equal(p.sheet(), null);
  p.guide.click();
  p.sheet().click();   /* a press on the dimmed page around the window */
  assert.equal(p.sheet(), null);
  p.guide.click(); p.guide.click();
  assert.equal(p.body.children.length, 1, 'a second press while it is open adds nothing');
});

test('closing gives the keyboard back to the button that opened the guide', () => {
  const p = page();
  p.guide.click();
  const was = p.guide.focused || 0;
  p.sheet().close();   /* as the Esc key does */
  assert.equal(p.guide.focused, was + 1);
  const more = walk(p.root).find(n => n.tag === 'button' && n.text === '하는 방법과 등급 보기');
  more.click();
  walk(p.sheet()).find(n => n.tag === 'button' && n.text === '확인').click();
  assert.equal(more.focused, 1, 'the one in the first words, when that one opened it');
});

test('the keyboard goes to the button in the bar when the one that opened the guide is no longer on the page', () => {
  const p = page();
  const more = walk(p.root).find(n => n.tag === 'button' && n.text === '하는 방법과 등급 보기');
  more.click();
  more.isConnected = false;   /* another window answered and the screen was drawn again */
  const was = p.guide.focused || 0;
  p.sheet().close();
  assert.equal(p.guide.focused, was + 1);
  assert.equal(more.focused || 0, 0);
});

test('the part that scrolls can take the keyboard, so it can be scrolled without a pointer', () => {
  const p = page();
  p.guide.click();
  const body = walk(p.sheet()).find(n => n.className === 'pl-guide-body');
  assert.equal(body.getAttribute('tabindex'), '0');
  assert.equal(body.getAttribute('role'), 'region');
  assert.ok(body.getAttribute('aria-label'));
  assert.match(read('assets/ror-play.css'), /\.pl-guide-body:focus-visible\{outline:/);
});

test('where a dialog cannot be shown as a modal one, the window still opens, takes the keyboard and closes', () => {
  const p = page({ noModal: true });
  p.guide.click();
  const sheet = p.sheet(), x = walk(sheet).find(n => n.className.includes('pl-guide-x'));
  assert.equal(sheet.getAttribute('open'), '');
  assert.equal(x.focused, 1, 'the keyboard is put on its close button');
  sheet.on.keydown[0]({ key: 'a' });
  assert.ok(p.sheet(), 'another key leaves it');
  sheet.on.keydown[0]({ key: 'Escape' });
  assert.equal(p.sheet(), null, 'Esc closes it');
  p.guide.click();
  walk(p.sheet()).find(n => n.tag === 'button' && n.text === '확인').click();
  assert.equal(p.sheet(), null);
  assert.match(read('assets/ror-play.css'), /\.pl-guide\{[^}]*z-index:6/, 'above the bar that stays at the top');
});

test('the made-up example is not told as the player\'s own rank', () => {
  const p = page({ search: '?sample=years' });
  p.guide.click();
  assert.ok(!textOf(p.sheet()).includes('지금 '), 'no line about where the player stands');
  assert.equal(walk(p.sheet()).filter(n => n.className.includes('is-done')).length, 0);
  assert.ok(textOf(p.sheet()).includes('9단 | 별 8,780개'), 'the way up is still shown');
});

test('opening the guide in the middle of a day changes nothing of the day', () => {
  const p = page();
  p.answer(); p.answer();
  const before = p.store['ror-play'], asked = p.asked.length;
  p.guide.click();
  walk(p.sheet()).find(n => n.tag === 'button' && n.text === '확인').click();
  assert.equal(p.store['ror-play'], before);
  assert.equal(p.asked.length, asked, 'the question on the screen stays as it was');
  assert.equal(Core.answersOf(p.record(), TODAY).length, 2);
});

test('the first visit points at the guide from the line that greets a new player', () => {
  const p = page();
  const more = walk(p.root).find(n => n.tag === 'button' && n.text === '하는 방법과 등급 보기');
  assert.ok(more, 'a way in next to the first words');
  more.click();
  assert.deepEqual(panels(p.sheet()).map(n => n.hidden), [true, false, true], 'it opens at how to play');
  const back = page({ stored: JSON.stringify(Object.assign(Core.emptyRecord(), { days: { '2026-12-25': [{ t: 'd', a: 's-a', b: 's-b', p: 'a', s: 2 }] } })) });
  assert.ok(!walk(back.root).some(n => n.text === '하는 방법과 등급 보기'), 'not for a player who has played');
});

test('the guide sends nothing and keeps nothing, and its window has its styles', () => {
  const src = read('assets/ror-play-guide.js');
  assert.doesNotMatch(src, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|https?:\/\//);
  assert.match(read('assets/ror-play.css'), /\.pl-guide\[open\]/);
  assert.match(read('assets/ror-play.css'), /\.pl-guide::backdrop/);
});
