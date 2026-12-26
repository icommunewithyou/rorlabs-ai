/* ROR Labs: 오늘의 촉 (play.html), the screens. The rules are in ror-play-core.js and the statistics in play-data.js.
   The record stays in this browser (localStorage "ror-play"); nothing is sent anywhere. */
(function () {
  'use strict';
  var C = window.RORPlayCore, D = window.RORPlayData, V = window.RORPlayView, H = window.RORPlayHistory, G = window.RORPlayGuide;
  var root = document.getElementById('play'), live = document.getElementById('playLive'), wipeBtn = document.getElementById('playWipe'), logBtn = document.getElementById('playLog'), guideBtn = document.getElementById('playGuide');
  if (!C || !D || !V || !root) return;

  var KEY = 'ror-play';
  /* asked: the statistics that are slide questions, named: those that stand in a duel. A stored answer is shown with
     its statistic only while that statistic is still of the answer's kind */
  var byId = {}, asked = {}, named = {};
  D.stats.forEach(function (s) { byId[s.id] = s; if (s.ask) asked[s.id] = s; if (s.name) named[s.id] = s; });
  /* held: a screen that the record of another window must not break into (a run, the question before removing).
     runWas: the best run before the run now going */
  var el = V.el, state = { record: C.emptyRecord(), key: C.dayKey(Date.now()), unsaved: false, unread: false, locked: false, sample: false, held: false, runWas: 0 };

  /* take the record as it is stored now: another window of this page may have written since this one last looked.
     A record of a later version is left alone (locked) and one that could not be read is not taken for an empty one:
     in both cases the record of this window goes on, so the day can still be played. One never saved is not thrown away */
  function sync() {
    var text;
    if (state.sample || state.unsaved) return;
    try { text = window.localStorage.getItem(KEY); } catch (e) { state.unread = true; return; }
    state.unread = false;
    state.locked = C.isNewer(text);
    if (!state.locked) state.record = C.read(text);
  }
  function save() {
    if (state.sample || state.locked) return;
    if (state.unread) { state.unsaved = true; return; }   /* what is stored is unknown: writing now could put an empty record over a full one */
    try { window.localStorage.setItem(KEY, JSON.stringify(state.record)); state.unsaved = false; } catch (e) { state.unsaved = true; }
  }
  function say(text) { if (live) live.textContent = text; }
  function button(cls, text, onClick) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function show(nodes, heading) {
    root.textContent = '';
    nodes.filter(Boolean).forEach(function (n) { root.appendChild(n); });
    if (state.locked) root.appendChild(el('p', 'pl-fine', '이 기기에 더 새로운 화면에서 남긴 기록이 있어요. 그 기록을 지키려고 지금은 저장하지 않아요. 화면을 새로 고쳐 주세요.'));
    else if (state.unread) root.appendChild(el('p', 'pl-fine', '이 기기에 저장된 기록을 읽지 못했어요. 지금 푸는 문제는 창을 닫으면 사라질 수 있어요.'));
    else if (state.unsaved) root.appendChild(el('p', 'pl-fine', '이 기기에 기록을 저장하지 못했어요. 창을 닫으면 오늘 기록이 사라져요.'));
    window.scrollTo(0, 0);
    if (heading) heading.focus({ preventScroll: true });
  }
  function set() { return C.dailySet(D.stats, state.key); }
  function answers() { return C.answersOf(state.record, state.key); }
  function source(s) { return s.org + ', ' + s.year + '년 통계'; }

  /* ---------------- 게임 안내: a window above the page (ror-play-guide.js). It only reads: the screen under it stays */
  function guide(tab, from) {
    if (G) G.open({ host: document.body, core: C, record: state.sample ? null : state.record, slides: C.slidePool(D.stats).length, tab: tab, from: from, home: guideBtn });
  }
  /* the words that greet a new player, with the way into the guide next to them */
  function firstWords() {
    var box = el('div', 'pl-intro');
    box.appendChild(el('p', '', '진짜 통계를 얼마나 맞히는지 보는 게임이에요. 하루에 다섯 문제, 1분이면 돼요.'));
    var more = G ? button('pl-more', '하는 방법과 등급 보기', function () { guide('how', more); }) : null;
    if (more) box.appendChild(more);
    return box;
  }

  /* ---------------- today's five */
  function top(done, at) {
    var head = el('header', 'pl-top'), steps = el('ol', 'pl-steps');
    head.appendChild(el('p', 'pl-name', '오늘의 촉'));
    C.SET.forEach(function (unused, i) {
      var li = el('li', i < done.length ? 'is-done s' + done[i].s : (i === at ? 'is-now' : ''));
      li.appendChild(el('span', 'pl-sr', (i + 1) + '번 문제' + (i < done.length ? ', 별 ' + done[i].s + '개' : '')));
      steps.appendChild(li);
    });
    head.appendChild(steps);
    return head;
  }
  function question() {
    var done = answers(), at = done.length, q = C.questionAfter(D.stats, state.key, done), first = !Object.keys(state.record.days).length;
    var intro = first ? firstWords() : null;
    var last = at === C.SET.length - 1;
    var part = q.type === 'slide'
      ? V.slide({ stat: byId[q.id], area: D.areas[byId[q.id].area], source: source, nextLabel: last ? '결과 보기' : '다음 문제', onAnswer: function (stat, guess) { return answerSlide(at, stat, guess); }, onNext: next, say: say })
      : V.duel({ a: byId[q.a], b: byId[q.b], areas: D.areas, source: source, nextLabel: last ? '결과 보기' : '다음 문제', onAnswer: function (a, b, pick) { return answerDuel(at, q, a, b, pick); }, onNext: next, say: say });
    show([top(done, at), intro, part.node], part.heading);
  }
  /* before an answer is added: if another window answered meanwhile, this question is no longer the one to answer */
  function stillAt(at) {
    sync();
    if (answers().length === at) return true;
    start();
    return false;
  }
  function answerSlide(at, stat, guess) {
    if (!stillAt(at)) return null;
    var res = C.scoreSlide(guess, stat.value);
    state.record = C.withAnswer(state.record, state.key, { t: 's', id: stat.id, g: guess, s: res.stars, v: stat.value }, res.diff);
    save();
    return res;
  }
  function answerDuel(at, q, a, b, pick) {
    if (!stillAt(at)) return null;
    var res = C.scoreDuel(pick, a, b);
    state.record = C.withAnswer(state.record, state.key, { t: 'd', a: q.a, b: q.b, p: pick, s: res.stars });
    save();
    return res;
  }
  function next() { if (C.isDone(state.record, state.key)) result(true); else question(); }

  /* ---------------- the result of the day, and the long view: rank and the yearly rings */
  /* one answer as a row. The real share is the one the answer was scored against when it is stored with it, and the
     larger side of a duel is told from the answer itself: next year's statistics may say something else.
     verdict: say in words whether it counted as right (내 기록). plain: no stars (연승 도전 gives none) */
  function recapLine(a, verdict, plain) {
    var li = el('li', 'pl-recap-row'), text = el('div', 'pl-recap-t'), word = verdict ? (a.s ? '맞힘 · ' : '틀림 · ') : '', s, x, y, big, real;
    if (!plain) li.appendChild(V.stars(a.s, false));
    if (a.t === 's') {
      s = asked[a.id];
      real = a.v !== undefined ? a.v : (s ? s.value : null);
      text.appendChild(el('b', '', s ? s.who + ': ' + s.ask.replace(/[은는]\?( \(.*\))?$/, '') : '지금은 문제은행에 없는 문제'));
      text.appendChild(el('span', '', word + '내 촉 ' + a.g + '%' + (real === null ? '' : ', 실제 ' + real + '%')));
    } else {
      x = named[a.a]; y = named[a.b]; big = (a.s > 0) === (a.p === 'a') ? x : y;
      text.appendChild(el('b', '', x && y ? x.name + ' 대 ' + y.name : '지금은 문제은행에 없는 문제'));
      text.appendChild(el('span', '', verdict ? word.slice(0, 2) + (big && x && y ? ' · ' + big.name + ' 쪽이 더 많아요' : '') : (big && x && y ? (a.s ? '맞혔어요. ' : '틀렸어요. ') + big.name + ' 쪽이 더 많아요' : '')));
    }
    li.appendChild(text);
    return li;
  }
  function leanLine(done) {
    var m = C.lean(done, asked);
    if (m === null) return null;
    if (Math.abs(m) < 2) return '오늘은 높게도 낮게도 치우치지 않았어요.';
    return '오늘은 실제보다 평균 ' + Math.abs(m) + '%p ' + (m > 0 ? '높게' : '낮게') + ' 봤어요.';
  }
  function result(fresh) {
    var done = answers(), got = C.starsOf(done), rank = C.rankOf(state.record.stars), before = C.rankOf(state.record.stars - got);
    var streak = C.streakNow(state.record, state.key), h = el('h1', 'pl-h', '오늘의 촉'), list = el('ol', 'pl-recap'), acts = el('div', 'pl-acts');
    var year = Number(state.key.slice(0, 4)), copy, lean = leanLine(done), turned = !state.sample && C.dayKey(Date.now()) !== state.key;
    h.tabIndex = -1;
    if (turned) acts.appendChild(button('pl-btn pl-btn-main', '오늘의 새 문제 풀기', start));
    done.forEach(function (a) { list.appendChild(recapLine(a, false)); });
    acts.appendChild(button('pl-btn pl-btn-main', '연승 도전' + (state.record.best ? ' (최고 ' + state.record.best + '연승)' : ''), function () { run(0, null); }));
    if (!state.sample) {   /* the made-up example is not a result to pass on */
      copy = button('pl-btn', '결과 복사', function () { V.copy(shareText(done, got, rank), copy, say); });
      acts.appendChild(copy);
    }
    if (!state.sample && H) acts.appendChild(button('pl-btn', '내 기록 보기', log));
    acts.appendChild(el('a', 'pl-btn', '내 위험 지수 보기', { href: '/ko/' }));
    show([
      state.sample ? el('p', 'pl-sample', '예시 화면이에요. 여러 해 동안 했을 때 어떻게 쌓이는지 보여 줘요. 실제 기록이 아니에요.') : null,
      h, el('p', 'pl-date', V.dateWords(state.key)),
      V.score(got, fresh),
      lean ? el('p', 'pl-lean', lean) : null,
      list,
      V.rank(rank, fresh && rank.index > before.index, streak),
      V.season(C.season(state.record, year)),
      V.rings(C.rings(state.record).map(function (line) { return Object.assign({}, line, { dan: C.seasonOf(line).dan }); }), year),
      acts,
      el('p', 'pl-fine', (turned ? '날이 바뀌어 새 문제 다섯 개가 열렸어요.' : '새 문제 다섯 개는 내일 0시에 열려요.') + ' 기록은 이 기기에만 저장돼요.')
    ], h);
    if (fresh) say('오늘 별 ' + got + '개를 모았어요. 지금 ' + rank.name + '이에요.');
  }
  function shareText(done, got, rank) {
    var row = done.map(function (a) { return '●●●'.slice(0, a.s) + '○○○'.slice(0, 3 - a.s); }).join(' ');
    return '오늘의 촉 ' + V.dateWords(state.key) + '\n' + row + '\n별 ' + got + '개, ' + rank.name + '\nrorlabs.ai/play.html';
  }

  /* ---------------- 연승 도전: duels until the first miss. It moves only the best run, not the stars.
     Each answer is kept as it happens, under the day it was given on (내 기록 shows it): a run that is left in the
     middle has no end to be kept at */
  function keepRun(n, answer) {
    sync();
    state.record = C.withBest(C.withRun(state.record, C.dayKey(Date.now()), answer), n);
    save();
  }
  function run(n, lastPair) {
    var q = C.nextDuel(D.stats, Math.random, lastPair), head = el('header', 'pl-top');
    if (!n) { sync(); state.runWas = state.record.best; }
    state.held = true;
    head.appendChild(el('p', 'pl-name', '연승 도전'));
    head.appendChild(el('p', 'pl-run', n ? n + '연승 중' : '틀릴 때까지 이어 가요'));
    var part = V.duel({
      a: byId[q.a], b: byId[q.b], areas: D.areas, source: source, say: say, plain: true,
      onAnswer: function (a, b, pick) {
        var res = C.scoreDuel(pick, a, b);
        keepRun(res.right ? n + 1 : n, { t: 'd', a: q.a, b: q.b, p: pick, s: res.right ? 1 : 0 });
        return res;
      },
      nextLabelFor: function (res) { return res.right ? '다음 문제' : '결과 보기'; },
      onNext: function (res) { if (res.right) run(n + 1, q); else runEnd(n); }
    });
    show([head, part.node], part.heading);
  }
  function runEnd(n) {
    var h = el('h1', 'pl-h', n ? n + '연승에서 멈췄어요' : '첫 문제에서 멈췄어요'), acts = el('div', 'pl-acts');
    h.tabIndex = -1;
    sync();
    acts.appendChild(button('pl-btn pl-btn-main', '다시 도전', function () { run(0, null); }));
    acts.appendChild(button('pl-btn', C.isDone(state.record, C.dayKey(Date.now())) ? '오늘의 결과로' : '오늘의 문제로', start));
    show([h, el('p', 'pl-lean', n > state.runWas ? '새 최고 기록이에요.' : '최고 기록은 ' + Math.max(state.record.best, state.runWas) + '연승이에요.'), acts], h);
  }

  /* ---------------- 내 기록: every answer kept on this device, by period. The screen is held: it shows the record as it
     was when it was opened */
  function log() {
    var part;
    if (!H) return;
    sync();
    state.held = true;
    part = H.screen({
      record: state.record, today: C.dayKey(Date.now()), onBack: start, say: say,
      row: function (a) { return recapLine(a, true); }, runRow: function (a) { return recapLine(a, true, true); }
    });
    show([part.node], part.heading);
  }

  /* ---------------- removing the record from this device: the button under the page asks first */
  function askWipe() {
    var h = el('h1', 'pl-h', '기록을 지울까요?'), acts = el('div', 'pl-acts');
    h.tabIndex = -1;
    state.held = true;
    acts.appendChild(button('pl-btn pl-btn-main', '그대로 두기', start));
    acts.appendChild(button('pl-btn', '모두 지우기', wipe));
    show([h, el('p', 'pl-lean', '이 기기에 있는 오늘의 촉 기록을 모두 지워요. 모은 별과 단, 이어 온 날, 그동안 푼 문제와 해마다의 줄이 사라지고 되돌릴 수 없어요.'), acts], h);
  }
  function wipe() {
    var h;
    try { window.localStorage.removeItem(KEY); } catch (e) {
      h = el('h1', 'pl-h', '지우지 못했어요');
      h.tabIndex = -1;
      show([h, el('p', 'pl-lean', '브라우저 설정에서 이 사이트의 데이터를 지우면 이 기록도 함께 지워져요.'), button('pl-btn pl-btn-main', '돌아가기', start)], h);
      return;
    }
    state.record = C.emptyRecord();
    state.unsaved = state.unread = state.locked = false;
    start();
    say('기록을 지웠어요.');
  }

  /* ---------------- a made-up record of several years, only to show the long view (play.html?sample=years) */
  function sampleRecord() {
    var year = Number(state.key.slice(0, 4)), years = {}, total = 0, i, stars, slides;
    for (i = 9; i >= 0; i -= 1) {
      stars = i ? 1500 + ((i * 733) % 1400) : 880;
      slides = Math.round(stars / 3);
      years[year - i] = { stars: stars, days: Math.min(365, Math.round(stars / 9)), slides: slides, off: Math.round(slides * (60 + i * 9)) };
      total += stars;
    }
    var rec = C.read(JSON.stringify({ v: 1, stars: total, streak: 41, lastDone: state.key, best: 17, days: {}, years: years }));
    set().forEach(function (q, n) {
      rec.days[state.key] = (rec.days[state.key] || []).concat([q.type === 'slide'
        ? { t: 's', id: q.id, g: Math.max(0, Math.min(100, Math.round(byId[q.id].value) + [2, -6, 11][n % 3])), s: [3, 2, 1][n % 3] }
        : { t: 'd', a: q.a, b: q.b, p: byId[q.a].value >= byId[q.b].value ? 'a' : 'b', s: 2 }]);
    });
    return rec;
  }

  function start() {
    state.key = C.dayKey(Date.now());
    state.held = false;
    state.sample = /[?&]sample=years\b/.test(window.location.search);
    if (wipeBtn) wipeBtn.hidden = state.sample;   /* the example has no record of its own to remove */
    if (logBtn) logBtn.hidden = state.sample || !H;
    if (state.sample) { state.record = sampleRecord(); result(false); return; }
    sync();
    if (C.isDone(state.record, state.key)) result(false); else question();
  }
  /* another window of this page wrote the record: show what is true now, but do not break into a held screen */
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY || state.sample || state.held) return;
    start();
  });
  if (wipeBtn) wipeBtn.addEventListener('click', askWipe);
  if (logBtn) logBtn.addEventListener('click', log);
  if (guideBtn && G) { guideBtn.hidden = false; guideBtn.addEventListener('click', function () { guide('about', guideBtn); }); }
  start();
})();
