/* ROR Labs — the operator's page for visit counts (visits-admin.html). Reads /api/visits/admin with the operator key. */
(function () {
  'use strict';
  var WHY = { 403: '키가 맞지 않습니다.', 429: '너무 여러 번 시도했습니다. 한 시간 뒤에 다시 해 보세요.' };
  var msg = document.getElementById('msg');
  function el(tag, words) { var e = document.createElement(tag); if (words != null) e.textContent = words; return e; }
  function n(x) { return x == null ? '–' : Number(x).toLocaleString('ko-KR'); }
  function pct(x) { return x == null ? '–' : Math.round(x * 1000) / 10 + '%'; }
  function row(table, cells, head) { var tr = el('tr'); cells.forEach(function (c) { tr.appendChild(el(head ? 'th' : 'td', c)); }); table.appendChild(tr); }
  function card(box, value, words) { var d = el('div'); d.className = 'adm-num'; d.appendChild(el('b', value)); d.appendChild(el('span', words)); box.appendChild(d); }

  function show(r) {
    var months = r.months || [], last = months[months.length - 1] || null;
    var done = months.filter(function (m) { return m.complete; });
    var prev = done[done.length - 1] || null;
    var nums = document.getElementById('nums'); nums.textContent = '';
    card(nums, last ? n(last.active) : '0', '이번 달 방문자 (' + (last ? last.month : r.today.slice(0, 7)) + ')');
    card(nums, last ? n(last.avgDaily) : '–', '이번 달 하루 평균 방문자');
    card(nums, prev ? n(prev.active) : '–', '지난달 방문자' + (prev ? ' (' + prev.month + ')' : ''));
    card(nums, prev ? pct(prev.stickiness) : '–', '지난달 하루 평균 ÷ 달 방문자 (DAU/MAU)');
    card(nums, prev ? pct(prev.retention) : '–', '지난달 새로 온 사람 중 이번 달 다시 온 비율');

    var mt = document.getElementById('months'); mt.textContent = '';
    row(mt, ['달', '방문자', '새로 온 사람', '앱에서', '하루 평균', 'DAU/MAU', '다음 달 다시 온 비율'], true);
    months.slice().reverse().forEach(function (m) {
      row(mt, [m.month + (m.complete ? '' : ' (진행 중)'), n(m.active), n(m.fresh), n(m.app), n(m.avgDaily), pct(m.stickiness),
        m.retention == null ? '–' : pct(m.retention) + ' (' + n(m.returnedNextMonth) + '/' + n(m.cohort) + ')']);
    });
    var dt = document.getElementById('days'); dt.textContent = '';
    row(dt, ['날', '방문자', '새로 온 사람', '앱에서'], true);
    (r.days || []).forEach(function (d) { row(dt, [d.day, n(d.active), n(d.fresh), n(d.app)]); });

    document.getElementById('how').textContent =
      '세는 방법: 브라우저가 자기 기기에 "마지막으로 센 날"과 "처음 온 달" 두 날짜만 기억하고, 하루에 한 번 "오늘 방문"을 보냅니다. ' +
      '서버는 날과 달의 합계만 더하고, 누구인지 알 수 있는 값(ID, 쿠키, 주소)은 남기지 않습니다. ' +
      '그래서 추정치입니다. 브라우저 기록을 지우거나, 사생활 보호 창이나 다른 기기·브라우저로 오면 다른 사람으로 셉니다. 추적 거부(GPC·DNT)를 켠 브라우저는 세지 않습니다. ' +
      '한 주소에서 하루 ' + n(r.capPerAddress) + '번이 넘는 방문은 세지 않습니다. 날짜는 ' + r.timezone + ' 기준입니다. ' +
      '"다음 달 다시 온 비율"은 그 달에 처음 온 사람 중 다음 달에 한 번이라도 다시 온 사람의 비율이고, 다음 달이 진행 중이면 지금까지의 값입니다.';
    document.getElementById('panel').hidden = false;
  }

  document.getElementById('keyForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var key = document.getElementById('key').value;
    msg.textContent = '불러오는 중…';
    fetch('/api/visits/admin', { cache: 'no-store', headers: { 'X-Admin-Key': key } })
      .then(function (r) { if (!r.ok) throw new Error(WHY[r.status] || '서버가 ' + r.status + '(으)로 답했습니다.'); return r.json(); })
      .then(function (r) { msg.textContent = ''; show(r); })
      .catch(function (err) { msg.textContent = err.message; });
  });
})();
