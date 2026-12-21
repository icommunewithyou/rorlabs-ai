/* ROR Labs — 한국 기관 문서에서 2단계 값을 읽는 규칙.
   Pure functions: text in (from a file, a paste or a picture), values out. Nothing here touches the page, storage or the network,
   so the same file runs in the browser (window.RORRead) and in the Node tests.
   Every value comes back with the words it was read from, so the visitor can check it before it is used.
   Records give money in 원; the Stage 2 form asks in 만 원, so every amount is divided by 10,000 and rounded.
   Health answers are never read: the reader offers no value and no words for them. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.RORRead = make();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var CREDIT_MIN = 1, CREDIT_MAX = 1000;   /* the KCB scale */
  var WON_MAX = 1e12;                      /* a larger figure (over 1조 원) is a misread, not a balance */
  var WON_PER_MAN = 10000;
  var FROM_SIDE = 40;                      /* characters shown either side of a value */
  var KEYWORD_REACH = 60;                  /* how far after "신용점수" a score may sit */
  var LABEL_REACH = 120;                   /* how far after a label, on the same line, its amount may sit when other words come between */
  var BEFORE_REACH = 8;                    /* how far before "잔액" a word like "대출" makes it another kind of balance */
  var PLAIN_MIN_DIGITS = 5;                /* "45000000" right after a label is an amount; "21" is a form item number */
  var YEAR_MS = 365.25 * 24 * 3600 * 1000;

  /* fields a record can fill, with the name shown on the confirm screen */
  var fields = { credit: '신용점수 (KCB)', annualIncome: '연소득 (만 원)', tenure: '재직 기간 (년)', deposits: '예·적금 잔액 (만 원)', invest: '금융투자 평가액 (만 원)', derivCoin: '옵션·선물·코인 (만 원)' };

  /* ids already saved in visitors' records are kept. url is the provider's own front page, or null (then: "use the app").
     fills: the Stage 2 answers a record from there can fill. A source that fills nothing is kept for the visitor's records only. */
  var sources = [
    { id: 'hometax_income', g: 'public', name: '국세청 홈택스', doc: '소득금액증명 · 근로소득 원천징수영수증', how: '홈택스 → 민원증명 → 소득금액증명 발급 (PDF 저장)', url: 'https://www.hometax.go.kr/', types: ['pdf', 'png', 'jpg'], fills: ['annualIncome'] },
    { id: 'hometax_biz', g: 'public', name: '국세청 홈택스 (사업자)', doc: '부가가치세 과세표준증명 · 사업자등록증명', how: '홈택스 → 민원증명 → 과세표준증명 (PDF). 과세표준은 매출이라 소득으로 읽지 않아요. 연소득은 직접 적어 주세요.', url: 'https://www.hometax.go.kr/', types: ['pdf'], fills: ['annualIncome'] },
    { id: 'nhis_visits', g: 'public', name: '국민건강보험공단', doc: '진료받은 내역', how: '건강보험 앱/홈페이지 → 진료받은 내역 → PDF 저장. 보관용이에요. 2단계 값은 읽지 않아요.', url: 'https://www.nhis.or.kr/', types: ['csv', 'pdf'], fills: [] },
    { id: 'nhis_check', g: 'public', name: '국민건강보험공단', doc: '건강검진 결과 통보서', how: '건강iN → 검진결과 조회 → PDF 저장. 보관용이에요. 2단계 값은 읽지 않아요.', url: 'https://hi.nhis.or.kr/', types: ['pdf'], fills: [] },
    { id: 'nhis_qual', g: 'public', name: '국민건강보험공단', doc: '자격득실확인서 · 보험료 납부확인서', how: '건강보험 앱 → 자격득실확인서 발급 (PDF)', url: 'https://www.nhis.or.kr/', types: ['pdf', 'png', 'jpg'], fills: ['tenure'] },
    { id: 'myhealth', g: 'public', name: '보건복지부 나의건강기록', doc: '진료·투약·검진 기록 내보내기', how: '나의건강기록 앱 → 내 기록 내보내기 (PDF/JSON). 보관용이에요. 2단계 값은 읽지 않아요.', url: null, types: ['pdf', 'json'], fills: [] },
    { id: 'nps', g: 'public', name: '국민연금공단', doc: '가입내역 · 예상연금액', how: '내연금 앱/홈페이지 → 가입내역 조회 → PDF 저장', url: 'https://csa.nps.or.kr/', types: ['pdf', 'png', 'jpg'], fills: ['tenure'] },
    { id: 'employment24', g: 'public', name: '고용24 · 근로복지공단', doc: '고용보험 가입이력 · 피보험자격 확인서', how: '고용24 → 고용보험 → 가입이력 조회 (PDF)', url: 'https://www.work24.go.kr/', types: ['pdf', 'png', 'jpg'], fills: ['tenure'] },
    { id: 'gov24_property', g: 'public', name: '정부24 · 인터넷등기소', doc: '건축물대장 · 부동산 등기사항증명서', how: '정부24 건축물대장 열람 또는 인터넷등기소 등기부 발급 (PDF). 보관용이에요.', url: 'https://www.gov.kr/', types: ['pdf'], fills: [] },
    { id: 'car365', g: 'public', name: '국토교통부 자동차365', doc: '자동차 등록원부', how: '자동차365 → 내 차 정보 → 등록원부 (PDF). 보관용이에요.', url: 'https://www.car365.go.kr/', types: ['pdf'], fills: [] },
    { id: 'police_accident', g: 'public', name: '경찰청 · 도로교통공단', doc: '교통사고사실확인원 · 운전경력증명서', how: '경찰민원포털 → 교통사고사실확인원 / 안전운전 통합민원 → 운전경력증명서 (PDF). 보관용이에요.', url: 'https://minwon.police.go.kr/', types: ['pdf'], fills: [] },
    { id: 'kcb_nice', g: 'finance', name: 'KCB · NICE', doc: '신용점수 조회 결과 (KCB 점수를 써요)', how: '올크레딧 → 신용점수 → 화면 캡처, 글자 복사 또는 PDF 저장. 토스·케이뱅크처럼 KCB와 NICE 점수를 같이 보여 주는 앱의 신용점수 화면을 캡처해도 돼요 (KCB 점수를 읽어요).', url: 'https://www.allcredit.co.kr/', types: ['pdf', 'png', 'jpg'], fills: ['credit'] },
    { id: 'credit4u', g: 'finance', name: '한국신용정보원 크레딧포유', doc: '대출·보증·연체 통합조회', how: '크레딧포유 → 내 신용정보 조회 → PDF 저장', url: 'https://www.credit4u.or.kr/', types: ['pdf'], fills: ['credit'] },
    { id: 'accountinfo', g: 'finance', name: '금융결제원 어카운트인포', doc: '내 계좌 한눈에 (전 금융권 계좌·잔액)', how: '어카운트인포 → 계좌통합조회 → 화면 캡처 또는 글자 복사', url: 'https://www.payinfo.or.kr/', types: ['csv', 'pdf', 'png', 'jpg'], fills: ['deposits'] },
    { id: 'bank', g: 'finance', name: '은행 앱', doc: '거래내역 · 예금 잔액', how: '은행 앱 → 거래내역 조회 → CSV 내보내기, 또는 잔액 화면 캡처', url: null, types: ['csv', 'pdf', 'png', 'jpg'], fills: ['deposits'] },
    { id: 'broker', g: 'finance', name: '증권 앱', doc: '잔고 · 평가금액', how: '증권 앱 → 잔고/평가 → CSV 내보내기, 또는 화면 캡처', url: null, types: ['csv', 'pdf', 'png', 'jpg'], fills: ['invest', 'derivCoin'] },
    { id: 'card', g: 'finance', name: '카드사 앱', doc: '월별 이용내역', how: '카드 앱 → 이용내역 저장. 보관용이에요.', url: null, types: ['csv', 'pdf'], fills: [] },
    { id: 'insurance', g: 'finance', name: '신용정보원 내보험다보여', doc: '보험 가입내역 통합조회', how: '내보험다보여 → 가입내역 → PDF 저장. 보관용이에요.', url: 'https://cont.insure.or.kr/', types: ['pdf'], fills: [] },
    { id: 'pension_portal', g: 'finance', name: '금융감독원 통합연금포털', doc: '국민·퇴직·개인연금 통합', how: '통합연금포털 → 내 연금 조회 → PDF 저장. 보관용이에요.', url: 'https://100lifeplan.fss.or.kr/', types: ['pdf'], fills: [] },
    { id: 'carhistory', g: 'finance', name: '보험개발원 카히스토리', doc: '자동차 사고이력', how: '카히스토리 → 사고이력 조회 → PDF 저장. 차의 기록이라 2단계 값은 읽지 않아요.', url: 'https://www.carhistory.or.kr/', types: ['pdf'], fills: [] },
    { id: 'crypto', g: 'finance', name: '가상자산 거래소', doc: '보유자산 내역', how: '거래소 앱 → 자산 → CSV 내보내기, 또는 총 보유자산 화면 캡처', url: null, types: ['csv', 'png', 'jpg'], fills: ['derivCoin'] },
    { id: 'tmap', g: 'private', name: '티맵 · 카카오내비', doc: '운전점수', how: '내비 앱 → 운전점수 화면 캡처. 보관용이에요.', url: null, types: ['png', 'jpg', 'pdf'], fills: [] },
    { id: 'health_app', g: 'private', name: '삼성헬스 · 애플 건강', doc: '걸음 수 · 활동 내보내기', how: '건강 앱 → 데이터 내보내기 (CSV). 보관용이에요.', url: null, types: ['csv', 'xml'], fills: [] },
    { id: 'screentime', g: 'private', name: '스크린타임 · 디지털 웰빙', doc: '하루 평균 사용 시간', how: '설정 → 스크린타임/디지털 웰빙 화면 캡처. 보관용이에요.', url: null, types: ['png', 'jpg'], fills: [] },
    { id: 'telecom', g: 'private', name: '통신사', doc: '요금 · 기기 정보', how: '통신사 앱 → 요금 명세서 (PDF). 보관용이에요.', url: null, types: ['pdf'], fills: [] },
    { id: 'sns', g: 'private', name: 'SNS 데이터 내보내기', doc: '내보낸 파일 · 이용시간', how: '카카오톡, 왓츠앱, 인스타그램·스레드, 페이스북, 틱톡, 유튜브 기록, 블로그에서 내보낸 파일과 휴대폰 이용시간은 마음·관계 영역의 「내 SNS 기록」에서 넣어요. 대화뿐 아니라 내가 쓴 글과 댓글도 읽지만, 기기 안에서 단어를 세고 날짜별 숫자만 남겨요.', url: null, types: ['txt', 'json'], fills: [] }
  ];

  function sourceOf(id) { for (var i = 0; i < sources.length; i++) if (sources[i].id === id) return sources[i]; return null; }
  function snippet(t, at, len) { return t.slice(Math.max(0, at - FROM_SIDE), at + len + FROM_SIDE).replace(/\s+/g, ' ').trim(); }
  function digits(s) { return parseFloat(String(s).replace(/,/g, '')); }
  function toMan(won) { return Math.round(won / WON_PER_MAN); }
  function grouped(s) { return /^\d{1,3}(?:,\d{3})+$/.test(s); }

  /* ---------------------------------------------------------------- dates: 2026.3.31, 2026-03-31, 2026/3/31, 2026년 3월 31일 */
  var DATE = /(\d{4})\s?[.\-\/]\s?(\d{1,2})\s?[.\-\/]\s?(\d{1,2})\.?|(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
  function datesIn(s) {
    var out = [], g = new RegExp(DATE.source, 'g'), m;
    while ((m = g.exec(s))) {
      var y = +(m[1] || m[4]), mo = +(m[2] || m[5]), d = +(m[3] || m[6]);
      if (y >= 1900 && y <= 2200 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && new Date(Date.UTC(y, mo - 1, d)).getUTCMonth() === mo - 1) out.push({ at: m.index, len: m[0].length, time: Date.UTC(y, mo - 1, d), text: m[0] });
    }
    return out;
  }
  function blankDates(s) { return s.replace(new RegExp(DATE.source, 'g'), function (x) { return x.replace(/[^\n]/g, ' '); }); }

  /* ---------------------------------------------------------------- money
     One amount at the start of s (after spaces and ₩): "1억 2,000만원", "5,200만 원", "31,250,000원", "45000000".
     → {won, len, shaped, negative, foreign}. shaped: written the way money is written (원, ₩, 만, 억 or grouped thousands).
     "1억 2천" and "4천만" are understood; a figure followed by a unit this does not read ("4천 5백만") is no amount at all.
     foreign: another currency follows (USD, 달러 …), so it is not won. */
  var FOREIGN = /^\s*(?:USD|US\$|\$|달러|JPY|EUR|유로|CNY|위안|엔(?![가-힣]))/i;
  var SIGN = /^[(\-−–△▲]/;
  function amountAt(s) {
    var lead = /^\s*/.exec(s)[0].length, rest = s.slice(lead), negative = false, sign = SIGN.exec(rest);
    if (sign) { negative = true; rest = rest.slice(1); lead += 1; }
    var cur = /^\s*[₩￦]\s*/.exec(rest), hasCur = !!cur;
    if (cur) { rest = rest.slice(cur[0].length); lead += cur[0].length; }
    var m, won, shaped;
    if ((m = /^(\d[\d,]*)\s*억(?:\s*(\d[\d,]*)\s*(천\s*만?|만))?\s*원?/.exec(rest))) { won = digits(m[1]) * 1e8 + (m[2] ? digits(m[2]) * (m[3].charAt(0) === '천' ? 1000 : 1) * WON_PER_MAN : 0); shaped = true; }
    else if ((m = /^(\d[\d,]*)\s*천\s*만\s*원?/.exec(rest))) { won = digits(m[1]) * 1000 * WON_PER_MAN; shaped = true; }
    else if ((m = /^(\d[\d,]*(?:\.\d+)?)\s*만\s*원?/.exec(rest))) { won = digits(m[1]) * WON_PER_MAN; shaped = true; }
    else if ((m = /^(\d[\d,]*)(\s*원)?/.exec(rest))) { won = digits(m[1]); shaped = hasCur || !!m[2] || grouped(m[1]); }
    else return null;
    var len = lead + m[0].length;
    if (/^\s*[천백십]/.test(s.slice(len))) return null;
    if (/^\s*\)/.test(s.slice(len)) && /\($/.test(s.slice(0, lead))) negative = true;
    return { won: won, len: len, shaped: shaped, negative: negative, foreign: FOREIGN.test(s.slice(len)), plainDigits: m[1].replace(/,/g, '').length };
  }
  function usable(a) { return a && !a.negative && !a.foreign && isFinite(a.won) && a.won >= 0 && a.won <= WON_MAX; }

  /* The amount that follows a label.
     Right after the label (spaces, a colon, a line break) a figure is taken as it stands, unless it is a short plain number ("21": a form item number).
     Further along the same line (other words or a date in between) only a figure written as money is taken, and it is marked for the visitor to confirm.
     Every place the label stands is looked at: when they give different amounts the first is offered as a guess (opt.sum: their sum, for a list of accounts).
     notAfter: words just before the label that make it something else ("대출" before "잔액"). opt.minWon: smaller figures are not this label's amount. */
  function amountAfter(t, end) {
    var seg = blankDates(t.slice(end, end + LABEL_REACH));
    var skip = /^[\s:=.·|]*/.exec(seg)[0].length, a = amountAt(seg.slice(skip));
    if (a) {
      if (a.negative) return null;                                                 /* a negative figure right after the label: nothing is read from here */
      if (usable(a) && (a.shaped || a.plainDigits >= PLAIN_MIN_DIGITS)) return { won: a.won, from: snippet(t, end, skip + a.len) };
    }
    var line = seg.split('\n')[0], k = /[(\-−–△▲₩￦]?\s*\d/g, d;
    while ((d = k.exec(line))) {
      if (/\$\s*$/.test(line.slice(0, d.index))) return null;                      /* "$1,000": not won */
      var b = amountAt(line.slice(d.index));
      if (!b) continue;
      k.lastIndex = d.index + Math.max(1, b.len);
      if (!b.shaped) continue;
      if (usable(b)) return { won: b.won, from: snippet(t, end + d.index, b.len), check: 'guess' };
      return null;                                                                 /* the first money figure is negative, foreign or absurd: do not reach past it */
    }
    return null;
  }
  function afterLabel(t, re, notAfter, opt) {
    var g = new RegExp(re.source, 'g'), m, o = opt || {}, first = null, differs = false, sum = 0, n = 0;
    while ((m = g.exec(t))) {
      if (m[0].length === 0) { g.lastIndex++; continue; }
      if (notAfter && notAfter.test(t.slice(Math.max(0, m.index - BEFORE_REACH), m.index))) continue;
      var r = amountAfter(t, m.index + m[0].length);
      if (!r || r.won < (o.minWon || 0)) continue;
      n++; sum += r.won;
      if (!first) first = r; else if (r.won !== first.won) differs = true;
    }
    if (!first) return null;
    if (differs && o.sum) return sum <= WON_MAX ? { value: toMan(sum), from: first.from + ' · ' + n + '곳의 합계', check: 'guess' } : null;
    var out = { value: toMan(first.won), from: first.from };
    if (first.check || differs) out.check = 'guess';
    return out;
  }

  /* ---------------------------------------------------------------- credit score (KCB, 1–1000)
     Some screens (a bank app's score page) show the KCB and the NICE score together. Each figure is given the bureau named for it:
     the name before it ("KCB 835점 NICE 912점"), names in a row before the figures in a row ("KCB NICE / 835 912"), or the name after it.
     who: 'kcb' | 'nice' | null. direct: the name stood alone right before the figure. */
  var BUREAU = /KCB|올크레딧|코리아크레딧|NICE|나이스/gi;
  function nameBureaus(seg, cands) {
    var ev = cands.map(function (c) { return { at: c.at, c: c }; }), g = new RegExp(BUREAU.source, 'gi'), m, queue = [], waiting = null;
    while ((m = g.exec(seg))) ev.push({ at: m.index, who: /KCB|올크레딧|코리아크레딧/i.test(m[0]) ? 'kcb' : 'nice' });
    ev.sort(function (a, b) { return a.at - b.at; });
    ev.forEach(function (e) {
      if (e.c) {
        if (queue.length) { var l = queue.shift(); e.c.who = l.who; e.c.direct = l.solo && !queue.length; waiting = null; }
        else waiting = e.c;
      } else if (waiting && !queue.length) { waiting.who = e.who; waiting.direct = false; waiting = null; }   /* "835점 KCB" */
      else if (!queue.length || queue[queue.length - 1].who !== e.who) queue.push({ who: e.who, solo: !queue.length });   /* "올크레딧(KCB)" is one name */
    });
  }
  function readCredit(t) {
    var g = /신용\s*점수|신용\s*평점|KCB|올크레딧|NICE|나이스/gi, m, other = null;
    var niceOnly = /NICE|나이스/i.test(t) && !/KCB|올크레딧|코리아크레딧/i.test(t);   /* the form asks for the KCB score: another bureau's is only a guess */
    while ((m = g.exec(t))) {
      var seg = t.slice(m.index, m.index + m[0].length + KEYWORD_REACH), n = /\d+/g, d, cands = [];
      n.lastIndex = m[0].length;
      while ((d = n.exec(seg))) {
        if (d[0].length < 3 || d[0].length > 4) continue;
        var v = +d[0], before = seg.slice(0, d.index), after = seg.slice(d.index + d[0].length);
        var isRange = /[~\-–—\/]\s*$/.test(before) || /^\s*[~\-–—]\s*\d/.test(after);       /* "1~1000", "820 / 1000", "02-708-1000" */
        var isTop = /^\s*점?\s*만점/.test(after);                                           /* "1000점 만점" is the scale */
        var isOther = /^\s*(?:원|%|퍼센트|회|건|명|년|월|일|위)/.test(after) || /^[,.]\d/.test(after) || /[,.]$/.test(before);   /* an amount, a share, a count, a date */
        if (isRange || isTop || isOther || v < CREDIT_MIN || v > CREDIT_MAX) continue;
        cands.push({ v: v, at: d.index, len: d[0].length, who: null, direct: false, said: /^\s*점/.test(after) || /(?::|는|은|\n)\s*$/.test(before) });
      }
      if (!cands.length) continue;
      nameBureaus(seg, cands);
      /* the figure named as KCB's; else "835점" or "…: 835" over a number that merely comes first; another bureau's figure last */
      var pick = null, i;
      for (i = 0; i < cands.length && !pick; i++) if (cands[i].who === 'kcb') pick = cands[i];
      for (i = 0; i < cands.length && !pick; i++) if (cands[i].said && cands[i].who !== 'nice') pick = cands[i];
      for (i = 0; i < cands.length && !pick; i++) if (cands[i].who !== 'nice') pick = cands[i];
      if (!pick) pick = cands[0];
      var r = { value: pick.v, from: snippet(t, m.index + pick.at, pick.len) };
      /* certain: the only figure and not another bureau's, or KCB's own figure with every other figure named as NICE's */
      var plain = cands.length === 1 ? pick.who !== 'nice' && !niceOnly
        : pick.who === 'kcb' && pick.direct && cands.every(function (c) { return c === pick || c.who === 'nice'; });
      if (!plain) r.check = 'guess';
      if (pick.who === 'kcb') return r;
      if (!other) other = r;                                                         /* keep looking: KCB's figure may stand further on */
    }
    return other;
  }

  /* ---------------------------------------------------------------- years in the current job
     A qualification record lists one line per workplace: a start date, and an end date once it has ended.
     The line with a start date and no end date is the current job. Always a guess: the visitor confirms it. */
  function readTenure(t, today) {
    var g = /직장\s*가입자|사업장\s*가입자|(?:자격\s*)?취득일/g, m, now = today.getTime(), open = null;
    while ((m = g.exec(t))) {
      var end = m.index + m[0].length, le = t.indexOf('\n', end); if (le < 0 || le > end + LABEL_REACH) le = Math.min(t.length, end + LABEL_REACH);
      if (/지역/.test(t.slice(Math.max(0, m.index - BEFORE_REACH), m.index))) continue;        /* 지역가입자: not a workplace */
      var ds = datesIn(t.slice(end, le));
      if (ds.length !== 1 || ds[0].time > now) continue;
      if (/^\s*(?:자격\s*)?상실일?\s*[:：]?\s*\d{4}/.test(t.slice(le, le + LABEL_REACH))) continue;   /* the end date stands on the next line */
      if (!open || ds[0].time > open.time) open = { time: ds[0].time, at: end + ds[0].at, len: ds[0].len };
    }
    if (!open) return null;
    var d = new Date(open.time), years = today.getUTCFullYear() - d.getUTCFullYear();
    if (today.getUTCMonth() < d.getUTCMonth() || (today.getUTCMonth() === d.getUTCMonth() && today.getUTCDate() < d.getUTCDate())) years--;
    return { value: Math.max(0, years), from: snippet(t, open.at, open.len), check: 'guess' };
  }

  /* ---------------------------------------------------------------- spreadsheets (CSV rows) */
  function cellWon(c) {
    if (typeof c === 'number') return isFinite(c) && c >= 0 && c <= WON_MAX ? c : null;
    if (c == null) return null;
    var s = String(c).trim(); if (!s) return null;
    var a = amountAt(s);
    return usable(a) && a.len === s.length ? a.won : null;
  }
  function readSheet(rows, sid) {
    var out = {}, bal = -1, mv = -1, dt = -1, acct = false, h = -1, i, j;
    for (i = 0; i < rows.length && h < 0; i++) {
      var r = rows[i] || [];
      for (j = 0; j < r.length; j++) {
        var c = String(r[j] == null ? '' : r[j]);
        if (/평가\s*금액|평가액|평가\s*금/.test(c)) { if (mv < 0 && !/USD|\$|달러|외화/i.test(c)) mv = j; }   /* the first such column, and not one in another currency */
        else if (/잔액/.test(c) && !/대출|한도|미납|연체|상환|결제|카드|이용|납부/.test(c)) bal = j;
        else if (dt < 0 && /거래\s*일|일자|일시|날짜/.test(c)) dt = j;
        else if (/계좌\s*번호|금융\s*(?:회사|기관)|은행명?$|상품명/.test(c)) acct = true;
      }
      if (bal > -1 || mv > -1) h = i; else { dt = -1; acct = false; }
    }
    if (h < 0) return out;
    function isTotal(row) { for (var q = 0; q < row.length; q++) if (typeof row[q] === 'string' && /합\s*계|총\s*계|소\s*계|total/i.test(row[q])) return true; return false; }
    /* the date in a cell, with the time of day when the cell has one ("2026.12.01 18:00") */
    function when(cell) {
      var c = String(cell == null ? '' : cell), ds = datesIn(c); if (!ds.length) return null;
      var hm = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(c.slice(ds[0].at + ds[0].len));
      return ds[0].time + (hm && +hm[1] < 24 && +hm[2] < 60 ? (+hm[1] * 3600 + +hm[2] * 60 + (+hm[3] || 0)) * 1000 : 0);
    }
    var sum = 0, any = false, total = null, dated = [], last = null, balSum = 0, balAny = false;
    for (i = h + 1; i < rows.length; i++) {
      var row = rows[i] || [];
      if (mv > -1) { var v = cellWon(row[mv]); if (v != null) { if (isTotal(row)) total = v; else { sum += v; any = true; } } }   /* a total row repeats the positions above it */
      if (bal > -1) {
        var b = cellWon(row[bal]);
        if (b != null && !isTotal(row)) { last = b; balSum += b; balAny = true; var tm = dt > -1 ? when(row[dt]) : null; if (tm != null) dated.push({ time: tm, value: b, label: String(row[dt]) }); }
      }
    }
    if (mv > -1 && (any || total != null)) out[sid === 'crypto' ? 'derivCoin' : 'invest'] = any ? { value: toMan(sum), from: String(rows[h][mv]) + ' · 열의 합계' } : { value: toMan(total), from: String(rows[h][mv]) + ' · 합계 줄' };
    if (bal > -1 && balAny && sid !== 'broker' && sid !== 'crypto') {
      if (dated.length) {
        /* banks list newest first or oldest first: take the latest moment, and among rows of that moment the one at the newer end of the list.
           When the list does not say which end is newer and those rows differ, the pick is a guess. */
        var top = dated.reduce(function (mx, x) { return x.time > mx ? x.time : mx; }, -Infinity), tops = dated.filter(function (x) { return x.time === top; });
        var f0 = dated[0].time, l0 = dated[dated.length - 1].time, latest = f0 > l0 ? tops[0] : tops[tops.length - 1];
        var unsure = f0 === l0 && tops.some(function (x) { return x.value !== latest.value; });
        out.deposits = { value: toMan(latest.value), from: String(rows[h][bal]) + ' · ' + latest.label };
        if (unsure) out.deposits.check = 'guess';
      } else if (acct) out.deposits = { value: toMan(balSum), from: String(rows[h][bal]) + ' · 계좌별 잔액의 합계', check: 'guess' };   /* one row per account */
      else out.deposits = { value: toMan(last), from: String(rows[h][bal]) + ' · 마지막 줄', check: 'guess' };                          /* no dates to say which row is the latest */
    }
    return out;
  }

  /* text, spreadsheet rows (or null), the source id (or null: read whatever can be read), and
     opts {today: Date, how: 'file'|'paste'|'image'} → {found: [{field, value, from, check}], hints: []} */
  var NOT_DEPOSIT = /대출|론|카드|한도|미납|연체|상환|보증|납부|결제|보험료|이용/;
  var NOT_EARNED = /이자|배당|기타|퇴직|양도|연금/;   /* 이자소득금액 and the like are not what the form means by yearly income */
  var INCOME_MIN_WON = 100000;                       /* a smaller figure after an income label is not a yearly income written in won */
  function read(text, rows, sourceId, opts) {
    var t = typeof text === 'string' ? text : '', o = opts || {}, today = o.today instanceof Date ? o.today : new Date();
    var src = sourceOf(sourceId), sid = src ? src.id : null, got = {};
    if (src && !src.fills.length) return { found: [], hints: [] };                 /* a record kept for reference only: nothing is read from it */
    var allow = src ? src.fills : null;
    function put(field, r) { if (r && got[field] == null && (!allow || allow.indexOf(field) > -1)) got[field] = r; }
    function guessed(r) { if (r) r.check = 'guess'; return r; }

    if (rows && rows.length) { var sh = readSheet(rows, sid), k; for (k in sh) put(k, sh[k]); }
    if (t) {
      put('credit', readCredit(t));
      if (sid !== 'hometax_biz') {                                                 /* 과세표준 on a VAT certificate is sales, not income */
        var inc = { minWon: INCOME_MIN_WON };
        put('annualIncome', afterLabel(t, /총\s*급여(?:\s*액)?|과세\s*대상\s*급여(?:\s*액)?/, null, inc));
        put('annualIncome', guessed(afterLabel(t, /종합\s*소득\s*금액|근로\s*소득\s*금액/, null, inc)));
        put('annualIncome', guessed(afterLabel(t, /소득\s*금액|연\s*소득|연봉/, NOT_EARNED, inc)));
      }
      if (!sid || sid === 'nhis_qual' || sid === 'employment24' || sid === 'nps') put('tenure', readTenure(t, today));
      if (sid === 'crypto') put('derivCoin', afterLabel(t, /총\s*보유\s*자산|보유\s*자산|총\s*평가(?:\s*금액)?|평가\s*금액/));
      else {
        if (sid !== 'broker') {
          put('deposits', afterLabel(t, /총\s*잔액|잔액\s*(?:합계|총액)/, NOT_DEPOSIT));                /* a total, when the record gives one */
          put('deposits', afterLabel(t, /(?:예금|계좌|현재|통장)\s*잔액|출금\s*가능\s*(?:금액|잔액)|잔\s*액/, NOT_DEPOSIT, { sum: sid === 'accountinfo' }));
        }
        put('invest', afterLabel(t, /총\s*평가\s*금액|평가\s*금액\s*합계|평가\s*금액|평가\s*총액|주식\s*평가(?:금)?액/));
      }
    }
    var found = Object.keys(got).map(function (f) { var r = got[f]; return { field: f, value: r.value, from: r.from || '', check: r.check || (o.how === 'image' ? 'image' : null) }; });
    return { found: found, hints: [] };
  }

  var GUESS = [
    [/소득금액|원천징수|홈택스|hometax/, 'hometax_income'], [/과세표준|사업자등록/, 'hometax_biz'], [/진료.?내역|진료받은/, 'nhis_visits'], [/건강검진|검진결과/, 'nhis_check'],
    [/자격\s*득실|자격확인/, 'nhis_qual'], [/나의건강기록/, 'myhealth'], [/국민연금|예상연금|내연금/, 'nps'], [/고용보험|고용24|피보험/, 'employment24'],
    [/등기사항|건축물대장|등기부/, 'gov24_property'], [/자동차등록|등록원부/, 'car365'], [/교통사고사실|운전경력/, 'police_accident'],
    [/kcb|nice|올크레딧|지키미|신용\s*점수|신용\s*평점/, 'kcb_nice'], [/크레딧포유|credit4u/, 'credit4u'], [/어카운트인포|계좌통합|accountinfo/, 'accountinfo'],
    [/내보험다보여|보험가입내역/, 'insurance'], [/통합연금/, 'pension_portal'], [/카히스토리|사고이력/, 'carhistory'], [/업비트|빗썸|코인원|binance|upbit|bithumb|가상자산/, 'crypto'],
    [/티맵|tmap|카카오내비|운전점수/, 'tmap'], [/걸음|steps|삼성헬스|apple health/, 'health_app'], [/스크린타임|디지털 웰빙|screen time/, 'screentime'],
    [/잔고|평가\s*금액|증권|종목명/, 'broker'], [/거래\s*내역|입출금|은행|거래\s*일시|잔액/, 'bank'], [/카드|card/, 'card']
  ];
  function guess(name, text) {
    var s = (String(name || '') + ' ' + String(text || '').slice(0, 4000)).toLowerCase();
    for (var i = 0; i < GUESS.length; i++) if (GUESS[i][0].test(s)) return GUESS[i][1];
    return null;
  }

  return { sources: sources, fields: fields, chronicList: [], read: read, guess: guess };
});
