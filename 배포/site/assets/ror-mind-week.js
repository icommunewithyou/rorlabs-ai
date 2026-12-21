/* ROR Labs — the phone's weekly usage report (iPhone 스크린 타임, Android 디지털 웰빙), read from a screenshot.
   Pure logic on the text the on-device reader (ror-ocr.js) gives back: no page, no storage, no network. The phones do not
   let a site or an app read the report itself, so the person captures it, and checks the numbers before they are kept.

   RORMindWeek.read(text, today)  → {apps:{kakao: minutes, …}, avg, change, per:'week'|'day', range:{from,to}|null}
       apps    the SNS apps found, with the minutes shown next to them (per: a week's total, or a day's average)
       avg     the whole phone's daily average in minutes, change  % against last week (+ more, − less), null when unread
   RORMindWeek.weeks(today, range) → the weeks to choose from, the likeliest first [{from, to, kind}]
   RORMindWeek.rows(week, per, apps) → one screen-time row per day, or null when the numbers cannot be right
   The rows carry dev 'week': RORMind.measures leaves such a day out where the app recorded the same day, and never reads
   their night 0 as "no night use" (a weekly report does not say). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.RORMindWeek = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MIN = 1440, WEEK_DAYS = 7, OLD_DAYS = 60, EARLIER = 4, LOOK_AHEAD = 2;
  /* the same services the ROR Labs app counts (SnsPackages.java). Matched on a line with its spaces taken out. */
  var APPS = [
    { id: 'kakao', name: '카카오톡', re: /카카오톡|kakaotalk/i },
    { id: 'youtube', name: '유튜브', re: /유튜브(?!뮤직|키즈|스튜디오)|youtube(?!music|kids|studio|뮤직|키즈|스튜디오|\.)/i },
    { id: 'instagram', name: '인스타그램', re: /인스타그램|instagram(?!\.)/i },
    { id: 'tiktok', name: '틱톡', re: /틱톡(?!라이트|lite)|tiktok(?!lite|라이트|\.)/i },
    { id: 'facebook', name: '페이스북', re: /페이스북|facebook(?!\.)/i },
    { id: 'threads', name: '스레드', re: /스레드|쓰레드|threads(?!\.)/i },
    { id: 'whatsapp', name: '왓츠앱', re: /왓츠앱|whatsapp(?!\.)/i },
    { id: 'blog', name: '네이버 블로그', re: /네이버블로그|naverblog/i }
  ];
  var TIME = /(\d{1,3})(?:시간|h(?:rs?|ours?)?)(?:(\d{1,2})(?:분|m(?:ins?)?))?|(\d{1,4})(?:분|m(?:ins?)?(?![a-z]))/i;
  var LETTERS = /[가-힣a-z]/i;
  var AVERAGE = /평균|average/i, LAST_WEEK = /지난주|lastweek/i;
  var MORE = /증가|늘|많|상승|more|increase|up|↑/i, LESS = /감소|줄|적|하락|less|decrease|down|↓/i;
  var RANGE = /(\d{1,2})월(\d{1,2})일[~∼〜\-–—]+(?:(\d{1,2})월)?(\d{1,2})일/;

  /* ---------------------------------------------------------------- days */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function keyOf(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function dateOf(key) { return new Date(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)); }
  function plus(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function span(from, to) { return Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86400000) + 1; }
  function real(y, m, d) { var x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? x : null; }

  /* ---------------------------------------------------------------- one line */
  function minutes(s) {
    var m = TIME.exec(s);
    if (!m) return null;
    return m[1] !== undefined ? +m[1] * 60 + (m[2] === undefined ? 0 : +m[2]) : +m[3];
  }
  function appIn(line) {
    for (var i = 0; i < APPS.length; i++) {
      var m = APPS[i].re.exec(line);
      if (m) return { id: APPS[i].id, rest: line.slice(m.index + m[0].length) };
    }
    return null;
  }
  /* a time standing alone on one of the next lines; a line with other words belongs to something else */
  function below(lines, i) {
    for (var j = i + 1; j <= i + LOOK_AHEAD && j < lines.length; j++) {
      if (LETTERS.test(lines[j].replace(TIME, ''))) return null;
      var t = minutes(lines[j]);
      if (t !== null) return t;
    }
    return null;
  }
  function timeAt(lines, i, rest) { var t = minutes(rest); return t !== null ? t : LETTERS.test(rest) ? null : below(lines, i); }

  function changeIn(line) {
    var p = LAST_WEEK.test(line) ? /(\d{1,3})%/.exec(line) : null;
    if (!p) return null;
    var up = MORE.test(line), down = LESS.test(line);
    return up === down ? null : up ? +p[1] : -p[1];
  }
  function rangeIn(line, today) {
    var m = RANGE.exec(line);
    if (!m) return null;
    var now = new Date(today), y = now.getFullYear(), from = real(y, +m[1], +m[2]);
    if (from && from > now) { y--; from = real(y, +m[1], +m[2]); }
    var month = m[3] === undefined ? +m[1] : +m[3], to = real(month < +m[1] ? y + 1 : y, month, +m[4]);
    if (!from || !to) return null;
    var n = span(from, to);
    return n >= 1 && n <= WEEK_DAYS && span(from, now) <= OLD_DAYS ? { from: keyOf(from), to: keyOf(to) } : null;
  }

  function read(text, today) {
    var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ''); }).filter(Boolean);
    var out = { apps: {}, avg: null, change: null, per: 'week', range: null };
    lines.forEach(function (line, i) {
      var app = appIn(line);
      if (app) {
        var t = timeAt(lines, i, app.rest.replace(AVERAGE, '').replace(/일일|하루/, ''));
        if (t === null) return;
        out.apps[app.id] = Math.max(out.apps[app.id] || 0, t);
        if (AVERAGE.test(app.rest)) out.per = 'day';
        return;
      }
      if (out.range === null) out.range = rangeIn(line, today);
      if (out.change === null) out.change = changeIn(line);
      var a = AVERAGE.exec(line);
      if (a && out.avg === null) out.avg = timeAt(lines, i, line.slice(a.index + a[0].length));
    });
    return out;
  }

  /* ---------------------------------------------------------------- which week */
  function weeks(today, range) {
    var now = new Date(today), end = keyOf(now), sunday = plus(now, -now.getDay()), out = [];
    for (var k = 1; k <= EARLIER; k++) out.push({ from: keyOf(plus(sunday, -WEEK_DAYS * k)), to: keyOf(plus(sunday, -WEEK_DAYS * k + WEEK_DAYS - 1)), kind: k === 1 ? 'last' : 'past' });
    out.push({ from: keyOf(sunday), to: end, kind: 'now' });
    if (!range) return out;
    var r = { from: range.from, to: range.to > end ? end : range.to, kind: 'read' };
    var same = out.filter(function (w) { return w.from === r.from && w.to === r.to; })[0];
    return [same || r].concat(out.filter(function (w) { return w !== same; }));
  }

  /* ---------------------------------------------------------------- rows */
  function rows(week, per, apps) {
    var ids = Object.keys(apps || {}), sum = 0, first = dateOf(week.from), n = span(first, dateOf(week.to)), out = [];
    if (!ids.length || !(n >= 1)) return null;
    for (var i = 0; i < ids.length; i++) {
      var v = apps[ids[i]];
      if (typeof v !== 'number' || !isFinite(v) || v < 0) return null;
      sum += v;
    }
    var min = Math.round((per === 'day' ? sum : sum / n) * 10) / 10;
    if (min > DAY_MIN) return null;
    for (var d = 0; d < n; d++) out.push({ src: 'screentime', dev: 'week', day: keyOf(plus(first, d)), min: min, night: 0 });
    return out;
  }

  return { read: read, weeks: weeks, rows: rows, APPS: APPS.map(function (a) { return { id: a.id, name: a.name }; }) };
});
