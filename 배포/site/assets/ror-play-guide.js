/* ROR Labs: 오늘의 촉 (play.html), 게임 안내: a window above the page that says what the game is, how a day is played and
   how stars become a rank. Every number is read from the rules (ror-play-core.js RULES, ladder), so the guide cannot say
   another. It reads the record it is given to say where the player stands; nothing is written or sent from here.
   Where a dialog cannot be shown as a modal one, it is opened as a plain one: no dimmed page, but it takes the keyboard
   and closes on Esc all the same. */
(function () {
  'use strict';
  var V = window.RORPlayView;
  if (!V) return;

  var el = V.el, shown = null;
  var PARTS = [['about', '개요'], ['how', '하는 방법'], ['rank', '별과 등급']];
  var RUNGS = ['18급', '15급', '10급', '5급', '1급', '1단', '3단', '5단', '9단'];   /* the rungs named on the way up; the rest lie between */
  var PACE = 9;   /* stars a day in the example of how long the way is: three in five of the fifteen a day can give */

  function num(n) { return n.toLocaleString('ko-KR'); }
  function button(cls, text, onClick) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  /* a line of two parts: a name and what is said of it */
  function pair(cls, name, text) {
    var li = el('li', cls);
    li.appendChild(el('b', '', name));
    li.appendChild(el('span', '', text));
    return li;
  }
  function list(tag, cls, items) {
    var box = el(tag, cls);
    items.forEach(function (item) { box.appendChild(typeof item === 'string' ? el('li', '', item) : item); });
    return box;
  }
  function starRow(n, text) {
    var li = el('li', '');
    li.appendChild(V.stars(n, false));
    li.appendChild(el('span', '', text));
    return li;
  }
  function part(nodes) {
    var box = el('section', 'pl-guide-part');
    nodes.filter(Boolean).forEach(function (n) { box.appendChild(n); });
    return box;
  }
  /* how long that many stars take at PACE a day, in the words of a calendar */
  function howLong(stars) {
    var days = Math.ceil(stars / PACE), years = Math.floor(days / 365), months = Math.round((days - years * 365) / 30.4);
    if (months === 12) { years += 1; months = 0; }
    return years ? years + '년' + (months ? ' ' + months + '개월' : '') : days + '일';
  }

  function about(o, ladder) {
    return part([
      el('h3', '', '어떤 게임인가요'),
      el('p', '', '공공기관이 발표한 진짜 통계를 내 감으로 맞혀 보는 게임이에요. 하루에 다섯 문제, 1분이면 돼요.'),
      list('ul', 'pl-guide-list', [
        '새 문제는 매일 밤 0시(한국 시간)에 열려요. 그날은 누구나 같은 다섯 문제를 풀어요.',
        '가깝게 맞힐수록 별을 많이 받고, 별이 쌓이면 ' + ladder[0].name + '에서 ' + ladder[ladder.length - 1].name + '까지 등급이 올라요.',
        '세상을 실제보다 높게 보는지 낮게 보는지, 내 감의 버릇을 알게 돼요.',
        '해마다 그해의 단을 새로 받아 작년의 나와 견줘요. 끝나는 게임이 아니에요.',
        '비율 문제만 ' + num(Math.floor(o.slides / 100) * 100) + '개가 넘어서, 한 해 동안 같은 문제가 다시 나오지 않아요.',
        '가입 없이 할 수 있고, 기록은 이 기기에만 저장돼요.'
      ])
    ]);
  }

  function how(R) {
    var words = ['', '한', '두', '세', '네', '다섯'];
    return part([
      el('h3', '', '하루 다섯 문제'),
      list('ol', 'pl-guide-steps', [
        pair('', '비율 문제 (하루 ' + words[R.slidesADay] + ' 문제)', '몇 %인지 묻는 문제예요. 점 100개 아래의 막대를 밀거나 −, +를 눌러 숫자를 정하고 「이 숫자로 정하기」를 눌러요.'),
        pair('', '대결 문제 (하루 ' + words[R.duelsADay] + ' 문제)', '한 해 동안의 두 숫자 가운데 더 많을 것 같은 쪽을 눌러요.'),
        pair('', '바로 답 확인', '답을 정하면 실제 숫자와 출처, 받은 별을 보여 줘요. 한 번 정한 답은 바꿀 수 없어요.'),
        pair('', '오늘의 결과', '다섯 문제를 마치면 오늘 모은 별과 내 등급이 나와요. 새 문제는 다음 날 열려요.')
      ]),
      el('h3', '', '더 할 수 있는 것'),
      list('ul', 'pl-guide-list', [
        pair('', '연승 도전', '오늘의 결과 화면에서 시작해요. 틀릴 때까지 대결 문제를 이어 가요. 별은 받지 않아요. 최고 연승이 남고, 푼 문제는 내 기록에서 볼 수 있어요.'),
        pair('', '내 기록', '그동안 푼 문제와 정답을 1개월, 6개월, 1년, 직접 정한 기간으로 다시 봐요. 화면 맨 아래에 있어요.'),
        pair('', '결과 복사', '오늘의 결과를 복사해 다른 사람에게 보낼 수 있어요.'),
        pair('', '게임 나가기', '화면 맨 위의 「게임 나가기」를 누르면 게임을 닫고 들어오기 전 화면으로 돌아가요. 푼 문제까지 저장돼서, 다시 들어오면 이어서 풀어요.'),
        pair('', '기록 지우기', '화면 맨 아래에서 이 기기의 기록을 모두 지울 수 있어요. 지우면 되돌릴 수 없어요.')
      ])
    ]);
  }

  /* where the player stands: { name, next, into, need } as the rules give it */
  function nowLine(rank) {
    return '지금 ' + rank.name + '이에요. ' + (rank.next ? rank.next + '까지 별 ' + num(rank.need - rank.into) + '개 남았어요.' : '가장 높은 등급이에요.');
  }
  function rank(o, R, ladder) {
    var mine = o.record ? o.record.stars : null, top = ladder[ladder.length - 1];   /* null: no record to speak of (the made-up example) */
    var first = ladder.filter(function (r) { return r.name === '1급'; })[0];
    var rungs = ladder.filter(function (r) { return RUNGS.indexOf(r.name) >= 0; }).map(function (r) {
      var done = mine !== null && mine >= r.stars, li = pair(done ? 'is-done' : '', r.name, r.stars ? '별 ' + num(r.stars) + '개' : '시작');
      if (done) li.appendChild(el('span', 'pl-sr', '지나온 등급'));   /* the colour alone would not say it */
      return li;
    });
    var dans = [pair('', '1단', R.seasonDays + '일을 채우면')].concat(R.seasonSteps.map(function (step, i) {
      return pair('', (i + 2) + '단', '평균 ' + num(step) + '%p 안');
    }));
    return part([
      el('h3', '', '별 받는 법'),
      el('p', 'pl-guide-k', '비율 문제'),
      list('ul', 'pl-guide-rows', R.slideStars.map(function (p) { return starRow(p[1], '실제와 ' + p[0] + '%p 안'); }).concat([starRow(0, '그보다 멀면 별이 없어요')])),
      el('p', 'pl-guide-k', '대결 문제'),
      list('ul', 'pl-guide-rows', [
        starRow(3, '두 숫자의 차이가 ' + R.duelHard + '배가 안 되는 어려운 문제를 맞히면'),
        starRow(2, '그 밖의 문제를 맞히면'),
        starRow(0, '틀리면 별이 없어요')
      ]),
      el('p', 'pl-guide-fine', '하루에 많아야 별 ' + R.starsADay + '개예요. 연승 도전은 별을 주지 않아요.'),
      el('h3', '', '등급'),
      el('p', '', '모은 별이 쌓이면 ' + ladder[0].name + '에서 1급까지 오르고, 그다음은 1단에서 ' + top.name + '까지 올라요. 모은 별은 줄지 않아서 등급이 내려가지 않아요.'),
      mine === null ? null : el('p', 'pl-guide-now', nowLine(o.core.rankOf(mine))),
      list('ol', 'pl-guide-grid', rungs),
      el('p', 'pl-guide-fine', '하루에 별을 ' + PACE + '개씩 모으면 1급까지 ' + howLong(first.stars) + '쯤, ' + top.name + '까지 ' + howLong(top.stars) + '쯤 걸려요.'),
      el('h3', '', '올해의 단'),
      el('p', '', '등급과 따로, 해마다 그해의 단을 받아요. 한 해에 ' + R.seasonDays + '일을 채우면 나오고, 그해의 비율 문제를 실제와 평균 몇 %p 차이로 맞혔는지로 정해요.'),
      list('ol', 'pl-guide-grid', dans),
      el('p', '', '해가 바뀌면 새로 시작하고, 작년의 나와 견줘요.'),
      el('h3', '', '이어 온 날'),
      el('p', '', '다섯 문제를 하루도 거르지 않고 마친 날 수예요. 하루를 거르면 다시 1일부터 세요.')
    ]);
  }

  /* o: { host: where the window is put, core: the rules, record (null: none to speak of), slides: how many share
     questions the bank has, home: the button that takes the keyboard when from is no longer on the page,
     tab: the part to open at ('about', 'how' or 'rank'), from: the button that opened it, which takes the keyboard back
     when the window is closed (a browser does that only for a button it had focused itself) }. One window at a time */
  function open(o) {
    if (shown) return;
    var R = o.core.RULES, ladder = o.core.ladder();
    var d = el('dialog', 'pl-guide', null, { 'aria-labelledby': 'plGuideH' }), modal = typeof d.showModal === 'function';
    var head = el('div', 'pl-guide-head'), tabs = el('div', 'pl-guide-tabs', null, { role: 'group', 'aria-label': '안내 내용' });
    /* the part that scrolls takes the keyboard: not every browser lets a key scroll what cannot be focused */
    var body = el('div', 'pl-guide-body', null, { tabindex: '0', role: 'region', 'aria-label': '안내 글' }), foot = el('div', 'pl-guide-foot'), chips = {}, x;
    var parts = { about: about(o, ladder), how: how(R), rank: rank(o, R, ladder) };

    function gone() {
      var back;
      if (shown !== d) return;
      shown = null;
      o.host.removeChild(d);
      back = o.from && o.from.isConnected !== false ? o.from : o.home;
      if (back) back.focus();
    }
    function shut() { if (modal) d.close(); else gone(); }
    function pick(name) {
      PARTS.forEach(function (p) {
        parts[p[0]].hidden = p[0] !== name;
        chips[p[0]].setAttribute('aria-pressed', String(p[0] === name));
      });
      body.scrollTop = 0;
    }

    head.appendChild(el('h2', '', '오늘의 촉 안내', { id: 'plGuideH' }));
    x = button('pl-guide-x', '닫기', shut);
    head.appendChild(x);
    PARTS.forEach(function (p) {
      chips[p[0]] = button('pl-chip', p[1], function () { pick(p[0]); });
      tabs.appendChild(chips[p[0]]);
      body.appendChild(parts[p[0]]);
    });
    foot.appendChild(button('pl-btn pl-btn-main', '확인', shut));
    [head, tabs, body, foot].forEach(function (n) { d.appendChild(n); });
    d.addEventListener('close', gone);   /* the Esc key closes a dialog by itself */
    d.addEventListener('click', function (e) { if (e.target === d) shut(); });   /* a press on the dimmed page around it */
    pick(parts[o.tab] ? o.tab : 'about');
    shown = d;
    o.host.appendChild(d);
    if (modal) { d.showModal(); return; }
    d.setAttribute('open', '');
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });
    x.focus();
  }

  window.RORPlayGuide = { open: open };
})();
