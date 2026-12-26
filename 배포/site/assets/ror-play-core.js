/* ROR Labs: 오늘의 촉 (play.html), the rules. Pure: no page, no storage, and no clock of its own (the time is passed in).
   One day has five questions, the same for everyone that day in Korea. A "slide" asks a share from 0 to 100, a "duel" asks
   which of two yearly counts is larger. A year goes once through the whole bank in a shuffled order, so a question does not
   come back within the year. Stars add up to a rank from 18급 to 9단, and every calendar year keeps its own line (stars,
   slides answered, how far off they were): the game is meant to be played for years, not finished. Every answer stays in
   the record day by day, to be looked back at over a month, half a year, a year or any period (내 기록). */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.RORPlayCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KST_MS = 9 * 3600000, DAY_MS = 86400000;
  var SET = ['slide', 'duel', 'slide', 'duel', 'slide'];
  var SLIDE_STARS = [[3, 3], [8, 2], [15, 1]];   /* within 3 points: 3 stars, within 8: 2, within 15: 1 */
  var DUEL_MIN = 1.3, DUEL_MAX = 40, DUEL_HARD = 3;   /* a pair closer than 1.3 times is a coin toss, wider than 40 is no question */
  var KUP = 18, DAN = 9, LAST = KUP + DAN - 1;
  /* the order of a year: the same subject (asked of another group) stays this many share questions away, and a count
     stays this many pairs away */
  var SLIDE_GAP = 30, DUEL_GAP = 3, SLIDES_A_DAY = 3, DUELS_A_DAY = 2;
  var SPANS = { '1m': 1, '6m': 6, '1y': 12 };
  /* the season: a year earns its own 단 once this many days are played, by the mean miss of its slides in points.
     A mean miss of 17 or less is 2단, 13 or less 3단 ... 3 or less 9단. Always guessing 50 misses by about 21: 1단 */
  var SEASON_DAYS = 20, SEASON_STEPS = [17, 13, 10, 8, 6.5, 5, 4, 3];
  /* about ten years of days are kept in full (five answers a day); the yearly lines go on after that */
  var KEEP_DAYS = 3660, KEEP_YEARS = 120, DAY_KEY = /^\d{4}-\d{2}-\d{2}$/, YEAR_KEY = /^\d{4}$/, STAT_ID = /^s-[a-z0-9-]+$/;
  /* 연승 도전 has no end to a day, so its answers are kept up to a number a day and a number in all */
  var RUNS_A_DAY = 200, RUNS_KEPT = 6000;

  function dayKey(now) { return new Date(now + KST_MS).toISOString().slice(0, 10); }
  function dayBefore(key) { return new Date(Date.parse(key + 'T00:00:00Z') - DAY_MS).toISOString().slice(0, 10); }
  function dayAfter(key) { return new Date(Date.parse(key + 'T00:00:00Z') + DAY_MS).toISOString().slice(0, 10); }
  function dayOfYear(key) { return Math.round((Date.parse(key + 'T00:00:00Z') - Date.parse(key.slice(0, 4) + '-01-01T00:00:00Z')) / DAY_MS); }

  /* a small seeded generator (xmur3 + mulberry32): the same text gives the same numbers on every device */
  function rng(text) {
    var h = 1779033703 ^ text.length, i;
    for (i = 0; i < text.length; i += 1) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    var a = (Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffled(list, rand) {
    var out = list.slice(), i, j, keep;
    for (i = out.length - 1; i > 0; i -= 1) { j = Math.floor(rand() * (i + 1)); keep = out[i]; out[i] = out[j]; out[j] = keep; }
    return out;
  }

  function slidePool(stats) { return stats.filter(function (s) { return s.measure === 'share' && s.unit === '%' && s.dim === null; }); }
  /* yearly counts that stand alone: one that holds others (dim) would make a pair with its own part */
  function duelPool(stats) { return stats.filter(function (s) { return s.measure === 'count-year' && s.dim === null && s.value > 0 && s.text.indexOf('한 해') >= 0; }); }
  function ratio(a, b) { return Math.max(a.value, b.value) / Math.min(a.value, b.value); }
  function fair(a, b) { var r = ratio(a, b); return a.id !== b.id && r >= DUEL_MIN && r <= DUEL_MAX; }

  /* the first fair pair in the given order that uses no statistic twice */
  function pairFrom(order, used) {
    var i, j;
    for (i = 0; i < order.length; i += 1) {
      if (used[order[i].id]) continue;
      for (j = i + 1; j < order.length; j += 1) {
        if (!used[order[j].id] && fair(order[i], order[j])) return [order[i], order[j]];
      }
    }
    return null;
  }

  /* the list again, so that no two entries closer than gap places share a key (as far as the list allows) */
  function spread(list, keysOf, gap) {
    var left = list.slice(), out = [], recent = [], i, at;
    function clashes(item) {
      var keys = keysOf(item);
      return recent.some(function (old) { return keys.some(function (k) { return old.indexOf(k) >= 0; }); });
    }
    while (left.length) {
      at = 0;
      for (i = 0; i < left.length; i += 1) { if (!clashes(left[i])) { at = i; break; } }
      out.push(left[at]);
      recent.push(keysOf(left[at]));
      if (recent.length > gap) recent.shift();
      left.splice(at, 1);
    }
    return out;
  }
  function topicOf(s) { return s.topic || s.id; }
  function fairPairs(pool) {
    var out = [], i, j;
    for (i = 0; i < pool.length; i += 1) for (j = i + 1; j < pool.length; j += 1) { if (fair(pool[i], pool[j])) out.push([pool[i], pool[j]]); }
    return out;
  }
  /* a statistic can carry the first year it is asked in (since) and the last (until): one added or taken away in
     the middle of a year then leaves the days of that year as they were */
  function inYear(year) { return function (s) { return !(s.since > year) && !(s.until < year); }; }
  /* the order of one year: every share question once and every fair pair once, shuffled by the year alone */
  var kept = { stats: null, year: null, slides: null, pairs: null };
  function yearOrder(stats, year) {
    var slides, duels, topics = {};
    if (kept.stats === stats && kept.year === year) return kept;
    slides = slidePool(stats).filter(inYear(Number(year))); duels = duelPool(stats).filter(inYear(Number(year)));
    slides.forEach(function (s) { topics[topicOf(s)] = true; });
    kept = {
      stats: stats, year: year,
      slides: spread(shuffled(slides, rng('play:' + year + ':slides')), function (s) { return [topicOf(s)]; }, Math.min(SLIDE_GAP, Object.keys(topics).length - 1)),
      pairs: spread(shuffled(fairPairs(duels), rng('play:' + year + ':pairs')), function (p) { return [p[0].id, p[1].id]; }, Math.min(DUEL_GAP, Math.floor(duels.length / 2) - 1))
    };
    return kept;
  }
  /* the next entry of a round list from the given place on that uses nothing the day has used already */
  function nextFree(list, from, idsOf, used) {
    var i, item;
    for (i = 0; i < list.length; i += 1) {
      item = list[(from + i) % list.length];
      if (!idsOf(item).some(function (id) { return used[id]; })) return item;
    }
    return list[from % list.length];
  }

  function dailySet(stats, key) {
    var order = yearOrder(stats, key.slice(0, 4)), day = dayOfYear(key), rand = rng('play:' + key);
    var used = {}, out = [], slideAt = 0, pairAt = 0;
    SET.forEach(function (type) {
      var s, pair;
      if (type === 'slide') {
        s = nextFree(order.slides, day * SLIDES_A_DAY + slideAt, function (x) { return [x.id]; }, used);
        slideAt += 1;
        used[s.id] = true;
        out.push({ type: 'slide', id: s.id });
        return;
      }
      pair = nextFree(order.pairs, day * DUELS_A_DAY + pairAt, function (p) { return [p[0].id, p[1].id]; }, used);
      pairAt += 1;
      used[pair[0].id] = used[pair[1].id] = true;
      out.push(rand() < 0.5 ? { type: 'duel', a: pair[0].id, b: pair[1].id } : { type: 'duel', a: pair[1].id, b: pair[0].id });
    });
    return out;
  }

  /* the question after the given answers of that day: the day's set in order. Only when the statistics changed since
     those answers were given (a release in the middle of a day) can the set hold one already answered; its place is then
     taken by another of the same kind that the day neither asked nor will ask */
  function questionAfter(stats, key, done) {
    var set = dailySet(stats, key), q = set[done.length], seen = {}, taken = {}, rand, free, pair;
    done.forEach(function (a) { if (a.t === 's') seen[a.id] = true; else seen[a.a] = seen[a.b] = true; });
    if (q.type === 'slide' ? !seen[q.id] : !seen[q.a] && !seen[q.b]) return q;
    Object.keys(seen).forEach(function (id) { taken[id] = true; });
    set.forEach(function (x) { if (x.type === 'slide') taken[x.id] = true; else taken[x.a] = taken[x.b] = true; });
    rand = rng('play:' + key + ':again:' + done.length);
    if (q.type === 'slide') {
      free = shuffled(slidePool(stats), rand).filter(function (s) { return !taken[s.id]; })[0];
      return free ? { type: 'slide', id: free.id } : q;
    }
    pair = pairFrom(shuffled(duelPool(stats), rand), taken);
    return pair ? { type: 'duel', a: pair[0].id, b: pair[1].id } : q;
  }

  /* 연승 도전: any fair pair, never the pair just shown */
  function nextDuel(stats, rand, last) {
    var used = {}, pair;
    if (last) used[last.a] = used[last.b] = true;
    pair = pairFrom(shuffled(duelPool(stats), rand), used);
    return rand() < 0.5 ? { type: 'duel', a: pair[0].id, b: pair[1].id } : { type: 'duel', a: pair[1].id, b: pair[0].id };
  }

  function round1(n) { return Math.round(n * 10) / 10; }
  function scoreSlide(guess, value) {
    var diff = round1(Math.abs(guess - value)), stars = 0, i;
    for (i = 0; i < SLIDE_STARS.length; i += 1) { if (diff <= SLIDE_STARS[i][0]) { stars = SLIDE_STARS[i][1]; break; } }
    return { diff: diff, over: guess > value, stars: stars };
  }
  function scoreDuel(pick, a, b) {
    var larger = a.value >= b.value ? 'a' : 'b', right = pick === larger, r = ratio(a, b);
    return { right: right, larger: larger, times: r, stars: right ? (r < DUEL_HARD ? 3 : 2) : 0 };
  }

  /* ranks: 18급 up to 1급, then 1단 up to 9단. A 급 step is 8, 12, 16 ... stars (about three months of days in all);
     a 단 step is 300, 450, 600 ... (years). After 9단 the yearly lines go on. */
  function stepNeed(index) { return index < KUP - 1 ? 8 + 4 * index : 300 + 150 * (index - (KUP - 1)); }
  function rankName(index) { return index < KUP ? (KUP - index) + '급' : (index - KUP + 1) + '단'; }
  function rankOf(stars) {
    var index = 0, left = Math.max(0, Math.floor(stars) || 0);
    while (index < LAST && left >= stepNeed(index)) { left -= stepNeed(index); index += 1; }
    return index === LAST
      ? { index: index, name: rankName(index), next: null, into: left, need: 0 }
      : { index: index, name: rankName(index), next: rankName(index + 1), into: left, need: stepNeed(index) };
  }

  /* every rank with the stars it takes to stand on it, the lowest first (게임 안내 shows the way up) */
  function ladder() {
    var out = [], total = 0, i;
    for (i = 0; i <= LAST; i += 1) { out.push({ name: rankName(i), stars: total }); total += stepNeed(i); }
    return out;
  }
  /* the numbers a player is told (게임 안내), as copies: the guide reads them here so it cannot say another number */
  var RULES = {
    slideStars: SLIDE_STARS.map(function (p) { return p.slice(); }), duelHard: DUEL_HARD, slidesADay: SLIDES_A_DAY, duelsADay: DUELS_A_DAY,
    starsADay: SET.length * 3, seasonDays: SEASON_DAYS, seasonSteps: SEASON_STEPS.slice()
  };

  /* ---------------- the record: what one device keeps. Read back as untrusted text, so every part is checked */
  function emptyRecord() { return { v: 1, stars: 0, streak: 0, lastDone: null, best: 0, days: {}, runs: {}, years: {} }; }
  function count(n, max) { return Number.isInteger(n) && n >= 0 && n <= max ? n : 0; }
  function fits(pattern, v) { return typeof v === 'string' && pattern.test(v); }
  function cleanAnswer(x) {
    if (!x || typeof x !== 'object') return null;
    if (x.t === 's' && fits(STAT_ID, x.id) && Number.isInteger(x.g) && x.g >= 0 && x.g <= 100) {
      /* v: the share the guess was scored against, kept because next year's statistics will say something else */
      return Object.assign({ t: 's', id: x.id, g: x.g, s: count(x.s, 3) }, typeof x.v === 'number' && x.v >= 0 && x.v <= 100 ? { v: round1(x.v) } : {});
    }
    if (x.t === 'd' && fits(STAT_ID, x.a) && fits(STAT_ID, x.b) && (x.p === 'a' || x.p === 'b')) return { t: 'd', a: x.a, b: x.b, p: x.p, s: count(x.s, 3) };
    return null;
  }
  function cleanDays(days) {
    var out = {};
    if (!days || typeof days !== 'object') return out;
    Object.keys(days).filter(function (k) { return DAY_KEY.test(k); }).sort().slice(-KEEP_DAYS).forEach(function (k) {
      var list = Array.isArray(days[k]) ? days[k].slice(0, SET.length).map(cleanAnswer) : [];
      if (list.indexOf(null) < 0 && list.length) out[k] = list;
    });
    return out;
  }
  /* 연승 도전: the pairs answered, by day (s: 1 right, 0 wrong). The newest days are kept whole until the number
     kept in all is reached; the days before that are let go */
  function cleanRuns(runs) {
    var out = {}, total = 0, full = false;
    if (!runs || typeof runs !== 'object') return out;
    Object.keys(runs).filter(function (k) { return DAY_KEY.test(k); }).sort().slice(-KEEP_DAYS).reverse().forEach(function (k) {
      var list = Array.isArray(runs[k]) ? runs[k].slice(0, RUNS_A_DAY).map(cleanAnswer).filter(function (a) { return a && a.t === 'd'; }) : [];
      if (full || !list.length) return;
      if (total + list.length > RUNS_KEPT) { full = true; return; }
      total += list.length;
      out[k] = list;
    });
    return out;
  }
  /* a year's line: stars, days closed, slides answered and the sum of their misses in tenths of a point */
  function cleanYears(years) {
    var out = {};
    if (!years || typeof years !== 'object') return out;
    Object.keys(years).filter(function (k) { return YEAR_KEY.test(k); }).sort().slice(-KEEP_YEARS).forEach(function (k) {
      var y = years[k] && typeof years[k] === 'object' ? years[k] : {};
      out[k] = { stars: count(y.stars, 1e6), days: count(y.days, 366), slides: count(y.slides, 1e5), off: count(y.off, 1e8) };
    });
    return out;
  }
  function read(text) {
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return emptyRecord(); }
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return emptyRecord();
    return {
      v: 1, stars: count(raw.stars, 1e7), streak: count(raw.streak, 1e5), best: count(raw.best, 1e5),
      lastDone: fits(DAY_KEY, raw.lastDone) ? raw.lastDone : null, days: cleanDays(raw.days), runs: cleanRuns(raw.runs), years: cleanYears(raw.years)
    };
  }

  /* stored text written by a later version of this page: it must not be read as empty and then written over */
  function isNewer(text) {
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return false; }
    return !!raw && typeof raw === 'object' && Number.isInteger(raw.v) && raw.v > 1;
  }

  function answersOf(record, key) { return record.days[key] || []; }
  function isDone(record, key) { return answersOf(record, key).length >= SET.length; }
  function streakNow(record, key) { return record.lastDone === key || record.lastDone === dayBefore(key) ? record.streak : 0; }

  /* a new record with one more answer of that day; the fifth answer closes the day and moves the streak.
     miss: for a slide, how far the guess was from the real share (points), kept in the year's line */
  function withAnswer(record, key, answer, miss) {
    var list = answersOf(record, key);
    if (list.length >= SET.length) return record;
    var days = {}, years = Object.assign({}, record.years), yk = key.slice(0, 4);
    /* a day later than this one (the clock was ahead once) is dropped, so it cannot push this day out of the days kept */
    Object.keys(record.days).forEach(function (k) { if (k <= key) days[k] = record.days[k]; });
    var y = Object.assign({ stars: 0, days: 0, slides: 0, off: 0 }, years[yk]);
    var next = Object.assign({}, record, { stars: record.stars + answer.s });
    days[key] = list.concat([answer]);
    y.stars += answer.s;
    if (answer.t === 's') { y.slides += 1; y.off += Math.round((miss || 0) * 10); }
    if (days[key].length === SET.length) {
      next.streak = record.lastDone === dayBefore(key) ? record.streak + 1 : 1;
      next.lastDone = key;
      y.days += 1;
    }
    years[yk] = y;
    next.days = cleanDays(days);
    next.years = cleanYears(years);
    return next;
  }
  /* the years played, oldest first: { year, stars, days, miss } where miss is the mean miss of that year's slides or null */
  function rings(record) {
    return Object.keys(record.years).sort().map(function (k) {
      var y = record.years[k];
      return { year: Number(k), stars: y.stars, days: y.days, miss: y.slides ? round1(y.off / 10 / y.slides) : null };
    });
  }
  /* the season of one year's line (as rings gives it): its 단 or null while the year is too thin, the days still to play
     for one, and the mean miss that the next 단 asks for */
  function seasonOf(line) {
    var ready = line.days >= SEASON_DAYS && line.miss !== null && line.miss !== undefined, dan = null;
    if (ready) dan = 1 + SEASON_STEPS.filter(function (step) { return line.miss <= step; }).length;
    return {
      year: line.year, days: line.days, miss: line.miss === undefined ? null : line.miss, dan: dan,
      left: Math.max(0, SEASON_DAYS - line.days), next: dan !== null && dan <= SEASON_STEPS.length ? SEASON_STEPS[dan - 1] : null
    };
  }
  /* this year next to the year before it. gap: how many points closer this year's slides are than last year's
     (negative: further off). It is null until last year has its 단 and this year has a slide: this year is compared
     from its first answer on, so that January already has something to beat */
  function season(record, year) {
    var lines = {}, now, last;
    rings(record).forEach(function (line) { lines[line.year] = line; });
    now = seasonOf(lines[year] || { year: year, days: 0, miss: null });
    last = lines[year - 1] ? seasonOf(lines[year - 1]) : null;
    return { now: now, last: last, gap: last && last.dan !== null && now.miss !== null ? round1(last.miss - now.miss) : null };
  }

  function withBest(record, run) { return run > record.best ? Object.assign({}, record, { best: run }) : record; }
  /* a new record with one more answer of 연승 도전 under that day; a day that is full takes no more. As with the
     day's five, a day later than this one (the clock was ahead once) is dropped, so it cannot push this day out */
  function withRun(record, key, answer) {
    var runs = {}, list = record.runs[key] || [];
    if (list.length >= RUNS_A_DAY) return record;
    Object.keys(record.runs).forEach(function (k) { if (k <= key) runs[k] = record.runs[k]; });
    runs[key] = list.concat([answer]);
    return Object.assign({}, record, { runs: cleanRuns(runs) });
  }

  /* ---------------- looking back (내 기록): a period of days, what was answered in it and how it went */
  function isDay(key) { return fits(DAY_KEY, key) && !isNaN(Date.parse(key + 'T00:00:00Z')) && new Date(Date.parse(key + 'T00:00:00Z')).toISOString().slice(0, 10) === key; }
  /* the same date n months earlier, or that month's last day when it has no such date */
  function monthsBefore(key, n) {
    var first = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1 - n, 1));
    var last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(Number(key.slice(8, 10)), last))).toISOString().slice(0, 10);
  }
  /* '1m', '6m', '1y': up to today, from the day after the same date that long ago */
  function span(kind, today) { return SPANS[kind] ? { from: dayAfter(monthsBefore(today, SPANS[kind])), to: today } : null; }
  /* two dates typed by hand: in order, and not past today. null when they are not two days of the calendar */
  function spanBetween(a, b, today) {
    var from, to;
    if (!isDay(a) || !isDay(b)) return null;
    from = a <= b ? a : b; to = a <= b ? b : a;
    if (from > today) return null;
    return { from: from, to: to > today ? today : to };
  }
  /* the days of the period that have answers, the newest first: the day's five (answers) and 연승 도전 (runs) */
  function history(record, from, to) {
    var keys = {};
    Object.keys(record.days).concat(Object.keys(record.runs)).forEach(function (k) { if (k >= from && k <= to) keys[k] = true; });
    return Object.keys(keys).sort().reverse().map(function (k) { return { key: k, answers: record.days[k] || [], runs: record.runs[k] || [] }; });
  }
  /* right: a slide with a star (within 15 points) or a duel picked right. miss: the mean distance of the slides that
     were stored with their real share, null without one. runs: how many of the answers are of 연승 도전 (no stars) */
  function tally(days) {
    var t = { days: days.length, solved: 0, right: 0, wrong: 0, stars: 0, slides: 0, slideRight: 0, duels: 0, duelRight: 0, runs: 0, miss: null }, off = 0, measured = 0;
    function add(a, run) {
      var right = a.s > 0;
      t.solved += 1;
      if (run) t.runs += 1; else t.stars += a.s;
      if (right) t.right += 1; else t.wrong += 1;
      if (a.t === 's') { t.slides += 1; if (right) t.slideRight += 1; if (a.v !== undefined) { off += Math.abs(a.g - a.v); measured += 1; } }
      else { t.duels += 1; if (right) t.duelRight += 1; }
    }
    days.forEach(function (d) {
      d.answers.forEach(function (a) { add(a, false); });
      (d.runs || []).forEach(function (a) { add(a, true); });
    });
    if (measured) t.miss = round1(off / measured);
    return t;
  }

  /* how far the slides of a day leaned: the mean of (guess - real), null without a slide. Real is the share kept
     with the answer when there is one, as on its row */
  function lean(answers, byId) {
    var diffs = answers.filter(function (a) { return a.t === 's' && (a.v !== undefined || byId[a.id]); })
      .map(function (a) { return a.g - (a.v !== undefined ? a.v : byId[a.id].value); });
    return diffs.length ? round1(diffs.reduce(function (x, y) { return x + y; }, 0) / diffs.length) : null;
  }
  function starsOf(answers) { return answers.reduce(function (n, a) { return n + a.s; }, 0); }

  return {
    SET: SET, KEEP_DAYS: KEEP_DAYS, RUNS_A_DAY: RUNS_A_DAY, RUNS_KEPT: RUNS_KEPT, dayKey: dayKey, dayBefore: dayBefore, rng: rng, slidePool: slidePool, duelPool: duelPool, dailySet: dailySet, questionAfter: questionAfter, nextDuel: nextDuel,
    scoreSlide: scoreSlide, scoreDuel: scoreDuel, rankOf: rankOf, ladder: ladder, RULES: RULES, emptyRecord: emptyRecord, read: read, isNewer: isNewer, answersOf: answersOf, isDone: isDone,
    streakNow: streakNow, withAnswer: withAnswer, withBest: withBest, withRun: withRun, rings: rings, seasonOf: seasonOf, season: season, lean: lean, starsOf: starsOf,
    span: span, spanBetween: spanBetween, history: history, tally: tally
  };
});
