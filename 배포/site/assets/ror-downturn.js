/* ROR Labs — 하락장 점검 표. Draws the association's numbers, sorts them only when the reader asks,
   and keeps the reader's choices in memory on this page. Nothing is sent or stored; text goes in with textContent. */
(function () {
  'use strict';
  var data = window.RORBrokerData, calc = window.RORBrokerCalc;
  var COLS = ['name', 'outage4', 'per100k', 'rate61', 'int60', 'method', 'buy', 'hold', 'sell'];
  var REPORT_COLS = ['buy', 'hold', 'sell'];
  var METHOD = { '체차': '체차법', '소급': '소급법', '기타': '회사 기준' };
  var METHOD_HOW = {
    '체차': '빌린 기간을 구간으로 나눠, 구간마다 그 구간의 이자율을 차례로 적용해요.',
    '소급': '갚는 날까지의 전체 기간에 해당하는 이자율 하나를 빌린 첫날부터 적용해요.',
    '기타': '회사가 고객 그룹과 종목에 따라 이자율을 따로 정해요. 그래서 60일 이자 예시는 계산하지 않았어요.'
  };
  var state = { key: 'name', dir: 'asc', open: {}, situations: [] };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function none(text) { return el('span', 'none', text || '공시 없음'); }
  function fixed(n, d) { return (Math.round(n * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d); }
  function won(n) {
    var man = Math.floor(n / 10000), cheon = Math.round((n % 10000) / 1000);
    if (cheon === 10) { man += 1; cheon = 0; }
    return '약 ' + (man ? man + '만 ' : '') + (cheon ? cheon + '천 ' : '') + '원';
  }
  function quarterLabel(q) { return q.slice(0, 4) + '년 ' + q.slice(5) + '분기'; }
  function dateLabel(iso) { var p = iso.split('-'); return p[0] + '년 ' + Number(p[1]) + '월 ' + Number(p[2]) + '일'; }

  /* one table cell's content: a string, or a muted "no disclosure" span */
  function cellValue(col, f) {
    var v = f[col];
    if (col === 'name') return v;
    if (col === 'int60' && v === null && f.method === '기타') return none('예시 없음');
    if (v === null || v === undefined) return none();
    if (col === 'outage4') return v + '건';
    if (col === 'per100k') return fixed(v, 1) + '건';
    if (col === 'rate61') return fixed(v, 2) + '%';
    if (col === 'int60') return won(v);
    if (col === 'method') return METHOD[v] || v;
    return fixed(v, 1) + '%';
  }
  function medianValue(col) {
    var v = data.medians[col];
    if (col === 'name') return '가운데 값';
    if (v === null || v === undefined || col === 'method') return '';
    var row = {};
    row[col] = v;
    return cellValue(col, row);
  }
  function put(td, value) { if (typeof value === 'string') td.textContent = value; else td.appendChild(value); }

  function hiCols() {
    var cols = [];
    state.situations.forEach(function (s) { (calc.SITUATIONS[s] || []).forEach(function (c) { cols.push(c); }); });
    return cols;
  }
  function decorate(cell, col) {
    cell.setAttribute('data-col', col);
    if (REPORT_COLS.indexOf(col) >= 0 && state.situations.indexOf('report') < 0) cell.hidden = true;
    if (hiCols().indexOf(col) >= 0) cell.classList.add('dt-hi');
  }

  function list(items) {
    var ul = el('ul');
    items.forEach(function (t) { ul.appendChild(el('li', null, t)); });
    return ul;
  }
  function section(title, body, note) {
    var d = el('div');
    d.appendChild(el('h3', null, title));
    d.appendChild(body);
    if (note) d.appendChild(el('p', 'fine', note));
    return d;
  }
  function ratesPart(f) {
    var notes = f.notes || {};
    if (!f.rates) return section('신용거래융자 기간별 이자율', none(), notes.credit);
    var items = f.rates.map(function (r) {
      return (r[1] === null ? r[0] + '일 이상' : r[0] + '~' + r[1] + '일') + ' ' + fixed(r[2], 2) + '%';
    });
    var body = el('div');
    body.appendChild(list(items));
    body.appendChild(el('p', null, '계산 방식: ' + (METHOD[f.method] || f.method) + ' — ' + (METHOD_HOW[f.method] || '')));
    return section('신용거래융자 기간별 이자율', body, notes.credit);
  }
  function complaintsPart(f) {
    var items = data.sources.complaints.quarters.map(function (q) {
      var c = f.quarters && f.quarters[q];
      if (!c) return quarterLabel(q) + ': 공시 없음';
      return quarterLabel(q) + ': 민원 ' + c.total + '건(10만 계좌당 ' + c.per100k + '건), 그중 전산장애 ' + c.outage + '건';
    });
    return section('분기별 민원', list(items), (f.notes || {}).complaints);
  }
  function ratingsPart(f) {
    var body = f.buy === null || f.buy === undefined ? none()
      : el('p', null, '매수 ' + fixed(f.buy, 1) + '% · 중립 ' + fixed(f.hold, 1) + '% · 매도 ' + fixed(f.sell, 1) + '%');
    var r = data.sources.ratings;
    var d = section('리포트 투자등급 비율(' + dateLabel(r.asOf) + ' 기준, 그 전 1년)', body, (f.notes || {}).ratings);
    d.appendChild(el('p', 'fine', '종목 수 기준이에요(리포트 건수 아님). 종목마다 가장 최근 의견만 세고, 비중축소 같은 회사 등급은 셋 중 하나로 나눠 공시해요.'));
    var how = el('p', 'fine', '협회 화면의 기준일자 칸에 ' + r.asOf + ' 날짜를 넣고 검색하면 같은 숫자가 나와요.'), a = el('a', null, '협회에서 직접 보기');
    a.href = r.url;
    a.rel = 'noopener';
    how.appendChild(document.createTextNode(' '));
    how.appendChild(a);
    d.appendChild(how);
    return d;
  }
  function sourcesList() {
    var ul = el('ul');
    ['complaints', 'credit', 'ratings'].forEach(function (k) {
      var s = data.sources[k], li = el('li'), a = el('a', null, s.name);
      a.href = s.url;
      a.rel = 'noopener';
      li.appendChild(a);
      li.appendChild(document.createTextNode(' · 기준일 ' + s.asOf));
      ul.appendChild(li);
    });
    return ul;
  }

  function detailRow(f, id) {
    var tr = el('tr', 'detail'), td = el('td'), box = el('div', 'det');
    tr.id = id;
    tr.hidden = !state.open[f.name];
    td.colSpan = COLS.length;
    box.appendChild(ratesPart(f));
    box.appendChild(complaintsPart(f));
    box.appendChild(ratingsPart(f));
    box.appendChild(section('출처', sourcesList()));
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
    var tr = el('tr', 'firm'), id = 'dtDet' + i, detail = detailRow(f, id);
    tr.tabIndex = 0;
    tr.setAttribute('aria-expanded', state.open[f.name] ? 'true' : 'false');
    tr.setAttribute('aria-controls', id);
    COLS.forEach(function (col) {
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
    var body = $('dtBody');
    clear(body);
    calc.sortFirms(data.firms, state.key, state.dir).forEach(function (f, i) {
      firmRow(f, i).forEach(function (r) { body.appendChild(r); });
    });
  }
  function drawFoot() {
    var foot = $('dtFoot'), tr = el('tr');
    clear(foot);
    COLS.forEach(function (col) {
      var td = el(col === 'name' ? 'th' : 'td');
      if (col === 'name') td.scope = 'row';
      put(td, medianValue(col));
      decorate(td, col);
      tr.appendChild(td);
    });
    foot.appendChild(tr);
  }
  function drawHead() {
    var ths = document.querySelectorAll('#dtTable thead th');
    Array.prototype.forEach.call(ths, function (th) {
      var col = th.getAttribute('data-col'), arr = th.querySelector('.arr');
      th.hidden = REPORT_COLS.indexOf(col) >= 0 && state.situations.indexOf('report') < 0;
      th.classList.toggle('dt-hi', hiCols().indexOf(col) >= 0);
      if (arr) th.querySelector('button').removeChild(arr);
      if (col !== state.key) { th.removeAttribute('aria-sort'); return; }
      th.setAttribute('aria-sort', state.dir === 'asc' ? 'ascending' : 'descending');
      th.querySelector('button').appendChild(el('span', 'arr', state.dir === 'asc' ? ' ↑' : ' ↓'));
    });
  }
  function draw() { drawHead(); drawBody(); drawFoot(); }

  function sortBy(key, dir) {
    state.key = key;
    state.dir = dir;
    var sel = $('dtSort'), listed = !!sel.querySelector('option[value="' + key + '"]');
    sel.value = listed && dir === 'asc' ? key : '';   /* the menu only names ascending orders */
    draw();
  }
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('#dtTable thead button'), function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-key');
        sortBy(key, key === state.key && state.dir === 'asc' ? 'desc' : 'asc');
      });
    });
    $('dtSort').addEventListener('change', function (e) { sortBy(e.target.value, 'asc'); });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="situation"]'), function (box) {
      box.addEventListener('change', function () {
        state.situations = Array.prototype.filter.call(document.querySelectorAll('input[name="situation"]'), function (b) { return b.checked; })
          .map(function (b) { return b.value; });
        draw();
      });
    });
  }

  function header() {
    var c = data.sources.complaints, last = c.quarters[c.quarters.length - 1];
    $('dtAsOf').textContent = '기준: 민원 ' + quarterLabel(last) + ' · 리포트 등급 ' + dateLabel(data.sources.ratings.asOf) + ' · 이자율 ' + dateLabel(data.sources.credit.asOf) + ' 확인';
    var stale = calc.staleSources(data.sources, new Date().toISOString().slice(0, 10));
    if (stale.length) {
      var oldest = stale.reduce(function (a, b) { return a.asOf < b.asOf ? a : b; });
      $('dtStale').textContent = '일부 자료가 오래됐어요(기준 ' + oldest.asOf + '). 최신 숫자는 아래 협회 공시에서 확인해 주세요.';
      $('dtStale').hidden = false;
    }
    var src = $('dtSources');
    clear(src);
    Array.prototype.forEach.call(sourcesList().childNodes, function (li) { src.appendChild(li.cloneNode(true)); });
    src.appendChild(el('li', null, '숫자를 옮긴 날: ' + data.copied));
  }

  function start() {
    if (!data || !calc || !$('dtTable')) {
      var b = $('dtBody');
      if (b) { var tr = el('tr'), td = el('td', null, '표를 불러오지 못했어요. 아래 협회 공시에서 같은 숫자를 볼 수 있어요.'); td.colSpan = COLS.length; tr.appendChild(td); b.appendChild(tr); }
      return;
    }
    header();
    wire();
    draw();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
