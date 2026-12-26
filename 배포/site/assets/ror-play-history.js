/* ROR Labs: 오늘의 촉 (play.html), 내 기록: the answers kept on this device, looked back at over one month, six months,
   a year or a period the player sets. It only reads the record it is given; nothing is written or sent from here. */
(function () {
  'use strict';
  var C = window.RORPlayCore, V = window.RORPlayView;
  if (!C || !V) return;

  var el = V.el, PAGE = 20;   /* days drawn at a time: a year of days is not put on the screen at once */
  var OPEN_UP_TO = 10;        /* a day's 연승 도전 answers are shown open up to this many, folded when more */
  var KINDS = [['1m', '1개월'], ['6m', '6개월'], ['1y', '1년'], ['own', '기간 지정']];

  function fullDate(key) { return Number(key.slice(0, 4)) + '년 ' + V.dateWords(key); }
  function button(cls, text, onClick) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function summary(t) {
    var box = el('dl', 'pl-log-sum');
    [['푼 문제', t.solved + '개'], ['맞힌 문제', t.right + '개'], ['틀린 문제', t.wrong + '개'], ['정답률', t.solved ? Math.round(t.right / t.solved * 100) + '%' : '-']]
      .forEach(function (pair) {
        var cell = el('div', 'pl-log-cell');
        cell.appendChild(el('dt', '', pair[0]));
        cell.appendChild(el('dd', '', pair[1]));
        box.appendChild(cell);
      });
    return box;
  }
  /* the answers of 연승 도전 of one day: a line that says how it went, and the pairs under it */
  function runBlock(runs, row) {
    var box = el('details', 'pl-log-run'), list = el('ol', 'pl-recap');
    var right = runs.filter(function (a) { return a.s > 0; }).length;
    box.appendChild(el('summary', '', '연승 도전 ' + runs.length + '문제 · 맞힘 ' + right + ', 틀림 ' + (runs.length - right)));
    runs.forEach(function (a) { list.appendChild(row(a)); });
    box.appendChild(list);
    box.open = runs.length <= OPEN_UP_TO;
    return box;
  }
  function dayBlock(day, o) {
    var box = el('section', 'pl-log-day'), list = el('ol', 'pl-recap');
    var name = day.key.slice(0, 4) === o.today.slice(0, 4) ? V.dateWords(day.key) : fullDate(day.key);
    var head = el('h2', 'pl-log-date', name + (day.answers.length ? ' · 별 ' + C.starsOf(day.answers) + '개' : ''));
    box.appendChild(head);
    day.answers.forEach(function (a) { list.appendChild(o.row(a)); });
    if (day.answers.length) box.appendChild(list);
    if (day.runs.length) box.appendChild(runBlock(day.runs, o.runRow));
    return { node: box, heading: head };
  }
  /* any day up to today can be picked. An earliest day (the first day of the record) left a player of one day with
     one day to pick, and put the day the field starts from below it */
  function dateField(label, value, max) {
    var wrap = el('label', 'pl-log-field', label), input = el('input', '', null, { type: 'date', max: max });
    input.value = value;
    wrap.appendChild(input);
    return { node: wrap, input: input };
  }

  var NO_SPAN = '볼 기간의 첫 날과 끝 날을 골라 주세요.';

  /* o: { record, today, row: an answer as a list row, runRow: the same for 연승 도전, onBack, say }. Gives { node, heading } like the other screens */
  function screen(o) {
    var month = C.span('1m', o.today);
    var state = { kind: '1m', span: month, shown: PAGE };
    var node = el('div', 'pl-log'), h = el('h1', 'pl-h', '내 기록'), kinds = el('div', 'pl-log-kinds', null, { role: 'group', 'aria-label': '볼 기간' });
    var own = el('div', 'pl-log-own'), from = dateField('부터', month.from, o.today), to = dateField('까지', o.today, o.today);
    var body = el('div', 'pl-log-body'), chips = {};

    /* focusAt: the day whose heading takes the keyboard (the first one "더 보기" added, as its button is gone) */
    function draw(announce, focusAt) {
      var days = state.span ? C.history(o.record, state.span.from, state.span.to) : [], t = C.tally(days);
      body.textContent = '';
      if (!state.span) { body.appendChild(el('p', 'pl-lean', NO_SPAN)); if (announce) o.say(NO_SPAN); return; }
      body.appendChild(el('p', 'pl-log-span', fullDate(state.span.from) + '부터 ' + fullDate(state.span.to) + '까지'));
      if (!days.length) { body.appendChild(el('p', 'pl-lean', '이 기간에 푼 문제가 없어요.')); if (announce) o.say('이 기간에 푼 문제가 없어요.'); return; }
      body.appendChild(summary(t));
      body.appendChild(el('p', 'pl-fine', '비율 문제는 실제와 15%p 안이면 맞힌 것으로 세요.' + (t.miss === null ? '' : ' 이 기간의 비율 문제는 실제와 평균 ' + t.miss + '%p 차이였어요.') +
        (t.runs ? ' 연승 도전에서 푼 ' + t.runs + '문제도 함께 셌어요.' : '')));
      days.slice(0, state.shown).forEach(function (day, i) {
        var block = dayBlock(day, o);
        body.appendChild(block.node);
        if (i === focusAt) { block.heading.tabIndex = -1; block.heading.focus(); }
      });
      if (days.length > state.shown) {
        body.appendChild(button('pl-btn', '이전 날 더 보기 (' + (days.length - state.shown) + '일 남음)', function () {
          var from = state.shown;
          state.shown += PAGE;
          draw(false, from);
        }));
      }
      if (announce) o.say('푼 문제 ' + t.solved + '개, 맞힌 문제 ' + t.right + '개, 틀린 문제 ' + t.wrong + '개');
    }
    function pick(kind) {
      state.kind = kind;
      state.shown = PAGE;
      state.span = kind === 'own' ? C.spanBetween(from.input.value, to.input.value, o.today) : C.span(kind, o.today);
      own.hidden = kind !== 'own';
      Object.keys(chips).forEach(function (k) { chips[k].setAttribute('aria-pressed', String(k === kind)); });
      draw(true);
    }

    h.tabIndex = -1;
    KINDS.forEach(function (k) {
      chips[k[0]] = button('pl-chip', k[1], function () { pick(k[0]); });
      kinds.appendChild(chips[k[0]]);
    });
    [from, to].forEach(function (f) {
      own.appendChild(f.node);
      f.input.addEventListener('change', function () { pick('own'); });
    });
    [h, el('p', 'pl-date', '이 기기에 남아 있는 답이에요. 서버에는 없어요.'), kinds, own, body, button('pl-btn pl-btn-main pl-log-back', '돌아가기', o.onBack)]
      .forEach(function (n) { node.appendChild(n); });
    own.hidden = true;
    chips['1m'].setAttribute('aria-pressed', 'true');
    Object.keys(chips).forEach(function (k) { if (k !== '1m') chips[k].setAttribute('aria-pressed', 'false'); });
    draw(false);
    return { node: node, heading: h };
  }

  window.RORPlayHistory = { screen: screen };
})();
