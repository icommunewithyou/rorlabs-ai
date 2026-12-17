/* ROR Labs (rorlabs.ai) — the operator key: set it once with the setup code kept on the server, or change it with the current key.
   Nothing typed here is kept: not in storage, not in the address, and the boxes are emptied once the server accepts. */
(function (root) {
  'use strict';
  var KEY_MIN = 12, KEY_MAX = 128, VISIBLE_ASCII = /^[\x21-\x7e]+$/;
  var TEXT = {
    leadSetup: '아직 키가 없어요. 서버에 있는 설정 코드를 넣고 키를 정해 주세요.',
    leadChange: '키가 정해져 있어요. 바꾸려면 지금 키와 새 키를 넣어 주세요.',
    setButton: '키 정하기', changeButton: '키 바꾸기',
    needCode: '설정 코드를 먼저 넣어 주세요.', needCurrent: '지금 키를 먼저 넣어 주세요.',
    key: '새 키는 공백 없이 12~128글자여야 해요. 영문, 숫자, 기호만 쓸 수 있어요.',
    mismatch: '두 번 적은 새 키가 서로 달라요.',
    code: '설정 코드가 맞지 않아요.',
    forbidden: '지금 키가 맞지 않아요.',
    same: '새 키가 지금 키와 같아요.',
    configured: '그사이 키가 정해졌어요. 바꾸려면 그 키를 지금 키로 넣어 주세요.',
    nocode: '서버가 설정 코드를 적지 못해서 여기서 키를 정할 수 없어요. 이유는 서버 기록에 있어요.',
    locked: '서버의 키 파일을 읽을 수 없어서 운영자 화면이 잠겨 있어요. 서버에서 고쳐야 해요.',
    save: '서버가 키를 저장하지 못했어요. 바뀐 것은 없어요.',
    rate: '이 연결에서 너무 많이 틀렸어요. 1시간 뒤에 다시 해 주세요.',
    origin: '이 화면은 사이트 안에서 열어야 해요.',
    offline: '서버에 닿지 못했어요. 바뀐 것은 없어요.',
    other: '서버가 이 화면이 모르는 답을 보냈어요. 바뀐 것은 없어요.',
    setDone: '키가 정해졌어요. 다시 보여 주지 않으니 안전한 곳에 적어 두세요.',
    changeDone: '키가 바뀌었어요. 예전 키는 이제 쓸 수 없어요.'
  };
  /* null when the new key can be sent, else the name of what is wrong with it */
  function problem(key, again) {
    if (typeof key !== 'string' || key.length < KEY_MIN || key.length > KEY_MAX || !VISIBLE_ASCII.test(key)) return 'key';
    return key === again ? null : 'mismatch';
  }
  var api = { TEXT: TEXT, problem: problem };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root || !root.document) return;

  var doc = root.document, hasKey = false, busy = false;
  var $ = function (id) { return doc.getElementById(id); };
  function say(text) { $('msg').textContent = text || ''; }
  function show(configured) {
    hasKey = configured;
    $('lead').textContent = configured ? TEXT.leadChange : TEXT.leadSetup;
    $('codeRow').hidden = configured; $('curRow').hidden = !configured;
    $('go').textContent = configured ? TEXT.changeButton : TEXT.setButton;
    $('keyForm').hidden = false;
  }
  /* the server's answer as { status, data }; a lost connection or an answer that is not JSON has status 0 */
  function ask(method, path, body, key) {
    var headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (key) headers['X-Admin-Key'] = key;
    return root.fetch(path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }, function () { return { status: 0, data: null }; }); },
            function () { return { status: 0, data: null }; });
  }
  function wordsFor(answer) {
    if (answer.status === 0) return TEXT.offline;
    var name = answer.data && answer.data.error;
    return (typeof name === 'string' && Object.prototype.hasOwnProperty.call(TEXT, name)) ? TEXT[name] : TEXT.other;
  }
  /* nothing is sent: say what is wrong and put the cursor in the box at fault */
  function stop(id, text) { say(text); $(id).focus(); }
  function empty() { ['code', 'cur', 'k1', 'k2'].forEach(function (id) { $(id).value = ''; }); }
  function submit(e) {
    e.preventDefault();
    if (busy) return;
    var code = $('code').value.trim(), current = $('cur').value, key = $('k1').value, wrong = problem(key, $('k2').value);
    if (!hasKey && !code) return stop('code', TEXT.needCode);
    if (hasKey && !current) return stop('cur', TEXT.needCurrent);
    if (wrong) return stop(wrong === 'mismatch' ? 'k2' : 'k1', TEXT[wrong]);
    /* a key the server could never hold; sent as a header it would not even leave the browser */
    if (hasKey && !VISIBLE_ASCII.test(current)) return stop('cur', TEXT.forbidden);
    busy = true; $('go').setAttribute('aria-disabled', 'true'); say('');
    var sent = hasKey ? ask('POST', '/api/operator/change', { key: key }, current) : ask('POST', '/api/operator/setup', { code: code, key: key });
    sent.then(function (answer) {
      busy = false; $('go').removeAttribute('aria-disabled');
      if (answer.status !== 200 || !answer.data || answer.data.ok !== true) {
        if (answer.data && answer.data.error === 'configured') show(true);
        say(wordsFor(answer)); $('msg').focus();
        return;
      }
      var wasSet = hasKey;
      empty(); show(true); $('done').hidden = false;
      say(wasSet ? TEXT.changeDone : TEXT.setDone); $('msg').focus();
    });
  }
  $('keyForm').addEventListener('submit', submit);
  ask('GET', '/api/operator/state').then(function (answer) {
    if (answer.status !== 200 || !answer.data || typeof answer.data.configured !== 'boolean') { $('lead').textContent = wordsFor(answer); return; }
    if (answer.data.locked === true) { $('lead').textContent = TEXT.locked; return; }
    show(answer.data.configured);
  });
})(typeof window !== 'undefined' ? window : null);
