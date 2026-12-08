/* ROR Labs: the weekly goal and the streak.
   Stored on this device only: the Mondays (YYYY-MM-DD, in the site's zone) of the weeks in which the visitor did something,
   the best run, the badges earned, this week's goal, the goals of the last few weeks, and how many done items were deleted
   from the list this week (so deleting one does not empty the week). Nothing is sent anywhere.
   This part is pure: plain data in, new data out; nothing it is given is changed. */
(function (root) {
  'use strict';
  var ZONE = 'Asia/Seoul';
  var BADGES = [4, 12, 26, 52];
  var MAX_WEEKS = 60, MAX_PAST = 8, RECENT_WEEKS = 4, DAY_MS = 86400000;
  var AREAS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9'];
  /* the repeatable actions; ids start with "r-"; each source is recorded in docs/action-check-sources.md */
  var REPEATS = [
    { id: 'r-home-bp', area: 'M1', ko: '집에서 혈압 재어 기록하기', en: 'Take and log your blood pressure at home',
      org: '질병관리청 국가건강정보포털', url: 'https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6765' },
    { id: 'r-move', area: 'M1', ko: '숨이 약간 찰 만큼 걷거나 몸 움직이기', en: 'Walk or move until you breathe a little harder',
      org: '질병관리청 국가건강정보포털', url: 'https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6251' },
    { id: 'r-medicine-dates', area: 'M2', ko: '집에 있는 약의 사용기한 확인하기', en: 'Check the expiry dates on the medicine at home',
      org: '식품의약품안전처', url: 'https://www.mfds.go.kr/webzine/202012/sub02.html' },
    { id: 'r-tire-pressure', area: 'M3', ko: '차량 타이어 공기압 확인하기', en: 'Check your car tire pressure',
      org: '국토교통부 (정책브리핑)', url: 'https://www.korea.kr/multi/visualNewsView.do?newsId=148867011' },
    { id: 'r-dormant-assets', area: 'M4', ko: '내계좌 한눈에서 쓰지 않는 금융자산 조회하기', en: 'Look up your dormant financial accounts',
      org: '금융감독원 파인', url: 'https://fine.fss.or.kr/fine/main/contents.do?menuNo=900029' },
    { id: 'r-smoke-alarm', area: 'M5', ko: '화재경보기 배터리 점검하기', en: 'Check the battery in your smoke alarm',
      org: '소방청', url: 'https://www.nfa.go.kr/nfa/safetyinfo/residentialfire/residentialfire/' },
    { id: 'r-extinguisher-gauge', area: 'M5', ko: '소화기 압력게이지가 녹색인지 보기', en: 'Check that your extinguisher gauge is in the green',
      org: '소방청 (정책브리핑)', url: 'https://www.korea.kr/news/policyNewsView.do?newsId=148865819' },
    { id: 'r-password', area: 'M6', ko: '중요한 계정의 비밀번호 바꾸기', en: 'Change the password on an important account',
      org: '개인정보보호위원회 개인정보 포털', url: 'https://www.privacy.go.kr/front/contents/cntntsView.do?contsNo=77' },
    { id: 'r-pc-update', area: 'M6', ko: '컴퓨터 보안 업데이트 확인하기', en: 'Check your computer for security updates',
      org: '한국인터넷진흥원 보호나라', url: 'https://www.boho.or.kr/kr/bbs/view.do?searchCnd=1&bbsId=B0000127&searchWrd=%EC%88%98%EC%B9%99&menuNo=205021&pageIndex=2&categoryCode=&nttId=23909' },
    { id: 'r-kit-dates', area: 'M7', ko: '비상용품 유통기한 확인하기', en: 'Check the dates on your emergency supplies',
      org: '행정안전부 국민안전24', url: 'https://www.safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?category=stateOfEmergency&menuSn=4' },
    { id: 'r-alert-area', area: 'M7', ko: '안전디딤돌 재난문자 수신 지역 확인하기', en: 'Check the area your disaster alerts cover',
      org: '행정안전부', url: 'https://www.mois.go.kr/frt/bbs/type002/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000205&nttId=115121' },
    { id: 'r-time-together', area: 'M8', ko: '가족이나 친구와 시간 보내기', en: 'Spend time with family or a friend',
      org: '질병관리청 국가건강정보포털', url: 'https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6788' },
    { id: 'r-benefits', area: 'M9', ko: '정부24에서 내가 받을 수 있는 혜택 확인하기', en: 'Check which government benefits you can get',
      org: '행정안전부 정부24', url: 'https://plus.gov.kr/portal/benefitV2' }
  ];
  var DAY = /^\d{4}-\d{2}-\d{2}$/;

  function finite(v) { return typeof v === 'number' && isFinite(v); }
  function isDay(v) { return typeof v === 'string' && DAY.test(v); }
  function isId(v) { return typeof v === 'string' && v.length > 0; }
  function empty() { return { weeks: [], best: 0, badges: [], goal: null, past: [], kept: null }; }

  /* ---------------- dates */
  function dayIn(zone, t) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
  }
  function utcOf(day) { var p = day.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function addDays(day, n) { return new Date(utcOf(day) + n * DAY_MS).toISOString().slice(0, 10); }
  /* the Monday of the week that holds t, in the zone */
  function weekOf(t, zone) {
    var day = dayIn(zone || ZONE, t);
    return addDays(day, -((new Date(utcOf(day)).getUTCDay() + 6) % 7));
  }

  /* ---------------- shape */
  function uniqSorted(list) {
    return list.filter(function (x, i) { return list.indexOf(x) === i; }).sort();
  }
  function cleanWeeks(v) { return Array.isArray(v) ? uniqSorted(v.filter(isDay)).slice(-MAX_WEEKS) : []; }
  function cleanBadges(v) {
    return Array.isArray(v) ? uniqSorted(v.filter(function (b) { return BADGES.indexOf(b) > -1; })).sort(function (a, b) { return a - b; }) : [];
  }
  function cleanPast(v) {
    if (!Array.isArray(v)) return [];
    var seen = {}, out = [];
    v.forEach(function (p) {
      if (p && typeof p === 'object' && isDay(p.wk) && isId(p.id) && !seen[p.wk]) { seen[p.wk] = true; out.push({ wk: p.wk, id: p.id }); }
    });
    return out.sort(function (a, b) { return a.wk < b.wk ? -1 : a.wk > b.wk ? 1 : 0; }).slice(-MAX_PAST);
  }
  function cleanGoal(g) {
    if (!g || typeof g !== 'object' || !isDay(g.wk) || !isId(g.id)) return null;
    return { wk: g.wk, id: g.id, doneAt: finite(g.doneAt) && g.doneAt > 0 ? g.doneAt : 0,
      skipped: Array.isArray(g.skipped) ? g.skipped.filter(isId) : [] };
  }
  /* this week's fills that are no longer on the list: done items deleted this week, or a fill a restore replaced */
  function cleanKept(k) {
    if (!k || typeof k !== 'object' || !isDay(k.wk) || !finite(k.n) || k.n < 1) return null;
    return { wk: k.wk, n: Math.floor(k.n) };
  }
  /* whatever storage or a backup file holds → a streak record */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return empty();
    return { weeks: cleanWeeks(raw.weeks), best: finite(raw.best) && raw.best > 0 ? Math.floor(raw.best) : 0,
      badges: cleanBadges(raw.badges), goal: cleanGoal(raw.goal), past: cleanPast(raw.past), kept: cleanKept(raw.kept) };
  }
  function copyOf(s) { return normalize(s); }
  function assign(s, patch) { return Object.assign({}, s, patch); }

  /* ---------------- counting */
  function doneIn(x, wk, zone) { return !!x && x.done === true && finite(x.doneAt) && x.doneAt > 0 && weekOf(x.doneAt, zone) === wk; }
  function filled(s, list, wk, zone) {
    if (s.goal && s.goal.wk === wk && s.goal.doneAt > 0) return true;
    if (s.kept && s.kept.wk === wk && s.kept.n > 0) return true;
    return (list || []).some(function (x) { return doneIn(x, wk, zone); });
  }
  /* items about to leave the list: those done this week are counted in kept, so the week they filled stays filled */
  function keepDone(s, removed, now, zone) {
    var st = normalize(s), wk = weekOf(now, zone);
    var n = (Array.isArray(removed) ? removed : []).filter(function (x) { return doneIn(x, wk, zone); }).length;
    if (!n) return st;
    return assign(st, { kept: { wk: wk, n: (st.kept && st.kept.wk === wk ? st.kept.n : 0) + n } });
  }
  /* the run of consecutive weeks that ends at wk, or at the week before it when wk is not filled yet */
  function count(s, wk) {
    var has = {}; s.weeks.forEach(function (w) { has[w] = true; });
    var at = has[wk] ? wk : addDays(wk, -7), n = 0;
    while (has[at]) { n++; at = addDays(at, -7); }
    return n;
  }
  /* opts.keep (a restore or a device link): this week may be added but never taken away; a week it keeps is counted in kept */
  function settle(s, list, now, zone, opts) {
    var cur = weekOf(now, zone), base = copyOf(s), goal = base.goal, past = base.past, keep = !!(opts && opts.keep);
    var kept = base.kept && base.kept.wk === cur ? base.kept : null;
    var weeks = base.weeks.filter(function (w) { return w <= cur; });
    if (goal && goal.wk < cur) { past = cleanPast(past.concat([{ wk: goal.wk, id: goal.id }])); goal = null; }
    else if (goal && goal.wk > cur) goal = null;
    var i = weeks.indexOf(cur);
    var tmp = assign(base, { weeks: weeks, goal: goal, past: past, kept: kept });
    var on = filled(tmp, list, cur, zone);
    if (on && i < 0) weeks = weeks.concat([cur]);
    else if (!on && i > -1 && keep) kept = { wk: cur, n: 1 };
    else if (!on && i > -1) weeks = weeks.filter(function (w) { return w !== cur; });
    weeks = weeks.slice(-MAX_WEEKS);
    var next = assign(tmp, { weeks: weeks, kept: kept }), run = count(next, cur);
    var fresh = BADGES.filter(function (b) { return b <= run && base.badges.indexOf(b) < 0; });
    return { s: assign(next, { best: Math.max(base.best, run), badges: cleanBadges(base.badges.concat(fresh)) }), newBadges: fresh };
  }

  /* ---------------- the goal */
  function orderedAreas(top) {
    var first = (Array.isArray(top) ? top : []).filter(function (k) { return AREAS.indexOf(k) > -1; });
    return uniq(first.concat(AREAS));
  }
  function uniq(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }); }
  function repeatsInOrder(top, repeats) {
    var list = Array.isArray(repeats) ? repeats.filter(function (r) { return r && isId(r.id); }) : [], out = [];
    orderedAreas(top).forEach(function (k) { list.forEach(function (r) { if (r.area === k) out.push(r); }); });
    list.forEach(function (r) { if (out.indexOf(r) < 0) out.push(r); });
    return out;
  }
  function lastUsed(past, id) {
    var at = '';
    past.forEach(function (p) { if (p.id === id && p.wk > at) at = p.wk; });
    return at;
  }
  function pickGoal(s, top, repeats, wk) {
    var st = normalize(s), skipped = st.goal && st.goal.wk === wk ? st.goal.skipped : [];
    var current = st.goal && st.goal.wk === wk ? st.goal.id : '';
    var pool = repeatsInOrder(top, repeats).filter(function (r) { return skipped.indexOf(r.id) < 0; });
    var since = addDays(wk, -7 * RECENT_WEEKS);
    var fresh = pool.filter(function (r) { var at = lastUsed(st.past, r.id); return !(at >= since && at < wk); });
    if (fresh.length) return fresh[0].id;
    var best = null, bestAt = '';
    pool.forEach(function (r) {
      if (r.id === current) return;
      var at = lastUsed(st.past, r.id);
      if (!best || at < bestAt) { best = r; bestAt = at; }
    });
    return best ? best.id : null;
  }
  function offered(repeats, id) { return Array.isArray(repeats) && repeats.some(function (r) { return r && r.id === id; }); }
  /* a goal of this week stays; an open one whose id is no longer offered is picked again (a done one stays: its week is filled) */
  function ensureGoal(s, top, repeats, wk) {
    var st = normalize(s), mine = st.goal && st.goal.wk === wk ? st.goal : null;
    if (mine && (mine.doneAt > 0 || offered(repeats, mine.id))) return s;
    var id = pickGoal(st, top, repeats, wk);
    return id ? assign(st, { goal: { wk: wk, id: id, doneAt: 0, skipped: mine ? mine.skipped : [] } }) : s;
  }
  function swapGoal(s, top, repeats, wk) {
    var st = normalize(s);
    if (!st.goal || st.goal.wk !== wk) return s;
    var skipped = st.goal.skipped.concat([st.goal.id]);
    var id = pickGoal(assign(st, { goal: assign(st.goal, { skipped: skipped }) }), top, repeats, wk);
    if (!id || id === st.goal.id) return s;
    return assign(st, { goal: { wk: wk, id: id, doneAt: 0, skipped: skipped } });
  }
  function markGoal(s, done, now) {
    var st = normalize(s);
    if (!st.goal) return s;
    return assign(st, { goal: assign(st.goal, { doneAt: done ? now : 0 }) });
  }

  /* ---------------- two copies of the record (this device and a backup file) */
  function mergeKept(a, b) {
    if (!a || !b) return a || b;
    if (a.wk !== b.wk) return a.wk > b.wk ? a : b;
    return a.n >= b.n ? a : b;
  }
  function merge(a, b) {
    var x = normalize(a), y = normalize(b), goal;
    var past = cleanPast(y.past.concat(x.past));
    if (!x.goal || !y.goal) goal = x.goal || y.goal;
    else if (x.goal.wk === y.goal.wk) goal = y.goal.doneAt > 0 && !(x.goal.doneAt > 0) ? y.goal : x.goal;
    else goal = x.goal.wk > y.goal.wk ? x.goal : y.goal;
    return { weeks: cleanWeeks(x.weeks.concat(y.weeks)), best: Math.max(x.best, y.best), badges: cleanBadges(x.badges.concat(y.badges)),
      goal: goal, past: past, kept: mergeKept(x.kept, y.kept) };
  }

  var API = { ZONE: ZONE, BADGES: BADGES, REPEATS: REPEATS, weekOf: weekOf, normalize: normalize, filled: filled, keepDone: keepDone, count: count, settle: settle,
    pickGoal: pickGoal, ensureGoal: ensureGoal, swapGoal: swapGoal, markGoal: markGoal, merge: merge };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  /* ================= page part =================
     Runs after ror-onboard.js and before ror-actions.js and ror-week.js. Keeps the record in localStorage['ror-streak'];
     the only way it leaves this device is inside backupData() (the backup file and the encrypted locked copy). */
  var doc = root.document, R = root.RORLabs;
  if (!doc || !R || !R._) { root.RORStreak = API; return; }
  var I = R._, KEY = 'ror-streak';
  var KO = /^ko/i.test((doc.documentElement && doc.documentElement.lang) || '') ||
    /[가-힣]/.test(((doc.querySelector && doc.querySelector('.hero h1')) || {}).textContent || '');
  var WORDS = {
    ko: { run: function (n) { return '연속 ' + n + '주'; }, best: function (n) { return '가장 길었던 기록 ' + n + '주'; },
      badge: function (b) { return b + '주 배지'; }, earned: function (b) { return '연속 ' + b + '주! ' + b + '주 배지를 받았어요'; },
      gone: '이번 주 목표를 했어요' },
    en: { run: function (n) { return n + '-week streak'; }, best: function (n) { return 'Longest: ' + n + (n === 1 ? ' week' : ' weeks'); },
      badge: function (b) { return b + '-week badge'; }, earned: function (b) { return b + ' weeks in a row! You earned the ' + b + '-week badge.'; },
      gone: 'You did this week’s goal' }
  };

  function stored() { return normalize(I.ls(KEY)); }
  function list() { return (I.state && Array.isArray(I.state.list)) ? I.state.list : []; }
  function wkNow() { return weekOf(Date.now()); }
  /* writes only when the record really changed. A quiet save (a page load rolling the week over, a goal picked for the
     summary) does not wake the locked copy; the next change the visitor makes sends it all. */
  function save(s, quiet) {
    var next = normalize(s);
    if (JSON.stringify(next) === JSON.stringify(stored())) return;
    I.ls(KEY, next);
    if (!quiet && root.RORKeep && typeof root.RORKeep.changed === 'function') root.RORKeep.changed();
  }
  /* settle against the list, save, and cheer each badge reached for the first time.
     o.keep: a restore (this week is never taken away); o.quiet: no change by the visitor */
  function settleSave(s, items, o) {
    o = o || {};
    var r = settle(s, items || list(), Date.now(), undefined, { keep: !!o.keep });
    save(r.s, !!o.quiet);
    r.newBadges.forEach(function (b) { if (I.toast) I.toast((KO ? WORDS.ko : WORDS.en).earned(b)); });
    return r.s;
  }
  function repeatOf(id) { return REPEATS.filter(function (r) { return r.id === id; })[0] || null; }
  /* a goal done this week whose action is no longer offered: the card still shows, with no source, and "아직이에요" picks again */
  function standIn(id) { return { id: id, area: '', ko: WORDS.ko.gone, en: WORDS.en.gone, org: '', url: '' }; }

  function get() { return stored(); }
  /* a restore or a device link: the records are joined, and this week is never taken away */
  function adopt(raw) {
    if (raw === undefined || raw === null) return;
    settleSave(merge(stored(), normalize(raw)), null, { keep: true });
  }
  /* opts.removed: items deleted from the list (one done this week keeps the week filled);
     opts.keep: the list came from a restore; opts.quiet: the list was only read on page load */
  function onListChange(items, opts) {
    var o = opts || {}, s = o.removed ? keepDone(stored(), o.removed, Date.now()) : stored();
    settleSave(s, items, o);
  }
  /* this week's goal: settle first (last week's goal goes into past), then pick one if there is none yet */
  function goal(top) {
    var wk = wkNow(), s = settleSave(stored(), null, { quiet: true });
    s = ensureGoal(s, top, REPEATS, wk);
    save(s, true);
    var g = s.goal && s.goal.wk === wk ? s.goal : null, rep = g ? repeatOf(g.id) || (g.doneAt > 0 ? standIn(g.id) : null) : null;
    if (!rep) return null;
    return { repeat: rep, done: g.doneAt > 0, filled: filled(s, list(), wk), count: count(s, wk) };
  }
  function setGoal(done) {
    var s = settleSave(stored());
    if (s.goal && s.goal.wk === wkNow()) settleSave(markGoal(s, done, Date.now()));
  }
  function swap(top) { settleSave(swapGoal(settleSave(stored()), top, REPEATS, wkNow())); }
  function line(ko) {
    var w = ko ? WORDS.ko : WORDS.en, s = settle(stored(), list(), Date.now()).s;
    return [w.run(count(s, wkNow())), w.best(s.best)].concat(s.badges.length ? [s.badges.map(w.badge).join(', ')] : []).join(' · ');
  }

  root.RORStreak = Object.assign({}, API, { get: get, adopt: adopt, onListChange: onListChange, goal: goal,
    markGoal: setGoal, swapGoal: swap, line: line });
  settleSave(stored(), null, { quiet: true });
})(typeof window !== 'undefined' ? window : globalThis);
