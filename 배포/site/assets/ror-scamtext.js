/* ROR Labs — "이 문자 괜찮아?" (check.html, a pilot): finds the signals of known scam texts in a text the visitor pasted
   or read from a screenshot. Pure functions: text in, signals out. Nothing here touches the page, storage or the network,
   so the same file runs in the browser (window.RORScamText) and in the Node tests.

   Every rule comes from a public warning (source.name, source.url, source.date). A rule that is not in a warning does not
   go in. Finding no signal never means a text is safe: summary() says so, and the page always shows how to check. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RORScamText = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* a very long paste is cut here: scam texts are short (a long text message is about 1,000 letters), and the link
     pattern costs more on long runs of letters */
  var MAX_CHARS = 5000;

  var SRC = {
    joint: { name: '과기정통부·금융위·경찰청·KISA 등 공동 스미싱 주의 안내', url: 'https://www.korea.kr/news/policyNewsView.do?newsId=148959241', date: '2025-09' },
    kisaOutage: { name: 'KISA 정부시스템 장애 사칭 스미싱 주의', url: 'https://www.kisa.or.kr/402/form?postSeq=2540', date: '2025-09-30' },
    fssCard: { name: '금융감독원 카드배송 사칭 소비자경보(아주경제 보도)', url: 'https://www.ajunews.com/view/20250213162254171', date: '2025-02-13' },
    callFirst: { name: '전화를 먼저 걸게 하는 피싱 수법(뉴시스 보도)', url: 'https://www.newsis.com/view/NISX20250829_0003308876', date: '2025-08-29' },
    shortUrl: { name: 'LG유플러스 스미싱 단축 URL 분석 발표', url: 'https://www.lg.co.kr/media/release/28651', date: '2025-02-11' },
    family: { name: '자녀 사칭 메신저피싱 수법(비즈니스워치 보도)', url: 'https://news.bizwatch.co.kr/article/finance/2021/05/17/0015', date: '2021-05-17' }
  };

  /* addresses that hide where they lead; the list is ours, from shorteners seen in Korean texts */
  var SHORTENERS = ['bit.ly', 'me2.do', 'han.gl', 'vo.la', 'url.kr', 't.ly', 'tinyurl.com', 'is.gd', 'buly.kr', 'c11.kr',
    'naver.me', 'goo.gl', 'ow.ly', 'cutt.ly', 'shorturl.at', 't.co', 'rb.gy', 'zrr.kr', 'muz.so', 'sbz.kr', 'abit.ly'];
  var TLD = 'com|net|org|kr|co|me|ly|gl|gd|do|io|xyz|top|shop|site|info|link|click|app|vip|live|icu|cn|to|be|so|cc|in|la|at|gy|us|biz|online|store|cyou|sbs|ink|work|lol|mom|fun';
  /* endings that scam links use often; a bare name like "naver.com" with no path counts as a link only with one of these */
  var RISKY_TLD = /\.(xyz|top|shop|site|info|link|click|vip|live|icu|cyou|sbs|ink|work|lol|mom|fun|online|store)$/;
  /* a link stops at a space, a quote or a bracket, and at the first Korean letter ("bit.ly/x에서" is "bit.ly/x") */
  var STOP = '\\s<>"\')\\]\\u3131-\\u318E\\uAC00-\\uD7A3';
  /* group 1 is the character before a bare name, so "user@naver.com" and "fine.So" are not read as links
     (no lookbehind: older iPhone browsers cannot parse it) */
  var LINK = new RegExp('(?:https?:\\/\\/|www\\.)[^' + STOP + ']+|(^|[^@\\w.-])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:' + TLD + ')(?![a-z0-9-])(\\/[^' + STOP + ']*)?)', 'gi');
  var PHONE = /(?:^|\D)(?:(?:\+?82[-.\s]?|0)\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}|1[5-9]\d{2}[-.\s]?\d{4})(?!\d)/;
  var INVISIBLE = /[\u00AD\u200B-\u200F\u2060-\u2064\uFEFF]/g;
  /* a theme (a fine, a parcel) is a signal only when the text also asks you to act: a link, a number or a request */
  var ACT = /(입력|보내|알려|설치|클릭|누르|눌러|접속|조회)/;

  function hostOf(link) {
    var h = link.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
    return h.replace(/^.*@/, '').replace(/:\d*$/, '').replace(/^www\./, '');
  }
  function acts(t) { return t.links.length > 0 || PHONE.test(t.text) || ACT.test(t.flat); }

  /* each test gets { text, flat, links }: flat is the text in lower case with every space removed, so a word a picture
     reader split into single letters ("범 칙 금") still matches */
  var RULES = [
    { id: 'gov-outage-link', level: 'high', source: SRC.kisaOutage,
      title: '정부 시스템 장애 안내에 인터넷 주소가 있어요',
      why: '정부는 시스템 장애 안내 문자에 인터넷 주소를 넣지 않는다고 밝혔어요. 이런 문자는 사칭이에요.',
      test: function (t) { return t.links.length > 0 && /시스템(장애|오류|복구)|전산(장애|오류)|국정자원/.test(t.flat); } },
    { id: 'remote-app', level: 'high', source: SRC.fssCard,
      title: '원격제어 앱을 깔라고 해요',
      why: '상담원을 사칭해 원격제어 앱을 깔게 한 뒤 휴대폰을 넘겨받는 수법이에요. 금융회사와 공공기관은 앱 설치를 요구하지 않아요.',
      test: function (t) { return /팀뷰어|퀵서포트|애니데스크|원격제어|원격지원|리모트뷰|알서포트|teamviewer|anydesk|quicksupport/.test(t.flat); } },
    { id: 'app-install', level: 'high', source: SRC.joint,
      title: '문자로 앱을 설치하라고 해요',
      why: '앱은 문자 속 링크가 아니라 공식 앱 마켓에서만 받으라고 안내하고 있어요.',
      test: function (t) { return /\.apk(?![a-z])/.test(t.flat) || /(앱|어플|애플리케이션|프로그램)(을|를)?(설치|다운)/.test(t.flat); } },
    { id: 'personal-info', level: 'high', source: SRC.joint,
      title: '신분증이나 금융정보를 달라고 해요',
      why: '본인인증이나 지원금을 핑계로 신분증·금융정보를 요구하면 절대 입력하거나 알려 주지 말라고 안내하고 있어요.',
      test: function (t) {
        return /(신분증|주민(등록)?번호|계좌번호|비밀번호|보안카드|카드번호|cvc|인증번호|(^|[^a-z])otp)[^.!?]{0,8}?(입력|알려|보내|촬영|찍어|제출|전송)/.test(t.flat);
      } },
    { id: 'family-new-phone', level: 'high', source: SRC.family,
      title: '가족인데 휴대폰이 고장 났다고 해요',
      why: '자녀나 가족을 사칭해 휴대폰이 고장 났다며 다른 번호로 연락하게 하는 수법이에요. 원래 번호로 전화해 직접 확인하세요.',
      test: function (t) {
        return /엄마|아빠|어머니|아버지|이모|삼촌|고모|할머니|할아버지/.test(t.flat) &&
          /(폰|휴대폰|핸드폰|휴대전화)(액정)?(이|가)?(고장|깨|수리|분실|잃어버|망가|안돼|안되|박살)|번호(가)?바뀌|새번호|임시번호/.test(t.flat);
      } },
    { id: 'gift-card', level: 'high', source: SRC.family,
      title: '상품권을 사서 보내라고 해요',
      why: '상품권을 사서 사진이나 번호를 보내 달라는 것은 메신저피싱에서 흔히 쓰는 수법이에요.',
      test: function (t) { return /상품권|기프트카드|구글플레이카드|기프트코드/.test(t.flat) && /(사서|사다|구매|구입|핀번호|사진|번호|보내|충전)/.test(t.flat); } },
    { id: 'card-delivery', level: 'high', source: SRC.fssCard,
      title: '신청한 적 없는 카드가 배송된대요',
      why: '카드 배송을 사칭해 가짜 콜센터로 전화하게 하는 수법이에요. 카드사 앱이나 홈페이지의 대표번호로 직접 확인하세요.',
      test: function (t) { return /카드(가|를)?(발급|배송|배달|발송)|카드배송|배송기사|집배원/.test(t.flat); } },
    { id: 'call-back', level: 'high', source: SRC.callFirst,
      title: '본인이 아니면 이 번호로 전화하래요',
      why: '결제·신청을 하지 않았다면 연락하라며 전화를 먼저 걸게 하는 수법이에요. 문자 속 번호 말고 직접 찾은 대표번호로 확인하세요.',
      test: function (t) {
        return PHONE.test(t.text) && /본인(이|께서)?(신청|결제|주문|구매|사용)?(하지|하시지)?않|본인(이)?아니|본인이아닐|아니시면|아닐경우|아닌경우/.test(t.flat);
      } },
    { id: 'account', level: 'high', source: SRC.joint,
      title: '계정이 위험하다며 링크를 눌러 보래요',
      why: '계정 해킹·로그인 시도를 알리는 척하며 가짜 로그인 화면으로 보내는 계정탈취형 문자가 크게 늘었어요.',
      test: function (t) { return t.links.length > 0 && /계정|로그인|비밀번호(변경|재설정)|해킹|비정상접속|접속시도/.test(t.flat); } },
    { id: 'short-link', level: 'high', source: SRC.shortUrl,
      title: '주소를 줄여서 목적지를 숨겼어요',
      why: '줄인 주소는 실제로 어디로 가는지 보이지 않아요. 사기 문자는 차단을 피하려고 주소를 줄여 써요.',
      test: function (t) { return t.links.some(function (l) { return SHORTENERS.indexOf(hostOf(l)) >= 0; }); } },
    { id: 'money-transfer', level: 'mid', source: SRC.fssCard,
      title: '돈을 옮기라고 해요',
      why: '국가기관과 금융회사는 문자나 전화로 이체를 요구하지 않아요.',
      test: function (t) { return /안전계좌|보호계좌|(이체|송금|입금)(해주세요|하세요|하십시오|바랍니다|요망|해줘|해달|부탁)/.test(t.flat); } },
    { id: 'public-agency', level: 'mid', source: SRC.joint,
      title: '공공기관 고지처럼 보여요',
      why: '범칙금·과태료·지원금 안내를 사칭한 문자가 문자결제사기의 절반이 넘어요. 고지는 기관 홈페이지나 앱에서 직접 확인하세요.',
      test: function (t) { return acts(t) && /범칙금|과태료|교통법규|무단투기|고지서|지원금|환급금|건강검진|국세청|검찰|경찰청|법원|민원24|정부24|교통민원/.test(t.flat); } },
    { id: 'parcel', level: 'mid', source: SRC.joint,
      title: '택배·배송 안내처럼 보여요',
      why: '택배 배송 조회를 사칭한 문자가 자주 퍼져요. 배송은 쇼핑한 곳이나 택배사 앱에서 직접 확인하세요.',
      test: function (t) { return acts(t) && /택배|배송조회|운송장|주소(지)?(불일치|확인|오류|변경|불명)|배송(불가|지연|실패|보류)|보관중/.test(t.flat); } },
    { id: 'link', level: 'mid', source: SRC.joint,
      title: '인터넷 주소가 들어 있어요',
      why: '출처가 확실하지 않은 문자 속 주소는 누르지 말라고 안내하고 있어요. 필요한 곳은 직접 찾아 들어가세요.',
      test: function (t) { return t.links.length > 0; } }
  ];

  function linksIn(text) {
    var seen = [], m;
    LINK.lastIndex = 0;
    while ((m = LINK.exec(text))) {
      /* a bare name ("naver.com") counts only with a path, a risky ending or a short-link host */
      if (m[2] !== undefined && !m[3] && !RISKY_TLD.test(m[2].toLowerCase()) && SHORTENERS.indexOf(hostOf(m[2])) < 0) continue;
      var l = (m[2] !== undefined ? m[2] : m[0]).replace(/[.,!?。…~:]+$/, '');
      if (seen.indexOf(l) < 0) seen.push(l);
    }
    return seen;
  }

  function check(input) {
    /* NFKC turns wide letters ("ｂｉｔ.ｌｙ") into plain ones; invisible spaces are dropped */
    var text = typeof input === 'string' ? input.slice(0, MAX_CHARS).normalize('NFKC').replace(INVISIBLE, '') : '';
    var t = { text: text, flat: text.toLowerCase().replace(/\s+/g, ''), links: linksIn(text) };
    var signals = RULES.filter(function (r) { return r.test(t); }).map(function (r) {
      return { id: r.id, level: r.level, title: r.title, why: r.why, source: r.source };
    });
    var high = signals.filter(function (s) { return s.level === 'high'; });
    var mid = signals.filter(function (s) { return s.level !== 'high'; });
    return { signals: high.concat(mid), links: t.links, count: signals.length };
  }

  function summary(r) {
    if (!r || !r.count) return '알려진 사기 수법의 신호를 찾지 못했어요. 그래도 믿어도 된다는 뜻은 아니에요. 이 화면은 공개된 수법 몇 가지만 찾아요.';
    return '알려진 사기 수법의 신호를 ' + r.count + '개 찾았어요. 링크와 번호를 누르지 말고, 아래 방법으로 직접 확인하세요.';
  }

  return { RULES: RULES, SOURCES: SRC, MAX_CHARS: MAX_CHARS, check: check, summary: summary, linksIn: linksIn };
});
