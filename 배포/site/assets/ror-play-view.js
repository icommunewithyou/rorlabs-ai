/* ROR Labs: 오늘의 촉 (play.html), the pieces of the screen: a slide question, a duel question, the day's score, the rank
   and the yearly rings. Each takes what it shows and the functions to call; none reads or writes the record. */
(function () {
  'use strict';
  var SVG = 'http://www.w3.org/2000/svg';
  var STAR = 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z';
  var COUNT_MS = 700, RING_FULL = 3285;   /* a year of days at nine stars a day draws the widest ring */
  var copyTimer = 0, askCount = 0;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, text, attrs) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function svg(tag, attrs) {
    var n = document.createElementNS(SVG, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function button(cls, text) { var b = el('button', cls, text); b.type = 'button'; return b; }
  function num(n) { return n.toLocaleString('ko-KR', { maximumFractionDigits: 1 }); }
  function dateWords(key) { return Number(key.slice(5, 7)) + '월 ' + Number(key.slice(8, 10)) + '일'; }

  /* a number that runs from one value to another; at once when the reader asked for less motion */
  function countTo(node, from, to, after) {
    var digits = Number.isInteger(to) ? 0 : 1, t0 = null;
    function put(v) { node.textContent = v.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + (after || ''); }
    if (calm || !window.requestAnimationFrame) { put(to); return; }
    window.requestAnimationFrame(function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / COUNT_MS), eased = 1 - Math.pow(1 - p, 3);
      put(p === 1 ? to : from + (to - from) * eased);
      if (p < 1) window.requestAnimationFrame(step);
    });
  }

  function stars(n, pop) {
    var box = el('span', 'pl-stars' + (pop ? ' is-pop' : ''), null, { role: 'img', 'aria-label': '별 ' + n + '개' }), i, s;
    for (i = 0; i < 3; i += 1) {
      s = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: i < n ? 'on' : '' });
      s.appendChild(svg('path', { d: STAR }));
      box.appendChild(s);
    }
    return box;
  }
  function fine(s, source) { return el('p', 'pl-fine', s.text + ': ' + num(s.value) + s.unit + ' (' + source(s) + ')'); }

  /* the line above a slide question: its area and out of whom. The question is described by it, so a reader who lands
     on the question also hears whom it counts */
  function whoLine(s, area, h) {
    var who = el('p', 'pl-who');
    askCount += 1;
    who.id = 'plWho' + askCount;
    h.setAttribute('aria-describedby', who.id);
    who.appendChild(el('span', 'pl-area', area));
    who.appendChild(document.createTextNode(s.who + ' 가운데'));
    return who;
  }

  /* what is said once a slide is opened. res: { diff, over, stars } */
  function slideWords(s, res) {
    var exact = res.diff < 0.5;
    return {
      call: exact ? '딱 맞혔어요' : ['많이 빗나갔어요', '조금 빗나갔어요', '가까워요', '거의 정확해요'][res.stars],
      told: exact ? '실제도 ' + num(s.value) + '%예요.' : '실제는 ' + num(s.value) + '%예요. ' + num(res.diff) + '%p ' + (res.over ? '높게' : '낮게') + ' 봤어요.',
      hint: exact ? '파란 점이 실제예요.' : '파란 점이 실제예요. ' + (res.over ? '테두리만 남은 점은 내가 더 본 만큼이에요.' : '옅은 점은 내가 못 본 만큼이에요.')
    };
  }

  /* ---------------- a share from 0 to 100, guessed with a slider over a field of a hundred dots.
     o: { stat, area, source(stat), nextLabel, onAnswer(stat, guess) -> { diff, over, stars }, onNext(), say(text) } */
  function slide(o) {
    var s = o.stat, guess = 50, node = el('section', 'pl-q'), h = el('h1', 'pl-ask', s.ask), who = whoLine(s, o.area, h);
    var hint = el('p', 'pl-hint', '몇 %일지 밀어서 맞혀 보세요.'), dots = el('div', 'pl-dots', null, { 'aria-hidden': 'true' });
    var line = el('div', 'pl-num'), big = el('span', 'pl-big', '50'), mine = el('span', 'pl-mine');
    var row = el('div', 'pl-slide'), minus = button('pl-step', '−'), plus = button('pl-step', '+');
    var range = el('input', 'pl-range', null, { type: 'range', min: '0', max: '100', step: '1', value: '50', 'aria-label': '몇 퍼센트일지' });
    var verdict = el('div', 'pl-verdict'), go = button('pl-btn pl-btn-main pl-go', '이 숫자로 정하기'), i, d;

    h.tabIndex = -1;
    for (i = 0; i < 100; i += 1) { d = el('i'); d.style.setProperty('--i', i); dots.appendChild(d); }
    minus.setAttribute('aria-label', '1 줄이기'); plus.setAttribute('aria-label', '1 늘리기');
    line.appendChild(big); line.appendChild(el('span', 'pl-unit', '%')); line.appendChild(mine);
    row.appendChild(minus); row.appendChild(range); row.appendChild(plus);
    [who, h, hint, dots, line, row, verdict, go].forEach(function (n) { node.appendChild(n); });

    function paint() {
      [].forEach.call(dots.children, function (dot, at) { dot.classList.toggle('g', at < guess); });
      big.textContent = guess;
      range.value = guess;
      range.setAttribute('aria-valuetext', guess + '%');
    }
    function move(to) { guess = Math.max(0, Math.min(100, Math.round(to))); paint(); }
    range.addEventListener('input', function () { move(Number(range.value)); });
    minus.addEventListener('click', function () { move(guess - 1); o.say(guess + '%'); });
    plus.addEventListener('click', function () { move(guess + 1); o.say(guess + '%'); });

    function open() {
      var res = o.onAnswer(s, guess), words;
      if (!res) return;
      words = slideWords(s, res);
      node.classList.add('is-open');
      range.disabled = minus.disabled = plus.disabled = true;
      [].forEach.call(dots.children, function (dot, at) { dot.classList.toggle('t', at < Math.round(s.value)); });
      countTo(big, guess, s.value);
      mine.textContent = '내 촉 ' + guess + '%';
      hint.textContent = words.hint;
      verdict.appendChild(stars(res.stars, true));
      verdict.appendChild(el('p', 'pl-call', words.call));
      verdict.appendChild(el('p', 'pl-told', words.told));
      verdict.appendChild(fine(s, o.source));
      go.textContent = o.nextLabel;
      go.removeEventListener('click', open);
      go.addEventListener('click', o.onNext);
      o.say(words.call + '. ' + words.told + ' 별 ' + res.stars + '개.');
    }
    go.addEventListener('click', open);
    paint();
    return { node: node, heading: h };
  }

  /* ---------------- which of two yearly counts is larger.
     o: { a, b, areas, source, plain (no stars), nextLabel | nextLabelFor(res), onAnswer(a, b, pick) -> { right, larger, times, stars }, onNext(res), say } */
  function duel(o) {
    var node = el('section', 'pl-q pl-q-duel'), h = el('h1', 'pl-ask', '한 해 동안 어느 쪽이 더 많을까요?'), box = el('div', 'pl-duel');
    var verdict = el('div', 'pl-verdict'), go = button('pl-btn pl-btn-main pl-go', ''), opts = {}, picked = false;
    h.tabIndex = -1;
    go.hidden = true;
    ['a', 'b'].forEach(function (k) {
      var s = o[k], b = button('pl-opt', null);
      b.appendChild(el('span', 'pl-area', o.areas[s.area]));
      b.appendChild(el('span', 'pl-opt-t', s.name));
      b.appendChild(el('span', 'pl-opt-n', ''));
      b.appendChild(el('span', 'pl-opt-bar'));
      b.addEventListener('click', function () { pick(k); });
      opts[k] = b;
      box.appendChild(b);
    });

    function pick(k) {
      if (picked) return;
      picked = true;
      var res = o.onAnswer(o.a, o.b, k);
      if (!res) return;
      var top = Math.max(o.a.value, o.b.value), win = o[res.larger];
      var times = res.times < 10 ? num(Math.round(res.times * 10) / 10) : num(Math.round(res.times));
      var call = res.right ? '맞혔어요' : '아쉬워요', told = win.name + ' 쪽이 약 ' + times + '배 많아요.';
      node.classList.add('is-open');
      ['a', 'b'].forEach(function (key) {
        var b = opts[key], s = o[key];
        b.setAttribute('aria-disabled', 'true');
        b.classList.toggle('is-win', key === res.larger);
        b.classList.toggle('is-pick', key === k);
        countTo(b.querySelector('.pl-opt-n'), 0, s.value, s.unit);
        b.querySelector('.pl-opt-bar').style.setProperty('--w', Math.max(2, s.value / top * 100) + '%');
      });
      if (!o.plain) verdict.appendChild(stars(res.stars, true));
      verdict.appendChild(el('p', 'pl-call', call));
      verdict.appendChild(el('p', 'pl-told', told));
      verdict.appendChild(fine(o.a, o.source));
      verdict.appendChild(fine(o.b, o.source));
      go.textContent = o.nextLabelFor ? o.nextLabelFor(res) : o.nextLabel;
      go.hidden = false;
      go.addEventListener('click', function () { o.onNext(res); });
      go.focus({ preventScroll: true });
      o.say(call + '. ' + told + (o.plain ? '' : ' 별 ' + res.stars + '개.'));
    }
    [h, el('p', 'pl-hint', '더 많을 것 같은 쪽을 눌러 보세요.'), box, verdict, go].forEach(function (n) { node.appendChild(n); });
    return { node: node, heading: h };
  }

  /* ---------------- the day's score */
  function score(got, fresh) {
    var box = el('div', 'pl-score'), n = el('span', 'pl-score-n', String(got)), star = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'pl-score-star' });
    star.appendChild(svg('path', { d: STAR }));
    box.appendChild(star); box.appendChild(n); box.appendChild(el('span', 'pl-score-l', '오늘 모은 별'));
    if (fresh) countTo(n, 0, got);
    return box;
  }

  /* ---------------- the rank. rank: { name, next, into, need }, up: it rose with today's stars */
  function rank(r, up, streak) {
    var box = el('section', 'pl-rank' + (up ? ' is-up' : '')), bar = el('div', 'pl-bar'), fill = el('i');
    box.appendChild(el('p', 'pl-rank-l', up ? '한 계단 올랐어요' : '지금 내 촉은'));
    box.appendChild(el('p', 'pl-rank-n', r.name));
    fill.style.setProperty('--w', (r.next ? Math.round(r.into / r.need * 100) : 100) + '%');
    bar.appendChild(fill);
    box.appendChild(bar);
    box.appendChild(el('p', 'pl-rank-to', r.next ? r.next + '까지 별 ' + num(r.need - r.into) + '개' : '가장 높은 단이에요. 이제 해마다 그해의 단으로 겨뤄요.'));
    if (streak > 1) box.appendChild(el('p', 'pl-streak', streak + '일째 이어 가고 있어요'));
    return box;
  }

  /* ---------------- the season: this year's own 단 and how it stands next to last year.
     s: { now, last, gap } as the rules give it (ror-play-core.js season) */
  function versus(s) {
    if (s.gap !== null) {
      if (s.gap > 0) return '작년의 나보다 ' + num(s.gap) + '%p 더 가깝게 맞히고 있어요.';
      if (s.gap < 0) return '작년의 나보다 ' + num(-s.gap) + '%p 멀어요. 아직 따라잡을 수 있어요.';
      return '작년의 나와 똑같이 맞히고 있어요.';
    }
    if (!s.last) return '내년에는 올해의 나와 견줘요.';
    if (s.last.dan === null) return '작년은 20일을 채우지 못해서 견줄 기록이 없어요.';
    return '작년은 ' + s.last.dan + '단으로 마쳤어요. 올해는 그 기록과 겨뤄요.';
  }
  function cell(label, value, note) {
    var box = el('div', 'pl-vs-c');
    box.appendChild(el('span', 'pl-vs-l', label));
    box.appendChild(el('b', '', value));
    box.appendChild(el('span', 'pl-vs-l', note));
    return box;
  }
  function season(s) {
    var box = el('section', 'pl-season'), now = s.now, vs;
    box.appendChild(el('h2', 'pl-h2', now.year + '년 시즌'));
    box.appendChild(el('p', 'pl-season-l', '올해의 단'));
    if (now.dan !== null) {
      box.appendChild(el('p', 'pl-season-n', now.dan + '단'));
      box.appendChild(el('p', 'pl-season-t', '올해 ' + now.days + '일 동안 평균 ' + num(now.miss) + '%p 차이로 맞혔어요. ' +
        (now.next === null ? '올해 가장 높은 단이에요.' : '평균 ' + num(now.next) + '%p 안으로 들어오면 ' + (now.dan + 1) + '단이에요.')));
    } else {
      box.appendChild(el('p', 'pl-season-n is-wait', now.left + '일 뒤'));
      box.appendChild(el('p', 'pl-season-t', '한 해에 20일을 채우면 그해의 단이 나와요. 얼마나 가깝게 맞혔는지로 정해져요.' +
        (now.miss === null ? '' : ' 지금까지는 평균 ' + num(now.miss) + '%p 차이예요.')));
    }
    if (s.gap !== null) {
      vs = el('div', 'pl-vs');
      vs.appendChild(cell('올해', num(now.miss) + '%p', now.dan === null ? '평균 차이' : '평균 차이, ' + now.dan + '단'));
      vs.appendChild(cell('작년', num(s.last.miss) + '%p', '평균 차이, ' + s.last.dan + '단'));
      box.appendChild(vs);
    }
    box.appendChild(el('p', 'pl-season-vs', versus(s)));
    return box;
  }

  /* ---------------- the yearly rings: one ring a year, oldest in the middle, wider for a year with more stars.
     list: [{ year, stars, days, miss, dan }], oldest first; dan is that year's own 단 or null */
  function rings(list, thisYear) {
    var box = el('section', 'pl-rings'), pic = svg('svg', { viewBox: '-110 -110 220 220', class: 'pl-ring-pic', role: 'img', 'aria-label': list.length + '해의 나이테' });
    var GAP = 3, widths = list.map(function (y) { return 3 + 7 * Math.min(1, y.stars / RING_FULL); });
    var raw = widths.reduce(function (sum, w) { return sum + w + GAP; }, 6), k = Math.min(100, 30 + 12 * list.length) / raw, at = 6 * k, rows = el('ol', 'pl-years');
    box.appendChild(el('h2', 'pl-h2', '촉의 나이테'));
    box.appendChild(el('p', 'pl-rings-l', list.length > 1
      ? list.length + '해째예요. 한 해를 하면 한 줄이 생기고, 많이 한 해일수록 줄이 굵어요.'
      : '한 해를 하면 한 줄이 생겨요. 해가 바뀌면 그해의 통계로 새 줄을 시작해요.'));
    pic.appendChild(svg('circle', { r: 4 * k, class: 'core' }));
    list.forEach(function (y, i) {
      var w = widths[i] * k;
      pic.appendChild(svg('circle', { r: at + GAP * k + w / 2, 'stroke-width': w, class: y.year === thisYear ? 'now' : 'past' }));
      at += GAP * k + w;
    });
    if (at + 9 < 108) pic.appendChild(svg('circle', { r: at + 7, class: 'next' }));
    list.slice().reverse().slice(0, 5).forEach(function (y) {
      var li = el('li', y.year === thisYear ? 'is-now' : '');
      li.appendChild(el('b', '', y.year + '년' + (y.dan ? ' ' + y.dan + '단' : '')));
      li.appendChild(el('span', '', '별 ' + num(y.stars) + '개, ' + y.days + '일' + (y.miss === null ? '' : ', 평균 ' + num(y.miss) + '%p 차이')));
      rows.appendChild(li);
    });
    box.appendChild(pic);
    box.appendChild(rows);
    if (list.length > 5) box.appendChild(el('p', 'pl-fine', '그 전 ' + (list.length - 5) + '해의 줄도 그림에 있어요.'));
    return box;
  }

  function copy(text, btn, say) {
    var was = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', was);
    function told(word) {
      btn.textContent = word;
      if (say) say(word);
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(function () { btn.textContent = was; }, 2000);
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { told('복사하지 못했어요'); return; }
    navigator.clipboard.writeText(text).then(function () { told('복사했어요'); }, function () { told('복사하지 못했어요'); });
  }

  window.RORPlayView = { el: el, stars: stars, slide: slide, duel: duel, score: score, rank: rank, season: season, rings: rings, dateWords: dateWords, copy: copy };
})();
