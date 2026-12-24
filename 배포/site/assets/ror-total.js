/* ROR Labs — the screen of the overall index (Korean page only), opened by the circle in the middle of the first screen:
   what the number is, where it stands, and the nine areas it is made of, each leading to its own screen (ror-risk.js).
   The numbers are those of the result on the page (RORLabs._.cur()); before any answer, or while locked, they are the
   sample person's and the screen says so. Nothing here is stored or sent. */
(function () {
  'use strict';
  var R = window.RORLabs, _ = R && R._;
  if (!_ || !/^ko/i.test(document.documentElement.lang || '')) return;
  var T = _.T, el = _.el;
  /* the first index of each grade; the bounds are the engine's (GRADES in api/engine.js, compared in total-sheet.test.js) */
  var GRADES = [[0, 'safe+'], [50, 'safe'], [75, 'ok'], [100, 'watch'], [150, 'risk'], [300, 'risk+']];
  var W = {
    eb: '종합 안내', stage: function (n) { return ' · ' + n + '단계'; },
    sample: '예시 인물의 숫자예요. 질문 8개에 답하면 내 숫자로 바뀌어요.', locked: '예시 인물의 숫자예요. 잠금을 풀면 내 숫자로 바뀌어요.',
    share: '연소득 대비', loss: '1년 예상 손해', rank: '안전 순위', rankOf: function (n) { return n.toLocaleString('ko-KR') + '위'; },
    meanT: '이 숫자의 뜻',
    mean: '9가지 위험으로 1년에 잃을 수 있는 돈이 연소득의 얼마나 되는지를 나타내요. 낮을수록 좋아요.',
    sum: function (idx, pct) { return '지수 ' + idx + ' ÷ 12 → 연소득의 약 ' + pct + '%'; },
    whereT: '지금 어디쯤일까', now: '지금',
    span: function (i) { return i === 0 ? GRADES[1][0] + ' 미만' : i === GRADES.length - 1 ? GRADES[i][0] + ' 이상' : GRADES[i][0] + '~' + GRADES[i + 1][0]; },
    range: function (lo, hi) { return '통계와 답에는 오차가 있어요. 실제 지수는 ' + lo + '~' + hi + ' 사이로 봐 주세요.'; },
    versus: function (n) { return '안전 순위는 통계로 만든 가상의 성인 1만 명을 안전한 순서로 세웠을 때 ' + n + '라는 뜻이에요. 실제 이용자와 비교한 순위가 아니에요.'; },
    areasT: '무엇이 지수를 만들까', areas: '9개 영역의 지수를 더하면 종합 지수가 돼요. 누르면 영역마다 자세히 볼 수 있어요.',
    index: '지수 ', part: function (p) { return '비중 ' + p + '%'; },
    start: '질문 8개로 내 지수 보기', unlock: '내 정보 열기', stage2: '2단계에서 내 정보 더하기', how: '계산 방법 보기', close: '닫기'
  };

  function styles() {
    var st = document.createElement('style');
    st.textContent = '.tt-top{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0 4px}.tt-top div{flex:1 1 120px;background:var(--surface-2,#F6F6F6);border-radius:14px;padding:10px 12px}' +
      '.tt-top .k{display:block;font-size:12px;color:var(--muted,#5C5C66)}.tt-top .v{display:block;font-size:22px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums}' +
      '.tt-h{font-size:15px;font-weight:800;margin:20px 0 6px}.tt-p{font-size:14px;color:var(--muted,#5C5C66);line-height:1.55;margin:0 0 6px;word-break:keep-all}.tt-sum{font-size:15px;font-weight:700;margin:0}' +
      '.tt-gs{list-style:none;margin:8px 0 10px;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.tt-g{border:1px solid var(--line,#E4E4EA);border-radius:12px;padding:8px 10px;font-size:12px;color:var(--muted,#5C5C66)}.tt-g b{display:block;font-size:14px;color:var(--ink,#141414)}' +
      '.tt-g[aria-current]{background:var(--navy,#3F39FC);border-color:var(--navy,#3F39FC);color:var(--surface,#fff)}.tt-g[aria-current] b{color:inherit}' +
      '.tt-row{display:grid;grid-template-columns:1fr auto;gap:2px 12px;width:100%;padding:11px 0;border:0;border-top:1px solid var(--line,#E4E4EA);background:none;color:var(--ink,#141414);font:inherit;text-align:left;cursor:pointer}' +
      '.tt-row b{font-size:15px}.tt-row .v,.tt-row .won{text-align:right}.tt-row .v{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}.tt-row .bar{grid-column:1/-1;height:6px;border-radius:99px;background:var(--surface-2,#F6F6F6);overflow:hidden;margin:3px 0}.tt-row .bar i{display:block;height:100%;border-radius:99px;background:var(--navy,#3F39FC)}' +
      '.tt-row small{font-size:12px;color:var(--muted,#5C5C66)}.tt-row:hover b{color:var(--navy,#3F39FC)}.tt-row:focus-visible{outline:2px solid var(--navy,#3F39FC);outline-offset:2px;border-radius:6px}';
    document.head.appendChild(st);
    styles = function () {};
  }
  /* whole numbers, as on the circle; one decimal where rounding would contradict the grade or the share shown beside it */
  function gradeAt(v) { var g = GRADES[0][1]; GRADES.forEach(function (x) { if (v >= x[0]) g = x[1]; }); return g; }
  function titleIdx(r) { var n = Math.round(r.idx); return gradeAt(n) === r.grade ? String(n) : r.idx.toFixed(1); }
  function sumIdx(r) { var n = Math.round(r.idx); return _.incPct({ idx: n }) === _.incPct(r) ? String(n) : r.idx.toFixed(1); }
  function put(to, tag, cls, words) { var n = el(tag, cls); if (words !== undefined) n.textContent = words; to.appendChild(n); return n; }
  function head(body, r) {
    var top = put(body, 'div', 'tt-top');
    [[W.share, _.incPct(r) + '%'], [W.loss, T.curr(r.el)], [W.rank, W.rankOf(_.rankOf(r.idx))]].forEach(function (x) { var d = put(top, 'div', ''); put(d, 'span', 'k', x[0]); put(d, 'span', 'v', x[1]); });
  }
  function grades(body, r) {
    var ul = put(body, 'ul', 'tt-gs');
    GRADES.forEach(function (g, i) {
      var on = g[1] === r.grade, li = put(ul, 'li', 'tt-g');
      put(li, 'b', '', T.grades[g[1]]); put(li, 'span', '', W.span(i) + (on ? ' · ' + W.now : ''));
      if (on) li.setAttribute('aria-current', 'true');
    });
  }
  function areas(m, body, r) {
    var mi = r.mi || {}, keys = Object.keys(mi).sort(function (a, b) { return mi[b] - mi[a]; }), most = mi[keys[0]] || 1;
    keys.forEach(function (k) {
      var share = (r.shares || {})[k] || 0, b = put(body, 'button', 'tt-row'); b.type = 'button'; b.setAttribute('data-area', k);
      put(b, 'b', '', T.mods[k]); put(b, 'span', 'v', W.index + mi[k].toFixed(1));
      put(put(b, 'span', 'bar'), 'i', '').style.width = Math.max(1, mi[k] / most * 100) + '%';
      put(b, 'small', '', W.part(Math.round(share * 100))); put(b, 'small', 'won', T.curr(r.el * share));
      b.onclick = function () { var top = m.scrollTop; R.openRisk(k, function () { R.openTotal({ area: k, top: top }); }); };
    });
  }
  function foot(body, r, locked) {
    var ft = put(body, 'div', 'ob-ft'); ft.style.justifyContent = 'center';
    function btn(words, cls, fn) { var b = put(ft, 'button', 'ob-b ' + cls, words); b.type = 'button'; b.onclick = fn; }
    if (locked) btn(W.unlock, 'pri', function () { R.openUnlock(); });
    else if (!r.stage) btn(W.start, 'pri', function () { R.openOnboard(); });
    else if (r.stage === 1) btn(W.stage2, 'pri', function () { R.openStage2(); });
    btn(W.how, 'gh', function () { R.openWhy(); }); btn(W.close, 'gh', function () { _.close(); });
  }
  function build(m) {
    var r = _.cur(), st = _.state, locked = !r.stage && !!(st.locked && st.vault), body = put(m, 'div', 'ob-body');
    put(body, 'div', 'ob-eb lg', W.eb + (r.stage ? W.stage(r.stage) : ''));
    put(body, 'h3', 'ob-q', T.resIdx + ' ' + titleIdx(r) + ' · ' + T.grades[r.grade]).setAttribute('tabindex', '-1');
    if (!r.stage) put(body, 'p', 'ob-note', locked ? W.locked : W.sample);
    head(body, r);
    put(body, 'h4', 'tt-h', W.meanT); put(body, 'p', 'tt-p', W.mean); put(body, 'p', 'tt-sum', W.sum(sumIdx(r), _.incPct(r)));
    put(body, 'h4', 'tt-h', W.whereT); grades(body, r);
    put(body, 'p', 'tt-p', W.range(Math.round(r.idxLo), Math.round(r.idxHi))); put(body, 'p', 'tt-p', W.versus(W.rankOf(_.rankOf(r.idx))));
    put(body, 'h4', 'tt-h', W.areasT); put(body, 'p', 'tt-p', W.areas); areas(m, body, r);
    foot(body, r, locked);
  }
  R.totalGrades = GRADES;
  /* left: {area, top}, on the way back from an area: the row that led there, at the place it was left */
  R.openTotal = function (left) {
    styles(); _.open(build);
    var m = document.querySelector('.ob-m'), row = left && m.querySelector('.tt-row[data-area="' + left.area + '"]');
    /* open() goes to the first form button, here far below the nine areas: start at the title instead */
    (row || m.querySelector('.ob-q')).focus({ preventScroll: true });
    if (left) m.scrollTop = left.top || 0;
  };
})();
