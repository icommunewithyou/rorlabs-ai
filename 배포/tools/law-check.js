/* What the site's owner has to look up again: rules that are about to start and are not confirmed, a law table read too
   long ago, a safety-rank table made too long ago. Reads local files only, never the network.
   Usage: node tools/law-check.js [YYYY-MM-DD]   (default: today in Korea). Ends with 1 when something is due. */
'use strict';
const { ITEM_SERIES } = require('./build-law.js');

const AHEAD_DAYS = 60;    /* a pending rule is listed this long before its day */
const READ_DAYS = 90;     /* the table is stale after this many days */
const RANK_MONTHS = 6;    /* the rank table is made again this many months after its month */
const KST = 9 * 36e5, DAY = 864e5;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function days(from, to) { return Math.round((Date.parse(to) - Date.parse(from)) / DAY); }
function two(n) { return String(n).padStart(2, '0'); }
/* the day an announced rule starts, from words such as "2027-01-01 예정" or "2027년 4월 예정": a month or a year alone
   means its first day, so the reminder comes early rather than late. null: no date in it */
function soonDay(when) {
  const exact = /\d{4}-\d{2}-\d{2}/.exec(when);
  if (exact) return exact[0];
  const k = /(\d{4})년(?:\s*(\d{1,2})월(?:\s*(\d{1,2})일)?)?/.exec(when);
  return k ? k[1] + '-' + two(k[2] || 1) + '-' + two(k[3] || 1) : null;
}
function left(n) { return n > 0 ? n + '일 남았어요' : n < 0 ? -n + '일 지났어요' : '오늘이에요'; }

/* series entries still pending: the law is the one of the visitor item that reads the series */
function pendingSeries(T, today) {
  const out = [];
  Object.keys(T.series).forEach(name => {
    const item = T.items.find(it => (ITEM_SERIES[it.id] || []).indexOf(name) >= 0) || { name: name, law: '' };
    T.series[name].forEach(e => {
      const day = e.from + '-01', n = days(today, day);
      if (e.status !== 'pending' || n > AHEAD_DAYS) return;
      out.push({ kind: 'pending', id: name, text: item.name + ': ' + item.law + '에서 ' + day + ' 시행분이 공포됐는지 확인해 주세요. '
        + left(n) + '. 적어 둔 근거: ' + e.ref });
    });
  });
  return out;
}
/* announced changes the calculation does not have yet. Without a date they come up with the stale table only */
function pendingSoon(T, today) {
  const out = [];
  T.soon.forEach(s => {
    const day = soonDay(s.when);
    if (!day || days(today, day) > AHEAD_DAYS) return;
    out.push({ kind: 'pending', id: s.name, text: s.name + ': 확정됐는지 국가법령정보센터에서 확인해 주세요. 시행 ' + s.when + ', '
      + left(days(today, day)) + '. 지금 상태: ' + s.state });
  });
  return out;
}

/* today 'YYYY-MM-DD', rankMonth 'YYYY-MM' -> [{kind: 'pending'|'stale'|'rank', id, text}] */
function due(T, today, rankMonth) {
  if (!DATE.test(today)) throw new Error('law-check: not a date: ' + today);
  if (!MONTH.test(rankMonth)) throw new Error('law-check: not a month: ' + rankMonth);
  const out = pendingSeries(T, today).concat(pendingSoon(T, today));
  const age = days(T.read, today);
  if (age > READ_DAYS) out.push({ kind: 'stale', id: 'read', text: '법령 표를 읽은 지 ' + age + '일 됐어요(' + T.read
    + '에 읽음). tools/data/law/changes.json 의 법령들을 다시 읽어 주세요.' });
  const months = (today.slice(0, 4) - rankMonth.slice(0, 4)) * 12 + (today.slice(5, 7) - rankMonth.slice(5, 7));
  if (months >= RANK_MONTHS) out.push({ kind: 'rank', id: 'rank', text: '안전 순위 표의 기준월(' + rankMonth + ')에서 ' + months
    + '개월 지났어요. tools/scale/population.js 의 RANK_MONTH 를 고치고 표를 다시 만들어 주세요.' });
  return out;
}

module.exports = { due };

if (require.main === module) {
  const today = process.argv[2] || new Date(Date.now() + KST).toISOString().slice(0, 10);
  if (!DATE.test(today)) {
    console.error('사용법: node tools/law-check.js [YYYY-MM-DD]');
    process.exitCode = 2;
  } else {
    const list = due(require('./data/law/changes.json'), today, require('./scale/population.js').RANK_MONTH);
    console.log(list.length ? today + ' 기준, 다시 확인할 항목 ' + list.length + '개\n' + list.map(x => '- ' + x.text).join('\n')
      : today + ' 기준, 다시 확인할 항목이 없어요.');
    process.exitCode = list.length ? 1 : 0;
  }
}
