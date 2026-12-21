/* ROR Labs — 보험금 점검 표. Draws the associations' and the FSS's numbers for one table at a time (생명보험사,
   손해보험사 장기, 손해보험사 자동차), sorts them only when the reader asks, and keeps the reader's choices in memory
   on this page. Nothing is sent or stored; text goes in with textContent. */
(function () {
  'use strict';
  var data = window.RORInsurerData, sorter = window.RORBrokerCalc, calc = window.RORInsurerCalc;
  var CLAIM_SRC = { life: 'lifeClaims', long: 'nonlifeLong', auto: 'nonlifeAuto' };
  var NO_CLAIMS = '모두 0으로 공시';
  var HASH = { life: '#life', long: '#nonlife', auto: '#auto' };
  var state = { view: 'life', key: 'name', dir: 'asc', open: {}, situations: [] };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function none(text) { return el('span', 'none', text || '공시 없음'); }
  function fixed(n, d) { return (Math.round(n * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d); }
  function pct(n, d) { return n === null || n === undefined ? '공시 없음' : fixed(n, d === undefined ? 2 : d) + '%'; }
  function days(n) { return n === null || n === undefined ? '공시 없음' : fixed(n, 2) + '일'; }
  function count(n) { return n === null || n === undefined ? '공시 없음' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '건'; }
  function halfLabel(iso) { return iso.slice(0, 4) + '년 ' + (iso.slice(5, 7) === '06' ? '상반기' : '하반기'); }
  function monthEnd(iso) { return iso.slice(0, 4) + '년 ' + Number(iso.slice(5, 7)) + '월 말'; }
  function quarterLabel(q) { return q.slice(0, 4) + '년 ' + q.slice(5) + '분기'; }
  function sector() { return state.view === 'life' ? 'life' : 'nonlife'; }
  function src(kind) {
    var s = sector();
    if (kind === 'claims') return data.sources[CLAIM_SRC[state.view]];
    return data.sources[s + kind.charAt(0).toUpperCase() + kind.slice(1)];
  }
  function cols() { return calc.VIEWS[state.view]; }
  function rows() { return data.views[state.view]; }

  /* one table cell's content: a string, or a muted span */
  function cellValue(col, f) {
    var v = f[col];
    if (col === 'name') return v;
    if ((col === 'unpaid' || col === 'late') && f.noClaims) return none(NO_CLAIMS);
    if (col === 'solvency' && f.noRelief && (v === null || v === undefined)) return none('경과조치 미적용');
    if (v === null || v === undefined) return none();
    if (col === 'solvency') return fixed(v, 1) + '%';
    if (col === 'complaints') return fixed(v, 2) + '건';
    return fixed(v, 2) + '%';
  }
  function medianValue(col) {
    var v = data.medians[state.view][col];
    if (col === 'name') return '가운데 값';
    if (v === null || v === undefined) return '';
    var row = {};
    row[col] = v;
    return cellValue(col, row);
  }
  function put(td, value) { if (typeof value === 'string') td.textContent = value; else td.appendChild(value); }

  function hiCols() {
    var out = [];
    state.situations.forEach(function (s) { (calc.SITUATIONS[s] || []).forEach(function (c) { out.push(c); }); });
    return out;
  }
  function decorate(cell, col) {
    cell.setAttribute('data-col', col);
    if (hiCols().indexOf(col) >= 0) cell.classList.add('in-hi');
  }

  function list(items) {
    var ul = el('ul');
    items.forEach(function (t) { ul.appendChild(el('li', null, t)); });
    return ul;
  }
  function link(s, text) {
    var a = el('a', null, text || s.name);
    a.href = s.url;
    a.rel = 'noopener';
    return a;
  }
  function section(title, body, note, source, how) {
    var d = el('div');
    d.appendChild(el('h3', null, title));
    d.appendChild(body);
    if (note) d.appendChild(el('p', 'fine', note));
    if (source) {
      var p = el('p', 'fine', how ? how + ' ' : '');
      p.appendChild(link(source, '공시 화면에서 직접 보기'));
      d.appendChild(p);
    }
    return d;
  }
  function claimsPart(f) {
    var s = src('claims'), c = f.claim, n = f.notes || {};
    var title = '보험금 지급(' + halfLabel(s.asOf) + ')';
    var how = '공시 화면에서 ' + halfLabel(s.asOf) + '를 고르면 같은 숫자가 나와요.';
    if (!c) return section(title, none(), n.claims, s, how);
    var body = list([
      '부지급률(청구 중 안 준 비율) ' + pct(c.unpaid),
      '청구 이후 해지비율 ' + pct(c.cancelAfter),
      '기한 안에 준 비율 ' + pct(c.fastRate) + ' · 평균 ' + days(c.fastDays),
      '기한을 넘겨 준 비율 ' + pct(c.lateRate) + ' · 평균 ' + days(c.lateDays)
    ]);
    return section(title, body, f.noClaims ? (n.claims || NO_CLAIMS) : null, s, how);
  }
  function suitsPart(f) {
    var s = src('suits'), u = f.suits;
    var title = '보험금 소송(' + halfLabel(s.asOf) + ', 새로 낸 것)';
    if (!u) return section(title, none(), (f.notes || {}).suits, s);
    var body = list([
      '보험사가 고객을 상대로 낸 소송 ' + count(u.asPlaintiff),
      '고객이 보험금을 달라고 낸 소송 ' + count(u.asDefendant),
      '같은 반기 보험금 청구 ' + count(u.claims)
    ]);
    return section(title, body, '건수라서 청구가 많은 회사일수록 커져요. 표의 열로 두지 않은 이유예요.', s);
  }
  function salesPart(f) {
    var s = src('sales'), v = f.sales;
    var title = '판매(' + halfLabel(s.asOf) + ')';
    if (!v) return section(title, none(), (f.notes || {}).sales, s);
    var body = list([
      '불완전판매비율 ' + pct(v.missale),
      '청약철회비율 ' + pct(v.withdraw),
      '유지율 13회차 ' + pct(v.keep13, 1) + ' · 25회차 ' + pct(v.keep25, 1)
    ]);
    return section(title, body, (f.notes || {}).sales, s);
  }
  function solvencyPart(f) {
    var s = f.noRelief ? data.sources.solvencyNoRelief || data.sources.solvency : data.sources.solvency, v = f.solvencyDetail;
    var title = '지급여력비율(' + monthEnd(s.asOf) + (f.noRelief ? ', 경과조치를 쓰지 않는 회사)' : ', 경과조치 적용 후)');
    var shown = f.noRelief || v === null || v.before === null || v.before === undefined ? '' : ' · 경과조치 적용 전 ' + fixed(v.before, 1) + '%';
    var body = v ? el('p', null, fixed(v.after, 1) + '%' + shown) : none();
    var screen = f.sector === 'nonlife' && s.urlNonlife ? { name: s.name, url: s.urlNonlife } : s;   /* FINE and FISIS have a screen per sector */
    return section(title, body, (f.notes || {}).solvency, screen);
  }
  function complaintsPart(f) {
    var s = src('complaints');
    var items = s.quarters.map(function (q) {
      var c = f.complaintsQ && f.complaintsQ[q];
      if (!c) return quarterLabel(q) + ': 공시 없음';
      return quarterLabel(q) + ': 10만 건당 ' + fixed(c.per100k, 2) + '건(자체 ' + c.own + '건 · 대외 ' + c.ext + '건)';
    });
    var note = f.complaintsN && f.complaintsN < s.quarters.length ? '표의 숫자는 ' + f.complaintsN + '개 분기 평균이에요. ' + ((f.notes || {}).complaints || '') : (f.notes || {}).complaints;
    return section('분기별 민원', list(items), note, s);
  }

  function detailRow(f, id) {
    var tr = el('tr', 'detail'), td = el('td'), box = el('div', 'det');
    tr.id = id;
    tr.hidden = !state.open[f.name];
    td.colSpan = cols().length;
    [claimsPart, suitsPart, salesPart, solvencyPart, complaintsPart].forEach(function (part) { box.appendChild(part(f)); });
    td.appendChild(box);
    tr.appendChild(td);
    return tr;
  }
  function toggle(tr, detail, name) {
    state.open[name] = !state.open[name];
    tr.setAttribute('aria-expanded', state.open[name] ? 'true' : 'false');
    detail.hidden = !state.open[name];
  }
  function firmRow(f, i) {
    var tr = el('tr', 'firm'), id = 'inDet' + i, detail = detailRow(f, id);
    tr.tabIndex = 0;
    tr.setAttribute('aria-expanded', state.open[f.name] ? 'true' : 'false');
    tr.setAttribute('aria-controls', id);
    cols().forEach(function (col) {
      var td = el(col === 'name' ? 'th' : 'td');
      if (col === 'name') td.scope = 'row';
      put(td, cellValue(col, f));
      decorate(td, col);
      tr.appendChild(td);
    });
    tr.addEventListener('click', function () { toggle(tr, detail, f.name); });
    tr.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(tr, detail, f.name); }
    });
    return [tr, detail];
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function drawBody() {
    var body = $('inBody');
    clear(body);
    sorter.sortFirms(rows(), state.key, state.dir).forEach(function (f, i) {
      firmRow(f, i).forEach(function (r) { body.appendChild(r); });
    });
  }
  function drawFoot() {
    var foot = $('inFoot'), tr = el('tr');
    clear(foot);
    cols().forEach(function (col) {
      var td = el(col === 'name' ? 'th' : 'td');
      if (col === 'name') td.scope = 'row';
      put(td, medianValue(col));
      decorate(td, col);
      tr.appendChild(td);
    });
    foot.appendChild(tr);
  }
  function drawHead() {
    var shown = cols();
    Array.prototype.forEach.call(document.querySelectorAll('#inTable thead th'), function (th) {
      var col = th.getAttribute('data-col'), arr = th.querySelector('.arr');
      th.hidden = shown.indexOf(col) < 0;
      th.classList.toggle('in-hi', hiCols().indexOf(col) >= 0);
      if (arr) th.querySelector('button').removeChild(arr);
      if (col !== state.key) { th.removeAttribute('aria-sort'); return; }
      th.setAttribute('aria-sort', state.dir === 'asc' ? 'ascending' : 'descending');
      th.querySelector('button').appendChild(el('span', 'arr', state.dir === 'asc' ? ' ↑' : ' ↓'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('#inSort option'), function (o) {
      o.hidden = o.value === '' || (o.value !== 'name' && shown.indexOf(o.value) < 0);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-view') === state.view ? 'true' : 'false');
    });
  }
  function drawIndustry() {
    var c = src('claims').industry || {}, s = state.view === 'auto' ? {} : (src('sales').industry || {});
    var parts = [];
    if (c.unpaid !== undefined) parts.push('부지급률 ' + pct(c.unpaid));
    if (c.lateRate !== undefined) parts.push('늦게 준 비율 ' + pct(c.lateRate));
    if (s.missale !== undefined) parts.push('불완전판매비율 ' + pct(s.missale));
    $('inIndustry').textContent = parts.length ? '협회가 낸 업계 전체 값: ' + parts.join(' · ') + ' (가운데 값과 달라요)' : '';
  }
  function draw() { drawHead(); drawBody(); drawFoot(); drawIndustry(); }

  function sortBy(key, dir) {
    state.key = key;
    state.dir = dir;
    var sel = $('inSort'), listed = !!sel.querySelector('option[value="' + key + '"]');
    sel.value = listed && dir === 'asc' ? key : '';   /* the menu only names ascending orders */
    draw();
  }
  function showView(view) {
    state.view = view;
    state.open = {};
    if (cols().indexOf(state.key) < 0) { state.key = 'name'; state.dir = 'asc'; }
    if (window.history && history.replaceState) history.replaceState(null, '', HASH[view]);
    sortBy(state.key, state.dir);
  }
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('#inTable thead button'), function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-key');
        sortBy(key, key === state.key && state.dir === 'asc' ? 'desc' : 'asc');
      });
    });
    $('inSort').addEventListener('change', function (e) { sortBy(e.target.value, 'asc'); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
      b.addEventListener('click', function () { showView(b.getAttribute('data-view')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="situation"]'), function (box) {
      box.addEventListener('change', function () {
        state.situations = Array.prototype.filter.call(document.querySelectorAll('input[name="situation"]'), function (b) { return b.checked; })
          .map(function (b) { return b.value; });
        draw();
      });
    });
  }

  function header() {
    var q = data.sources.lifeComplaints.quarters;
    $('inAsOf').textContent = '기준: 지급·판매 ' + halfLabel(data.sources.lifeClaims.asOf) + ' · 지급여력 ' + monthEnd(data.sources.solvency.asOf) + ' · 민원 ' + quarterLabel(q[q.length - 1]);
    var stale = calc.staleByCycle(data.sources, new Date().toISOString().slice(0, 10));
    if (stale.length) {
      var oldest = stale.reduce(function (a, b) { return a.asOf < b.asOf ? a : b; });
      $('inStale').textContent = '일부 자료가 오래됐어요(기준 ' + oldest.asOf + '). 최신 숫자는 아래 공시 화면에서 확인해 주세요.';
      $('inStale').hidden = false;
    }
    var ul = $('inSources');
    clear(ul);
    Object.keys(data.sources).forEach(function (k) {
      var s = data.sources[k], li = el('li');
      li.appendChild(link(s));
      li.appendChild(document.createTextNode(' · 기준 ' + s.asOf));
      ul.appendChild(li);
    });
    ul.appendChild(el('li', null, '숫자를 옮긴 날: ' + data.copied));
  }
  function firstView() {
    if (location.hash === '#auto') return 'auto';
    if (location.hash === '#nonlife') return 'long';
    return 'life';
  }

  function start() {
    if (!data || !calc || !sorter || !$('inTable')) {
      var b = $('inBody');
      if (b) { var tr = el('tr'), td = el('td', null, '표를 불러오지 못했어요. 아래 공시 화면에서 같은 숫자를 볼 수 있어요.'); td.colSpan = 6; tr.appendChild(td); b.appendChild(tr); }
      return;
    }
    header();
    wire();
    state.view = firstView();
    sortBy('name', 'asc');
    window.addEventListener('hashchange', function () { if (firstView() !== state.view) showView(firstView()); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
