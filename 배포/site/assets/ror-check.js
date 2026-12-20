/* ROR Labs — "이 문자 괜찮아?" page (check.html, a pilot). Reads the pasted text, or a screenshot through ROROcr on this
   device, runs RORScamText.check and shows the signals. The text is never sent, stored or put in the address bar, and
   everything is written with textContent. Links found in the text are shown as plain text, never as links. */
(function () {
  'use strict';
  var S = window.RORScamText;
  var $ = function (id) { return document.getElementById(id); };
  var text = $('cText'), go = $('cGo'), file = $('cFile'), clear = $('cClear'), msg = $('cMsg');
  var result = $('cResult'), sum = $('cSum'), list = $('cList'), links = $('cLinks');
  /* each picture read gets a number; a read that "지우기" or a newer picture overtook is ignored when it ends */
  var reading = 0;
  var OCR_WHY = {
    'ocr-size': '사진이 너무 커요. 문자 부분만 다시 캡처해 주세요.',
    'ocr-load': '글자 읽기 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.',
    'ocr-read': '사진에서 글자를 읽지 못했어요. 문자를 복사해 붙여 넣어 주세요.',
    'ocr-timeout': '읽는 데 너무 오래 걸려요. 문자 부분만 캡처하거나 붙여 넣어 주세요.'
  };

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function show() {
    if (!S) { msg.textContent = '화면을 불러오지 못했어요. 새로고침해 주세요.'; return; }
    var v = text.value;
    if (!v.trim()) { msg.textContent = '확인할 문자를 붙여 넣어 주세요.'; result.hidden = true; text.focus(); return; }
    msg.textContent = '';
    var r = S.check(v);
    sum.textContent = S.summary(r);
    sum.classList.toggle('found', r.count > 0);
    list.textContent = '';
    r.signals.forEach(function (s) {
      var li = el('li', s.level);
      li.appendChild(el('b', null, s.title));
      li.appendChild(el('p', null, s.why));
      var src = el('small', null, '근거: ');
      var a = el('a', null, s.source.name + ' (' + s.source.date + ')');
      a.href = s.source.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      src.appendChild(a);
      li.appendChild(src);
      list.appendChild(li);
    });
    links.textContent = '';
    links.hidden = !r.links.length;
    if (r.links.length) {
      links.appendChild(el('div', null, '문자 속 주소 (누르지 마세요)'));
      r.links.forEach(function (l) { var d = el('div'); d.appendChild(el('code', null, l)); links.appendChild(d); });
    }
    result.hidden = false;
    sum.focus();   /* screen readers read the summary, and the phone scrolls to it */
  }

  function readPicture(f) {
    if (!f) return;
    if (!window.ROROcr) { msg.textContent = OCR_WHY['ocr-load']; return; }
    var mine = ++reading;
    go.disabled = true; file.disabled = true;
    msg.textContent = '사진에서 글자를 읽는 중이에요. 처음에는 조금 걸려요.';
    window.ROROcr.toText(f).then(function (t) {
      if (mine !== reading) return;
      var read = String(t || '').trim();
      if (!read) throw new Error('ocr-read');
      text.value = read;
      show();   /* show() clears the message, so it is set after */
      msg.textContent = '사진에서 읽은 글이에요. 틀린 글자가 있으면 고친 뒤 다시 찾아 주세요.';
    }).catch(function (e) {
      if (mine === reading) msg.textContent = OCR_WHY[e && e.message] || OCR_WHY['ocr-read'];
    }).then(function () {
      if (mine !== reading) return;
      go.disabled = false; file.disabled = false; file.value = '';
    });
  }

  go.addEventListener('click', show);
  file.addEventListener('change', function () { readPicture(file.files && file.files[0]); });
  clear.addEventListener('click', function () {
    reading++;   /* a picture still being read is dropped */
    go.disabled = false; file.disabled = false; file.value = '';
    text.value = ''; result.hidden = true; msg.textContent = ''; text.focus();
  });
  text.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) show(); });
})();
