/* What the site's owner has to look up again: rules that are about to start and are not confirmed, a law table read too
   long ago, a safety-rank table made too long ago. Reads local files only, never the network.
   Usage: node tools/law-check.js [YYYY-MM-DD]   (default: today in Korea). Ends with 1 when something is due. */
'use strict';
const { ITEM_SERIES, isDay, soonDay } = require('./build-law.js');

const AHEAD_DAYS = 60;    /* a pending rule is listed this long before its day */
const READ_DAYS = 90;     /* the table is stale after this many days */
const RANK_MONTHS = 6;    /* the rank table is made again this many months after its month */
const KST = 9 * 36e5, DAY = 864e5;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function days(from, to) { return Math.round((Date.parse(to) - Date.parse(from)) / DAY); }
function left(n) { return n > 0 ? n + '일 남았어요' : n < 0 ? -n + '일 지났어요' : '오늘이에요'; }

/* series entries still pending: the law is that of the visitor item that reads the series, the day that of its step
   (build-law.js refuses a pending series without one) */
function pendingSeries(T, today) {
  const out = [];
  Object.keys(T.series).forEach(name => {
    const item = T.items.find(it => (ITEM_SERIES[it.id] || []).indexOf(name) >= 0) || { name: name, law: '' };
    T.series[name].forEach(e => {
      const step = (item.steps || []).find(p => p.from === e.from);
      const day = step ? step.day : e.from + '-01', n = days(today, day);
      if (e.status !== 'pending' || n > AHEAD_DAYS) return;
      out.push({ kind: 'pending', id: name, text: item.name + ': ' + item.law + '에서 ' + day + ' 시행분이 공포됐는지 확인해 주세요. '
        + left(n) + '. 적어 둔 근거: ' + e.ref });
    });
  });
  return out;
}
/* announced changes the calculation does not have yet. Without a date they come up with the stale table only; a date
   nobody can read is said, or the entry would never come up */
function pendingSoon(T, today) {
  const out = [];
  T.soon.forEach(s => {
    const when = soonDay(s.when);
    if (when && (!when.day || days(today, when.day) > AHEAD_DAYS)) return;
    const text = !when ? '적어 둔 날짜를 읽지 못했어요("' + s.when + '"). tools/data/law/changes.json 의 soon 에서 when 을 고쳐 주세요.'
      : s.state + '. 지금 어떻게 됐는지 확인해 주세요. 적어 둔 날짜: ' + s.when
        + (when.whole ? ', ' + left(days(today, when.day)) + '.' : '. 날짜는 아직 정해지지 않았어요.');
    out.push({ kind: 'pending', id: s.name, text: s.name + ': ' + text });
  });
  return out;
}

/* today 'YYYY-MM-DD', rankMonth 'YYYY-MM' -> [{kind: 'pending'|'stale'|'rank', id, text}] */
function due(T, today, rankMonth) {
  if (!isDay(today)) throw new Error('law-check: not a date: ' + today);
  if (!MONTH.test(rankMonth)) throw new Error('law-check: not a month: ' + rankMonth);
  const out = pendingSeries(T, today).concat(pendingSoon(T, today));
  const age = isDay(T.read) ? days(T.read, today) : null;
  if (age === null) out.push({ kind: 'stale', id: 'read', text: '법령 표를 읽은 날(read: "' + T.read
    + '")을 알 수 없어요. tools/data/law/changes.json 의 법령들을 다시 읽어 주세요.' });
  else if (age > READ_DAYS) out.push({ kind: 'stale', id: 'read', text: '법령 표를 읽은 지 ' + age + '일 됐어요(' + T.read
    + '에 읽음). tools/data/law/changes.json 의 법령들을 다시 읽어 주세요.' });
  const months = (today.slice(0, 4) - rankMonth.slice(0, 4)) * 12 + (today.slice(5, 7) - rankMonth.slice(5, 7));
  if (months >= RANK_MONTHS) out.push({ kind: 'rank', id: 'rank', text: '안전 순위 표의 기준월(' + rankMonth + ')에서 ' + months
    + '개월 지났어요. tools/scale/population.js 의 RANK_MONTH 를 고치고 표를 다시 만들어 주세요.' });
  return out;
}

/* printed once under the list. The law tests run on a pinned table (tools/test/law-pin.js), so confirming a rule leaves
   them as they are; the rank table and the sample person follow the amounts */
const NEXT = [
  '확인한 다음에 할 일 (명령은 배포 폴더에서)',
  '1. 확정된 변화: tools/data/law/changes.json 에서 series 항목과 items 의 steps 항목의 status 를 둘 다 "final" 로 바꾸고, ref 를 공포된 법령으로 적어요.',
  '   값이 발표와 다르면 v 와 change 글, tools/test/law-data.test.js 에 적힌 값도 고쳐요.',
  '   soon 에 있던 변화가 확정됐다면 계산에 넣는 작업이 따로 필요해요. 아직이면 state 와 when 만 고쳐요.',
  '   그다음 node tools/build-law.js 를 돌리고, 서버에 배포해야 사이트에 반영돼요.',
  '   법령 값만 바꿨으면 npm run build:public 은 필요 없어요. api/law-tax.js, law-calc.js, engine.js 나 web-src/ 를 고쳤을 때만 tools 폴더에서 돌려요.',
  '   모두에게 해당하는 금액(국민연금·건강보험·장기요양 보험료, 서울 하수도 요금)이 바뀌었으면 3번도 해요.',
  '2. 법령 표를 다시 읽었으면: changes.json 의 read 를 읽은 날로 바꾸고 node tools/build-law.js 를 돌려요. 서버에 배포해야 화면의 확인 날짜가 바뀌어요.',
  '3. 안전 순위 표: node tools/scale/population.js --json 을 돌려 나온 KR 배열을 site/assets/ror-onboard.js 의 RANK_Q 첫 번째(한국) 배열에 넣어요.',
  '   RANK_MONTH 만 고치면 표는 안 바뀌어요. 미국 배열은 그대로 두세요.',
  '   같은 파일 exampleAnswers 의 예시 인물에 적힌 asOf 도 RANK_MONTH 와 같은 달로 고쳐요.',
  '   표가 바뀌면 첫 화면 예시 인물의 숫자도 달라져요. node --test tools/test/law-docs.test.js 가 알려 주는 숫자로 site/ko/index.html 과',
  '   docs/rorlabs-site-manual.html 의 예시를 고치고, 그 시험이 통과하면 배포해요.',
  '4. 교통 과태료 기준(changes.json 의 base.fines)을 바꿨으면: node tools/build-law.js, node tools/law-base.js --write 를 차례로 돌리고 3번을 한 뒤 배포해야 반영돼요.',
  '   이때는 지금 값을 적어 둔 시험(tools/test 의 law-base, law-engine, law-docs)과 설명서의 평균값도 맞춰요.'
].join('\n');

module.exports = { due };

if (require.main === module) {
  const today = process.argv[2] || new Date(Date.now() + KST).toISOString().slice(0, 10);
  if (!isDay(today)) {
    console.error('사용법: node tools/law-check.js [YYYY-MM-DD]');
    process.exitCode = 2;
  } else {
    const list = due(require('./data/law/changes.json'), today, require('./scale/population.js').RANK_MONTH);
    console.log(list.length ? today + ' 기준, 다시 확인할 항목 ' + list.length + '개\n' + list.map(x => '- ' + x.text).join('\n') + '\n\n' + NEXT
      : today + ' 기준, 다시 확인할 항목이 없어요.');
    process.exitCode = list.length ? 1 : 0;
  }
}
