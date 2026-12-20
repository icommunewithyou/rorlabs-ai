/* ROR Labs — account: ID + passphrase + recovery.
   ID (2–20 chars) is the name shown in the feed; it is registered on the server encrypted. No e-mail is stored anywhere:
   for e-mail recovery the user types the address at that moment and the server uses it once. The passphrase (6–20 chars) locks the vault on this device and never reaches the server in normal use.
   Recovery seal: the passphrase encrypted five times, once per security answer (key = PBKDF2-SHA256 250k over the
   normalised answer + question index). Any ONE correct answer opens its seal. The seal is kept on the device (first
   choice: recover here, no server involved) and on the server (fallback: answers → server opens the seal → e-mails a
   one-time link, never the passphrase; opening the link hands the passphrase to that browser once, within 30 minutes). This module takes over openSetup / openUnlock / openChangePass. */
(function(){
  'use strict';
  if(!window.RORLabs||!window.RORLabs._||!(window.crypto&&crypto.subtle))return;
  var I=window.RORLabs._, state=I.state, el=I.el, open=I.open, close=I.close, toast=I.toast, ls=I.ls, T0=I.T;
  var KO=/^ko/i.test(document.documentElement.lang||'')||/[가-힣]/.test((document.querySelector('.hero h1')||{}).textContent||'');
  var enc=new TextEncoder(), dec=new TextDecoder();
  var T=KO?{
    title:'가입하고 내 정보 잠그기', lead:'아이디는 피드에서 다른 사람에게 보이는 이름이에요. 비밀구절은 이 기기의 내 정보를 잠급니다. 아이디는 서버에 암호화해 두고, 비밀구절과 이메일은 서버에 없어요.',
    id:'아이디', email:'받을 이메일', idHint:'아이디 2~20자(한글·영문·숫자·_). 이메일은 받지 않아요.',
    idBad:'아이디는 2~20자, 한글·영문·숫자·_만 돼요', emailBad:'이메일 주소를 확인해 주세요', idTaken:'이미 쓰고 있거나 쓸 수 없는 아이디예요',
    passHint:'비밀구절은 6자 이상 20자 이내. 한글, 영문, 숫자, 기호 다 돼요. 확인 칸은 눈 모양으로 보이게 할 수 있어요.',
    qTitle:'비밀구절을 잊었을 때를 위한 질문 5개', qHint:'하나만 맞아도 찾을 수 있어요. 답은 기기와 서버에 잠겨 있고 서버는 답을 몰라요. 띄어쓰기와 대소문자는 구분하지 않아요. 아이디는 꼭 기억해 두세요.',
    questions:['태어난 곳(도시)은?','가장 좋아하는 태양계 행성은?','첫 반려동물 이름이나 어릴 적 별명은?','가장 좋아하는 음식은?','처음 다닌 학교 이름은?'],
    ansBad:'질문 5개에 모두 답해 주세요', regFail:'서버에 아이디를 등록하지 못했어요. 기기에는 저장됐고, 다음 접속 때 다시 시도해요.',
    forgotPass:'비밀구절을 잊었어요',
    rpTitle:'비밀구절 찾기', rpLead:'가입 때 답한 질문 중 하나만 맞히면 돼요. 먼저 이 기기에서 찾고, 안 되면 적어 주신 이메일로 재설정 링크를 보내 드려요. 메일에는 비밀구절이 들어가지 않고, 이메일 주소는 보내고 나서 남기지 않아요.', rpFind:'이 기기에서 찾기', rpMail:'이메일로 링크 받기',
    rpNoLocal:'이 기기에는 찾을 자료가 없어요. 이메일로 받기를 이용해 주세요.', rpOk:'비밀구절을 찾아 열었어요. 새 비밀구절로 바꿔 주세요.', rpBad:'답이 맞지 않아요', rpSent:'재설정 링크를 보냈어요. 30분 안에 한 번 열 수 있어요.', rpRate:'시도가 너무 많아요. 한 시간 뒤 다시 해 주세요.', rpNeedId:'아이디를 먼저 적어 주세요', rpNeedMail:'받을 이메일 주소를 적어 주세요',
    rsTitle:'비밀구절 재설정', rsGone:'이 링크는 이미 열었거나 30분이 지나 끝났어요. 비밀구절 찾기를 다시 해 주세요.', rsFound:'비밀구절을 찾았어요. 이 기기에는 잠긴 자료가 없어서, 아래 아이디와 비밀구절로 로그인한 뒤 새 비밀구절로 바꿔 주세요.', rsPassLbl:'비밀구절', rsNote:'이 창을 닫으면 링크로 다시 볼 수 없어요. 필요하면 비밀구절 찾기를 다시 해 주세요.', rsLogin:'이 정보로 로그인하기', rsCopy:'비밀구절 복사', rsCopied:'복사했어요', rsClose:'닫기',
    mailNotSet:'이메일 발송이 아직 준비되지 않았어요. 기기에서 찾기를 이용해 주세요.', mailFail:'이메일을 보내지 못했어요. 주소를 확인하고 잠시 뒤에 다시 해 주세요.', netErr:'서버에 연결하지 못했어요',
    cpTitle:'비밀구절 변경', cpLead:'새 비밀구절과 함께 질문 5개의 답을 다시 적어 주세요. 찾기용 봉인을 새로 만들어요.', cpDone:'비밀구절을 바꿨어요',
    eaTitle:'아이디 만들기', eaLead:'피드에서 쓸 아이디와, 비밀구절을 잊었을 때를 위한 질문 5개를 정해요.', later:'나중에', make:'만들기',
    idLbl:'아이디',
    tos:'만 15세 이상이며, <a href="/terms.html" target="_blank" rel="noopener">이용약관</a>에 동의하고 <a href="/privacy.html" target="_blank" rel="noopener">개인정보처리방침</a>을 읽었어요. (필수)',
    tosNeed:'만 15세 이상이고 이용약관에 동의해야 가입할 수 있어요.',
    mk:'(선택) 만 15세 이상이며, ROR Labs와 함께하는 기업의 제안(광고성 정보)을 사이트 화면과 이 브라우저 알림으로 받는 데 동의해요. 기업은 내 아이디나 자료를 받지 않아요. 밤 9시부터 아침 8시까지는 알림을 보내지 않아요. 동의하지 않아도 모든 기능을 쓸 수 있고, 언제든 끌 수 있어요.',
    mkTitle:'기업 제안 받기 (광고성 정보 수신 동의)', mkYes:'만 15세 이상이며 동의해요', mkNo:'동의하지 않아요', mkKeep:'계속 받기', mkStop:'그만 받기',
    mkAgain:function(d){return 'ROR Labs에서 알려 드려요. '+d+'에 기업 제안(광고성 정보) 수신에 동의하셨어요. 동의는 2년마다 다시 확인해요. 계속 받으려면 「계속 받기」, 그만 받으려면 「그만 받기」를 눌러 주세요. 답이 없으면 동의한 날부터 2년이 되는 날 자동으로 꺼져요.';},
    mkOn:function(d){return d+'에 기업 제안 수신에 동의하셨어요.';}, mkOff:function(d){return d+'에 기업 제안 수신 동의를 철회하셨어요. 더 보내지 않아요.';},
   
    mkExpired:'기업 제안 수신 동의 기간(2년)이 끝나서 꺼졌어요. 다시 받으려면 켜 주세요.', mkFail:'지금은 바꿀 수 없어요. 잠시 뒤에 다시 해 주세요.', have:'이미 계정이 있어요', other:'다른 기기에서 쓰기',family:'가족', cpOther:'다른 기기의 비밀구절은 바뀌지 않아요. 기기마다 따로 잠겨 있어요.',
    cardT:'가입하기', cardD:'아이디와 비밀구절만 넣으면 돼요. 이메일도 전화번호도 받지 않아요.', cardPw:'비밀구절', cardGo:'가입하기', cardIn:'가입한 아이디', cardPv:'내 개인정보', pvTerms:'이용약관·개인정보 처리방침 동의', pvAgreed:function(d){return '동의함 · '+d;}, pvAgreedPlain:'동의함', pvMk:'기업 제안 받기 (광고성 정보 수신)', pvMkOn:function(d,u){return '동의함 · '+d+' ('+u+'까지)';}, pvMkOff:'동의 안 함', pvMkOffAt:function(d){return '거부(철회) · '+d;}, pvMkStop:'기업 제안 그만 받기', pvMkStart:'기업 제안 받기', pvId:'아이디 (암호화해서 보관)', pvDev:'기기 확인용 값 (기기마다 하나. 기기가 둘 이상이면 기기 종류와 마지막으로 쓴 날도)', pvDevN:function(n){return '기기 '+n+'대';}, pvRec:'비밀구절 복구용 자료 (보안 질문의 답으로 잠근 것)', pvWhen:'가입한 날·약관에 동의한 날', pvMkRec:'기업 제안 동의·철회 기록', pvPush:'기업 제안 알림을 받는 브라우저 정보', pvYes:'있음', pvNo:'없음', pvAsk:'서버에 확인 중',
    tabIn:'로그인', tabUp:'가입하기', inGo:'로그인', inCode:'코드 6자리 (예전 기기가 있을 때)', inD:'다른 기기에서 가입했다면, 그 기기의 “다른 기기에서 쓰기”에서 만든 코드 6자리와 같은 비밀구절을 넣어 주세요. 예전 기기가 없고 잠근 사본을 맡겨 두었다면 코드 칸을 비워 두세요.',
    keep:'잠근 사본을 서버에 맡겨 두기 (선택). 휴대폰을 바꾸거나 잃어버려도 아이디와 비밀구절로 답을 되찾아요. 사본은 이 기기에서 비밀구절로 잠가서 보내고, 우리는 열 수 없어요. 이걸 켜려면 비밀구절이 10자 이상이어야 해요.', keepOff:'잠근 사본 맡겨 두기 (기기 변경) · 꺼짐', keepOn:'잠근 사본 맡겨 두기 (기기 변경) · 켜짐', keepStale:'잠근 사본 · 비밀구절을 다시 넣어 주세요'
  }:{
    title:'Sign up and lock my data', lead:'Your ID is the name other people see when you post in the feed. The passphrase locks your data on this device. The ID is stored encrypted on the server; neither the passphrase nor any e-mail is.',
    id:'ID', email:'E-mail to send to', idHint:'ID: 2–20 characters (letters, digits, _). We do not collect an e-mail.',
    idBad:'ID must be 2–20 letters, digits or _', emailBad:'Check the e-mail address', idTaken:'That ID is taken or can’t be used',
    passHint:'Passphrase: 6 to 20 characters, any letters, digits, symbols. Tap the eye to reveal the second box.',
    qTitle:'Five questions in case you forget the passphrase', qHint:'One correct answer is enough. Answers are sealed on the device and the server; the server does not know them. Spacing and case do not matter. Remember your ID.',
    questions:['Where were you born (city)?','Your favourite planet in the solar system?','Your first pet or childhood nickname?','Your favourite food?','The first school you attended?'],
    ansBad:'Answer all five questions', regFail:'Could not register the ID on the server. It is saved on this device; we retry next time.',
    forgotPass:'Forgot my passphrase',
    rpTitle:'Recover passphrase', rpLead:'One correct answer is enough. We look on this device first; otherwise we e-mail a reset link to the address you type here. The mail never holds the passphrase, and we forget the address afterwards.', rpFind:'Find on this device', rpMail:'E-mail me a link',
    rpNoLocal:'Nothing to recover on this device. Use e-mail recovery.', rpOk:'Passphrase recovered and unlocked. Please set a new one.', rpBad:'No answer matched', rpSent:'Reset link sent. It works once, for 30 minutes.', rpRate:'Too many attempts. Try again in an hour.', rpNeedId:'Enter your ID first', rpNeedMail:'Enter the e-mail address to send to',
    rsTitle:'Reset passphrase', rsGone:'This link was already opened or its 30 minutes are over. Please recover your passphrase again.', rsFound:'Your passphrase was found. Nothing is locked on this device, so log in with the ID and passphrase below, then set a new passphrase.', rsPassLbl:'Passphrase', rsNote:'Once this window is closed the link cannot show it again. Recover again if you need to.', rsLogin:'Log in with these', rsCopy:'Copy passphrase', rsCopied:'Copied', rsClose:'Close',
    mailNotSet:'E-mail sending is not set up yet. Use on-device recovery.', mailFail:'The e-mail could not be sent. Check the address and try again in a moment.', netErr:'Could not reach the server',
    cpTitle:'Change passphrase', cpLead:'Enter the new passphrase and answer the five questions again to rebuild the recovery seal.', cpDone:'Passphrase changed',
    eaTitle:'Create an ID', eaLead:'Pick the ID for the feed plus five answers for passphrase recovery.', later:'Later', make:'Create',
    idLbl:'ID',
    tos:'I agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms of Use</a> and the <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>. (Required)',
    tosNeed:'You need to agree to the Terms of Use and the Privacy Policy to sign up.',
    mk:'(Optional) I am 14 or older and agree to receive offers (advertising) from businesses that work with ROR Labs, on the site and as alerts in this browser. Those businesses do not get my ID or my data. No alerts are sent from 9 p.m. to 8 a.m. Everything works without this, and I can turn it off at any time.',
    mkTitle:'Offers from businesses (consent to advertising)', mkYes:'I am 14 or older and I agree', mkNo:'I do not agree', mkKeep:'Keep receiving', mkStop:'Stop',
    mkAgain:function(d){return 'A note from ROR Labs. On '+d+' you agreed to receive offers (advertising) from businesses. We ask again every two years. Choose “Keep receiving” to continue or “Stop” to end it. Without an answer it turns off two years after the day you agreed.';},
    mkOn:function(d){return 'You agreed to offers from businesses on '+d+'.';}, mkOff:function(d){return 'You withdrew your consent to offers on '+d+'. We will send no more.';},
   
    mkExpired:'Your two-year consent to offers has ended, so it is now off. Turn it on again to keep receiving them.', mkFail:'Couldn’t change that right now. Try again in a moment.', have:'I already have an account', other:'Use on another device',family:'Family', cpOther:'This changes the passphrase on this device only. Your other devices keep theirs.',
    cardT:'Sign up', cardD:'Just an ID and a passphrase. No email, no phone number.', cardPw:'Passphrase', cardGo:'Sign up', cardIn:'Signed up as', cardPv:'My privacy', pvTerms:'Terms and Privacy Policy', pvAgreed:function(d){return 'Agreed on '+d;}, pvAgreedPlain:'Agreed', pvMk:'Offers from businesses (advertising)', pvMkOn:function(d,u){return 'Agreed on '+d+' (until '+u+')';}, pvMkOff:'Not agreed', pvMkOffAt:function(d){return 'Withdrawn on '+d;}, pvMkStop:'Stop offers from businesses', pvMkStart:'Get offers from businesses', pvId:'ID (stored encrypted)', pvDev:'A value that recognizes each device (with two or more devices, also the kind of device and the day it was last used)', pvDevN:function(n){return n+(n===1?' device':' devices');}, pvRec:'Passphrase recovery data (locked with your security answers)', pvWhen:'The day you signed up and accepted the terms', pvMkRec:'Record of your choice about offers', pvPush:'The browser that gets the offer alerts', pvYes:'Yes', pvNo:'None', pvAsk:'Checking with the server',
    tabIn:'Log in', tabUp:'Sign up', inGo:'Log in', inCode:'6-digit code (if you have your old device)', inD:'Signed up on another device? Make a 6-digit code there under “Use on another device”, then enter it here with the same passphrase. No old device, and you kept a locked copy? Leave the code empty.',
    keep:'Keep a locked copy on our server (optional). If you replace or lose your phone, your ID and passphrase bring your answers back. The copy is locked on this device with your passphrase before it is sent, and we can’t open it. This needs a passphrase of 10 or more characters.', keepOff:'Keep a locked copy (new device) · off', keepOn:'Keep a locked copy (new device) · on', keepStale:'Locked copy · type your passphrase again'
  };
  var css='.ac-q{display:grid;gap:8px;margin-top:6px}.ac-id{display:flex;justify-content:space-between;gap:10px;background:var(--surface-2,#F6F6F6);border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:14px}.ac-links{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}.ac-ck{display:flex;gap:10px;align-items:flex-start;margin-top:12px;font-size:14px;line-height:1.5;cursor:pointer}.ac-ck input{flex:none;width:22px;height:22px;margin-top:1px;accent-color:var(--navy,#1B2A4A)}.ac-ck a{text-decoration:underline}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  var Q=T.questions, ID_RE=/^[가-힣A-Za-z0-9_]{2,20}$/, EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function norm(s){return String(s||'').normalize('NFC').toLowerCase().replace(/\s+/g,'');}
  function nfc(s){return s.normalize?s.normalize('NFC'):s;}
  function validPass(p){return p.length>=6&&p.length<=20;}
  function ansKey(answer,i,salt){return crypto.subtle.importKey('raw',enc.encode(norm(answer)+'\n'+i),'PBKDF2',false,['deriveKey']).then(function(km){return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:250000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);});}
  function sealPass(pass,answers){var salt=crypto.getRandomValues(new Uint8Array(16)),p=enc.encode(nfc(pass));
    return Promise.all(answers.map(function(a,i){var iv=crypto.getRandomValues(new Uint8Array(12));return ansKey(a,i,salt).then(function(k){return crypto.subtle.encrypt({name:'AES-GCM',iv:iv},k,p);}).then(function(ct){return {iv:I.b64(iv),ct:I.b64(new Uint8Array(ct))};});}))
      .then(function(seals){return {salt:I.b64(salt),seals:seals};});}
  function unsealPass(rec,answers){var salt=I.unb64(rec.salt);var i=-1;
    function next(){i++;if(i>=5)return Promise.reject('answers');if(!norm(answers[i]))return next();
      return ansKey(answers[i],i,salt).then(function(k){return crypto.subtle.decrypt({name:'AES-GCM',iv:I.unb64(rec.seals[i].iv)},k,I.unb64(rec.seals[i].ct));}).then(function(pt){return dec.decode(pt);},function(){return next();});}
    return next();}
  function account(){return ls('ror-account')||null;}
  function id(){var a=account();return a&&a.id||null;}
  function newToken(){return I.b64(crypto.getRandomValues(new Uint8Array(30))).replace(/[^A-Za-z0-9]/g,'').slice(0,32);}
  function field(ph,type){var i=document.createElement('input');i.type=type||'text';i.className='ob-num';i.style.fontSize='16px';i.placeholder=ph;i.autocomplete='off';i.autocapitalize='off';i.spellcheck=false;i.setAttribute('aria-label',ph);return i;}
  function questions(body){var wrap=el('div','ac-q');var inputs=[];Q.forEach(function(q,i){var fd=el('div','ob-field');fd.appendChild(el('div','ob-lbl',(i+1)+'. '+q));var inp=field('');inputs.push(inp);fd.appendChild(inp);wrap.appendChild(fd);});body.appendChild(wrap);return inputs;}
  function answersOf(inputs){return inputs.map(function(i){return i.value.trim();});}
  function linkButton(cls,label,onTap){var b=el('button',cls,'');b.type='button';b.textContent=label;b.onclick=onTap;return b;}
  /* check a passphrase against the data locked on this device. Open data is only checked, never re-read, so nothing in memory is replaced. */
  function proveAndOpen(pv){var v=state.vault;
    if(!state.locked&&state.key)return I.deriveKey(pv,I.unb64(v.salt)).then(function(k){return crypto.subtle.decrypt({name:'AES-GCM',iv:I.unb64(v.iv)},k,I.unb64(v.ct));});
    return I.vaultOpen(pv).then(function(){I.updateLockBadge();I.applyToPage(I.cur());});}
  function fail(err,go,msg){err.textContent=msg;err.hidden=false;if(go)go.disabled=false;}
  /* a consent box starts empty: only a tick the person made counts */
  function check(label){var l=el('label','ac-ck');var c=document.createElement('input');c.type='checkbox';c.checked=false;l.appendChild(c);l.appendChild(el('span','',label));l.box=c;return l;}
  /* consent to offers holds for two years from the day it was given (the server decides; this is for showing the date) */
  var CONSENT_MS=730*86400000;
  function ymd(ms){var d=new Date(ms),two=function(n){return (n<10?'0':'')+n;};return KO?d.getFullYear()+'년 '+(d.getMonth()+1)+'월 '+d.getDate()+'일':d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());}
  /* this browser's alert address, when alerts are on here: sent with the choice so an offer alert can reach it */
  function pushEndpoint(){var p=ls('ror-push');return p&&typeof p.endpoint==='string'?p.endpoint:null;}
  function offersRefresh(){if(window.ROROffers)window.ROROffers.refresh();}
  /* alerts were turned on after the choice was made: tell the server which browser to alert */
  /* this only names the browser: the server leaves the consent and its date as they are, and says so if the consent has ended */
  function syncPush(){var a=account(),ep=pushEndpoint();if(!a||!a.registered||a.mk!==true||!ep||a.mkPush===ep)return;
    I.api('/account/marketing',{id:a.id,token:a.token,pushOnly:true,endpoint:ep},'PUT',true).then(function(r){if(!r||r.error||r.marketing!==true)return;var b=account();if(b&&b.mk===true){b.mkPush=ep;ls('ror-account',b);}},function(){/* tried again on the next visit */});}
  /* the choice is saved with its date, and the person is told the result and the date each time */
  function setMarketing(on){var a=account();if(!a)return;
    function done(r){var b=account();if(!b)return;b.mk=on;b.mkAt=(r&&r.at)||Date.now();b.mkUntil=on?((r&&r.until)||b.mkAt+CONSENT_MS):null;b.mkPush=on?pushEndpoint():null;ls('ror-account',b);toast(on?T.mkOn(ymd(b.mkAt)):T.mkOff(ymd(b.mkAt)));renderCard();offersRefresh();}
    if(!a.registered)return done(null);   /* not on the server yet: the choice travels with the registration */
    var body={id:a.id,token:a.token,on:on};if(on){body.age14=true;if(pushEndpoint())body.endpoint=pushEndpoint();}
    I.api('/account/marketing',body,'PUT',true).then(function(r){if(!r||r.error)throw new Error('refused');done(r);}).catch(function(){toast(T.mkFail);renderCard();});}
  /* asks for the consent in full words; 'since' is set when an earlier consent is being confirmed again */
  function askMarketing(onYes,onNo,since){
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-megaphone" aria-hidden="true"></i> '+T.mkTitle));
      if(since){var again=el('p','ob-h','');again.textContent=T.mkAgain(ymd(since));body.appendChild(again);}
      var words=el('p','ob-h','');words.textContent=T.mk;body.appendChild(words);
      var ft=el('div','ob-ft');var no=el('button','ob-b gh sm',since?T.mkStop:T.mkNo);no.type='button';var yes=el('button','ob-b pri',since?T.mkKeep:T.mkYes);yes.type='button';
      no.onclick=function(){close();onNo&&onNo();};yes.onclick=function(){close();onYes&&onYes();};
      ft.appendChild(no);ft.appendChild(yes);body.appendChild(ft);m.appendChild(body);
    });
  }
  /* once a visit: a consent that has run its two years is off, and one in its last month is asked about again */
  function checkConsent(){var a=account();if(!a||!a.registered||a.mk!==true)return;
    I.api('/account/status',{id:a.id,token:a.token},'POST',true).then(function(r){if(!r||r.error)return;var b=account();if(!b)return;
      if(r.marketing!==true){b.mk=false;b.mkAt=null;b.mkUntil=null;b.mkPush=null;ls('ror-account',b);renderCard();offersRefresh();toast(T.mkExpired);return;}
      b.mkAt=r.marketingAt;b.mkUntil=r.marketingUntil;ls('ror-account',b);renderCard();syncPush();
      if(r.confirmDue&&!document.querySelector('.ob-ov'))askMarketing(function(){setMarketing(true);},function(){setMarketing(false);},r.marketingAt);
    },function(){/* offline: asked on the next visit */});}

  /* ---- the box on the first screen for someone with no account here: a Log in tab (an account made on another device:
     ID, passphrase and the 6-digit code that device makes) and a Sign up tab (ID and passphrase open the sign-up form) ---- */
  var cardTab='up';
  function words(tag,cls,text){var e=el(tag,cls);e.textContent=text;return e;}
  function authBox(box){
    var login=cardTab==='in';
    var tabs=el('div','su-tabs');tabs.setAttribute('role','tablist');
    [['in',T.tabIn],['up',T.tabUp]].forEach(function(t){var b=words('button','su-tab',t[1]);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(cardTab===t[0]));
      b.onclick=function(){if(cardTab===t[0])return;cardTab=t[0];renderCard();var now=document.querySelector('#signup .su-tab[aria-selected="true"]');if(now)now.focus();};tabs.appendChild(b);});
    box.appendChild(tabs);
    var head=el('div','su-h');head.appendChild(words('p','',login?T.inD:T.cardD));box.appendChild(head);
    var f=el('form','su-f');var idI=field(T.id),pw=field(T.cardPw,'password'),code=null;
    idI.className='su-i';pw.className='su-i';idI.maxLength=20;pw.maxLength=20;idI.autocomplete='username';pw.autocomplete=login?'current-password':'new-password';
    f.appendChild(idI);f.appendChild(pw);
    if(login){code=field(T.inCode);code.className='su-i';code.inputMode='numeric';code.maxLength=7;f.appendChild(code);}
    var go=words('button','btn btn-navy su-go',login?T.inGo:T.cardGo);go.type='submit';f.appendChild(go);
    f.addEventListener('submit',function(e){e.preventDefault();var typed=pw.value;pw.value='';
      if(!login)return setup(null,false,{id:idI.value.trim(),pass:typed});
      if(code.value.replace(/\s+/g,'')===''&&window.RORKeep)return window.RORKeep.openRestore(null,{pre:{id:idI.value.trim(),pass:typed}});
      if(window.RORLink)window.RORLink.join(null,{pre:{id:idI.value.trim(),code:code.value,pass:typed}});});
    box.appendChild(f);
    if(login)box.appendChild(linkButton('su-link',T.forgotPass,function(){recoverPass(null);}));
  }
  /* ---- "My privacy": the account's part of that window. Dates and counts are the server's; this device remembers the last answer. ---- */
  function privacy(){var a=account();if(!a||!a.id)return null;var on=a.mk===true,at=typeof a.mkAt==='number'?ymd(a.mkAt):null;
    var rec=a.hasRec===true?T.pvYes:a.hasRec===false?T.pvNo:T.pvAsk;
    return {label:on?T.pvMkStop:T.pvMkStart,
      consents:[[T.pvTerms,typeof a.tosAt==='number'?T.pvAgreed(ymd(a.tosAt)):T.pvAgreedPlain],
        [T.pvMk,on?(at?T.pvMkOn(at,ymd(a.mkUntil||a.mkAt+CONSENT_MS)):T.pvAgreedPlain):(at?T.pvMkOffAt(at):T.pvMkOff)]],
      /* an account that has not reached the server yet has nothing there */
      server:a.registered===true?[[T.pvId,a.id],[T.pvDev,T.pvDevN(a.devN||1)],[T.pvRec,rec],[T.pvWhen,T.pvYes],[T.pvMkRec,(on||at)?T.pvYes:T.pvNo]].concat(on&&a.mkPush?[[T.pvPush,T.pvYes]]:[]):[],
      /* turning it off takes one tap; turning it on asks for the consent in full words first */
      toggle:function(){if(on)setMarketing(false);else askMarketing(function(){setMarketing(true);},null,null);}};}
  function privacyRefresh(cb){var a=account();if(!a||a.registered!==true)return;
    I.api('/account/status',{id:a.id,token:a.token},'POST',true).then(function(r){if(!r||r.error)return;var b=account();if(!b)return;
      b.tosAt=r.termsAt;b.devN=r.devices;b.hasRec=r.recovery===true;
      /* the date is taken only when the server and this device agree on the choice itself */
      if(typeof r.marketingAt==='number'&&(r.marketing===true)===(b.mk===true)){b.mkAt=r.marketingAt;b.mkUntil=r.marketingUntil;}
      ls('ror-account',b);if(cb)cb();},function(){/* offline: the window shows what this device remembers */});}
  /* ---- the box on the first screen: log in or sign up, or the signed-up state with its links ---- */
  function renderCard(){
    var box=document.getElementById('signup');if(!box)return;box.textContent='';box.classList.add('drawn');/* from now on an empty box (locked data) takes no room */var acc=account();
    if(!acc||!acc.id){
      /* locked data from an earlier sign-up on this device: there is nothing to sign up for here */
      if(state.vault)return;
      authBox(box);return;
    }
    var who=el('p','su-in');who.appendChild(document.createTextNode(T.cardIn+' '));var b=el('b','');b.textContent=acc.id;who.appendChild(b);box.appendChild(who);
    /* two ways to have the answers on another device, and the window that says what was agreed to and what is kept where */
    var links=el('div','su-links');box.appendChild(links);
    links.appendChild(linkButton('su-link',T.other,function(){if(window.RORLink)window.RORLink.share(null);}));
    if(window.RORKeep)links.appendChild(linkButton('su-link',window.RORKeep.stale()?T.keepStale:window.RORKeep.isOn()?T.keepOn:T.keepOff,function(){if(state.vault&&state.locked)return unlock(function(){window.RORKeep.panel();});window.RORKeep.panel();}));
    links.appendChild(linkButton('su-link',T.family,function(){if(window.RORFamily)window.RORFamily.panel();}));
    links.appendChild(linkButton('su-link',T.cardPv,function(){I.receipt();}));
  }
  function registerNow(idv,rec,tok){var a0=ls('ror-account')||{};var body={id:idv,rec:rec,token:tok,terms:true};if(a0.mk===true){body.marketing=true;body.age14=true;if(pushEndpoint())body.endpoint=pushEndpoint();}return I.api('/account/register',body,'POST',true).then(function(r){if(r&&r.error==='taken')throw 'taken';if(r&&r.error)throw new Error(r.error);var acc=ls('ror-account')||{};acc.registered=true;ls('ror-account',acc);return true;});}

  /* ---- sign-up: replaces the old passphrase-only setup ---- */
  function setup(cb,migrating,pre){
    /* locked data on this device belongs to an earlier sign-up: open it instead of signing up over it */
    if(state.vault&&state.locked)return unlock(cb);
    open(function(m){
      var made=false;
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-lock" aria-hidden="true"></i> '+T.title));body.appendChild(el('p','ob-h',(migrating||state.needsMigration?T0.vMigrate+' ':'')+T.lead));
      var idI=field(T.id);body.appendChild(idI);body.appendChild(el('p','ob-h ob-pwh',T.idHint));
      var p1=I.passField(T0.vPass,'text'),p2=I.passField(T0.vPass2,'eye');var row=el('div','ob-row');row.appendChild(p1.box);row.appendChild(p2.box);body.appendChild(row);body.appendChild(el('p','ob-h ob-pwh',T.passHint));
      if(pre){if(pre.id)idI.value=pre.id;if(pre.pass){p1.value=pre.pass;p1.type='password';}}
      body.appendChild(el('div','ob-lbl',T.qTitle));body.appendChild(el('p','ob-h ob-pwh',T.qHint));var qs=questions(body);
      var tos=check(T.tos),mk=check(T.mk);body.appendChild(tos);body.appendChild(mk);
      var kp=check(T.keep);if(window.RORKeep)body.appendChild(kp);
      /* an account made on another device is joined, not made again */
      if(migrating!==true){var hv=el('div','ac-links');hv.appendChild(linkButton('ob-b gh sm',T.have,function(){close();if(window.RORLink)window.RORLink.join(cb);}));body.appendChild(hv);}
      var err=el('div','ob-note warn','');err.hidden=true;body.appendChild(err);
      var ft=el('div','ob-ft');var go=el('button','ob-b pri',T0.vCreate);go.type='button';
      function submit(){if(go.disabled)return;var idv=idI.value.trim(),a=p1.value,b=p2.value,ans=answersOf(qs),wantMk=mk.box.checked;
        if(!ID_RE.test(idv))return fail(err,go,T.idBad);if(!validPass(a))return fail(err,go,T0.vShort);if(a!==b)return fail(err,go,T0.vMismatch);if(kp.box.checked&&window.RORKeep&&a.length<window.RORKeep.MIN_PASS)return fail(err,go,window.RORKeep.words.passShortNew);if(!ans.every(Boolean))return fail(err,go,T.ansBad);if(!tos.box.checked)return fail(err,go,T.tosNeed);
        go.disabled=true;err.hidden=true;var tok=newToken(),rec,notes=[];
        I.api('/account/check',{id:idv}).then(function(r){if(r&&r.available===false)throw 'taken';},function(e){if(e==='taken')throw e;/* offline: register later */})
          .then(function(){return sealPass(a,ans);}).then(function(r){rec=r;var salt=crypto.getRandomValues(new Uint8Array(16));return I.deriveKey(a,salt).then(function(k){state.key=k;state.vault={salt:I.b64(salt)};state.locked=false;made=true;return I.vaultWrite();});})
          .then(function(){var now=Date.now();var acc={id:idv,token:tok,at:now,registered:false,tos:now};if(wantMk){acc.mk=true;acc.mkAt=now;acc.mkUntil=now+CONSENT_MS;}ls('ror-recover',rec);ls('ror-account',acc);return registerNow(idv,rec,tok).catch(function(e){if(e==='taken')throw e;notes.push(T.regFail);});})
          .then(function(){if(!kp.box.checked||!window.RORKeep)return;/* the passphrase was made a moment ago on this form */return window.RORKeep.turnOn(a,{trusted:true}).then(null,function(){notes.push(window.RORKeep.words.later);});})
          /* one message stays on screen: what could not be done is said in it, not in one that the next replaces */
          .then(function(){I.updateLockBadge();renderCard();offersRefresh();toast(notes.length?notes.join(' '):(wantMk?T.mkOn(ymd(Date.now())):T0.vSaved));close();cb&&cb();})
          .catch(function(e){if(e==='taken'){/* undo only what this try made; anything that was on the device before stays */if(made){made=false;state.key=null;state.vault=null;state.locked=false;ls('ror-vault',null);ls('ror-account',null);ls('ror-recover',null);if(I.sealed)I.sealed.resealAll();}return fail(err,go,T.idTaken);}fail(err,go,T0.vNoCrypto);});}
      go.onclick=submit;
      var sk=el('button','ob-b gh sm',T0.vSkip);sk.type='button';sk.onclick=function(){state.skipVault=true;ls('ror-s1',state.s1);ls('ror-s2',state.s2);state.plain=true;state.needsMigration=false;close();cb&&cb();};
      ft.appendChild(sk);ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }

  /* ---- existing vault without an account: create the ID with the passphrase just used ---- */
  function ensureAccount(pass,cb){
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-identification-card" aria-hidden="true"></i> '+T.eaTitle));body.appendChild(el('p','ob-h',T.eaLead));
      var idI=field(T.id);body.appendChild(idI);body.appendChild(el('p','ob-h ob-pwh',T.idHint));
      body.appendChild(el('div','ob-lbl',T.qTitle));body.appendChild(el('p','ob-h ob-pwh',T.qHint));var qs=questions(body);
      var err=el('div','ob-note warn','');err.hidden=true;body.appendChild(err);
      var tos=check(T.tos);body.insertBefore(tos,err);
      var ft=el('div','ob-ft');var later=el('button','ob-b gh sm',T.later);later.type='button';later.onclick=function(){close();cb&&cb();};
      var go=el('button','ob-b pri',T.make);go.type='button';
      go.onclick=function(){var idv=idI.value.trim(),ans=answersOf(qs);
        if(!ID_RE.test(idv))return fail(err,go,T.idBad);if(!ans.every(Boolean))return fail(err,go,T.ansBad);if(!tos.box.checked)return fail(err,go,T.tosNeed);
        go.disabled=true;var tok=newToken();
        sealPass(pass,ans).then(function(rec){var now=Date.now();ls('ror-recover',rec);ls('ror-account',{id:idv,token:tok,at:now,registered:false,tos:now});return registerNow(idv,rec,tok);})
          .then(function(){renderCard();toast(T0.vSaved);close();cb&&cb();})
          .catch(function(e){if(e==='taken'){ls('ror-account',null);ls('ror-recover',null);return fail(err,go,T.idTaken);}toast(T.regFail);close();cb&&cb();});};
      ft.appendChild(later);ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }

  /* ---- unlock ---- */
  function unlock(cb){
    open(function(m){
      var acc=account();var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-lock" aria-hidden="true"></i> '+T0.vUnlockTitle));body.appendChild(el('p','ob-h',T0.vUnlockLead));
      if(acc&&acc.id)body.appendChild(el('div','ac-id','<span>'+T.idLbl+'</span><b>'+I.esc(acc.id)+'</b>'));
      var p1=I.passField(T0.vPass,'eye');p1.autocomplete='current-password';body.appendChild(p1.box);var err=el('div','ob-note warn',T0.vWrong);err.hidden=true;body.appendChild(err);
      var ft=el('div','ob-ft');var go=el('button','ob-b pri',T0.vUnlock);go.type='button';
      function submit(){if(!p1.value||go.disabled)return;go.disabled=true;var pv=p1.value;I.vaultOpen(pv).then(function(){I.updateLockBadge();I.applyToPage(I.cur());toast(T0.vUnlocked);close();if(!account())ensureAccount(pv,cb);else cb&&cb();}).catch(function(){go.disabled=false;err.hidden=false;p1.select();});}
      go.onclick=submit;p1.addEventListener('keydown',function(e){if(e.key==='Enter')submit();});
      var links=el('div','ac-links');
      var fp=el('button','ob-b gh sm',T.forgotPass);fp.type='button';fp.onclick=function(){recoverPass(cb);};
      links.appendChild(fp);body.appendChild(links);
      ft.style.justifyContent='flex-end';ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }

  /* ---- forgot passphrase: device first, e-mail second ---- */
  function recoverPass(cb){
    open(function(m){
      var acc=account(),rec=ls('ror-recover');var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-key" aria-hidden="true"></i> '+T.rpTitle));body.appendChild(el('p','ob-h',T.rpLead));
      var idI=null;if(!acc||!acc.id){idI=field(T.id);body.appendChild(idI);}
      var qs=questions(body);var emI=field(T.email,'email');emI.style.marginTop='8px';body.appendChild(emI);var err=el('div','ob-note warn','');err.hidden=true;body.appendChild(err);
      if(!rec)body.appendChild(el('div','ob-note',T.rpNoLocal));
      var ft=el('div','ob-ft');
      var local=el('button','ob-b pri',T.rpFind);local.type='button';local.disabled=!rec;
      local.onclick=function(){var ans=answersOf(qs);if(!ans.some(Boolean))return fail(err,null,T.ansBad);local.disabled=true;err.hidden=true;
        unsealPass(rec,ans).then(function(pass){return I.vaultOpen(pass).then(function(){I.updateLockBadge();I.applyToPage(I.cur());toast(T.rpOk);close();changePass(cb);});})
          .catch(function(){fail(err,local,T.rpBad);});};
      var mailB=el('button','ob-b nv',T.rpMail);mailB.type='button';
      mailB.onclick=function(){var ans=answersOf(qs),idv=acc&&acc.id||(idI&&idI.value.trim()),em=emI.value.trim();if(!idv)return fail(err,null,T.rpNeedId);if(!ans.some(Boolean))return fail(err,null,T.ansBad);if(!EMAIL_RE.test(em))return fail(err,null,T.rpNeedMail);mailB.disabled=true;err.hidden=true;
        I.api('/account/recover-pass',{id:idv,answers:ans,email:em,lang:KO?'ko':'en'},'POST',true).then(function(r){mailB.disabled=false;if(r.error==='rate')return fail(err,null,T.rpRate);if(r.error)return fail(err,null,T.rpBad);if(!r.configured)return fail(err,null,T.mailNotSet);if(r.sent!==true)return fail(err,null,T.mailFail);toast(T.rpSent);close();cb&&unlock(cb);})
          .catch(function(){fail(err,mailB,T.netErr);});};
      ft.appendChild(mailB);ft.appendChild(local);body.appendChild(ft);m.appendChild(body);
    });
  }

  /* ---- the one-time link from a recovery mail (#reset=<secret>): the server hands the passphrase to this browser once ----
     If this device has locked data of the same account, it is opened and a new passphrase is asked for at once.
     Otherwise the ID and passphrase are shown so the person can log in (locked copy or device code), then change it. */
  function notice(title,msg){open(function(m){var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-key" aria-hidden="true"></i> '+title));var p=el('p','ob-h','');p.textContent=msg;body.appendChild(p);
    var ft=el('div','ob-ft');ft.style.justifyContent='flex-end';var ok=el('button','ob-b pri',T.rsClose);ok.type='button';ok.onclick=close;ft.appendChild(ok);body.appendChild(ft);m.appendChild(body);});}
  function showFound(idv,pass){
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-key" aria-hidden="true"></i> '+T.rsTitle));
      var lead=el('p','ob-h','');lead.textContent=T.rsFound;body.appendChild(lead);
      body.appendChild(el('div','ac-id','<span>'+T.idLbl+'</span><b>'+I.esc(idv)+'</b>'));
      body.appendChild(el('div','ac-id','<span>'+T.rsPassLbl+'</span><b>'+I.esc(pass)+'</b>'));
      var nt=el('div','ob-note','');nt.textContent=T.rsNote;body.appendChild(nt);
      var ft=el('div','ob-ft');var cp=el('button','ob-b gh sm',T.rsCopy);cp.type='button';
      cp.onclick=function(){if(navigator.clipboard)navigator.clipboard.writeText(pass).then(function(){toast(T.rsCopied);},function(){});};
      var go=el('button','ob-b pri',T.rsLogin);go.type='button';
      go.onclick=function(){close();var a=account();if(a&&a.id&&norm(a.id)!==norm(idv))return;   /* another account is in use here: leave it as it is */
        cardTab='in';renderCard();var box=document.getElementById('signup');if(!box)return;var ins=box.querySelectorAll('.su-f .su-i');
        if(ins[0])ins[0].value=idv;if(ins[1])ins[1].value=pass;box.scrollIntoView({block:'center'});if(ins[2])ins[2].focus();};
      ft.appendChild(cp);ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }
  function openReset(secret){
    I.api('/account/reset-open',{secret:secret},'POST',true).then(function(r){
      if(r&&r.error==='rate')return notice(T.rsTitle,T.rpRate);
      if(!r||r.error||typeof r.pass!=='string'||typeof r.id!=='string')return notice(T.rsTitle,T.rsGone);
      var a=account(),mine=!a||!a.id||norm(a.id)===norm(r.id);
      var here=mine&&state.vault&&state.locked?I.vaultOpen(r.pass).then(function(){I.updateLockBadge();I.applyToPage(I.cur());toast(T.rpOk);changePass(null);return true;}):Promise.resolve(false);
      here.then(null,function(){return false;}).then(function(done){if(!done)showFound(r.id,r.pass);});
    },function(){notice(T.rsTitle,T.netErr);});
  }

  /* ---- change passphrase (rebuilds the seal; needs the five answers again) ---- */
  function changePass(cb){
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-lock" aria-hidden="true"></i> '+T.cpTitle));body.appendChild(el('p','ob-h',T.cpLead));body.appendChild(el('p','ob-h ob-pwh',T.cpOther));
      var p1=I.passField(T0.vPass,'text'),p2=I.passField(T0.vPass2,'eye');var row=el('div','ob-row');row.appendChild(p1.box);row.appendChild(p2.box);body.appendChild(row);body.appendChild(el('p','ob-h ob-pwh',T.passHint));
      body.appendChild(el('div','ob-lbl',T.qTitle));var qs=questions(body);
      var err=el('div','ob-note warn','');err.hidden=true;body.appendChild(err);
      var ft=el('div','ob-ft');ft.style.justifyContent='flex-end';var go=el('button','ob-b pri',T.cpTitle);go.type='button';
      go.onclick=function(){var a=p1.value,b=p2.value,ans=answersOf(qs);if(!validPass(a))return fail(err,null,T0.vShort);if(a!==b)return fail(err,null,T0.vMismatch);if(window.RORKeep&&window.RORKeep.isOn()&&a.length<window.RORKeep.MIN_PASS)return fail(err,null,window.RORKeep.words.passShortKept);if(!ans.every(Boolean))return fail(err,null,T.ansBad);go.disabled=true;var keepLater=false;
        var salt=crypto.getRandomValues(new Uint8Array(16));
        I.deriveKey(a,salt).then(function(k){state.key=k;state.vault.salt=I.b64(salt);return I.vaultWrite();}).then(function(){return sealPass(a,ans);})
          .then(function(rec){ls('ror-recover',rec);var acc=account();if(acc&&acc.registered)return I.api('/account/recovery',{id:acc.id,token:acc.token,rec:rec},'PUT').catch(function(){});})
          .then(function(){if(window.RORKeep&&window.RORKeep.isOn())return window.RORKeep.turnOn(a,{trusted:true}).then(null,function(){keepLater=true;});})
          .then(function(){toast(T.cpDone+(keepLater?' '+window.RORKeep.words.later:''));renderCard();close();cb&&cb();}).catch(function(){fail(err,go,T0.vNoCrypto);});};
      ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }

  /* retry a registration that failed offline */
  /* only a sign-up that agreed to the terms is sent: an older, unfinished one stays on this device */
  var acc0=account();if(acc0&&acc0.id&&!acc0.registered&&acc0.tos&&ls('ror-recover')){setTimeout(function(){registerNow(acc0.id,ls('ror-recover'),acc0.token).catch(function(){});},3000);}

  /* the browser is linked only after the server has confirmed the consent is still on (checkConsent) */
  renderCard();setTimeout(checkConsent,2500);
  /* a reset link: the secret is taken out of the address bar at once, so it stays in no history entry or bookmark */
  /* also when the page is already open in this tab and only the address's # part changes */
  function resetFromHash(wait){var m=/(?:^#|&)reset=([A-Za-z0-9_-]{43})(?:&|$)/.exec(location.hash||'');if(!m)return;
    try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}setTimeout(function(){openReset(m[1]);},wait);}
  resetFromHash(600);window.addEventListener('hashchange',function(){resetFromHash(0);});
  window.RORAccount={prove:proveAndOpen,checkConsent:checkConsent,renderCard:renderCard,privacy:privacy,privacyRefresh:privacyRefresh,syncPush:syncPush,setup:setup,unlock:unlock,changePass:changePass,recoverPass:recoverPass,ensureAccount:ensureAccount,id:id,account:account,sealPass:sealPass,unsealPass:unsealPass};
})();
