/* ROR Labs — 의견 받기 ("Pass it on"): leave one thing that made you safer; read what others left.
   Everything a visitor wrote is put on the page with textContent, never as HTML. */
(function () {
  'use strict';
  function monthOf(month) { var p = String(month || '').split('-'); var m = +p[1]; return m >= 1 && m <= 12 ? { y: p[0], m: m } : null; }
  var EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WORDS = {
    ko: {
      areas: { M1: '건강', M2: '사고', M3: '교통', M4: '돈', M5: '집', M6: '범죄·보안', M7: '재해·환경', M8: '마음·관계', M9: '법·제도' },
      kinds: {
        risk: { tag: '', label: '내가 한 일', hint: '예: 출근을 30분 앞당겨서 가장 막히는 시간을 피했어요.' },
        site: { tag: '사이트 의견', label: '느낀 점', hint: '예: 결과 화면의 범위 표시가 휴대폰에서 읽기 어려웠어요.' },
        other: { tag: '기타', label: '하고 싶은 말', hint: '예: 부모님도 쓰실 수 있게 글씨를 키우는 기능이 있으면 좋겠어요.' }
      },
      said: {
        sent: '고맙습니다. 확인한 뒤에 다른 분들께 보여 드릴게요.',
        length: '한두 문장이면 충분해요. 10자에서 280자 사이로 적어 주세요.',
        contact: '링크, 이메일 주소, 전화번호, 메신저 아이디, 꺾쇠 기호는 빼 주세요.',
        area: '어느 분야 이야기인지 골라 주세요.',
        kind: '무엇에 대한 이야기인지 골라 주세요.',
        rate: '오늘은 여기까지 받을게요. 내일 다시 남겨 주세요.',
        full: '먼저 온 의견을 아직 읽는 중이에요. 며칠 뒤에 다시 남겨 주세요.',
        offline: '보내지 못했어요. 잠시 뒤에 다시 해 주세요.',
        empty: '아직 올라온 의견이 없어요. 첫 번째로 남겨 보세요.',
        unread: '지금은 목록을 불러올 수 없어요.',
        account: '아이디를 확인하지 못해서 보내지 않았어요. 체크를 풀거나 다시 해 주세요.',
        back: 'ROR Labs가 여기로 답할 수 있게 해 주세요. 내 아이디: ',
        inbox: '내가 남긴 의견에 온 답',
        us: 'ROR Labs',
        you: '나',
        answer: '답 쓰기',
        send: '보내기',
        threadFull: '이 대화는 가득 찼어요. 위에서 새로 남겨 주세요.'
      },
      when: function (month) { var d = monthOf(month); return d ? d.y + '년 ' + d.m + '월' : ''; }
    },
    en: {
      areas: { M1: 'Health', M2: 'Accidents', M3: 'Getting around', M4: 'Money', M5: 'Home', M6: 'Crime and security', M7: 'Disaster and environment', M8: 'Mind and relationships', M9: 'Law and rights' },
      kinds: {
        risk: { tag: '', label: 'What I did', hint: 'For example: I started leaving for work 30 minutes earlier and now miss the worst of the traffic.' },
        site: { tag: 'About the site', label: 'What I noticed', hint: 'For example: the range on the result screen was hard to read on my phone.' },
        other: { tag: 'Other', label: 'What I want to say', hint: 'For example: a larger-text option would help my parents use this.' }
      },
      said: {
        sent: 'Thank you. We will read it and then show it to others.',
        length: 'A sentence or two is enough. Please write between 10 and 280 characters.',
        contact: 'Please leave out links, email addresses, phone numbers, messenger IDs and angle brackets.',
        area: 'Please choose which area this is about.',
        kind: 'Please choose what this is about.',
        rate: 'That is all we can take today. Please come back tomorrow.',
        full: 'We are still reading the notes that came before. Please try again in a few days.',
        offline: 'It did not go through. Please try again in a moment.',
        empty: 'Nothing has been posted yet. Be the first.',
        unread: 'The list cannot be loaded right now.',
        account: 'We could not confirm your ID, so nothing was sent. Untick the box or try again.',
        back: 'Let ROR Labs answer me here. My ID: ',
        inbox: 'Answers to what I left',
        us: 'ROR Labs',
        you: 'Me',
        answer: 'Write an answer',
        send: 'Send',
        threadFull: 'This conversation is full. Please start a new one above.'
      },
      when: function (month) { var d = monthOf(month); return d ? EN_MONTHS[d.m - 1] + ' ' + d.y : ''; }
    }
  };
  function wordsFor(lang) { return /^ko/i.test(String(lang || '')) ? WORDS.ko : WORDS.en; }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { wordsFor: wordsFor }; return; }

  var root = document.getElementById('ideas');
  if (!root) return;
  var W = wordsFor(document.documentElement.lang), AREAS = W.areas, KINDS = W.kinds, SAID = W.said, when = W.when;
  var MIN_LEN = 10, MAX_LEN = 280;
  var form = root.querySelector('form'), kind = root.querySelector('#ideaKind'), area = root.querySelector('#ideaArea'), text = root.querySelector('textarea');
  var areaBox = root.querySelector('[data-area-box]'), textLabel = root.querySelector('[data-text-label]');
  var left = root.querySelector('[data-left]'), note = root.querySelector('[data-note]'), list = root.querySelector('[data-list]');
  var button = form.querySelector('button[type=submit]');
  var backBox = root.querySelector('[data-back]'), back = root.querySelector('#ideaBack'), inbox = root.querySelector('[data-inbox]');

  /* the ID this browser signed up with, and where its alerts go; both are optional */
  function stored(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
  function account() { var a = stored('ror-account'); return a && a.registered && typeof a.id === 'string' && typeof a.token === 'string' ? { id: a.id, token: a.token } : null; }
  function withAlerts(body) { var p = stored('ror-push'); if (p && typeof p.endpoint === 'string') body.endpoint = p.endpoint; return body; }
  /* the app shell reaches the server at another origin (window.ROR_API_BASE); the web site is same-origin */
  var BASE = window.ROR_API_BASE || '';
  function post(path, body) { return fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d || {} }; }); }); }

  Object.keys(AREAS).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = AREAS[k]; area.appendChild(o); });

  function el(tag, cls, words) { var e = document.createElement(tag); if (cls) e.className = cls; if (words != null) e.textContent = words; return e; }
  function say(words, good) { note.textContent = words; note.className = 'idea-note' + (good ? ' ok' : ''); }
  function about(it) { var k = KINDS[it.kind] ? it.kind : 'risk'; return k === 'risk' ? (AREAS[it.area] || '') : KINDS[k].tag; }
  function pick() { var k = KINDS[kind.value] || KINDS.risk; areaBox.hidden = kind.value !== 'risk'; textLabel.textContent = k.label; text.placeholder = k.hint; }
  function count() { left.textContent = String(MAX_LEN - text.value.length); }

  function show(items) {
    list.textContent = '';
    if (!items.length) { list.appendChild(el('p', 'idea-empty', SAID.empty)); return; }
    items.forEach(function (it) {
      var row = el('article', 'idea');
      row.appendChild(el('div', 'idea-k', [about(it), when(it.month)].filter(Boolean).join(' · ')));
      row.appendChild(el('p', 'idea-t', String(it.text || '')));
      list.appendChild(row);
    });
  }
  function thread(t) {
    var box = el('div', 'idea-thread');
    box.appendChild(el('div', 'idea-k', SAID.inbox));
    box.appendChild(el('p', 'idea-t', String(t.text || '')));
    (t.msgs || []).forEach(function (m) { var p = el('p', 'idea-msg'); p.appendChild(el('b', '', m.from === 'us' ? SAID.us : SAID.you)); p.appendChild(document.createTextNode(String(m.text || ''))); box.appendChild(p); });
    var line = el('form', 'idea-answer'), input = el('input'), go = el('button', '', SAID.send);
    input.type = 'text'; input.maxLength = 500; input.placeholder = SAID.answer; input.setAttribute('aria-label', SAID.answer); go.type = 'submit';
    line.appendChild(input); line.appendChild(go);
    line.addEventListener('submit', function (e) {
      e.preventDefault();
      var words = input.value.replace(/\s+/g, ' ').trim(), me = account();
      if (!words || !me) return;
      go.disabled = true;
      post('/api/suggest/answer', { account: me, ref: t.ref, text: words })
        .then(function (r) { if (r.ok) return replies(); say(r.d.error === 'thread full' ? SAID.threadFull : SAID[r.d.error] || SAID.offline); })
        .catch(function () { say(SAID.offline); })
        .then(function () { go.disabled = false; });
    });
    box.appendChild(line);
    return box;
  }
  /* signed-in visitors: show the tick box, and any conversation we started about something they left */
  function replies() {
    var me = account();
    backBox.hidden = !me;
    if (!me) { inbox.hidden = true; return Promise.resolve(); }
    root.querySelector('[data-back-words]').textContent = SAID.back + me.id;
    return post('/api/suggest/inbox', withAlerts({ account: me }))
      .then(function (r) {
        var threads = r.ok && Array.isArray(r.d.threads) ? r.d.threads : [];
        inbox.textContent = '';
        threads.forEach(function (t) { inbox.appendChild(thread(t)); });
        inbox.hidden = !threads.length;
      })
      .catch(function () { inbox.hidden = true; });
  }
  function load() {
    fetch(BASE + '/api/suggest', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('status ' + r.status); return r.json(); })
      .then(function (d) { show(Array.isArray(d && d.items) ? d.items : []); })
      .catch(function () { list.textContent = ''; list.appendChild(el('p', 'idea-empty', SAID.unread)); });
  }

  kind.addEventListener('change', pick);
  text.addEventListener('input', count);
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var words = text.value.replace(/\s+/g, ' ').trim();
    if (kind.value === 'risk' && !area.value) return say(SAID.area);
    if (words.length < MIN_LEN || words.length > MAX_LEN) return say(SAID.length);
    button.disabled = true;
    var note = kind.value === 'risk' ? { kind: 'risk', area: area.value, text: words } : { kind: kind.value, text: words };
    var me = back.checked ? account() : null;
    if (me) { note.account = me; withAlerts(note); }
    post('/api/suggest', note)
      .then(function (r) {
        if (r.ok && r.d.ok) { text.value = ''; count(); return say(SAID.sent, true); }
        say(SAID[r.d.error] || SAID.offline);
      })
      .catch(function () { say(SAID.offline); })
      .then(function () { button.disabled = false; });
  });
  pick();
  count();
  load();
  replies();
})();
