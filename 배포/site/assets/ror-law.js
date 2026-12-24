/* ROR Labs — the optional second-stage questions about homes, a plan to sell, cars, year-end tax and pension, and the part of
   the legal area screen that lists each rule change (section(), called by ror-risk.js). Korean page only, loaded just before
   ror-onboard.js, which draws the questions under its own eight.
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
  var ABOVE = ['joint', 'holdYears', 'liveYears'];   /* a sale month brings these up, over its own field */
  var PLAN = ['sellYm', 'carYm'], YEARS = ['holdYears', 'liveYears'];
  var MONEY = ['gongMine', 'gongLive', 'sellPrice', 'sellGain', 'sellGong', 'tollYear', 'carPrice', 'rentMonth', 'cardYear', 'transitYear'];
  var W = {
    lead: '모두 선택이에요. 답은 이 기기에서만 계산하고, 우리는 볼 수 없어요.', pick: '선택', unit: '만 원', unitLine: '단위: 만 원',
    source: [['law', '집·차·연말정산·연금', '직접 적어요 · 모두 선택이에요']],
    area: '조정대상지역: 서울 전역, 과천·광명·의왕·하남·구리, 성남 분당·수정·중원, 수원 영통·장안·팔달, 안양 동안, 용인 수지·기흥, 화성 동탄',
    card: '대중교통비는 빼고 적어요. 신용카드로 계산해요.',
    share: function (n) { return '비워 두면 ' + n; },
    past: '지난 달이에요. 다시 골라 주세요.', number: '숫자로 적어 주세요.',
    newJoint: '공동명의', newHold: '보유 기간', newLive: '실제로 산 기간',
    news: function (names) { return names.length ? '위에 ' + names.join(', ') + ' 질문이 생겼어요.' : ''; },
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
      '.lw-n{font-size:12px;line-height:1.5;color:var(--muted,#5C5C66);margin:6px 0 0;word-break:keep-all}.lw-w{font-size:13px;line-height:1.5;font-weight:600;color:var(--bad,#C63B3B);margin:6px 0 0;word-break:keep-all}.lw-w:empty,.lw-n:empty{margin:0}' +
      '.lw-sec{word-break:keep-all;overflow-wrap:anywhere;line-height:1.5}.lw-sec h4.rk-h{line-height:1.4}.lw-sum{font-size:26px;font-weight:800;letter-spacing:-.03em;line-height:1.2;margin:0 0 6px;font-variant-numeric:tabular-nums}.lw-p{font-size:14px;color:var(--muted,#5C5C66);margin:8px 0 0}' +
      '.lw-sec ul{list-style:none;margin:8px 0 0;padding:0}.lw-sec li{padding:9px 0;border-top:1px solid var(--line,#E4E4EA)}.lw-sec li b{font-size:14px;font-weight:700}.lw-sec small{display:block;font-size:12px;color:var(--muted,#5C5C66)}' +
      '.lw-list li{display:grid;grid-template-columns:1fr auto;gap:2px 12px}.lw-list .v{font-size:15px;font-weight:800;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.lw-list .c{grid-column:1/-1;font-size:14px}.lw-list small{grid-column:1/-1}' +
      '.lw-more{margin-top:14px;border-top:1px solid var(--line,#E4E4EA);border-bottom:1px solid var(--line,#E4E4EA)}.lw-more summary{font-size:15px;font-weight:800;padding:11px 0;min-height:44px;cursor:pointer}.lw-more ul{margin:0}.lw-ask+.ob-b{margin-top:10px}.lw-d{white-space:nowrap}.lw-soon+.lw-more{margin-top:0}.lw-more+.lw-more{margin-top:0;border-top:0}';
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
      tell(told.filter(function (f) { return x.on[f]; }));
      parts.sellShare.input.placeholder = W.share(x.v.homesHouse === 1 && x.v.joint === 1 ? 50 : 100);
    }
    /* the questions that came up above the month just picked, out of sight on a phone: named until they are answered */
    var told = [];
    function tell(fields) {
      function has(f) { return fields.indexOf(f) >= 0; }
      var words = W.news([has('joint') && W.newJoint, has('holdYears') && W.newHold, has('liveYears') && W.newLive].filter(Boolean)), line = parts.sellYm.tell;
      told = fields;
      if (line.textContent !== words) line.textContent = words;   /* read out only when it changes */
    }
    function blank(fields) { var v = see().v; return fields.filter(function (f) { return v[f] === null; }); }
    function typed(f, v, input) {
      var n = num(v), bad = !!(input.validity && input.validity.badInput), old = (h.stored() || {})[f];
      parts[f].bad = bad;                             /* the browser gives '' for what it cannot read: that is not a blank */
      h.set(f, bad ? (old === undefined ? '' : old) : n === null ? '' : n);
      told = blank(told);
      draw(); warn(false);
      clearTimeout(timer); timer = setTimeout(function () { warn(true); }, WARN_AFTER);
    }
    function picked(f, v) {
      var was = see().on, on, top = topOf(f), room;
      h.set(f, v === '' ? '' : +v); on = see().on;
      if (f === 'sellYm') told = ABOVE.filter(function (q) { return on[q] && (!was[q] || told.indexOf(q) >= 0); });
      told = blank(told);
      draw(); warn(true);
      /* the questions above came or went: the field stays under the finger. Read first, as a browser may have moved it itself */
      room = topOf(f) - top;
      if (room) parts[f].box.closest('.ob-m').scrollTop += room;
    }
    function topOf(f) { return parts[f].box.getBoundingClientRect().top; }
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

  /* ---- the legal area screen: what the confirmed rule changes cost this person in the next 12 months ---- */
  var SAY = {
    sample: function (who, month) { return '예시 인물(' + who + ')로 계산한 금액이에요. ' + month.slice(0, 4) + '년 ' + +month.slice(5, 7) + '월부터 1년을 셌어요.'; },
    first: '위험이 커진 게 아니라 세금·보험료·과태료까지 계산하게 됐어요.',
    head: '제도 변화로 앞으로 1년에 달라지는 돈', none: '앞으로 1년, 지금 답으로는 달라지는 돈이 없어요.',
    below: '줄어드는 돈이 더 커서 지수에는 0으로 넣었어요.', over: '금액이 커서 지수에는 일부만 반영했어요.',
    from: function (day) { return day + '부터'; }, total: function (id, won) { return (id === 'car' ? '개별소비세와 거기에 붙는 세금은 약 ' : '내야 할 세금 전체는 약 ') + won; },
    same: function (name) { return name + ': 제도 때문에 달라지는 돈은 없어요'; }, sale: '양도소득세',
    rest: function (n) { return '나머지 ' + n + '개 보기'; }, gone: '예정일이 지났어요. 확정되면 넣어요.', passed: '예정일이 지났어요.',
    always: '늘 있는 부담: 민사소송 · 교통 과태료(전국 평균)', alwaysNoCar: '늘 있는 부담: 민사소송',
    soon: '다가오는 변화 (아직 지수에 없어요)', maybe: '해당되면 달라지는 변화', ask: '답하면 계산되는 변화', go: '2단계에서 답하기',
    past: '고른 달이 지났어요. 다시 골라 주세요.', left: '남은 질문: ', unsure: '모름으로 답한 질문: ',
    end: '세금 신고용 계산이 아니라 어림이에요. 자료를 확인한 날: ',
    item: '제도 변화'
  };
  /* what to answer, for an item with none of its questions answered yet */
  var ANSWER = { nps: '가입한 연금', nhi: '하는 일과 월 소득', ltc: '하는 일과 월 소득', jbt: '가진 집과 공시가격', cgt: '가진 집과 팔 계획', card: '연 카드 사용액과 대중교통비',
    rent: '월세', car: '1년 안에 살 차', toll: '연 고속도로 통행료 (전기·수소차를 안 타면 0)' };
  var UNSURE = { sellAdj: 2, sellKind: 3 };                  /* 모름 is a missing answer in the calculation */
  var OLDER_THAN = [3, 4];                                   /* the engine that brought the rule changes in */
  var SOON_SEEN = 3;                                         /* the changes to come that are not folded */
  var PAST = { sell: ['cgt', 'sellYm'], car: ['car', 'carYm'] };

  /* the questions an item waits for, in the order to answer them. As jbt and cgt in api/law-calc.js */
  function asks(id, v, month) {
    if (id === 'cgt') return ['homesHouse', 'homesMine', 'sellYm', 'sellPrice', 'sellGain', 'holdYears', 'liveYears', 'joint', 'sellAdj', 'sellKind'];
    if (id === 'jbt') {
      var list = ['homesHouse', 'homesMine', 'gongMine', 'gongLive'];
      if (v.sellYm > 0 && beforeJune(v.sellYm, month)) return list.concat(['joint', 'sellGong']);
      if (v.homesHouse === 1) return list.concat(['joint', 'holdYears', 'liveYears']);
      if (v.sellYm > 0 && v.homesHouse === 2 && v.homesMine === 2) return list.concat(['sellKind'], v.sellKind === KIND.moving ? ['sellGong', 'holdYears', 'liveYears'] : []);
      return list;
    }
    return { nps: ['pensionKind'], card: ['cardYear', 'transitYear'], rent: ['rentMonth'], car: ['carKind', 'carYm', 'carPrice'], toll: ['tollYear'] }[id] || [];
  }
  /* what an item that is missing still needs: {field, words}, {same: a sentence} when no answer can complete it, or null */
  function need(id, draft, s1, month) {
    var x = view(draft, s1, month), said = warnings(draft, s1, month), list = asks(id, x.v, x.month), begun = false, blank = null, wrong = null;
    if (id === 'jbt' && said.sellGong === W.same) return { same: W.same };
    list.concat('sellShare', 'sellGong').forEach(function (f, i) {
      if (!x.on[f]) return;
      var own = i < list.length, none = x.v[f] === null || x.v[f] === UNSURE[f];
      if (own && x.v[f] !== null) begun = true;
      if (own && none && !blank) blank = f;
      if (said[f] && !wrong && (own || id === 'cgt' || id === 'jbt')) wrong = f;
    });
    if (wrong && !blank) return { field: wrong, words: label(wrong, x.month) + ' · ' + said[wrong] };
    if (!blank) return null;
    return { field: blank, words: !begun ? ANSWER[id] : (x.v[blank] === null ? SAY.left : SAY.unsure) + label(blank, x.month) };
  }
  function label(field, month) {
    var words = '';
    groups(month).forEach(function (g) { g.f.forEach(function (f) { if (f[0] === field) words = f[1]; }); });
    return words;
  }

  /* r: the result on the page, info: the names of the rules (lawInfo() of the core). h: {el, won(amount) → words,
     openForm(field) (none: no button), s1, s2, first: say once that more is counted now, sample: who the amounts are for
     when it is not the reader, month: today's month when r was counted for another}. false, and nothing drawn, without either: an older
     saved model has no rules. Everything is written as text */
  function section(body, r, info, h) {
    var law = r && r.law;
    if (!law || !info || !info.items) return false;
    styles();
    var box = h.el('div', 'lw-sec');
    function put(to, tag, cls, words) { var n = h.el(tag, cls); if (words) n.textContent = words; to.appendChild(n); return n; }
    function signed(won) { return (won > 0 ? '+' : won < 0 ? '−' : '') + h.won(Math.abs(won)); }
    function rule(id) { return info.items[id] || { name: SAY.item }; }
    if (h.sample) put(box, 'p', 'ob-note', SAY.sample(h.sample, law.asOf));
    if (h.first) put(box, 'p', 'ob-note', SAY.first);
    counted(box, law, put, signed, rule, h);
    unchanged(box, law, put, rule, h);
    put(box, 'p', 'lw-p', noFines(r) ? SAY.alwaysNoCar : SAY.always);
    if (info.soon && info.soon.length) coming(box, info.soon, h.month || law.asOf, put);
    if (info.maybe && info.maybe.length) named(folded(box, SAY.maybe, put), info.maybe, put, function (s) { return s.who; });
    waiting(box, law, put, rule, h);
    put(put(box, 'p', 'lw-p', SAY.end), 'span', 'lw-d', info.read);
    body.appendChild(box);
    return true;
  }
  function noFines(r) { return ((r.trace2 && r.trace2.M9) || []).some(function (s) { return s.f === 'noFines'; }); }
  function named(ul, list, put, more, day) {
    list.forEach(function (s) { var li = put(ul, 'li', ''), small; put(li, 'b', '', s.name); small = put(li, 'small', '', more(s)); if (day) put(small, 'span', 'lw-d', day(s)); });
  }
  function folded(box, words, put) { var d = put(box, 'details', 'lw-more'); put(d, 'summary', '', words); return put(d, 'ul', 'lw-soon'); }
  function coming(box, soon, asOf, put) {
    function list(ul, part) { named(ul, part, put, function (s) { return s.state + ' · ' + (over(s.when, asOf) ? gone(s.state) : ''); }, function (s) { return over(s.when, asOf) ? '' : s.when; }); }
    put(box, 'h4', 'rk-h', SAY.soon);
    list(put(box, 'ul', 'lw-soon'), soon.slice(0, SOON_SEEN));
    if (soon.length > SOON_SEEN) list(folded(box, SAY.rest(soon.length - SOON_SEEN), put), soon.slice(SOON_SEEN));
  }
  /* a state that already waits for confirmation is not told so twice */
  function gone(state) { return /확정되면/.test(state) ? SAY.passed : SAY.gone; }
  /* '2027-01-01 예정', '2027년 4월 예정': is that month over? A year alone is over once a later one has begun */
  function over(when, asOf) {
    var m = /(\d{4})(?:-|년 )(\d{1,2})(?!\d)/.exec(when || '');
    if (m) return +m[1] * 100 + +m[2] < +asOf.replace('-', '');
    m = /(\d{4})년/.exec(when || '');
    return !!m && +m[1] < +asOf.slice(0, 4);
  }
  /* a plan that is ahead and answered in full, but costs the same under the old rules: said, or it would look forgotten */
  function unchanged(box, law, put, rule, h) {
    var v = view(h.s2, h.s1, law.asOf).v;
    [['cgt', v.sellYm, SAY.sale], ['car', v.carYm, rule('car').name]].forEach(function (p) {
      var known = law.missing.indexOf(p[0]) >= 0 || law.items.some(function (i) { return i.id === p[0] && i.won; });
      if (p[1] > 0 && !known) put(box, 'p', 'lw-p', SAY.same(p[2]));
    });
  }
  function counted(box, law, put, signed, rule, h) {
    var items = law.items.filter(function (i) { return i.won; });
    put(box, 'h4', 'rk-h', SAY.head);
    if (!items.length) { put(box, 'p', 'lw-p', SAY.none); return; }
    put(box, 'p', 'lw-sum', signed(law.sum));
    if (law.sum < 0) put(box, 'p', 'lw-p', SAY.below);
    if (law.over) put(box, 'p', 'lw-p', SAY.over);
    var ul = put(box, 'ul', 'lw-list');
    items.forEach(function (i) {
      var li = put(ul, 'li', ''), it = rule(i.id), when = [i.day && SAY.from(i.day), it.law].filter(Boolean).join(' · ');
      put(li, 'b', '', it.name); put(li, 'span', 'v', signed(i.won));
      if (i.change) put(li, 'span', 'c', i.change);
      if (i.total !== undefined) put(li, 'span', 'c', SAY.total(i.id, h.won(i.total)));
      if (when) put(li, 'small', '', when);
      if (it.note) put(li, 'small', '', it.note);
    });
  }
  /* what is not counted for want of an answer, and the way to the first question of it */
  function waiting(box, law, put, rule, h) {
    var rows = [], fields = [];
    law.missing.forEach(function (id) {
      var n = need(id, h.s2, h.s1, law.asOf);
      if (n && n.same) { put(box, 'p', 'lw-p', rule(id).name + ': ' + n.same); return; }
      if (n) fields.push(n.field);
      rows.push({ name: rule(id).name, words: n ? n.words : ANSWER[id] || '' });
    });
    law.past.forEach(function (k) { var p = PAST[k]; if (p) { fields.push(p[1]); rows.push({ name: rule(p[0]).name, words: SAY.past }); } });
    if (!rows.length) return;
    put(box, 'h4', 'rk-h', SAY.ask);
    named(put(box, 'ul', 'lw-ask'), rows, put, function (s) { return s.words; });
    if (!h.openForm) return;
    var go = put(box, 'button', 'ob-b pri', SAY.go); go.type = 'button';
    go.onclick = function () { h.openForm(FIELDS.filter(function (f) { return fields.indexOf(f) >= 0; })[0] || FIELDS[0]); };
  }
  /* did this device keep a result from before the rule changes were counted, and has it not been told yet? */
  function widened(hist, seen) {
    return !seen && (hist || []).some(function (d) {
      var v = /^(\d+)\.(\d+)/.exec((d && d.ver) || '');
      return !!v && (+v[1] < OLDER_THAN[0] || (+v[1] === OLDER_THAN[0] && +v[2] < OLDER_THAN[1]));
    });
  }

  return { FIELDS: FIELDS, SOURCES: W.source, groups: groups, months: months, shows: shows, warnings: warnings, readBack: readBack, clean: clean, filled: filled, form: form, need: need, section: section, widened: widened };
});
