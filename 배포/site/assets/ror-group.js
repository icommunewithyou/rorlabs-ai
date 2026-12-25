/* ROR Labs — 그룹 동향: the index of a group of people on the first page, chosen by life stage, 시·도 and job group.
   The server gives a group only when 50 people or more are in it (api/cohort-groups.js). The page asks once, naming the
   country only, and gets every open group; which one is looked at and the visitor's place in it stay on this device.
   Until a group is open the card says when it opens: beside the page's sample numbers at first, beside dashes once the
   visitor has chosen a group, so a sample is never taken for the group asked about.
   The pure functions are exported for node tests. */
(function (root) {
  'use strict';
  var MIN_GROUP = 50, DECILES = 9, MIDDLE = 4, RETRY_MS = 60 * 1000;
  var STAGES = { '10-19': 'teen', '20-29': 'young', '30-39': 'young', '40-49': 'middle', '50-59': 'mature', '60-69': 'old', '70+': 'old' };
  var STAGE_NAMES = [['teen', '청소년기 (15~19세)'], ['young', '청년기 (20~39세)'], ['middle', '중년기 (40~49세)'], ['mature', '장년기 (50~59세)'], ['old', '노년기 (60세 이상)']];
  /* in the order of the answers to "하는 일은?" (OCC_GROUP in the engine) */
  var OCCS = ['office', 'professional', 'it', 'sales', 'education', 'care', 'field', 'driving', 'self', 'public', 'creative', 'student', 'home', 'jobless', 'retired'];

  function number(v) { return typeof v === 'number' && isFinite(v); }
  function keyOf(c) { return [c.stage, c.region, c.occ].join('|'); }
  /* the chosen group, or null when it is not open */
  function groupOf(groups, choice) {
    var k = keyOf(choice), g = groups && Object.prototype.hasOwnProperty.call(groups, k) ? groups[k] : null;
    return g && number(g.n) && g.n >= MIN_GROUP && Array.isArray(g.q) && g.q.length === DECILES && g.q.every(number) ? g : null;
  }
  /* which tenth of the group an index falls in, counted from the nearer end. A lower index is safer. */
  function placeOf(index, q) {
    if (!number(index)) return null;
    var tenth = q.filter(function (v) { return v < index; }).length + 1, safe = tenth <= MIDDLE + 1;
    return { safe: safe, pct: (safe ? tenth : DECILES + 2 - tenth) * 10 };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { groupOf: groupOf, placeOf: placeOf, STAGES: STAGES, OCCS: OCCS }; return; }

  var I = root.RORLabs && root.RORLabs._, E = root.ROREngine, doc = root.document;
  var at = function (id) { return doc.getElementById(id); };
  if (!I || !E || !doc || !at('grpRows')) return;
  var cells = at('grpRows').querySelectorAll('b'), note = at('grpNote'), selects = { stage: at('grpStage'), region: at('grpRegion'), occ: at('grpOcc') };
  var sample = Array.prototype.map.call(cells, function (c) { return c.textContent; }), sampleNote = note.textContent, NONE = ['–', '–', '–'];
  var T = {
    people: function (n) { return '약 ' + n.toLocaleString('ko-KR') + '명'; },
    index: function (v) { return '지수 ' + Math.round(v); },
    place: function (p) { return (p.safe ? '안전한' : '위험한') + ' 쪽 ' + p.pct + '% 안'; },
    unanswered: '질문에 답하면 보여요',
    open: '50명 이상 모인 그룹의 통계예요. 법·제도 답은 빼고 계산한 지수로 비교해요. 어떤 그룹을 골랐는지와 내 위치는 내 기기에만 있어요.',
    small: '이 그룹은 아직 50명이 안 됐어요. 50명 이상 모이면 확인할 수 있어요.',
    failed: '그룹 통계를 불러오지 못했어요. 잠시 뒤 다시 골라 주세요.',
    sample: ' 지금 보이는 숫자는 예시예요.'
  };
  var groups = null, asked = null, failed = false, retryAt = 0, chosen = false;

  function fill(select, list) {
    list.forEach(function (o) { var e = doc.createElement('option'); e.value = o[0]; e.textContent = o[1]; select.appendChild(e); });
  }
  /* what the server keeps of this visitor (the engine decides what that is), so like is compared with like */
  function mine() {
    var s = I.state, r = s.r2 || s.r1;
    return s.s1 && r ? E.serverPayload('', s.s1, r) : null;
  }
  function show(values, words) {
    values.forEach(function (v, i) { cells[i].textContent = v; });
    note.textContent = words;
  }
  function draw() {
    var me = mine();
    if (!chosen) selects.stage.value = me ? STAGES[me.cohort_key.age_band] : '';
    ask(me ? me.cohort_key.country : 'KR');
    var g = groupOf(groups, { stage: selects.stage.value, region: selects.region.value, occ: selects.occ.value });
    if (g) { var p = me && placeOf(me.index_total, g.q); return show([T.people(g.n), T.index(g.q[MIDDLE]), p ? T.place(p) : T.unanswered], T.open); }
    var words = failed ? T.failed : groups ? T.small : null;
    if (chosen) show(NONE, words || sampleNote.replace(T.sample, ''));
    else show(sample, words ? words + T.sample : sampleNote);
  }
  /* asked once per country; a request that fails is tried again on a later draw, a minute on at the earliest */
  function ask(country) {
    if (asked === country || Date.now() < retryAt) return;
    asked = country; groups = null; failed = false;
    I.api('/cohort/groups?country=' + encodeURIComponent(country), null, 'GET').then(function (r) {
      if (asked !== country) return;
      if (!r || !r.groups || typeof r.groups !== 'object') throw new Error('groups');
      groups = r.groups; draw();
    }).catch(function () { if (asked === country) { asked = null; failed = true; retryAt = Date.now() + RETRY_MS; draw(); } });
  }
  fill(selects.stage, STAGE_NAMES);
  fill(selects.region, Object.keys(E.KR_REGIONS).map(function (r) { return [r, r]; }));
  fill(selects.occ, OCCS.map(function (o, i) { return [o, I.T.q[2].o[i]]; }));
  Object.keys(selects).forEach(function (k) {
    selects[k].onchange = function () { chosen = true; note.setAttribute('aria-live', 'polite'); draw(); };
  });
  doc.addEventListener('ror:score', draw);
  draw();
})(typeof window !== 'undefined' ? window : globalThis);
