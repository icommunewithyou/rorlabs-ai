/* ROR Labs: "할 수 있는 일": checks with a public source, and the list the visitor ticks off.
   This site shows checks only. Its second-stage rules are set by hand, not taken from published statistics, so no
   "index A → B" card is offered here: a check never changes the index, and each one says so.
   The list keeps a title, an area and a date. It never holds an answer, so it stays outside the vault. */
(function (root) {
  'use strict';
  function finite(v) { return typeof v === 'number' && isFinite(v); }

  /* ---------------- the list */
  /* titles of the old hand-set suggestions: a stored [title, money text] pair with one of these loses its money text */
  var LEGACY_TITLES = ['운전 시간 20% 줄이기', '비상자금 3개월치 만들기', '올해 건강검진 예약', '낙상·작업 안전 점검', '주 1회 관계에 시간 쓰기', '계정 2단계 인증·문단속',
    '화재경보기·누수 점검', '재해 대비 키트·보험 확인', '계약서·약관 다시 읽기', 'Cut driving hours by 20%', 'Build a 3-month cash buffer', 'Book the annual screening',
    'Fall and worksite safety check', 'One relationship hour a week', '2-factor logins, lock up', 'Smoke alarm and leak check', 'Disaster kit, check cover',
    'Re-read contracts and policies'];
  var KINDS = ['input', 'check', 'note'];
  function str(v) { return typeof v === 'string' ? v : ''; }
  function keyOf(item) { return item.id || item.title; }
  function toItem(o) {
    return { id: str(o.id), kind: KINDS.indexOf(o.kind) > -1 ? o.kind : 'note', title: o.title, note: str(o.note), area: str(o.area),
      added: finite(o.added) ? o.added : 0, done: o.done === true, doneAt: o.done === true && finite(o.doneAt) ? o.doneAt : 0 };
  }
  /* whatever storage or a backup file holds → items */
  function normalize(raw, legacyTitles) {
    var legacy = legacyTitles || LEGACY_TITLES, out = [];
    if (!Array.isArray(raw)) return out;
    raw.forEach(function (x) {
      if (Array.isArray(x)) {
        if (!str(x[0])) return;
        var old = legacy.indexOf(x[0]) > -1;
        out.push(toItem({ title: x[0], kind: old ? 'check' : 'note', note: old ? '' : x[1] }));
      } else if (x && typeof x === 'object' && str(x.title)) out.push(toItem(x));
    });
    return out;
  }
  function has(list, key) { return list.some(function (x) { return keyOf(x) === key; }); }
  function add(list, item) {
    if (!item || !str(item.title) || has(list, keyOf(item))) return { list: list.slice(), added: false };
    return { list: list.concat([toItem(item)]), added: true };
  }
  function setDone(list, key, done, now) {
    return list.map(function (x) { return keyOf(x) === key ? Object.assign({}, x, { done: !!done, doneAt: done ? now : 0 }) : x; });
  }
  function remove(list, key) { return list.filter(function (x) { return keyOf(x) !== key; }); }
  function openCount(list) { return list.filter(function (x) { return !x.done; }).length; }

  /* ---------------- checks. Each page was opened and read; what it says is recorded in docs/action-check-sources.md */
  var CHECKS = [
    { id: 'screening', area: 'M1', ko: '국가건강검진 받기', en: 'Get your national health screening', org: '국민건강보험공단',
      url: 'https://www.nhis.or.kr/nhis/healthin/wbhaca04500m01.do' },
    { id: 'fallCheck', area: 'M2', ko: '집 안에서 발에 걸리는 물건 치우기', en: 'Clear things you could trip over at home', org: '질병관리청 국가건강정보포털',
      url: 'https://health.kdca.go.kr/healthinfo/biz/health/ntcnInfo/healthSourc/thtimtCntnts/thtimtCntntsView.do?thtimt_cntnts_sn=214' },
    { id: 'seatBelt', area: 'M3', ko: '모든 좌석에서 안전띠 매기', en: 'Wear a seat belt in every seat', org: '법제처 찾기쉬운 생활법령정보',
      url: 'https://www.easylaw.go.kr/CSA/template/hwp/csm/684/1-2-2-13/parsed/content.view.html' },
    { id: 'creditCheck', area: 'M4', ko: '내 신용정보 무료로 확인하기', en: 'Check your credit record for free', org: '금융감독원',
      url: 'https://www.fss.or.kr/fss/main/contents.do?menuNo=200890' },
    { id: 'homeFire', area: 'M5', ko: '집에 소화기와 화재경보기 두기', en: 'Keep an extinguisher and smoke alarms at home', org: '소방청',
      url: 'https://www.nfa.go.kr/nfa/safetyinfo/residentialfire/residentialfire/' },
    { id: 'goBag', area: 'M7', ko: '비상용품(생존배낭) 준비하기', en: 'Pack an emergency bag', org: '행정안전부 국민안전24',
      url: 'https://www.safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?category=stateOfEmergency&menuSn=4' },
    { id: 'lifeline109', area: 'M8', ko: '자살예방 상담전화 109 저장해 두기', en: 'Save the suicide prevention line, 109', org: '보건복지부',
      url: 'https://www.mohw.go.kr/menu.es?mid=a10716040000' },
    { id: 'legalAid132', area: 'M9', ko: '무료 법률상담 132 알아 두기', en: 'Know the free legal advice line, 132', org: '법무부 (대한법률구조공단 안내)',
      url: 'https://www.moj.go.kr/moj/177/subview.do' }
  ];
  function checksFor(area) { return CHECKS.filter(function (c) { return c.area === area; }); }

  var API = { CHECKS: CHECKS, checksFor: checksFor, LEGACY_TITLES: LEGACY_TITLES, normalize: normalize, add: add, setDone: setDone, remove: remove,
    openCount: openCount, keyOf: keyOf };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  /* ================= page part ================= */
  var doc = root.document, R = root.RORLabs;
  if (!doc || !R || !R._) return;
  var I = R._, state = I.state, T = I.T || {}, el = I.el;
  var KO = /^ko/i.test((doc.documentElement && doc.documentElement.lang) || '');
  var WORDS = {
    ko: {
      head: '가장 큰 영역에서 확인할 것', areaHead: '할 수 있는 일', todo: '남은 일', done: '한 일',
      noChange: '이건 지수를 바꾸지 않아요. 모델에 이 입력이 없기 때문이에요.',
      add: '할 일에 담기', did: '했어요', undo: '아직이에요', source: '출처: ',
      left: function (n) { return '할 일 ' + n + '개가 남아 있어요'; }
    },
    en: {
      head: 'Checks for your biggest area', areaHead: 'What you can do', todo: 'To do', done: 'Done',
      noChange: 'This doesn’t change your index. The model has no input for it.',
      add: 'Add to my list', did: 'I did this', undo: 'Not yet', source: 'Source: ',
      left: function (n) { return n === 1 ? '1 thing left on your list' : n + ' things left on your list'; }
    }
  };
  var W = KO ? WORDS.ko : WORDS.en;
  var esc = I.esc || function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  function btn(cls, words, act, fn) { var b = el('button', cls, esc(words)); b.type = 'button'; b.setAttribute('data-act', act); b.onclick = fn; return b; }
  function titleOf(c) { return KO ? c.ko : c.en; }

  /* ---- the list in storage */
  /* the streak counts a tick in this week; it keeps its own record (ror-streak.js).
     opts goes to it as is: { removed } for deleted items, { keep } for a restore, { quiet } for the page load */
  function setList(list, opts) {
    state.list = list; I.ls('ror-list', list); badge();
    if (root.RORStreak && typeof root.RORStreak.onListChange === 'function') root.RORStreak.onListChange(list, opts);
  }
  /* a list from a backup file, the locked copy or a linked device: the streak keeps this week (a restore costs no streak) */
  function adopt() { setList(normalize(state.list), { keep: true }); }
  /* deleting an item done this week does not empty the week it filled */
  function drop(key) {
    var gone = state.list.filter(function (x) { return keyOf(x) === key; });
    setList(remove(state.list, key), { removed: gone });
  }
  function addItem(item) {
    var res = add(state.list, Object.assign({ added: Date.now() }, item));
    if (res.added) setList(res.list);
    I.toast(res.added ? T.addDone + ' · ' + openCount(res.list) : T.addDup);
  }
  function addNote(title, note) { addItem({ id: '', kind: 'note', title: title, note: note || '' }); }
  function addCheck(c) { addItem({ id: c.id, kind: 'check', title: titleOf(c), area: c.area }); }

  var badgeEl = null, badgeCount = null;
  function badge() {
    if (!badgeEl) {
      var nav = doc.querySelector('.nav .wrap'); if (!nav) return;
      badgeEl = el('button', 'ob-listbtn', '<i class="ph ph-check-circle" aria-hidden="true"></i><span class="lbl"> ' + esc(T.listBtn || '') + '</span> ');
      badgeEl.type = 'button'; badgeEl.setAttribute('aria-label', T.listBtn || '');
      badgeEl.style.cssText = 'border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:var(--radius-btn,10px);padding:8px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap';
      badgeCount = el('b', '', '0'); badgeEl.appendChild(badgeCount); badgeEl.onclick = openList;
      nav.insertBefore(badgeEl, nav.querySelector('.theme,.lang') || null);
    }
    badgeCount.textContent = String(openCount(state.list)); badgeEl.hidden = !state.list.length;
  }

  /* ---- checks on the result screen and in an area's window */
  function checkRow(c) {
    var row = el('div', 'ra-card');
    row.appendChild(el('b', '', esc(titleOf(c))));
    var src = el('div', 'ra-src', esc(W.source)), a = el('a', '', esc(c.org)); a.href = c.url; a.target = '_blank'; a.rel = 'noopener'; src.appendChild(a); row.appendChild(src);
    row.appendChild(el('div', 'ob-note', esc(W.noChange)));
    row.appendChild(btn('ob-b gh sm', W.add, 'chk:' + c.id, function () { addCheck(c); }));
    return row;
  }
  function block(cls, headCls, head, checks) {
    if (!checks.length) return null;
    var box = el('div', cls); box.appendChild(el('div', headCls, esc(head)));
    checks.forEach(function (c) { box.appendChild(checkRow(c)); });
    return box;
  }
  /* the result screen: the checks of the biggest area that has any */
  function resultBlock(r) {
    var areas = (r && r.top) || [], checks = [];
    areas.some(function (k) { checks = checksFor(k); return checks.length > 0; });
    var box = block('full ra-block', 'k', W.head, checks); if (!box) return null;
    var n = openCount(state.list); if (n) box.appendChild(btn('ra-left', W.left(n), 'list', openList));
    return box;
  }
  function areaBlock(k) { return block('ra-block', 'rk-h', W.areaHead, checksFor(k)); }

  /* ---- the list window */
  function itemRow(x) {
    var key = keyOf(x), li = el('li', x.done ? 'ra-done' : '');
    var words = el('div', 'ra-words', '<b>' + esc(x.title) + '</b>');
    if (x.note) words.appendChild(el('span', '', esc(x.note)));
    if (x.done && x.doneAt) words.appendChild(el('span', '', esc(new Date(x.doneAt).toLocaleDateString(KO ? 'ko-KR' : 'en-US'))));
    if (x.done && x.kind === 'check') words.appendChild(el('span', '', esc(W.noChange)));
    li.appendChild(words);
    li.appendChild(x.done ? btn('ob-b gh sm', W.undo, 'undo:' + key, function () { toggle(x, false); }) : btn('ob-b pri sm', W.did, 'done:' + key, function () { toggle(x, true); }));
    li.appendChild(btn('ra-x', '×', 'rm:' + key, function () { drop(key); openList(); }));
    return li;
  }
  function toggle(x, done) { setList(setDone(state.list, keyOf(x), done, done ? Date.now() : 0)); openList(); }
  function group(body, title, items) {
    if (!items.length) return;
    body.appendChild(el('div', 'rk-h', esc(title)));
    var ul = el('ul', 'ob-li ra-li'); items.forEach(function (x) { ul.appendChild(itemRow(x)); }); body.appendChild(ul);
  }
  function openList() {
    I.open(function (m) {
      var body = el('div', 'ob-body'); body.appendChild(el('div', 'ob-eb', esc(T.listTitle || '')));
      if (root.RORStreak && typeof root.RORStreak.line === 'function') body.appendChild(el('div', 'ra-streak', esc(root.RORStreak.line(KO))));
      if (!state.list.length) body.appendChild(el('div', 'ob-note', esc(T.listEmpty || '')));
      group(body, W.todo, state.list.filter(function (x) { return !x.done; }));
      group(body, W.done, state.list.filter(function (x) { return x.done; }));
      body.appendChild(el('div', 'ob-note', esc(T.listNote || ''))); m.appendChild(body);
    });
  }

  var css = el('style', '');
  css.textContent = '.ra-block{text-align:left}.ra-card{background:var(--surface-2,#F6F6F6);border-radius:14px;padding:12px;margin-top:8px;display:grid;gap:6px;justify-items:start}' +
    '.ra-card b{font-size:15px}.ra-src{font-size:12px;color:var(--muted,#5C5C66)}.ra-src a{color:inherit;text-decoration:underline}' +
    '.ra-card .ob-note{margin-top:0;width:100%;box-sizing:border-box;background:var(--surface,#fff)}' +
    '.ra-left{margin-top:10px;border:0;background:none;padding:0;font:inherit;font-size:13px;font-weight:700;color:var(--ink);text-decoration:underline;cursor:pointer}' +
    '.ra-li li{align-items:flex-start}.ra-words{display:grid;gap:2px;flex:1;min-width:0}.ra-li li .ra-words span{font-size:12px;color:var(--muted,#5C5C66);font-weight:500;white-space:normal}.ra-done b{text-decoration:line-through;opacity:.7}' +
    '.ra-streak{font-size:13px;font-weight:700;margin:4px 0 6px}' +
    '.ra-x{border:0;background:none;font-size:18px;line-height:1;cursor:pointer;color:var(--muted,#5C5C66);padding:4px 6px}';
  if (doc.head && doc.head.appendChild) doc.head.appendChild(css);

  root.RORActions = { resultBlock: resultBlock, areaBlock: areaBlock, addNote: addNote, addItem: addItem, CHECKS: CHECKS, adopt: adopt, openList: openList, badge: badge };
  setList(normalize(state.list), { quiet: true });
})(typeof window !== 'undefined' ? window : globalThis);
