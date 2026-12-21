/* ROR Labs — 마음·관계 SNS 분석: chat export parsers. Text in, messages out. Nothing here touches the page, storage
   or the network, so the same file runs in the page (window.RORMindParse) and in the Node tests.

   A message is {t, who, text}. t is epoch ms built from the wall-clock time printed in the file (the device's local
   time zone), so new Date(t).getHours() is the hour the file shows. who and text exist only while parsing: the
   caller turns them into numbers and drops them.

   Parsers are stateful (push / end) so a big export can be read chunk by chunk with the same result as one pass.
   One parse function per source; detect() returns the source id or null. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RORMindParse = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_CHUNK = 1 << 20;
  var DETECT_HEAD = 2048;
  var MAX_NAME_LENGTH = 60;

  var BOM = /^\uFEFF/;
  var LEADING_MARKS = /^[\u200E\u200F]+/;
  var MARKS_AND_SPACE = /^[\u200E\u200F\s]+|[\u200E\u200F\s]+$/g;

  /* every dated line: y, m, d, 오전/오후 (optional for 24-hour exports), h, min, rest */
  var KAKAO_ANDROID = /^(\d{4})년 (\d{1,2})월 (\d{1,2})일 (?:(오전|오후) )?(\d{1,2}):(\d{2}), (.*)$/;
  var KAKAO_IOS = /^(\d{4})\. (\d{1,2})\. (\d{1,2})\. (?:(오전|오후) )?(\d{1,2}):(\d{2}), (.*)$/;
  var WA_ANDROID = /^(\d{4})\. (\d{1,2})\. (\d{1,2})\. (?:(오전|오후) )?(\d{1,2}):(\d{2}) - (.*)$/;
  var WA_IOS = /^\[(\d{4})\. (\d{1,2})\. (\d{1,2})\. (?:(오전|오후) )?(\d{1,2}):(\d{2})(?::\d{2})?\] (.*)$/;

  var KAKAO_PC_MESSAGE = /^\[(.+?)\] \[(오전|오후) (\d{1,2}):(\d{2})\] (.*)$/;
  var KAKAO_PC_DATE = /^-{3,} (\d{4})년 (\d{1,2})월 (\d{1,2})일 .*-{3,}$/;
  var DATE_LINE = /^(\d{4})년 (\d{1,2})월 (\d{1,2})일(?: [월화수목금토일]요일)?$/;
  var KAKAO_HEAD = /^(.+?) 님과 카카오톡 대화$/;
  var KAKAO_HEAD_GROUP = /^(.+) 카카오톡 대화$/;
  var SAVED_LINE = /^저장한 날짜 : /;
  var KAKAO_SYSTEM = /^.{1,100}(?:님이 들어왔습니다|님이 나갔습니다|님을 초대했습니다|님을 초대하였습니다)\.$/;
  var NAME_LOOKS_LIKE_SENTENCE = /["“”]|님[이을가께]\s/;

  /* whole-message placeholders that carry no words */
  var PLACEHOLDERS = [
    /^사진$/, /^사진 \d+장$/, /^동영상$/, /^이모티콘$/, /^\(이모티콘\)$/, /^파일: /, /^음성메시지$/,
    /^삭제된 메시지입니다\.?$/, /^이 메시지는 삭제되었습니다\.?$/, /^<미디어 없음>$/, /^<Media omitted>$/,
    /^(?:이미지|동영상|스티커|오디오|GIF|문서|연락처 카드|위치) 생략됨$/
  ];

  function toEpoch(y, mo, d, ap, h, mi) {
    var hour = Number(h);
    if (ap) {
      hour = hour % 12;
      if (ap === '오후') hour += 12;
    }
    return new Date(Number(y), Number(mo) - 1, Number(d), hour, Number(mi)).getTime();
  }

  function isPlaceholder(text) {
    var t = text.replace(MARKS_AND_SPACE, '');
    if (t === '') return true;
    for (var i = 0; i < PLACEHOLDERS.length; i++) if (PLACEHOLDERS[i].test(t)) return true;
    return false;
  }

  /* "name<sep>text" → {who, text}, or null when the rest is a system line */
  function splitSender(rest, sep) {
    var idx = rest.indexOf(sep);
    if (idx <= 0) return null;
    var who = rest.slice(0, idx);
    if (who.length > MAX_NAME_LENGTH || NAME_LOOKS_LIKE_SENTENCE.test(who)) return null;
    return { who: who, text: rest.slice(idx + sep.length) };
  }

  function datedEvent(m, sep) {
    var sender = splitSender(m[7], sep);
    if (!sender) return { type: 'system' };
    return { type: 'msg', t: toEpoch(m[1], m[2], m[3], m[4], m[5], m[6]), who: sender.who, text: sender.text };
  }

  function dateOnly(m) { return { type: 'date', date: [m[1], m[2], m[3]] }; }

  /* line recognizers: (line, state) → event or null */
  function kakaoPc(line, st) {
    var m = KAKAO_PC_DATE.exec(line);
    if (m) return dateOnly(m);
    m = KAKAO_PC_MESSAGE.exec(line);
    if (!m) return null;
    if (!st.date) return { type: 'system' };
    return { type: 'msg', t: toEpoch(st.date[0], st.date[1], st.date[2], m[2], m[3], m[4]), who: m[1], text: m[5] };
  }
  function kakaoDateLine(line) { var m = DATE_LINE.exec(line); return m ? dateOnly(m) : null; }
  function kakaoAndroid(line) { var m = KAKAO_ANDROID.exec(line); return m ? datedEvent(m, ' : ') : null; }
  function kakaoIos(line) { var m = KAKAO_IOS.exec(line); return m ? datedEvent(m, ' : ') : null; }
  function waAndroid(line) { var m = WA_ANDROID.exec(line); return m ? datedEvent(m, ': ') : null; }
  function waIos(line) { var m = WA_IOS.exec(line); return m ? datedEvent(m, ': ') : null; }

  var FORMATS = {
    kakao: [kakaoPc, kakaoDateLine, kakaoAndroid, kakaoIos],
    whatsapp: [waIos, waAndroid]
  };

  function cleanRoomName(fileName) {
    return String(fileName || '')
      .replace(/^.*[\\/]/, '')
      .replace(/\.(txt|zip)$/i, '')
      .replace(/^WhatsApp (?:Chat with|채팅 -|채팅)\s*/i, '')
      .replace(/^\s+|\s+$/g, '');
  }

  function createParser(source, room, opts) {
    var onMessage = opts && typeof opts.onMessage === 'function' ? opts.onMessage : null;
    var formats = FORMATS[source];
    var st = { date: null, seen: false, cur: null, carry: '', first: true, room: room || '' };
    var messages = [];
    var names = [];
    var known = Object.create(null);

    function flush() {
      var cur = st.cur;
      st.cur = null;
      if (!cur) return;
      var text = cur.text.replace(/\s+$/, '');
      if (isPlaceholder(text)) return;
      var msg = { t: cur.t, who: cur.who, text: text };
      if (onMessage) onMessage(msg); else messages.push(msg);
      if (!known[cur.who]) { known[cur.who] = true; names.push(cur.who); }
    }

    function header(line) {
      if (SAVED_LINE.test(line) || source !== 'kakao' || st.room) return;
      var m = KAKAO_HEAD.exec(line) || KAKAO_HEAD_GROUP.exec(line);
      if (m) st.room = m[1];
    }

    function handle(raw) {
      var line = raw.replace(/\r$/, '');
      if (source === 'whatsapp') line = line.replace(LEADING_MARKS, '');
      for (var i = 0; i < formats.length; i++) {
        var ev = formats[i](line, st);
        if (!ev) continue;
        st.seen = true;
        flush();
        if (ev.type === 'date') st.date = ev.date;
        else if (ev.type === 'msg') st.cur = { t: ev.t, who: ev.who, text: ev.text.replace(LEADING_MARKS, '') };
        return;
      }
      if (!st.seen) { header(line); return; }
      if (!st.cur) return;
      if (source === 'kakao' && KAKAO_SYSTEM.test(line)) { flush(); return; }
      st.cur.text += '\n' + line;
    }

    return {
      push: function (chunk) {
        var s = st.carry + chunk;
        if (st.first && s.length) { s = s.replace(BOM, ''); st.first = false; }
        var lines = s.split('\n');
        st.carry = lines.pop();
        for (var i = 0; i < lines.length; i++) handle(lines[i]);
      },
      end: function () {
        if (st.carry !== '') handle(st.carry);
        st.carry = '';
        flush();
        return { source: source, room: st.room, names: names.slice(), messages: messages.slice() };
      }
    };
  }

  /* opts.onMessage(msg): each finished message is handed over and not stored, so end() returns messages: [] */
  function createKakaoParser(opts) { return createParser('kakao', '', opts); }
  function createWhatsAppParser(fileName, opts) {
    if (fileName && typeof fileName === 'object') { opts = fileName; fileName = ''; }
    return createParser('whatsapp', cleanRoomName(fileName), opts);
  }

  function parseKakao(text) {
    var p = createKakaoParser();
    p.push(String(text));
    return p.end();
  }

  function parseWhatsApp(text, fileName) {
    var p = createWhatsAppParser(fileName);
    p.push(String(text));
    return p.end();
  }

  /* split on line boundaries; every piece but the last ends with a newline */
  function chunks(text, size) {
    var n = size > 0 ? size : DEFAULT_CHUNK;
    var out = [];
    var pos = 0;
    while (pos < text.length) {
      var nl = text.indexOf('\n', pos + n - 1);
      if (nl < 0) { out.push(text.slice(pos)); break; }
      out.push(text.slice(pos, nl + 1));
      pos = nl + 1;
    }
    return out;
  }

  function headLines(head) {
    return String(head || '').replace(BOM, '').slice(0, DETECT_HEAD).split(/\r?\n/);
  }

  function detectText(lines) {
    var i;
    for (i = 0; i < lines.length; i++) {
      if (KAKAO_HEAD.test(lines[i]) || KAKAO_HEAD_GROUP.test(lines[i])) return 'kakao';
    }
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].replace(LEADING_MARKS, '');
      if (WA_ANDROID.test(line) || WA_IOS.test(line)) return 'whatsapp';
    }
    return null;
  }

  /* file name + first 2KB → source id. Ids for sources whose parsers come later are matched by name or head only. */
  function detect(name, head) {
    var n = String(name || '').toLowerCase();
    var h = String(head || '').replace(BOM, '').slice(0, DETECT_HEAD);
    var byText = detectText(headLines(h));
    if (byText) return byText;
    if (/whatsapp|왓츠앱/.test(n)) return 'whatsapp';
    if (/kakao|카카오톡/.test(n)) return 'kakao';
    if (/screen.?time|스크린.?타임|이용.?시간|digital.?wellbeing/.test(n)) return 'screentime';
    if (/instagram/.test(n)) return 'instagram';
    if (/facebook/.test(n)) return 'facebook';
    if (/youtube|watch-history|시청.?기록/.test(n)) return 'youtube';
    if (/tiktok/.test(n)) return 'tiktok';
    if (/blog|\.xml$|\.rss$/.test(n) || /<rss[\s>]|<feed[\s>]/.test(h)) return 'blog';
    return null;
  }

  return {
    detect: detect,
    chunks: chunks,
    parseKakao: parseKakao,
    parseWhatsApp: parseWhatsApp,
    createKakaoParser: createKakaoParser,
    createWhatsAppParser: createWhatsAppParser
  };
});
