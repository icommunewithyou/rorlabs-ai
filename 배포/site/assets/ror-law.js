/* ROR Labs — the optional second-stage questions about homes, a plan to sell, cars, year-end tax and pension. Korean page
   only, loaded just before ror-onboard.js, which draws them under its own eight questions.
   Which question a person sees follows what the calculation (api/law-calc.js) reads: a hidden answer is not read there, so
   it is kept as it was. Answers that cannot both be right are not counted there either, so the form says so at the field.
   Everything here stays on the page: nothing is stored, sent or logged by this file. Amounts are in 만 원. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(root);
  else root.RORLawUI = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var E = root.ROREngine || null;   /* taken while the page scripts load: it is withdrawn afterwards */
  var MONTHS = 12, JUNE = 6;
  var PENSION_AGE = { from: 18, until: 60 };    /* as in api/law-calc.js */
  var NOT_EMPLOYED = [8, 10, 11, 12, 13, 14];   /* s1.occ: 자영업, 프리랜서, 학생, 주부, 무직, 은퇴 */
  var HOMES = [[0, '없음'], [1, '1채'], [2, '2채'], [3, '3채 이상']];
  var KIND = { moving: 1 };
  /* above these the calculation takes an answer for a slip of the keyboard (MAX in api/law-calc.js) */
  var MAX_MAN = 1e8, MAX_YEARS = 130, MAX_SHARE = 100;
  var MAN_PER_EOK = 1e4, WON_PER_MAN = 1e4;
  var WARN_AFTER = 700;             /* ms without a key: a number half typed is not wrong yet */
  var PLAN = ['sellYm', 'carYm'], YEARS = ['holdYears', 'liveYears'];
  var MONEY = ['gongMine', 'gongLive', 'sellPrice', 'sellGain', 'sellGong', 'tollYear', 'carPrice', 'rentMonth', 'cardYear', 'transitYear'];
  var W = {
    lead: '모두 선택이에요. 답은 이 기기에서만 계산하고, 우리는 볼 수 없어요.', pick: '선택', unit: '만 원', unitLine: '단위: 만 원',
    source: [['law', '집·차·연말정산·연금', '직접 적어요 · 모두 선택이에요']],
    area: '조정대상지역: 서울 전역, 과천·광명·의왕·하남·구리, 성남 분당·수정·중원, 수원 영통·장안·팔달, 안양 동안, 용인 수지·기흥, 화성 동탄',
    card: '대중교통비는 빼고 적어요. 신용카드로 계산해요.',
    share: function (n) { return '비워 두면 ' + n; },
    past: '지난 달이에요. 다시 골라 주세요.', number: '숫자로 적어 주세요.',
    newJoint: '위에 공동명의 질문이 생겼어요.', newYears: '위에 보유 기간 질문이 생겼어요.',
    negative: '0 이상으로 적어 주세요.', bigMoney: '숫자가 너무 커요. 만 원 단위인지 확인해 주세요.', bigYears: '숫자가 너무 커요. 확인해 주세요.',
    mine: '우리 세대가 가진 집보다 많아요. 확인해 주세요.',
    total: '집이 여러 채면 0보다 커야 해요. 확인해 주세요.',
    over: '내 몫 합계보다 커요. 확인해 주세요.', only: '내 집이 1채면 내 몫 합계와 같아야 해요. 확인해 주세요.',
    noRest: '다른 집의 몫이 남지 않아요. 확인해 주세요.', noFit: '내 몫 합계와 맞지 않아요. 확인해 주세요.', soldZero: '0보다 커야 해요. 확인해 주세요.',
    same: '두 집의 내 몫이 같아서 어느 집이 남는지 알 수 없어요. 이 경우 종부세는 계산하지 않아요.',
    shareRange: '0보다 크고 100 이하로 적어 주세요.', gain: '차익이 매도가보다 커요. 확인해 주세요.', loss: '손해를 보면 0으로 적어 주세요.',
    years: '산 기간이 보유 기간보다 길어요. 확인해 주세요.', moving: '세대가 가진 집이 2채일 때만 골라요. 확인해 주세요.'
  };

  /* ---- the questions ---- */
  function monthNow(month) { return month || E.month(); }   /* 'YYYY-MM', the Korean month */
  function months(month) {
    var m = monthNow(month), at = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1, list = [];
    for (var i = at; i < at + MONTHS; i++) { var y = Math.floor(i / 12), n = i % 12 + 1; list.push([y * 100 + n, y + '년 ' + n + '월']); }
    return list;
  }
  function groups(month) {
    var list = months(month);
    return [
      { k: 'home', t: '집', f: [
        ['homesHouse', '우리 세대가 가진 집은 몇 채예요?', 'sel', HOMES],
        ['homesMine', '그중 내 이름이 들어간 집은 몇 채예요? (공동명의 포함)', 'sel', HOMES],
        ['joint', '부부 공동명의인가요? (두 채면 팔고 남는 집 기준)', 'sel', [[1, '예'], [0, '아니오']]],
        ['gongMine', '공시가격 중 내 몫 합계 (만 원)', 'num', '예: 90000'],
        ['gongLive', '그중 지금 직접 사는 집의 내 몫 (안 살면 0)', 'num', '예: 90000'],
        ['holdYears', '보유 기간 (년) · 여러 채면 팔 집 기준', 'num', '예: 10'],
        ['liveYears', '실제로 산 기간 (년) · 여러 채면 팔 집 기준', 'num', '예: 7']] },
      { k: 'sell', t: '집을 팔 계획', f: [
        ['sellYm', '언제 팔 계획이에요?', 'sel', [[0, '없음']].concat(list)],
        ['sellPrice', '예상 매도가 (만 원, 집 전체 금액)', 'num', '예: 120000'],
        ['sellGain', '예상 차익 (만 원, 집 전체 금액)', 'num', '예: 30000'],
        ['sellShare', '팔 집의 내 지분 (%)', 'num', W.share(100)],
        ['sellGong', '팔 집의 공시가격 중 내 몫', 'num', '예: 80000'],
        ['sellAdj', '조정대상지역이에요?', 'sel', [[0, '예'], [1, '아니오'], [2, '모름']]],
        ['sellKind', '이 집은 어느 쪽이에요?', 'sel', [[0, '해당 없음'], [1, '이사로 잠시 두 채'], [2, '지방 저가주택 등 중과 제외'], [3, '모름']]]] },
      { k: 'car', t: '차', f: [
        ['tollYear', '전기·수소차를 타면, 연 고속도로 통행료 (만 원, 할인 전)', 'num', '안 타면 0'],
        ['carKind', '1년 안에 살 차', 'sel', [[0, '없음'], [1, '휘발유·경유'], [2, '하이브리드'], [3, '전기'], [4, '수소'], [5, '경차']]],
        ['carYm', '살 달', 'sel', list],
        ['carPrice', '차값 (만 원)', 'num', '예: 3500']] },
      { k: 'yearend', t: '연말정산', f: [
        ['rentMonth', '월세 (만 원/월)', 'num', '월세가 없으면 0'],
        ['cardYear', '연 카드 사용액', 'num', '예: 2400'],
        ['transitYear', '연 대중교통비', 'num', '예: 80']] },
      { k: 'pension', t: '연금', f: [
        ['pensionKind', '가입한 연금', 'sel', [[0, '국민연금(직장)'], [1, '국민연금(지역)'], [2, '공무원·사학·군인'], [3, '안 냄']]]] }
    ];
  }
  var FIELDS = [];
  groups('2027-01').forEach(function (g) { g.f.forEach(function (f) { FIELDS.push(f[0]); }); });   /* any month: only the names are taken */

  /* ---- which ones are seen ---- */
  function num(v) {
    if (typeof v === 'string') v = v.trim() === '' ? NaN : +v;
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function offered(ym, month) { return months(month).some(function (m) { return m[0] === ym; }); }
  /* the first 6월 1일 that is counted: a sale before it takes the home out of 종합부동산세 (jbt in api/law-calc.js) */
  function beforeJune(ym, month) {
    var now = +month.replace('-', ''), june = Math.floor(now / 100) * 100 + JUNE;
    return ym > 0 && ym < (june < now ? june + 100 : june);
  }
  /* on: the questions seen. v: their answers, null for none. A month that has passed is no plan */
  function view(draft, s1, month) {
    var d = draft || {}, m = monthNow(month), on = {}, v = {};
    function see(fields, yes) {
      fields.forEach(function (f) {
        var x = yes ? num(d[f]) : null;
        on[f] = !!yes; v[f] = x && PLAN.indexOf(f) >= 0 && !offered(x, m) ? null : x;
      });
    }
    see(['homesHouse', 'tollYear', 'carKind'], true);
    see(['homesMine'], v.homesHouse >= 1);
    see(['sellYm'], v.homesMine >= 1);
    var mine = v.homesMine >= 1, one = mine && v.homesHouse === 1, sale = v.sellYm > 0, early = sale && beforeJune(v.sellYm, m);
    see(['gongMine', 'gongLive'], mine && !(one && early));   /* the only home, sold before: no such tax */
    see(['holdYears', 'liveYears'], one || sale);
    see(['joint'], one || (early && v.homesHouse === 2 && v.homesMine === 2));
    see(['sellPrice', 'sellGain', 'sellShare'], sale);
    see(['sellGong', 'sellAdj', 'sellKind'], sale && v.homesHouse >= 2);
    see(['carYm', 'carPrice'], v.carKind >= 1 && v.carKind <= 4);
    var age = s1 ? num(s1.age) : null;
    see(['pensionKind'], age === null || (age >= PENSION_AGE.from && age < PENSION_AGE.until));
    var employed = !!s1 && num(s1.occ) !== null && NOT_EMPLOYED.indexOf(+s1.occ) < 0;
    see(['cardYear', 'transitYear'], employed);
    see(['rentMonth'], employed && !(v.homesHouse >= 1));
    return { on: on, v: v, month: m };
  }
  function shows(field, draft, s1, month) { return view(draft, s1, month).on[field] === true; }
  function filled(draft, s1, month) { var v = view(draft, s1, month).v; return FIELDS.filter(function (f) { return v[f] !== null; }).length; }

  /* ---- answers that cannot be right: {field: a sentence} ---- */
  function won(man) { return Math.round(man * WON_PER_MAN); }
  /* can the homes of mine add up to the total, with these parts named? As parts() in api/law-calc.js */
  function fits(total, mine, named) {
    var list = named.filter(function (x, i) { return x > 0 && named.indexOf(x) === i; });
    var rest = won(total) - list.reduce(function (a, b) { return a + won(b); }, 0), left = mine - list.length;
    return left > 0 ? rest > 0 || (rest === 0 && mine === 1) : left === 0 && rest === 0;
  }
  function warnings(draft, s1, month) {
    var x = view(draft, s1, month), v = x.v, d = draft || {}, out = {};
    function say(field, wrong, words) { if (wrong && x.on[field] && !out[field]) out[field] = words; }
    PLAN.forEach(function (f) { var ym = num(d[f]); say(f, ym > 0 && ym < +x.month.replace('-', ''), W.past); });
    say('sellGain', v.sellGain < 0, W.loss);
    MONEY.concat(YEARS).forEach(function (f) {
      say(f, v[f] < 0, W.negative);
      say(f, v[f] > (YEARS.indexOf(f) < 0 ? MAX_MAN : MAX_YEARS), YEARS.indexOf(f) < 0 ? W.bigMoney : W.bigYears);
    });
    say('homesMine', v.homesMine > v.homesHouse, W.mine);
    say('liveYears', v.holdYears !== null && v.liveYears > v.holdYears, W.years);
    say('sellShare', v.sellShare !== null && (v.sellShare <= 0 || v.sellShare > MAX_SHARE), W.shareRange);
    say('sellGain', v.sellPrice !== null && v.sellGain > v.sellPrice, W.gain);
    say('sellKind', v.sellKind === KIND.moving && v.homesHouse > 2, W.moving);
    say('sellGong', v.sellGong === 0, W.soldZero);
    partWarnings(v, out, say, x.month);
    return out;
  }
  function partWarnings(v, out, say, month) {
    var mine = v.homesMine, total = v.gongMine, live = v.gongLive, sold = v.sellGong;
    if (total === null || out.gongMine || out.homesMine) return;
    say('gongMine', total === 0 && mine > 1, W.total);
    if (out.gongMine) return;
    say('gongLive', live > total, W.over);
    say('gongLive', live > 0 && !fits(total, mine, [live]), mine === 1 ? W.only : W.noRest);
    say('sellGong', sold > total, W.over);
    say('sellGong', sold > 0 && !out.gongLive && !fits(total, mine, [live || 0, sold]), W.noFit);
    /* nothing is wrong here, but the home that stays cannot be told (homesLeft in api/law-calc.js) */
    say('sellGong', sold > 0 && sold === live && mine > 1 && won(total) === won(sold) * mine && beforeJune(v.sellYm, month), W.same);
  }

  /* 120000 → '12억 원', 123400 → '12억 3,400만 원'; under 1억, or above what is accepted, there is
     nothing to read back. Cut, not rounded: 9999.6 is not 1억 */
  function readBack(man) {
    var x = num(man), n = Math.floor(x), rest = n % MAN_PER_EOK;
    if (n < MAN_PER_EOK || x > MAX_MAN) return '';
    return comma(Math.floor(n / MAN_PER_EOK)) + '억' + (rest ? ' ' + comma(rest) + '만' : '') + ' 원';
  }
  function comma(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); }

  /* what a save keeps of these answers: usable numbers, 0 too. Hidden answers stay, and so does a month that has passed
     until another choice is made: the form asks again each time */
  function clean(draft) {
    var out = {};
    FIELDS.forEach(function (f) { var v = num((draft || {})[f]); if (v !== null) out[f] = v; });
    return out;
  }

  /* ---- the form. h: {el, mkNum, mkSel} of ror-onboard.js, get() the answers being given, set(field, value), stored() the saved ones, s1, month.
     It is drawn once: afterwards fields are only shown or hidden, so the cursor stays where it is ---- */
  function styles() {
    var doc = root.document, st = doc.createElement('style');
    st.textContent = '.ob-grp[hidden],.ob-field[hidden]{display:none}.lw-lead{margin:18px 0 0}.lw-q{display:block}.lw-u{font-size:12px;color:var(--muted,#5C5C66);margin-top:4px}.lw-u b{color:var(--ink,#141414)}' +
      '.lw-n{font-size:12px;line-height:1.5;color:var(--muted,#5C5C66);margin:6px 0 0;word-break:keep-all}.lw-w{font-size:13px;line-height:1.5;font-weight:600;color:var(--bad,#C63B3B);margin:6px 0 0;word-break:keep-all}.lw-w:empty,.lw-n:empty{margin:0}';
    doc.head.appendChild(st);
    styles = function () {};
  }
  function form(body, h) {
    var parts = {}, boxes = [], timer = null;
    styles();
    function part(tag, cls, words, id) { var n = h.el(tag, cls); if (words) n.textContent = words; if (id) n.setAttribute('id', id); return n; }
    function see() { return view(h.get(), h.s1, h.month); }
    /* now: say what is wrong. Otherwise only take back what no longer is */
    function warn(now) {
      var words = warnings(h.get(), h.s1, h.month);
      FIELDS.forEach(function (f) {
        var p = parts[f], w = p.bad ? W.number : words[f] || '', wrong;
        if (p.said !== w && !now) w = '';
        if (p.said === w) return;
        p.said = w; p.warn.textContent = w;
        wrong = w && w !== W.same;
        if (wrong) p.input.setAttribute('aria-invalid', 'true'); else p.input.removeAttribute('aria-invalid');
      });
    }
    function draw() {
      var x = see();
      FIELDS.forEach(function (f) {
        var p = parts[f]; p.box.hidden = !x.on[f];
        if (p.note) p.note.hidden = !x.on[f];
        if (p.back) { var words = p.bad ? '' : readBack(x.v[f]); p.back.textContent = words && p.unit ? ' · ' + words : words; }
      });
      boxes.forEach(function (b) { b.box.hidden = !b.fields.some(function (f) { return x.on[f]; }); });
      if (!x.on[told]) tell('');
      parts.sellShare.input.placeholder = W.share(x.v.homesHouse === 1 && x.v.joint === 1 ? 50 : 100);
    }
    /* a question that came up above the month just picked, out of sight on a phone */
    var told = '';
    function tell(field) { told = field; parts.sellYm.tell.textContent = field === 'joint' ? W.newJoint : field ? W.newYears : ''; }
    function typed(f, v, input) {
      var n = num(v), bad = !!(input.validity && input.validity.badInput), old = (h.stored() || {})[f];
      if (f === told) tell('');
      parts[f].bad = bad;                             /* the browser gives '' for what it cannot read: that is not a blank */
      h.set(f, bad ? (old === undefined ? '' : old) : n === null ? '' : n); draw(); warn(false);
      clearTimeout(timer); timer = setTimeout(function () { warn(true); }, WARN_AFTER);
    }
    function picked(f, v) {
      var was = see().on, on;
      h.set(f, v === '' ? '' : +v); on = see().on;
      if (f === 'sellYm') tell(on.joint && !was.joint ? 'joint' : on.holdYears && !was.holdYears ? 'holdYears' : '');
      else if (f === told || f === 'homesHouse' || f === 'homesMine') tell('');
      draw(); warn(true);
    }
    function field(f, x) {
      var name = f[0], id = 'lw-' + name, p = parts[name] = { said: '' }, by = [];
      p.box = part('div', 'ob-field');
      var label = part('label', 'ob-lbl lw-q', f[1]); label.setAttribute('for', id); p.box.appendChild(label);
      p.input = f[2] === 'num' ? h.mkNum(f[3], num(h.get()[name]), function (v, input) { typed(name, v, input); }) : h.mkSel(f[3], x.v[name], function (v) { picked(name, v); }, W.pick);
      if (f[2] === 'num') p.input.min = '0';
      p.input.setAttribute('id', id); p.box.appendChild(p.input);
      if (MONEY.indexOf(name) >= 0) {
        var unit = part('div', 'lw-u', '', 'lw-u-' + name); p.back = part('b', '');
        p.unit = f[1].indexOf(W.unit) < 0;            /* the question does not name it */
        if (p.unit) unit.appendChild(part('span', '', W.unitLine));
        unit.appendChild(p.back); p.box.appendChild(unit); by.push('lw-u-' + name);
      }
      if (name === 'sellYm') { p.tell = part('p', 'lw-n', '', 'lw-m-' + name); p.tell.setAttribute('role', 'status'); p.box.appendChild(p.tell); by.push('lw-m-' + name); }
      if (name === 'cardYear') { p.box.appendChild(part('p', 'lw-n', W.card, 'lw-n-' + name)); by.push('lw-n-' + name); }
      if (name === 'sellAdj') { p.note = part('p', 'lw-n', W.area, 'lw-n-' + name); by.push('lw-n-' + name); }
      p.warn = part('p', 'lw-w', '', 'lw-w-' + name); p.warn.setAttribute('role', 'status'); p.box.appendChild(p.warn); by.push('lw-w-' + name);
      p.input.setAttribute('aria-describedby', by.join(' '));
      return p.box;
    }
    var start = see();
    body.appendChild(part('p', 'ob-h lw-lead', W.lead));
    groups(h.month).forEach(function (g) {
      var box = part('div', 'ob-grp'), title = part('div', 'gt'), row = part('div', 'ob-row');
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', g.t);
      title.appendChild(part('i', '')); title.appendChild(part('span', '', g.t)); box.appendChild(title);
      g.f.forEach(function (f) { row.appendChild(field(f, start)); });
      box.appendChild(row);
      if (g.k === 'sell') box.appendChild(parts.sellAdj.note);   /* long: under the whole group, not in half its width */
      boxes.push({ box: box, fields: g.f.map(function (f) { return f[0]; }) });
      body.appendChild(box);
    });
    draw(); warn(true);
  }

  return { FIELDS: FIELDS, SOURCES: W.source, groups: groups, months: months, shows: shows, warnings: warnings, readBack: readBack, clean: clean, filled: filled, form: form };
});
