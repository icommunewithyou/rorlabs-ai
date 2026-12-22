/* ROR Labs — the phone's weekly usage report (iPhone 스크린 타임, Android 디지털 웰빙), read from a screenshot.
   Pure logic on the text the on-device reader (ror-ocr.js) gives back: no page, no storage, no network. The phones do not
   let a site or an app read the report itself, so the person captures it, and checks the numbers before they are kept.

   RORMindWeek.read(text, today, korean) → {apps:{kakao: minutes, …}, doubt:{kakao: true}, avg, change, per:'week'|'day', range:{from,to}|null, day?:true}
       korean  the same picture read as Korean only (optional); doubt  apps whose time the person should check
       apps    the SNS apps found, with the minutes shown next to them (per: a week's total, or a day's average)
       avg     the whole phone's daily average in minutes, change  % against last week (+ more, − less), null when unread
       day     the picture looks like one day (the 일 tab, 오늘), not a week: its times must not be spread over a week
   RORMindWeek.weeks(today, range) → the weeks to choose from, the likeliest first [{from, to, kind}]
   RORMindWeek.rows(week, per, apps, at) → one screen-time row per app and day, or null when the numbers cannot be right
   The rows carry dev 'week:<app>': RORMind.measures leaves such a day out where the app recorded the same day, and never reads
   their night 0 as "no night use" (a weekly report does not say). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.RORMindWeek = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MIN = 1440, WEEK_DAYS = 7, OLD_DAYS = 60, EARLIER = 4, LOOK_AHEAD = 2, DEV = 'week:';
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
  var HOURS = /(\d{1,3})시간(?:(\d{1,3})분|(\d{1,4})(?![\d%]))?/, ENGLISH = /(\d{1,3})h(?:rs?|ours?)?,?(?:(\d{1,2})m(?:ins?)?)?(?![a-z])/i;
  var MINUTES = /(\d{1,4})(?:분|m(?:ins?)?(?![a-z]))/i, MAX_MIN = 59;
  var LETTERS = /[가-힣a-z]/gi, WEEK_MIN = 10080, HOUR_WORD = /시간|[\dlI|]h/i, HALF_READ = /[\dlI|]$/, MIN_LEFT = /^[\dlI|]|분/, STRAY = /[\d<>|()!?/]/;   /* STRAY beside a bare "12분": the hours were lost */
  var AVERAGE = /평균|average/i, LAST_WEEK = /지난주|lastweek/i;
  var MORE = /증가|늘|많|상승|more|increase|up|↑/i, LESS = /감소|줄|적|하락|less|decrease|down|↓/i;
  var RANGE = /(\d{1,2})(?:월|\.)(\d{1,2})(?:일|\.)?[~∼〜\-–—]+(?:(\d{1,2})(?:월|\.))?(\d{1,2})(?:일|\.|$)/;
  var CLUTTER = /\([일월화수목금토]\)|[일월화수목금토]요일|20\d\d(?:년|[.\/])/g;   /* weekdays and years beside a date */
  /* the heading of a one-day screen: '오늘, 12월 23일', '어제', or a date alone. '오늘 오후 3:12에 업데이트됨' is on a week's screen too */
  var ONE_DAY = /^[^가-힣a-z\d]*(?:오늘|어제|today|yesterday)/i, NOT_HEADING = /업데이트|updated|오전|오후|:|보다|평균/i;
  var ONE_DATE = /^[^가-힣a-z\d]*(?:\d{1,2}월\d{1,2}일|(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\d{1,2})[^가-힣a-z\d]*$/i;
  var CUT_RANGE = /^[~∼〜\-–—]|[~∼〜\-–—]$/;   /* half of 'from ~ to': the reader put the other half on its own line */

  /* ---------------------------------------------------------------- days */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function keyOf(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function dateOf(key) { return new Date(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)); }
  function plus(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function span(from, to) { return Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86400000) + 1; }
  function real(y, m, d) { var x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? x : null; }

  /* ---------------------------------------------------------------- one line
     A picture is read twice: a = Korean and English together (Latin app names come out right, 분 often as a digit), k =
     Korean only (times come out right, Latin names do not). A time is {v: minutes, sure} */
  function hourTime(h, digits, sure) {
    var m = digits;
    if (!sure && m.length > 1) m = m.slice(0, -1);   /* the last digit is the 분 */
    if (+m > MAX_MIN) { m = m.slice(0, 2); sure = false; }
    return { v: +h * 60 + (+m > MAX_MIN ? 0 : +m), sure: sure && +m <= MAX_MIN };
  }
  function minutes(s) {
    var m = HOURS.exec(s), t;
    if (m) t = m[2] !== undefined ? hourTime(m[1], m[2], true) : m[3] !== undefined ? hourTime(m[1], m[3], false) : { v: +m[1] * 60, sure: true, noMin: true };
    else {
      m = ENGLISH.exec(s);
      if (m) t = { v: +m[1] * 60 + (m[2] === undefined ? 0 : +m[2]), sure: true, noMin: m[2] === undefined };
      else {
        m = MINUTES.exec(s);
        if (!m || HOUR_WORD.test(s)) return null;   /* 'l시간5분': the hours are there but unread */
        t = { v: +m[1], sure: true, bare: true };
      }
    }
    var before = s.slice(0, m.index), after = s.slice(m.index + m[0].length);
    t.left = before + after;
    /* a digit read as l or |, a 분 left over, more hours than a week has */
    if (HALF_READ.test(before) || MIN_LEFT.test(after) || t.v > WEEK_MIN || (t.bare && STRAY.test(t.left))) t.sure = false;
    return t;
  }
  /* a: beside the app's name. The Korean-only time settles a doubtful one only when the hours agree and it has its minutes */
  function pick(a, k) {
    if (!a || !k) return a || k;
    if (a.v === k.v) return { v: k.v, sure: a.sure || k.sure, noMin: a.noMin && k.noMin, left: a.left };
    if (k.sure && !k.bare && !k.noMin && Math.floor(a.v / 60) === Math.floor(k.v / 60)) return { v: k.v, sure: !a.sure, left: a.left };
    return { v: a.v, sure: a.sure && !a.bare && !k.sure, noMin: a.noMin, left: a.left };
  }
  function appIn(line) {
    for (var i = 0; i < APPS.length; i++) {
      var m = APPS[i].re.exec(line);
      if (m) return { id: APPS[i].id, rest: line.slice(m.index + m[0].length) };
    }
    return null;
  }
  function letters(s) { return (s.match(LETTERS) || []).length; }
  /* a time standing alone on one of the next lines; a line with other words belongs to something else (X is an app too).
     noise: letters let through beside the big average, where the reader often sees one that is not there */
  function below(lines, i, noise) {
    for (var j = i + 1; j <= i + LOOK_AHEAD && j < lines.length; j++) {
      if (appIn(lines[j].a)) return null;
      var a = minutes(lines[j].a), k = lines[j].k === null ? null : minutes(lines[j].k), t = pick(a, k);
      if (letters(t ? t.left : lines[j].a) > noise) return null;
      if (t) return wrapped(lines, j, t);
    }
    return null;
  }
  /* '1시간' with '12분' on a line of its own under it */
  function wrapped(lines, j, t) {
    var m = t.noMin && j + 1 < lines.length ? /^(\d{1,2})분$/.exec(lines[j + 1].a) : null;
    return m && +m[1] <= MAX_MIN ? { v: t.v + +m[1], sure: false } : t;
  }
  function timeAt(lines, i, rest, noise) {
    var a = minutes(rest), k = lines[i].k === null ? null : minutes(lines[i].k), t = pick(a, k);
    return t ? wrapped(lines, i, t) : letters(rest) > noise ? null : below(lines, i, noise);
  }

  function changeIn(line) {
    var p = LAST_WEEK.test(line) ? /(\d{1,3})%/.exec(line) : null;
    if (!p) return null;
    var up = MORE.test(line), down = LESS.test(line);
    return up === down ? null : up ? +p[1] : -p[1];
  }
  function rangeIn(line, today) {
    var m = RANGE.exec(line.replace(CLUTTER, '').replace(/ /g, ''));
    if (!m || (m[3] === undefined && !/월/.test(line))) return null;
    var now = new Date(today), y = now.getFullYear(), from = real(y, +m[1], +m[2]);
    if (from && from > now) { y--; from = real(y, +m[1], +m[2]); }
    var month = m[3] === undefined ? +m[1] : +m[3], to = real(month < +m[1] ? y + 1 : y, month, +m[4]);
    if (!from || !to) return null;
    var n = span(from, to);
    return n >= 1 && n <= WEEK_DAYS && span(from, now) <= OLD_DAYS ? { from: keyOf(from), to: keyOf(to) } : null;
  }

  /* spaces out, but two numbers side by side stay two numbers */
  function squeeze(l) { return l.replace(/(\d)\s+(?=\d)/g, '$1\u0001').replace(/\s+/g, '').replace(/\u0001/g, ' '); }
  function linesOf(text) { return String(text || '').split(/\r?\n/).map(squeeze).filter(Boolean); }
  /* the two readings side by side; when they do not have the same lines, the first alone */
  function paired(text, korean) {
    var a = linesOf(text), k = linesOf(korean);
    return a.map(function (l, i) { return { a: l, k: k.length === a.length ? k[i] : null }; });
  }

  function saysToday(line) { return line !== null && ONE_DAY.test(line) && !NOT_HEADING.test(line); }
  /* one date by itself is a day's heading; two, or half a range, are a week's */
  function oneDate(lines) {
    var dates = lines.map(function (p) { return p.a.replace(CLUTTER, ''); }).filter(function (l) { return ONE_DATE.test(l); });
    return dates.length === 1 && !lines.some(function (p) { return CUT_RANGE.test(p.a) && /\d/.test(p.a); });
  }

  function read(text, today, korean) {
    var lines = paired(text, korean), out = { apps: {}, doubt: {}, avg: null, change: null, per: 'week', range: null };
    lines.forEach(function (pair, i) {
      var line = pair.a, app = appIn(line);
      if (app) {
        var t = timeAt(lines, i, app.rest.replace(AVERAGE, '').replace(/일일|하루/, ''), 0);
        if (t === null) return;
        if (out.apps[app.id] !== undefined && out.apps[app.id] >= t.v) return;
        out.apps[app.id] = t.v;
        if (t.sure) delete out.doubt[app.id]; else out.doubt[app.id] = true;
        if (AVERAGE.test(app.rest)) out.per = 'day';
        return;
      }
      if (out.range === null) out.range = rangeIn(line, today);
      if (saysToday(line) || saysToday(pair.k)) out.day = true;
      if (out.change === null) out.change = changeIn(line);
      var a = AVERAGE.exec(line);
      var avg = a && out.avg === null ? timeAt(lines, i, line.slice(a.index + a[0].length), 1) : null;
      if (avg && avg.sure) out.avg = avg.v;
    });
    if (oneDate(lines)) out.day = true;
    if (out.range !== null) delete out.day;   /* a week's dates are on it */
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

  /* ---------------------------------------------------------------- rows
     One row per app and day (dev 'week:kakao'), so a second screenshot of the same week adds the apps the first did not
     show, and the same app entered again replaces itself (at: when it was saved; the later one wins, on any device). */
  function daysIn(week) { return span(dateOf(week.from), dateOf(week.to)); }
  function perDay(week, per, v) { return Math.round((per === 'day' ? v : v / daysIn(week)) * 10) / 10; }
  function rows(week, per, apps, at) {
    var ids = Object.keys(apps || {}), sum = 0, first = dateOf(week.from), n = daysIn(week), out = [];
    if (!ids.length || !(n >= 1)) return null;
    for (var i = 0; i < ids.length; i++) {
      var v = apps[ids[i]];
      if (typeof v !== 'number' || !isFinite(v) || v < 0) return null;
      sum += v;
    }
    if (perDay(week, per, sum) > DAY_MIN) return null;
    ids.forEach(function (id) {
      for (var d = 0; d < n; d++) out.push({ src: 'screentime', dev: DEV + id, day: keyOf(plus(first, d)), min: perDay(week, per, apps[id]), night: 0, at: at });
    });
    return out;
  }
  /* what is kept already for a whole week: {app: minutes a day}, read on its last day (a week saved half-way is not whole) */
  function saved(kept, week) {
    var out = {};
    (kept || []).forEach(function (r) {
      if (r && r.src === 'screentime' && r.day === week.to && String(r.dev || '').indexOf(DEV) === 0) out[r.dev.slice(DEV.length)] = r.min;
    });
    return out;
  }
  function differs(week, per, apps, kept) {
    var had = saved(kept, week);
    return Object.keys(apps).some(function (id) { return had[id] !== undefined && had[id] !== perDay(week, per, apps[id]); });
  }
  /* the first whole week these numbers do not contradict: several weeks put in at once each find their own place */
  function likely(list, per, apps, kept) {
    for (var i = 0; i < list.length; i++) if (list[i].kind !== 'now' && !differs(list[i], per, apps, kept)) return i;
    return 0;
  }

  return { read: read, weeks: weeks, rows: rows, saved: saved, differs: differs, likely: likely, APPS: APPS.map(function (a) { return { id: a.id, name: a.name }; }) };
});
