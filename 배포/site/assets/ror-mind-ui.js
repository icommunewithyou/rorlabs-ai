/* ROR Labs — 마음·관계 SNS 분석, the screen part: consent, the rorlabs/sns folder, reading a file on the device, the
   mind card, and handing the six measures to stage 2. Korean page only. Extends window.RORMind (ror-mind.js).

   What is kept (never the words, never a name):
     ls 'ror-mind-consent'  {sources:{kakao:true,…}, at}     ls 'ror-mind-salt'  16 random bytes, base64
     ls 'ror-mind-seen'     ['src|size|mtime', …] folder files already read (no names)
     sealed 'mind'          daily rows (RORMind rows, counts only)
     sealed 'mind-me'       [{conv, src, me}] the chosen me, as a salted hash, per conversation
     sealed 'mind-friends'  [hash] people marked as close friends (a chat with close friends only counts no harsh words)
   Keeping these numbers in step with the person's other devices is ror-mind-sync.js (window.RORMindSync, loaded later):
   this file only asks it to merge when measuring, to upload after a change, and for its switch and its line on the card.
   A file is read in pieces (Blob.slice + TextDecoder stream) into a parser that hands each message over and keeps
   nothing: the first pass learns the names and the first time (the conversation id), the second counts.
   Meta, YouTube, TikTok and blog files are read whole (64 MB at most) into conversations (RORMindParse.units); own
   posts are never asked about. An export ZIP is opened with RORZip: only the entries RORMindParse.zipPlan picks are
   inflated, never photos or videos, and each Meta thread is one conversation.
   The lists are written only under the vault key: with no vault the person makes one first, a locked one is opened
   first. Nothing of this is ever kept in clear.
   The folder: the app bridge (window.RORNative.folder) when there is one, else the File System Access API, else a
   plain file upload. Paths for the bridge are relative to the rorlabs folder: 'sns/<source>/<file>'. */
(function(){
  'use strict';
  var R=window.RORLabs,M=window.RORMind,P=window.RORMindParse,Z=window.RORZip||null,W=window.RORMindWeek||null,doc=document;
  if(!R||!R._||!M||!P||!M.measures||!P.units)return;
  if(!/^ko/i.test((doc.documentElement&&doc.documentElement.lang)||''))return;
  var I=R._,state=I.state,ls=I.ls,sealed=I.sealed||null;

  var CONSENT_KEY='ror-mind-consent',SALT_KEY='ror-mind-salt',SEEN_KEY='ror-mind-seen',DIR_KEY='mind-dir',LAST_KEY='ror-mind-last',TAKEOUT_KEY='ror-mind-takeout',BAND_KEY='ror-mind-band';
  var USAGE='screentime',SALT_BYTES=16,HEAD_BYTES=2048,MAX_SEEN=500,MAX_ME=1000,MAX_NAMES=100,MAX_JSON=20<<20,MAX_WHOLE=64<<20;
  var RM=window.RORMindRemind||null,TAKEOUT_URL='https://takeout.google.com/',ICS_NAME='rorlabs-sns-reminders.ics';
  var ME=P.ME,WHY_ORDER=['noMe','week','','zip','fail','big','off','unknown'];
  var NEAR=0.05,HELP_AT=0.5,PCT=100;
  var chunk=1<<20;
  var SOURCES=[
    {id:'kakao',name:'카카오톡',how:'대화방 메뉴에서 대화 내용 내보내기(텍스트)',read:true,when:'한 달마다 알려 드려요'},
    {id:'whatsapp',name:'왓츠앱',how:'대화 메뉴에서 대화 내보내기(미디어 없이)',read:true,when:'한 달마다 알려 드려요'},
    {id:'instagram',name:'인스타그램 · 쓰레드',how:'내 정보 내보내기(JSON, 사진·동영상 빼고). 파일 준비에 며칠 걸려요',read:true,when:'한 달마다 알려 드려요'},
    {id:'facebook',name:'페이스북',how:'내 정보 내보내기(JSON, 사진·동영상 빼고). 파일 준비에 며칠 걸려요',read:true,when:'한 달마다 알려 드려요'},
    {id:'youtube',name:'유튜브',how:'구글 테이크아웃(댓글, 실시간 채팅)',read:true,when:'2개월마다 알려 드려요'},
    {id:'tiktok',name:'틱톡',how:'데이터 다운로드(JSON)',read:true,when:'한 달마다 알려 드려요'},
    {id:'blog',name:'블로그',how:'공개 RSS 주소의 내용을 .xml 파일로 저장',read:true,when:'한 달마다 알려 드려요'},
    {id:'screentime',name:'휴대폰 이용시간',how:'앱은 매일 모아요. 웹은 휴대폰 주간 리포트 캡처를 넣어 주세요',read:true,when:'웹은 일주일마다 알려 드려요'}];
  var PIC_RE=/\.(?:png|jpe?g|webp)$/i,WHOLE_RE=/^\d{1,4}$/,HOUR=60;   /* a screenshot of the phone's weekly report (screentime) */
  var KEYS=['use','night','harsh','burden','care','width'];
  var LABEL={use:'이용량',night:'밤 사용',harsh:'거친 말',burden:'마음 부담 신호',care:'상대에게 관심',width:'관계 폭'};
  var SUBJ={use:'이용량이',night:'밤 사용이',harsh:'거친 말이',burden:'마음 부담 신호가',care:'상대에게 관심이',width:'관계 폭이'};
  var BASIS={use:'하루에 쓴 SNS 시간이나 내가 보낸 메시지 수예요.',night:'밤 11시부터 새벽 5시 사이의 몫이에요.',
    harsh:'내가 보낸 메시지 가운데 거친 말이 들어간 몫이에요. 친한 사이로 고른 대화는 세지 않아요.',
    burden:'내가 쓴 단어 가운데 "나"와 부정적인 감정 단어의 몫이에요.',
    care:'"우리", 질문, 먼저 말 걸기, 답장 빠르기, 주고받은 양의 균형을 함께 봐요.',width:'최근 30일에 세 번 넘게 주고받은 사람 수예요.'};
  var T={
    eb:'마음·관계 · 내 SNS 기록',title:'내 SNS 기록으로 마음·관계 보기',offer:'내 SNS 기록으로 더 정확하게',
    offerP:'SNS에서 내보낸 대화와 휴대폰 이용시간으로 마음·관계의 변화를 봐요. 기기 안에서 읽고 날짜별 숫자만 남겨요.',
    lead:'서비스마다 따로 켜고 끌 수 있어요. 처음에는 모두 꺼져 있어요.',
    others:'상대방이 쓴 말은 읽지 않아요. 보낸 시각과 길이만 써요.',
    own:'공공 통계가 아니라 내 기록의 변화로 계산했어요',
    ownP:'마음·관계 영역에 작게 반영해요. 공공 통계가 아니라 내 기록의 변화로 계산했어요. 이용시간은 연구에서 쓴 하루 3시간 기준도 함께 봐요.',
    keep:'원본 파일은 내 폴더(rorlabs/sns)에 그대로 있어요. 서비스를 끄면 그 서비스의 숫자를 바로 지워요. 폴더의 원본은 건드리지 않아요.',
    reads:'읽는 것: 보낸 시각과 길이, 내가 쓴 말의 단어 수',readsUse:'읽는 것: 앱별 이용 분과 밤 이용 분. 캡처에서는 앱별 이용 시간만',
    remindP:'알림은 이 사이트를 열 때 띠로 보여 드려요. 달력 파일(.ics)로도 받을 수 있고, 앱에서는 알림으로 알려 드려요. 알림에는 내 기록이 들어가지 않아요.',
    bandP:'다시 넣을 SNS 기록이 있어요: ',bandNow:'지금 넣기',bandLater:'다음에',renewWord:'(유튜브 예약 다시 걸기)',
    icsBtn:'달력에 알림 넣기 (.ics)',icsDone:'달력 파일을 내려받았어요',
    tkT:'유튜브는 구글 테이크아웃으로 예약해요',tkOpen:'구글 테이크아웃 열기',tkDone:'예약했어요',
    tkSteps:['테이크아웃에서 YouTube만 골라 주세요.','내보내기 횟수는 2개월마다, 1년 동안으로 해 주세요.','받는 곳은 Drive로 보내기로 골라 주세요.','받은 ZIP은 rorlabs/sns/youtube 폴더에 넣어 주세요.'],
    tkSet:function(d){return '예약한 날: '+d+'. 1년이 끝나기 2주 전에 알려 드려요.';},tkSaved:'예약한 날을 적어 두었어요',
    keeps:'남기는 것: 날짜별 숫자만',where:'원본: rorlabs/sns/',notYet:'아직 이 서비스 파일은 읽지 못해요',
    agree:'동의하고 시작',later:'나중에',close:'닫기',
    folderT:'rorlabs/sns 폴더',folderP:'상위 폴더를 한 번 고르면 그 안에 rorlabs/sns/서비스 이름 폴더를 만들어요. 내보낸 파일을 그 폴더에 넣어 두면 열 때마다 새 파일을 찾아요. 기존 RORLabs records 폴더는 그대로 둬요.',
    folderNo:'이 브라우저에서는 폴더를 열 수 없어요. 내보낸 파일을 직접 넣어 주세요. 읽는 방법은 같아요.',
    link:'폴더 고르기',relink:'폴더 다시 고르기',scan:'새 파일 찾기',upload:'파일 직접 넣기',change:'동의 바꾸기',
    pickT:'이 대화에서 나를 골라 주세요',pickP:'고른 이름은 알아볼 수 없는 값으로만 이 기기에 남아요. 이름과 대화 내용은 남기지 않아요.',
    friendsT:'친한 사이를 골라 주세요',friendsP:'친한 사이끼리만 있는 대화에서는 거친 말을 세지 않아요. 고르지 않아도 돼요. 고른 사람은 알아볼 수 없는 값으로만 남아요.',
    friend:'친한 사이',readNow:'이대로 읽기',pickNow:'나를 고르기',needVault:'SNS 기록은 보관함 열쇠로 잠가서만 남겨요. 먼저 보관함을 만들어 주세요.',
    head:'내 SNS 기록',thisMonth:'이번 달 ',usual:'평소 ',similar:'평소와 비슷해요',fewYet:'평소와 비교할 기록이 아직 적어요',
    none:'기록이 없어요',stale:'최근 30일 기록이 없어요',noMeWhy:'나를 고르지 않았어요',
    help:'마음 부담 신호가 평소보다 크게 늘었어요. 혼자 견디지 않아도 돼요.',helpAdd:'할 일에 넣기',helpLine:'자살예방 상담전화 109',
    helpMore:'정신건강 상담전화 1577-0199에서도 이야기를 들어 줘요.',
    read:function(n){return '새 기록 '+n+'개를 읽었어요';},nothing:'새로 읽은 기록이 없어요',
    off:'켜지 않은 서비스의 파일은 읽지 않았어요',unknown:'아직 읽지 못하는 파일이 있어요',zip:'이 압축 파일은 열 수 없어요. 미디어 없이 JSON으로 다시 내보내 주세요.',big:'너무 큰 항목은 건너뛰었어요',partly:'일부 대화를 읽었어요. 나를 고를 대화가 남았어요',
    fail:'읽지 못한 파일이 있어요',waiting:function(n){return '나를 고를 대화가 '+n+'개 있어요';},linkFail:'폴더를 열지 못했어요',
    shared:'공유한 파일을 rorlabs/sns 폴더에 저장했어요',shareLink:'먼저 rorlabs 폴더를 연결해 주세요. 연결한 뒤 다시 공유하면 저장해요',
    usageBtn:'이용 기록 접근',usageWhy:'앱은 SNS 앱 9개의 하루 이용 시간만 읽어 내 폴더에 적어요. 우리 서버로 보내지 않아요. 다른 기기와 맞추기를 켠 경우에만 비밀구절로 잠가 서버가 열 수 없는 사본으로 맡겨요. 휴대폰 설정의 "이용 기록 접근"에서 ROR Labs를 켜면 매일 모아요.',
    usageOn:'이용 기록 접근을 켰어요. 동의하고 시작하면 앱이 매일 SNS 이용시간을 모아요',usageOff:'이용 기록 접근이 꺼져 있어요. 다른 기록은 그대로 읽어요',
    usageFail:'이용 기록 설정을 열지 못했어요. 다른 기록은 그대로 읽어요',usageAsk:'휴대폰 이용시간은 "이용 기록 접근"을 켜야 모을 수 있어요',
    blogWhy:'네이버 블로그나 티스토리의 공개 RSS 주소를 적으면 앱이 30일마다 받아 rorlabs/sns/blog에 저장해요.',blogPh:'https://rss.blog.naver.com/아이디.xml',
    capT:'주간 이용시간을 확인해 주세요',capP:'캡처는 이 기기 안에서만 읽어요. 다르게 읽었으면 고쳐 주세요. 캡처에 없는 앱은 비워 두세요.',
    capNo:'캡처에서 SNS 앱 시간을 읽지 못했어요. 화면을 보고 직접 적어 주세요.',capWait:'캡처를 읽고 있어요. 처음에는 조금 걸려요',
    capAvg:function(h){return '휴대폰 전체 하루 평균 '+h;},capUp:function(n){return '지난주보다 '+Math.abs(n)+'% '+(n<0?'줄었어요':'늘었어요');},
    capWeek:'어느 주인가요',capPer:'적힌 시간은',capPers:{week:'한 주를 더한 시간',day:'하루 평균'},capKind:{last:'지난주',now:'이번 주 오늘까지',read:'캡처에 적힌 주',past:''},
    capH:'시간',capM:'분',capSave:'저장',capNone:'앱 시간을 하나 이상 적어 주세요.',capMuch:'하루에 24시간을 넘어요. 시간을 다시 확인해 주세요.',capBad:'시간과 분은 숫자로만 적어 주세요.',
    capPend:function(n){return '확인할 이용시간 캡처가 '+n+'개 있어요';},capPick:'캡처 확인하기',
    repT:'휴대폰 주간 리포트로 이용시간 넣기',repP:'한 주 사용시간이 늘거나 줄었다는 알림이 오면 화면을 캡처해 여기에 넣어 주세요. 3주 치가 모이면 계산에 써요. 지난 주 화면이 남아 있으면 함께 넣어도 돼요.',
    repSteps:['아이폰: 설정 → 스크린 타임 → 앱 및 웹 사이트 활동 보기에서 "주"를 골라 주세요.','안드로이드: 설정 → 디지털 웰빙에서 주간 리포트를 열어 주세요.','앱 이름과 시간이 함께 보이게 캡처한 뒤 "파일 직접 넣기"로 골라 주세요.'],
    blogBtn:'블로그 주소 저장',blogNoted:'블로그 주소를 적어 두었어요. 동의하고 시작하면 앱이 30일마다 받아 둬요',
    blogCleared:'블로그 주소를 비웠어요. 동의하고 시작하면 앱에서도 지워요',blogBad:'네이버 블로그나 티스토리의 RSS 주소만 받아요'};

  var css='.mc-src{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line,#E4E4EA)}.mc-src small{display:block;color:var(--muted);font-size:12px;margin-top:2px}'+
    '.mc-src input{margin-top:4px}.mc-names{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.mc-row{padding:10px 0;border-bottom:1px solid var(--line,#E4E4EA)}'+
    '.mc-row b{display:block}.mc-row span,.mc-row small{display:block;font-size:13px;color:var(--muted)}.mc-row .say{color:inherit;font-size:14px}'+
    '.mc-band{position:fixed;left:12px;right:12px;bottom:12px;z-index:60;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:12px;background:var(--surface,#F6F6F9);border:1px solid var(--line,#E4E4EA);font-size:14px}.mc-guide{margin:12px 0;padding:12px;border-radius:12px;background:var(--surface,#F6F6F9)}.mc-guide ol{margin:8px 0 0;padding-left:20px;font-size:14px}.mc-help{margin:12px 0;padding:12px;border-radius:12px;background:var(--surface,#F6F6F9)}.mc-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}'+
    '.mc-cap{align-items:center}.mc-cap>span{flex:1}.mc-cap input{width:64px;margin:0;padding:8px;font-size:16px;text-align:right;box-sizing:border-box}.mc-cap select{margin-left:auto}'+
    '.mc-app{padding:0 0 10px 28px;border-bottom:1px solid var(--line,#E4E4EA)}.mc-app small{display:block;color:var(--muted);font-size:12px;margin:6px 0}.mc-app input{display:block;width:100%;box-sizing:border-box;margin:0 0 8px;padding:8px;font-size:14px}';
  var st=doc.createElement('style');st.textContent=css;doc.head.appendChild(st);

  /* ------------------------------------------------------------------ small helpers (text only, never markup) */
  function t(tag,cls,s){var e=doc.createElement(tag);if(cls)e.className=cls;if(s!=null)e.textContent=String(s);return e;}
  function btn(parent,cls,words,act,fn){var b=t('button',cls,words);b.type='button';b.setAttribute('data-act',act);b.onclick=fn;parent.appendChild(b);return b;}
  function clear(n){while(n.firstChild)n.removeChild(n.firstChild);}
  function b64(u8){var s='';for(var i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,Array.prototype.slice.call(u8.subarray(i,i+0x8000)));return btoa(s);}
  function unb64(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
  function list(name){return sealed?sealed.read(name):Promise.resolve([]);}
  function change(name,fn){return sealed?sealed.update(name,fn):Promise.resolve();}
  function finite(v){return typeof v==='number'&&isFinite(v);}
  function sync(){var S=window.RORMindSync;return S&&S.merged?S:null;}   /* ror-mind-sync.js, when it is on the page */
  function usage(){var N=window.RORNative,U=N&&N.usage;return U&&typeof U==='object'&&typeof U.request==='function'?U:null;}   /* the app's screen time and blog feed */
  function toast(x){if(I.toast)I.toast(x);}

  /* ------------------------------------------------------------------ the vault: SNS lists are only kept sealed */
  function haveKey(){return !!(state.vault&&state.key&&!state.locked);}
  function needKey(go){
    if(haveKey()){go();return;}
    var then=function(){if(haveKey())go();};   /* setup can also end with no vault (skipped): then nothing goes on */
    if(state.vault){if(R.openUnlock)R.openUnlock(then);return;}
    if(I.toast)I.toast(T.needVault);
    if(R.openSetup)R.openSetup(then,false);
  }

  /* ------------------------------------------------------------------ consent and salt */
  function sourcesOn(){var c=ls(CONSENT_KEY);return c&&c.sources&&typeof c.sources==='object'?c.sources:{};}
  function isOn(src){return sourcesOn()[src]===true;}
  function anyOn(){var s=sourcesOn();return Object.keys(s).some(function(k){return s[k]===true;});}
  function salt(){var s=ls(SALT_KEY);return typeof s==='string'&&s?s:null;}
  function ensureSalt(){if(!salt()){var u=new Uint8Array(SALT_BYTES);crypto.getRandomValues(u);ls(SALT_KEY,b64(u));}return salt();}
  function seen(){var s=ls(SEEN_KEY);return Array.isArray(s)?s:[];}
  function seenKey(d){return (d.dir||d.src)+'|'+d.size+'|'+d.mtime;}   /* dir: the folder; src may change once the file is read */

  /* the switches as given; a source this page cannot read stays off. Turning one off deletes its numbers now. */
  function setConsent(given){
    if(!haveKey())return Promise.resolve(false);   /* deleting and keeping both need the key */
    var before=sourcesOn(),next={},off=[];
    SOURCES.forEach(function(s){if(s.read&&given&&given[s.id]===true)next[s.id]=true;});
    Object.keys(before).forEach(function(k){if(before[k]===true&&!next[k])off.push(k);});
    var any=Object.keys(next).length>0;
    if(any)ensureSalt();
    ls(CONSENT_KEY,{sources:next,at:Date.now()});
    usageFollow(next,before);
    return dropSources(off).then(function(){
      if(any)return;
      ls(SALT_KEY,null);ls(SEEN_KEY,null);ls(LAST_KEY,null);ls(TAKEOUT_KEY,null);ls(BAND_KEY,null);pending=[];dropBand();   /* everything off: nothing of it stays */
      if(sync())sync().off(false).then(null,function(){});   /* nor this device's slot on the server */
      return Promise.all([change('mind-friends',function(){return [];}),change('mind-me',function(){return [];})]);
    }).then(update).then(function(){tellApp();band();return true;});
  }
  function dropSources(off){
    if(!off.length)return Promise.resolve();
    var gone=function(src){return off.indexOf(src)>-1;};
    ls(SEEN_KEY,seen().filter(function(k){return !gone(k.split('|')[0]);}));
    var lm=lastMap(),keep={};Object.keys(lm).forEach(function(k){if(!gone(k))keep[k]=lm[k];});ls(LAST_KEY,keep);
    if(gone('youtube'))ls(TAKEOUT_KEY,null);
    pending=pending.filter(function(d){return !gone(d.src);});
    return Promise.all([change('mind',function(rows){return rows.filter(function(r){return !gone(r.src);});}),
      change('mind-me',function(rows){return rows.filter(function(r){return !gone(r.src);});})]).then(function(){});
  }

  /* ------------------------------------------------------------------ reading a file in pieces */
  function bytesOf(b){
    if(b.arrayBuffer)return b.arrayBuffer().then(function(ab){return new Uint8Array(ab);});
    return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(new Uint8Array(r.result));};r.onerror=function(){rej(r.error);};r.readAsArrayBuffer(b);});
  }
  function bytesBlob(name,u8){
    return {name:name,size:u8.length,slice:function(a,z){return bytesBlob(name,u8.subarray(a,z===undefined?u8.length:z));},
      arrayBuffer:function(){return Promise.resolve(u8.buffer.slice(u8.byteOffset,u8.byteOffset+u8.length));}};
  }
  function eachText(b,push){
    var dec=new TextDecoder('utf-8'),pos=0,size=b.size||0;
    function step(){
      if(pos>=size){var tail=dec.decode();if(tail)push(tail);return Promise.resolve();}
      var end=Math.min(size,pos+chunk);
      return bytesOf(b.slice(pos,end)).then(function(u8){pos=end;var s=dec.decode(u8,{stream:true});if(s)push(s);return step();});
    }
    return step();
  }
  function headOf(b){return bytesOf(b.slice(0,HEAD_BYTES)).then(function(u8){return new TextDecoder('utf-8').decode(u8);});}
  function textOf(b){var parts=[];return eachText(b,function(s){parts.push(s);}).then(function(){return parts.join('');});}
  function u8Text(u8){return new TextDecoder('utf-8').decode(u8);}
  function inOrder(items,fn){var out=[];return items.reduce(function(p,x){return p.then(function(){return fn(x);}).then(function(r){out.push(r);});},Promise.resolve()).then(function(){return out;});}
  /* one file, many conversations: waiting for a chosen me comes first, then read, then why not */
  function worst(whys){for(var i=0;i<WHY_ORDER.length;i++)if(whys.indexOf(WHY_ORDER[i])>-1)return WHY_ORDER[i];return 'unknown';}
  function parserFor(src,name,onMessage){
    return src==='kakao'?P.createKakaoParser({onMessage:onMessage}):P.createWhatsAppParser(name,{onMessage:onMessage});
  }

  /* a conversation is read twice (names, then numbers): pass(onMessage) → Promise<{names}> */
  function textPass(b,src,name){return function(on){var p=parserFor(src,name,on);return eachText(b,p.push).then(function(){return p.end();});};}
  function unitPass(u){return function(on){u.messages.forEach(on);return Promise.resolve(u);};}
  /* pass 1: the names and the first message time, which make the conversation id */
  function namesOf(pass){
    var first=null;
    return pass(function(m){if(first===null)first=m.t;}).then(function(out){return {names:out.names,first:first};});
  }
  function convOf(info,s){return M.fingerprint({names:info.names,messages:info.first===null?[]:[{t:info.first}]},s);}

  /* the chosen me of this conversation; else the one name here that was me in another conversation of this source */
  function knownMe(src,conv,names,s){
    return list('mind-me').then(function(mine){
      var byHash={};names.forEach(function(n){byHash[M.nameHash(s,n)]=n;});
      var hit=mine.filter(function(x){return x.conv===conv;})[0];
      if(hit)return byHash[hit.me]||null;
      var same={};mine.forEach(function(x){if(x.src===src&&byHash[x.me])same[x.me]=true;});
      var found=Object.keys(same);
      return found.length===1?rememberMe(src,conv,found[0]).then(function(){return byHash[found[0]];}):null;
    });
  }
  function rememberMe(src,conv,hash){
    return change('mind-me',function(rows){return rows.filter(function(x){return x.conv!==conv;}).concat([{conv:conv,src:src,me:hash}]).slice(-MAX_ME);});
  }

  /* step 1: which name is me. step 2: which of the others are close friends (each one, optional). Names stay on screen only. */
  function askMe(names,isFriend){
    return new Promise(function(res){
      I.open(function(m){
        var body=t('div','ob-body mc');
        function done(v){if(I.close)I.close();res(v);}
        function later(){var ft=t('div','ob-ft');btn(ft,'ob-b gh',T.later,'me-later',function(){done(null);});return ft;}
        function head(q,p){clear(body);body.appendChild(t('div','ob-eb',T.eb));body.appendChild(t('h3','ob-q',q));body.appendChild(t('p','ob-h',p));}
        function friends(me){
          var others=names.filter(function(n){return n!==me;}).slice(0,MAX_NAMES),marks=[];
          head(T.friendsT,T.friendsP);
          others.forEach(function(n){
            var lab=t('label','mc-src'),cb=t('input','');cb.type='checkbox';cb.setAttribute('data-friend',n);cb.checked=isFriend(n);
            lab.appendChild(cb);lab.appendChild(t('span','',n+' · '+T.friend));body.appendChild(lab);marks.push(cb);
          });
          var ft=later();
          btn(ft,'ob-b pri',T.readNow,'me-done',function(){
            done({name:me,friends:marks.filter(function(c){return c.checked;}).map(function(c){return c.getAttribute('data-friend');}),
              others:others});
          });
          body.appendChild(ft);
        }
        head(T.pickT,T.pickP);
        var box=t('div','mc-names');
        names.slice(0,MAX_NAMES).forEach(function(n){btn(box,'ob-b gh sm',n,'me:'+n,function(){friends(n);});});
        body.appendChild(box);body.appendChild(later());
        m.appendChild(body);
      });
    });
  }

  /* a re-export that got a new conversation id takes the id already kept when its days match (RORMind.adoptConv) */
  function keepRows(rows){
    return change('mind',function(old){return M.prune(M.upsert(old,M.adoptConv(old,rows)),Date.now());});
  }
  /* pass 2: the numbers. conv: a fixed id (own posts), else the one the row builder makes. solo: own posts */
  function count(pass,src,me,s,conv,solo){
    return list('mind-friends').then(function(friends){
      var bld=M.createRowBuilder({source:src,room:'',meName:me,salt:s,friends:friends,conv:conv,solo:solo===true});
      return pass(bld.add).then(function(){return keepRows(bld.end());});
    }).then(function(){return '';});
  }
  /* cx: one file's reading {ask: may ask who I am, some: a conversation was read, big: entries were skipped} */
  function readChat(pass,src,cx,s){
    return namesOf(pass).then(function(info){
      if(!info.names.length)return 'unknown';
      var conv=convOf(info,s);
      return Promise.all([knownMe(src,conv,info.names,s),list('mind-friends')]).then(function(r){
        if(r[0])return {name:r[0]};
        var fr=r[1];
        return cx.ask?askMe(info.names,function(n){return fr.indexOf(M.nameHash(s,n))>-1;}):null;
      }).then(function(pick){
        if(!pick)return 'noMe';
        var meHash=M.nameHash(s,pick.name),hash=function(n){return M.nameHash(s,n);};
        return rememberMe(src,conv,meHash).then(function(){
          if(!pick.others)return null;   /* asked: the boxes say who is a close friend among this chat's others */
          var shown=pick.others.map(hash),marked=pick.friends.map(hash);
          return change('mind-friends',function(f){return f.filter(function(h){return shown.indexOf(h)<0;}).concat(marked);});
        }).then(function(){return count(pass,src,pick.name,s);});
      });
    });
  }
  function usageText(text){
    var rows=M.usageRows(JSON.parse(text));
    return rows.length?keepRows(rows).then(function(){return '';}):'unknown';
  }
  function readUsage(b){return b.size>MAX_JSON?Promise.resolve('unknown'):textOf(b).then(usageText);}
  /* ---- a screenshot of the phone's weekly report: read here (ror-ocr.js, ror-mind-week.js), checked by the person, kept
     as day rows. Found by a scan with nobody asked (cx.ask false) it waits, unread, like a chat waiting for a chosen me. */
  function isCapture(d){return !!W&&PIC_RE.test(d.name||'')&&(!d.src||d.src===USAGE);}
  function hm(min){var h=Math.floor(min/HOUR),m=min%HOUR;return (h?h+T.capH+(m?' ':''):'')+(m||!h?m+T.capM:'');}
  function dayWords(k){return +k.slice(5,7)+'월 '+(+k.slice(8,10))+'일';}
  function pickOne(body,words,act,opts,val){
    var lab=t('label','mc-src mc-cap',words),sel=t('select','ob-sel');sel.setAttribute('data-act',act);
    opts.forEach(function(o){var op=t('option','',o[1]);op.value=o[0];sel.appendChild(op);});
    sel.value=val;lab.appendChild(sel);body.appendChild(lab);return sel;
  }
  function numBox(row,act,words,val){
    var inp=t('input','');inp.type='text';inp.setAttribute('inputmode','numeric');inp.setAttribute('maxlength','4');inp.setAttribute('data-act',act);inp.setAttribute('aria-label',words);
    inp.value=val;row.appendChild(inp);return inp;
  }
  /* {apps} typed so far, or {bad}: a blank app is left out */
  function typed(fields){
    var apps={},bad=false;
    fields.forEach(function(f){
      var h=String(f.h.value||'').trim(),m=String(f.m.value||'').trim();
      if(!h&&!m)return;
      if((h&&!WHOLE_RE.test(h))||(m&&!WHOLE_RE.test(m))){bad=true;return;}
      apps[f.id]=(+h||0)*HOUR+(+m||0);
    });
    return bad?{bad:true}:{apps:apps};
  }
  function askWeek(got){
    return new Promise(function(res){
      var over=false;
      function done(v){if(over)return;over=true;if(I.close)I.close();res(v);}
      I.open(function(m){
        if(m.parentNode)m.parentNode._cleanup=function(){if(!over){over=true;res(null);}};   /* closed with × or Esc: the same as 나중에 */
        var body=t('div','ob-body mc'),some=Object.keys(got.apps).length>0,weeks=W.weeks(Date.now(),got.range);
        body.appendChild(t('div','ob-eb',T.eb));body.appendChild(t('h3','ob-q',T.capT));body.appendChild(t('p','ob-h',some?T.capP:T.capNo));
        var said=(got.avg===null?[]:[T.capAvg(hm(got.avg))]).concat(got.change===null?[]:[T.capUp(got.change)]);
        if(said.length)body.appendChild(t('p','ob-note',said.join(' · ')));
        var wk=pickOne(body,T.capWeek,'week-which',weeks.map(function(w,i){return [String(i),(T.capKind[w.kind]?T.capKind[w.kind]+' ':'')+dayWords(w.from)+'~'+dayWords(w.to)];}),'0');
        var per=pickOne(body,T.capPer,'week-per',['week','day'].map(function(k){return [k,T.capPers[k]];}),got.per);
        var fields=W.APPS.map(function(a){
          var row=t('div','mc-src mc-cap'),v=got.apps[a.id],has=v!==undefined;row.appendChild(t('span','',a.name));
          var h=numBox(row,'week-h:'+a.id,a.name+' '+T.capH,has?String(Math.floor(v/HOUR)):'');row.appendChild(t('small','',T.capH));
          var n=numBox(row,'week-m:'+a.id,a.name+' '+T.capM,has?String(v%HOUR):'');row.appendChild(t('small','',T.capM));
          body.appendChild(row);return {id:a.id,h:h,m:n};
        });
        var err=t('p','ob-h','');err.setAttribute('role','alert');body.appendChild(err);
        var ft=t('div','ob-ft');
        btn(ft,'ob-b gh',T.later,'week-later',function(){done(null);});
        btn(ft,'ob-b pri',T.capSave,'week-save',function(){
          var x=typed(fields);
          if(x.bad){err.textContent=T.capBad;return;}
          if(!Object.keys(x.apps).length){err.textContent=T.capNone;return;}
          var rows=W.rows(weeks[+wk.value]||weeks[0],per.value,x.apps);
          if(!rows){err.textContent=T.capMuch;return;}
          done(rows);
        });
        body.appendChild(ft);m.appendChild(body);
      });
    });
  }
  /* the numbers just checked replace what an earlier capture gave for the same days, larger or smaller */
  function keepWeek(rows){
    var days={};rows.forEach(function(r){days[r.day]=true;});
    return change('mind',function(old){
      return M.prune(old.filter(function(r){return !(r&&r.src===USAGE&&r.dev===M.WEEK_DEV&&days[r.day]);}).concat(rows),Date.now());
    });
  }
  function readCapture(b,cx){
    if(!isOn(USAGE))return Promise.resolve('off');
    if(!cx.ask)return Promise.resolve('week');
    toast(T.capWait);
    var O=window.ROROcr,read=O?O.toText(b):Promise.reject(new Error('ocr-load'));
    return read.then(null,function(){return '';}).then(function(text){   /* unread: the person can still type what the picture shows */
      var got=W.read(text,Date.now());
      return askWeek(got).then(function(rows){
        if(rows)return keepWeek(rows).then(function(){return '';});
        return Object.keys(got.apps).length?'week':'unknown';
      });
    });
  }
  /* one conversation of a whole file. Own posts (YouTube, blog, Threads, TikTok comments) are not asked, keep one id
     per source and blog (a later, shorter export lands on the same rows) and are solo rows (no care, no width).
     Once the person puts off choosing me, the file's other conversations wait without asking again. */
  function readUnit(u,src,cx,s){
    var own=u.names.length===1&&u.names[0]===ME;
    var go=u.me!==ME?readChat(unitPass(u),src,cx,s):count(unitPass(u),src,ME,s,own?M.nameHash(s,src+'|'+(u.room||'')):null,own);
    return go.then(function(why){if(why==='')cx.some=true;if(why==='noMe')cx.ask=false;return why;});
  }
  function readUnits(list,src,cx,s){return inOrder(list,function(u){return readUnit(u,src,cx,s);}).then(worst);}
  function readAs(b,src,name,cx,s){
    if(!src)return Promise.resolve('unknown');
    if(!isOn(src))return Promise.resolve('off');
    if(src===USAGE)return /\.json$/i.test(name||'')?readUsage(b):Promise.resolve('unknown');
    if(src==='kakao'||src==='whatsapp')return readChat(textPass(b,src,name),src,cx,s);
    if(b.size>MAX_WHOLE)return Promise.resolve('big');
    return textOf(b).then(function(text){return readUnits(P.units(src,[{name:name,text:text}]),src,cx,s);});
  }
  function sourceOf(b,name,hint){return headOf(b).then(function(head){return P.detect(name,head,hint)||hint||null;});}

  /* the service a ZIP is from, by entry names alone: the first entry zipPlan gives a service, else the first chat text
     whose own name (or the ZIP's name) says it. The app files a shared ZIP by the same rule (ShareSniff.detectZip). */
  function zipSource(name,entries,hint){
    var plan=P.zipPlan(name,entries,hint),g=plan.groups.filter(function(x){return x.src;})[0];
    if(g)return g.src;
    var zipHint=P.detect(name,'',hint)||hint||null,texts=plan.groups.filter(function(x){return x.kind==='text';});
    for(var i=0;i<texts.length;i++){var s=P.detect(texts[i].entries[0].name,'',zipHint)||zipHint;if(s)return s;}
    return null;
  }
  /* an export ZIP: only the entries zipPlan picks are inflated (never media); each Meta thread is one conversation */
  function readGroup(d,b,g,cx,s){
    if(g.kind!=='text'&&(!g.src||!isOn(g.src)))return Promise.resolve(g.src?'off':'unknown');
    return inOrder(g.entries,function(e){return Z.read(b,e);}).then(function(parts){
      if(g.kind==='usage')return usageText(u8Text(parts[0]));
      if(g.kind==='whole')return readUnits(P.units(g.src,parts.map(function(u8,i){return {name:g.entries[i].name,text:u8Text(u8)};})),g.src,cx,s);
      var inner=bytesBlob(g.entries[0].name,parts[0]);
      return sourceOf(inner,g.entries[0].name,P.detect(d.name,'',d.src)||d.src).then(function(src){return readAs(inner,src,d.name,cx,s);});
    }).catch(function(e){return e&&e.zip?(e.code==='big'?'big':'zip'):'fail';});
  }
  function readZip(d,b,cx,s){
    if(!Z)return Promise.resolve('zip');
    return Z.list(b).then(function(entries){
      var plan=P.zipPlan(d.name,entries,d.src);
      cx.big=plan.big>0;
      if(!d.src)d.src=zipSource(d.name,entries,null);
      return inOrder(plan.groups,function(g){return readGroup(d,b,g,cx,s).then(function(w){if(w===''&&g.src)cx.srcs[g.src]=true;return w;});}).then(function(whys){return whys.length?worst(whys):cx.big?'big':'unknown';});
    },function(){return 'zip';});
  }
  function importOne(d,opt){
    var s=ensureSalt(),cx={ask:!!(opt&&opt.ask),some:false,big:false,srcs:{}};
    return d.get().then(function(b){
      if(/\.zip$/i.test(d.name||''))return readZip(d,b,cx,s);
      if(isCapture(d)){d.src=USAGE;return readCapture(b,cx);}
      return sourceOf(b,d.name,d.src).then(function(src){d.src=src;return readAs(b,src,d.name,cx,s);});
    }).then(function(why){return {name:d.name,src:d.src||null,srcs:Object.keys(cx.srcs),ok:why==='',why:why,big:cx.big,partly:why==='noMe'&&cx.some};},
      function(){return {name:d.name,src:d.src||null,ok:false,why:'fail'};});
  }

  /* files: File objects from an upload, or what folder.scan() found. opt.ask: may ask who I am. */
  var pending=[];
  function asDesc(f){return f&&typeof f.get==='function'?f:{src:null,name:f.name,size:f.size,mtime:f.lastModified,get:function(){return Promise.resolve(f);}};}
  function importFiles(files,opt){
    if(!haveKey()){if(opt&&opt.ask)needKey(function(){importFiles(files,opt);});return Promise.resolve([]);}   /* no key: nothing may be kept, so read nothing */
    var q=Array.prototype.slice.call(files||[]).map(asDesc),out=[];
    function next(){
      var d=q.shift();if(!d)return Promise.resolve();
      return importOne(d,opt).then(function(r){
        out.push(r);
        pending=pending.filter(function(x){return x!==d&&!(x.name===d.name&&x.size===d.size&&x.mtime===d.mtime);});
        if(r.why==='noMe'||r.why==='week')pending.push(d);
        if(r.ok)touch(r.src);(r.srcs||[]).forEach(touch);
        if(r.ok&&d.fromFolder)ls(SEEN_KEY,seen().concat([seenKey(d)]).slice(-MAX_SEEN));
        return next();
      });
    }
    return next().then(function(){if(opt&&opt.ask)say(out);return update();}).then(function(){tellApp();band();return out;});
  }
  function say(out){
    var n=out.filter(function(r){return r.ok;}).length,why={};
    out.forEach(function(r){why[r.why]=true;});
    var big=out.some(function(r){return r.big||r.why==='big';}),partly=out.some(function(r){return r.partly;});
    var notes=(partly?[T.partly]:[]).concat(big?[T.big]:[]);
    if(I.toast)I.toast(n?[T.read(n)].concat(notes).join(' · '):partly?notes.join(' · '):why.zip?T.zip:big?T.big:why.off?T.off:why.unknown?T.unknown:why.fail?T.fail:T.nothing);
  }


  /* ------------------------------------------------------------------ reminders (ror-mind-remind.js holds the rules)
     ror-mind-last {src: epoch ms of the last file read}, ror-mind-takeout epoch ms the YouTube schedule was set up,
     ror-mind-band the day (YYYY-MM-DD) the person said 다음에. None of it holds anything personal. */
  function lastMap(){var l=ls(LAST_KEY);return l&&typeof l==='object'&&!Array.isArray(l)?l:{};}
  function touch(src){
    if(!src||!isOn(src))return;
    var m=lastMap(),n={};Object.keys(m).forEach(function(k){n[k]=m[k];});n[src]=Date.now();ls(LAST_KEY,n);
  }
  function takeoutAt(){var v=ls(TAKEOUT_KEY);return finite(v)?v:null;}
  function remindOpt(){return {takeout:takeoutAt(),native:!!(window.RORNative&&window.RORNative.usage)};}
  function dueNow(){return RM&&haveKey()&&anyOn()?RM.due(lastMap(),{sources:sourcesOn()},Date.now(),remindOpt()):[];}
  /* the app schedules its own notices: one entry per source on, {src, every, last} (last null when never read), and
     {src:'youtube', renew:true, at} for the day the one-year schedule needs setting again. */
  function tellApp(){
    var N=window.RORNative;if(!RM||!N||typeof N.remind!=='function')return;
    var on=sourcesOn(),last=lastMap(),o=remindOpt(),plan=[];
    RM.LIST.forEach(function(it){
      if(on[it.id]!==true||(it.id===USAGE&&o.native))return;
      plan.push({src:it.id,every:it.every,last:finite(last[it.id])?last[it.id]:null});
    });
    if(on.youtube===true&&o.takeout!==null)plan.push({src:'youtube',renew:true,at:o.takeout+RM.RENEW_DAY*86400000});
    try{N.remind(plan);}catch(e){}
  }
  /* the app's notification permission is asked here, on the 동의 tap, once, and only when a source is on; remind itself never asks */
  function askNotice(pick){
    var N=window.RORNative,any=Object.keys(pick).some(function(k){return pick[k]===true;});
    if(!any||!N||typeof N.remindAsk!=='function')return Promise.resolve();
    try{return Promise.resolve(N.remindAsk()).then(null,function(){});}catch(e){return Promise.resolve();}
  }
  /* a tap on the app's notice opens /ko/#mind-folder: the folder screen, once a source is on */
  var FOLDER_HASH='#mind-folder';
  function openFromHash(){
    var L=window.location;if(!L||L.hash!==FOLDER_HASH)return false;
    try{if(window.history&&typeof history.replaceState==='function')history.replaceState(null,'',L.pathname+(L.search||''));}catch(e){}
    if(!anyOn())return false;
    folderInit().then(folderScreen).then(null,function(){});return true;
  }
  function dayKey(ms){var d=new Date(ms);return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
  function nameOf(id){for(var i=0;i<SOURCES.length;i++)if(SOURCES[i].id===id)return SOURCES[i].name;return id;}
  var bandEl=null;
  function dropBand(){if(bandEl&&bandEl.parentNode)bandEl.parentNode.removeChild(bandEl);bandEl=null;}
  function band(){
    dropBand();
    var list=dueNow();
    if(!list.length||ls(BAND_KEY)===dayKey(Date.now())||!doc.body)return;
    var names=[],seenSrc={};
    list.forEach(function(x){names.push(nameOf(x.src)+(x.renew?' '+T.renewWord:''));seenSrc[x.src]=true;});
    var el=t('div','mc-band');el.setAttribute('role','status');
    el.appendChild(t('span','',T.bandP+names.join(', ')));
    var acts=t('span','mc-acts');
    btn(acts,'ob-b pri sm',T.bandNow,'band-now',function(){dropBand();folderInit().then(folderScreen);});
    btn(acts,'ob-b gh sm',T.bandLater,'band-later',function(){ls(BAND_KEY,dayKey(Date.now()));dropBand();});
    el.appendChild(acts);doc.body.appendChild(el);bandEl=el;
  }
  function downloadIcs(){
    if(!RM||typeof Blob==='undefined'||!window.URL||!URL.createObjectURL)return false;
    var text=RM.ics({sources:sourcesOn()},Date.now(),remindOpt());
    var url=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}));
    var a=doc.createElement('a');a.href=url;a.download=ICS_NAME;a.setAttribute('data-act','ics-file');
    doc.body.appendChild(a);a.click();doc.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(url);},1000);
    if(I.toast)I.toast(T.icsDone);
    return true;
  }
  function reportGuide(parent){
    var box=t('div','mc-guide'),ol=t('ol','');box.appendChild(t('b','',T.repT));box.appendChild(t('p','ob-h',T.repP));
    T.repSteps.forEach(function(x){ol.appendChild(t('li','',x));});box.appendChild(ol);parent.appendChild(box);
  }
  function takeoutGuide(parent){
    var box=t('div','mc-guide');box.appendChild(t('b','',T.tkT));
    var ol=t('ol','');T.tkSteps.forEach(function(x){ol.appendChild(t('li','',x));});box.appendChild(ol);
    var a=t('a','ob-b gh sm',T.tkOpen);a.href=TAKEOUT_URL;a.target='_blank';a.rel='noopener';a.setAttribute('data-act','takeout-open');
    var when=t('small','',takeoutAt()===null?'':T.tkSet(dayKey(takeoutAt())));
    var acts=t('div','mc-acts');acts.appendChild(a);
    btn(acts,'ob-b nv sm',T.tkDone,'takeout-done',function(){
      ls(TAKEOUT_KEY,Date.now());when.textContent=T.tkSet(dayKey(Date.now()));if(I.toast)I.toast(T.tkSaved);tellApp();band();
    });
    box.appendChild(acts);box.appendChild(when);parent.appendChild(box);
  }

  /* ------------------------------------------------------------------ the folder */
  var HAS_FSA=typeof window.showDirectoryPicker==='function',dir=null;
  function nat(){return window.RORNative&&window.RORNative.folder||null;}
  var dirState=nat()||HAS_FSA?'link':'none';   /* none: cannot · link: not chosen · prompt: chosen, needs a yes · granted */
  function idb(){
    if(!window.indexedDB)return Promise.reject(new Error('no indexedDB'));
    return new Promise(function(res,rej){var r=indexedDB.open('ror-fs',1);r.onupgradeneeded=function(){r.result.createObjectStore('h');};r.onsuccess=function(){res(r.result);};r.onerror=function(){rej(r.error);};});
  }
  function idbGet(k){return idb().then(function(db){return new Promise(function(res){var q=db.transaction('h','readonly').objectStore('h').get(k);q.onsuccess=function(){res(q.result||null);};q.onerror=function(){res(null);};});}).catch(function(){return null;});}
  function idbSet(k,v){return idb().then(function(db){return new Promise(function(res){var tx=db.transaction('h','readwrite');tx.objectStore('h').put(v,k);tx.oncomplete=tx.onerror=function(){res();};});}).catch(function(){});}

  function folderInit(){
    var N=nat();
    if(N)return Promise.resolve(N.status()).then(function(r){dirState=r&&r.ok?'granted':'link';}).catch(function(){dirState='link';});
    if(!HAS_FSA||dir)return Promise.resolve();
    return idbGet(DIR_KEY).then(function(h){
      if(!h||dir)return;
      dir=h;
      return h.queryPermission({mode:'readwrite'}).then(function(p){dirState=p==='granted'?'granted':'prompt';});
    }).catch(function(){});
  }
  function makeTree(parent){
    var root=parent.name==='rorlabs'?Promise.resolve(parent):parent.getDirectoryHandle('rorlabs',{create:true});
    return root.then(function(r){return r.getDirectoryHandle('sns',{create:true});}).then(function(sns){
      return Promise.all(SOURCES.map(function(s){return sns.getDirectoryHandle(s.id,{create:true});})).then(function(){
        dir=sns;dirState='granted';return idbSet(DIR_KEY,sns);
      });
    });
  }
  function link(){
    var N=nat();
    if(N)return Promise.resolve(N.request()).then(function(r){dirState=r&&r.ok?'granted':'link';if(dirState!=='granted')throw new Error('refused');});
    if(!HAS_FSA)return Promise.reject(new Error('no folder'));
    if(dirState==='prompt'&&dir)return dir.requestPermission({mode:'readwrite'}).then(function(p){dirState=p==='granted'?'granted':'prompt';});
    return window.showDirectoryPicker({id:'ror-mind',mode:'readwrite'}).then(makeTree);
  }
  function webList(sub){
    return dir.getDirectoryHandle(sub).then(function(d){
      var it=d.entries(),out=[];
      function step(){
        return it.next().then(function(r){
          if(r.done)return out;
          var name=r.value[0],h=r.value[1];
          if(!h||h.kind!=='file'||/^\.|\.crdownload$|\.part$/i.test(name))return step();
          return h.getFile().then(function(f){out.push({src:sub,dir:sub,name:name,size:f.size,mtime:f.lastModified,fromFolder:true,get:function(){return Promise.resolve(f);}});return step();});
        });
      }
      return step();
    }).catch(function(){return [];});
  }
  function nativeList(N,sub){
    return Promise.resolve(N.list(sub)).then(function(r){
      return (r&&r.ok&&Array.isArray(r.files)?r.files:[]).map(function(f){
        return {src:sub,dir:sub,name:String(f.name||''),size:f.size,mtime:f.mtime,fromFolder:true,get:function(){return nativeRead(N,f.path,String(f.name||''));}};
      });
    }).catch(function(){return [];});
  }
  /* the app hands a file over in pieces of at most 8 MB (one bridge message each), joined here into one file */
  var NATIVE_CHUNK=8<<20;
  function nativeRead(N,path,name){
    var parts=[],off=0;
    function more(){
      return Promise.resolve(N.read(path,off,NATIVE_CHUNK)).then(function(x){
        if(!x||!x.ok||typeof x.base64!=='string')throw new Error('read');
        var u8=unb64(x.base64);parts.push(u8);off+=u8.length;
        if(off>MAX_WHOLE)throw new Error('read');
        return x.eof===true||!u8.length?partsBlob(name,parts):more();
      });
    }
    return more();
  }
  function partsBlob(name,parts){
    if(parts.length===1)return bytesBlob(name,parts[0]);
    if(typeof Blob==='function'&&Blob.prototype&&typeof Blob.prototype.slice==='function'&&typeof Blob.prototype.arrayBuffer==='function'){var b=new Blob(parts);return {name:name,size:b.size,slice:function(a,z){return b.slice(a,z);},arrayBuffer:function(){return b.arrayBuffer();}};}
    var n=0,i;for(i=0;i<parts.length;i++)n+=parts[i].length;
    var u8=new Uint8Array(n);n=0;for(i=0;i<parts.length;i++){u8.set(parts[i],n);n+=parts[i].length;}
    return bytesBlob(name,u8);
  }
  /* new files in the folders of sources that are on */
  function scan(){
    if(dirState!=='granted')return Promise.resolve([]);
    var N=nat(),old=seen(),subs=SOURCES.filter(function(s){return s.read&&isOn(s.id);}).map(function(s){return s.id;}),found=[];
    function next(){
      var sub=subs.shift();if(!sub)return Promise.resolve(found);
      return (N?nativeList(N,sub):webList(sub)).then(function(fs){
        fs.forEach(function(d){if(old.indexOf(seenKey(d))<0)found.push(d);});return next();
      });
    }
    return next();
  }
  function freeName(d,name,n){
    var dot=name.lastIndexOf('.'),cand=n>1?(dot>0?name.slice(0,dot):name)+' ('+n+')'+(dot>0?name.slice(dot):''):name;
    return d.getFileHandle(cand).then(function(){return n<50?freeName(d,name,n+1):d.getFileHandle(cand,{create:true});},function(){return d.getFileHandle(cand,{create:true});});
  }
  /* an original into rorlabs/sns/<sub>/, never over a file already there (the web side); the app writes through its bridge */
  function write(sub,name,b){
    var clean=String(name||'file').replace(/[\\\/:*?"<>|]/g,'_');
    if(SOURCES.every(function(s){return s.id!==sub;}))return Promise.reject(new Error('unknown folder'));
    var N=nat();
    if(N)return bytesOf(b).then(function(u8){return N.write('sns/'+sub+'/'+clean,b64(u8));}).then(function(r){if(!r||!r.ok)throw new Error('write');});
    if(!dir||dirState!=='granted')return Promise.reject(new Error('no folder'));
    return dir.getDirectoryHandle(sub,{create:true}).then(function(d){return freeName(d,clean,1);})
      .then(function(h){return h.createWritable();}).then(function(w){return w.write(b).then(function(){return w.close();});});
  }
  var folder={status:function(){return dirState;},init:folderInit,link:link,scan:scan,write:write};

  /* ------------------------------------------------------------------ measures → stage 2 */
  var last=null,busy=Promise.resolve(),cardBox=null;
  function usable(sns){return KEYS.some(function(k){return sns[k]&&sns[k].enough===true&&finite(sns[k].change);});}
  function apply(m){
    if(!haveKey())return;
    var sns=m?M.forEngine(m):null,next=sns&&usable(sns)?JSON.stringify(sns):null;
    var now=state.s2&&state.s2.sns?JSON.stringify(state.s2.sns):null;
    if(now===next)return;
    var s2=state.s2?JSON.parse(JSON.stringify(state.s2)):{};
    if(next)s2.sns=sns;else delete s2.sns;
    state.s2=Object.keys(s2).length?s2:null;   /* SNS alone is stage-2 input too (spec §6). Not setS2: an open stage-2 form keeps what was typed */
    if(I.recompute)I.recompute();
  }
  function pruned(){
    return list('mind').then(function(rows){
      var kept=M.prune(rows,Date.now());
      if(kept.length===rows.length||!haveKey())return rows;
      return change('mind',function(now){return M.prune(now,Date.now());}).then(function(){return kept;});
    });
  }
  function run(){
    return pruned().then(function(rows){return sync()?sync().merged(rows):rows;}).then(function(rows){   /* with the other devices' numbers */
      var on=sourcesOn(),mine=rows.filter(function(r){return r&&on[r.src]===true;});
      last=anyOn()?M.measures(mine.filter(function(r){return r.src!==USAGE;}),mine.filter(function(r){return r.src===USAGE;}),Date.now()):null;
      apply(last);redraw();
      if(sync())sync().push();   /* this device's numbers go up a few seconds after a change */
    });
  }
  function update(){busy=busy.then(run,run);return busy;}
  function refresh(opt){
    if(!anyOn()||!haveKey())return update();
    return folderInit().then(scan).then(function(found){return found.length?importFiles(found,opt||{}):update();}).then(function(){});
  }

  /* ------------------------------------------------------------------ the app's own collecting (RORNative.usage, Android)
     The two buttons on the consent screen only open the phone's settings or note an address; the app is told on 동의
     (setConsent) and when the page opens: screentime on → start() (the app collects once Usage Access is granted; the
     person is told to press the button when it is not, once, as it is turned on), off → stop(); blog on with an address
     typed on this screen → setBlog(address), blog off → setBlog(''). Opening the page covers consent never saved,
     deleted with all data, or an app that was reinstalled. A failed call changes nothing on the page. */
  var BLOG_RE=/^https:\/\/(?:rss\.blog\.naver\.com\/[A-Za-z0-9_-]{1,50}\.xml|[A-Za-z0-9_-]{1,50}\.tistory\.com\/rss)$/;   /* the app's BlogUrl rule */
  var blogWant=null;   /* the address typed on the open consent screen ('' forgets it), given to the app on 동의 only */
  function usageFollow(now,before){
    var U=usage();if(!U)return;
    var nop=function(){},fresh=!before||before[USAGE]!==true,want=blogWant;
    blogWant=null;
    if(now[USAGE]!==true){if(typeof U.stop==='function')U.stop().then(null,nop);}
    else U.status().then(function(s){
      if(!s||!s.ok)return;
      if(!s.on&&typeof U.start==='function')U.start().then(null,nop);
      if(!s.granted&&fresh)toast(T.usageAsk);
    }).then(null,nop);
    if(typeof U.setBlog!=='function')return;
    if(now.blog!==true)U.setBlog('').then(null,nop);
    else if(want!==null)U.setBlog(want).then(null,nop);
  }
  function usageRow(U,box){
    var w=t('div','mc-app');w.appendChild(t('small','',T.usageWhy));
    btn(w,'ob-b gh sm',T.usageBtn,'mind-usage',function(){
      box.checked=true;   /* asking for access is asking for screen time; it is kept only on 동의 */
      return U.request().then(function(r){toast(r&&r.ok?(r.granted?T.usageOn:T.usageOff):T.usageFail);},function(){toast(T.usageFail);});
    });
    return w;
  }
  function blogRow(U,box){
    var w=t('div','mc-app'),inp=t('input','');
    inp.type='url';inp.setAttribute('data-act','mind-blog-url');inp.setAttribute('placeholder',T.blogPh);inp.setAttribute('aria-label',T.blogBtn);inp.setAttribute('autocomplete','off');
    w.appendChild(t('small','',T.blogWhy));w.appendChild(inp);
    U.status().then(function(s){if(s&&s.ok&&typeof s.blog==='string'&&!inp.value)inp.value=s.blog;},function(){});
    btn(w,'ob-b gh sm',T.blogBtn,'mind-blog',function(){
      var url=String(inp.value||'').trim();
      if(url&&!BLOG_RE.test(url)){toast(T.blogBad);return;}
      blogWant=url;
      if(url)box.checked=true;
      toast(url?T.blogNoted:T.blogCleared);
    });
    return w;
  }

  /* ------------------------------------------------------------------ screens */
  function sourceRow(s,on){
    var lab=t('label','mc-src'),box=t('input','');box.type='checkbox';box.setAttribute('data-src',s.id);box.checked=on[s.id]===true;box.disabled=!s.read;
    var words=t('div','');words.appendChild(t('b','',s.name));
    words.appendChild(t('small','',s.read?(s.id===USAGE?T.readsUse:T.reads)+' · '+T.keeps+' · '+T.where+s.id:T.notYet));
    words.appendChild(t('small','',s.how+' · '+s.when));
    lab.appendChild(box);lab.appendChild(words);return lab;
  }
  function consent(){
    I.open(function(m){
      var on=sourcesOn(),body=t('div','ob-body mc'),rows=[];
      blogWant=null;   /* an address typed on an earlier visit and left with 나중에 is not given later */
      body.appendChild(t('div','ob-eb',T.eb));body.appendChild(t('h3','ob-q',T.title));body.appendChild(t('p','ob-h',T.lead));
      var U=usage();
      SOURCES.forEach(function(s){
        var r=sourceRow(s,on);rows.push(r.firstChild);body.appendChild(r);
        if(U&&s.id===USAGE)body.appendChild(usageRow(U,r.firstChild));
        if(U&&s.id==='blog'&&typeof U.setBlog==='function')body.appendChild(blogRow(U,r.firstChild));
      });
      if(sync())sync().row(body);   /* 다른 기기와 맞추기 */
      body.appendChild(t('p','ob-note',T.others));body.appendChild(t('p','ob-h',T.ownP));body.appendChild(t('p','ob-h',T.keep));body.appendChild(t('p','ob-h',T.remindP));
      var ft=t('div','ob-ft');
      btn(ft,'ob-b gh',T.later,'mind-later',function(){blogWant=null;if(I.close)I.close();});
      btn(ft,'ob-b pri',T.agree,'mind-agree',function(){
        var pick={};rows.forEach(function(b){if(b.checked&&!b.disabled)pick[b.getAttribute('data-src')]=true;});
        function go(){return askNotice(pick).then(function(){return setConsent(pick);}).then(function(){if(anyOn())return folderInit().then(folderScreen);if(I.close)I.close();});}
        if(haveKey())return go();
        needKey(go);   /* the vault first; the switches are applied once it exists or is open */
        return Promise.resolve();
      });
      body.appendChild(ft);m.appendChild(body);
    });
  }
  function pickUpload(){
    var inp=doc.createElement('input');inp.type='file';inp.multiple=true;inp.accept='.txt,.json,.zip,.html,.csv,.xml,.rss,.png,.jpg,.jpeg,.webp';
    inp.onchange=function(){if(inp.files&&inp.files.length)importFiles(inp.files,{ask:true});};
    inp.click();
  }
  function linkNow(){
    return link().then(function(){return refresh({ask:true});}).catch(function(e){if(!(e&&e.name==='AbortError')&&I.toast)I.toast(T.linkFail);});
  }
  function folderScreen(){
    I.open(function(m){
      var body=t('div','ob-body mc'),s=dirState;
      body.appendChild(t('div','ob-eb',T.eb));body.appendChild(t('h3','ob-q',T.folderT));
      body.appendChild(t('p','ob-h',s==='none'?T.folderNo:T.folderP));
      if(isOn(USAGE)&&!usage()&&W)reportGuide(body);
      if(isOn('youtube'))takeoutGuide(body);
      var ft=t('div','ob-ft');
      btn(ft,'ob-b gh',T.close,'mind-close',function(){if(I.close)I.close();});
      if(s!=='none')btn(ft,'ob-b '+(s==='granted'?'gh':'pri'),s==='granted'?T.relink:T.link,'mind-link',linkNow);
      if(s==='granted')btn(ft,'ob-b nv',T.scan,'mind-scan',function(){return refresh({ask:true});});
      btn(ft,'ob-b '+(s==='none'?'pri':'gh'),T.upload,'mind-upload',pickUpload);
      if(RM&&anyOn())btn(ft,'ob-b gh',T.icsBtn,'mind-ics',downloadIcs);
      body.appendChild(ft);m.appendChild(body);
    });
  }

  /* ------------------------------------------------------------------ the card (in the 마음·관계 area window) */
  function pct(v){return Math.round(v*PCT*10)/10+'%';}
  function one(v){return String(Math.round(v*10)/10);}
  function fmt(k,v,from){
    if(!finite(v))return '—';
    if(k==='use')return from===USAGE?'하루 '+Math.round(v)+'분':'하루 메시지 '+one(v)+'개';
    if(k==='burden')return '단어 100개에 '+one(v*PCT)+'개';
    if(k==='width')return one(v)+'명';
    return pct(v);
  }
  function sentence(k,ch){
    if(!finite(ch))return T.fewYet;
    if(Math.abs(ch)<NEAR)return T.similar;
    return '평소보다 '+SUBJ[k]+' '+Math.round(Math.abs(ch)*PCT)+'% '+(ch>0?'늘었어요':'줄었어요');
  }
  function measureRow(k,x,pend){
    var r=t('div','mc-row');r.appendChild(t('b','',LABEL[k]));
    var why=x&&x.why||T.none;
    if(!x||!x.enough){r.appendChild(t('span','mc-why',why===T.noMeWhy||(pend&&why===T.none)?T.pickT:why));return r;}
    if(!finite(x.change)&&x.now===null){r.appendChild(t('span','mc-why',x.why||T.stale));return r;}
    if(k!=='care')r.appendChild(t('span','',T.thisMonth+fmt(k,x.now,x.from)+' · '+T.usual+fmt(k,x.base,x.from)));
    r.appendChild(t('span','say',sentence(k,x.change)));
    r.appendChild(t('small','',BASIS[k]));
    return r;
  }
  function helpBlock(){
    var box=t('div','mc-help'),A=window.RORActions,c=A&&A.CHECKS?A.CHECKS.filter(function(x){return x.id==='lifeline109';})[0]:null;
    box.appendChild(t('p','',T.help));
    box.appendChild(t('b','',c?c.ko:T.helpLine));
    if(c){
      var a=t('a','',c.org);a.href=c.url;a.target='_blank';a.rel='noopener';box.appendChild(t('div','ra-src','')).appendChild(a);
      btn(box,'ob-b gh sm',T.helpAdd,'chk:lifeline109',function(){A.addItem({id:c.id,kind:'check',title:c.ko,area:c.area});});
    }
    box.appendChild(t('p','',T.helpMore));
    return box;
  }
  function draw(box,m,pend){
    clear(box);
    box.appendChild(t('div','rk-h',T.head));
    if(sync())sync().note(box);
    if(pend>0){var w=t('div','ob-note',T.pickT+' · '+T.waiting(pend));box.appendChild(w);btn(box,'ob-b pri sm',T.pickNow,'mind-pick',function(){return importFiles(chats(),{ask:true});});}
    var caps=captures();
    if(caps.length){box.appendChild(t('div','ob-note',T.capPend(caps.length)));btn(box,'ob-b pri sm',T.capPick,'week-pick',function(){return importFiles(captures(),{ask:true});});}
    KEYS.forEach(function(k){box.appendChild(measureRow(k,m&&m[k],pend));});
    var b=m&&m.burden;
    if(b&&b.enough===true&&finite(b.change)&&b.change>=HELP_AT)box.appendChild(helpBlock());
    box.appendChild(t('p','ob-h',T.ownP));
    var acts=t('div','mc-acts');
    if(dirState==='granted')btn(acts,'ob-b gh sm',T.scan,'mind-scan',function(){return refresh({ask:true});});
    else if(dirState!=='none')btn(acts,'ob-b gh sm',T.link,'mind-link',linkNow);
    btn(acts,'ob-b gh sm',T.upload,'mind-upload',pickUpload);
    btn(acts,'ob-b gh sm',T.change,'mind-consent',consent);
    box.appendChild(acts);
  }
  function offer(box){
    clear(box);
    box.appendChild(t('div','rk-h',T.head));box.appendChild(t('p','rk-p',T.offerP));
    btn(box,'ob-b pri sm',T.offer,'mind-consent',consent);
  }
  function captures(){return pending.filter(isCapture);}
  function chats(){return pending.filter(function(d){return !isCapture(d);});}
  function redraw(){if(!cardBox)return;if(anyOn())draw(cardBox,last,chats().length);else offer(cardBox);}
  function card(el){
    var box=t('div','mc-card');el.appendChild(box);cardBox=box;
    redraw();
    if(anyOn())update();
    if(anyOn()&&sync())sync().pull();   /* the card was opened: the other devices' newest numbers */
    return box;
  }

  /* ------------------------------------------------------------------ files shared to the app (Android share sheet)
     The app saves a shared export into rorlabs/sns/<source>/ and native.js fires one window 'ror-shared' per file:
     detail {source, path:'sns/<source>/<name>'} → read the new files (no questions: the card asks who I am) and open
     the 마음·관계 window with the card. detail {error:'none'}: no folder linked, nothing was saved → the folder screen.
     Events close together share one read. folder.ready() tells the app the page listens (shares that waited come then). */
  var shareRun=null,shareAgain=false;
  function readShared(){
    if(shareRun){shareAgain=true;return shareRun;}
    shareRun=refresh().then(null,function(){}).then(function(){
      shareRun=null;
      if(shareAgain){shareAgain=false;return readShared();}
      if(R.openRisk)R.openRisk('M8');
    });
    return shareRun;
  }
  function onShared(e){
    var d=e&&e.detail;
    if(!d||typeof d!=='object')return;
    if(d.error==='none'){dirState=nat()||HAS_FSA?'link':'none';if(I.toast)I.toast(T.shareLink);if(anyOn())folderScreen();else consent();return;}   /* consent leads on to the folder screen */
    var known=SOURCES.some(function(s){return s.id===d.source;});
    if(!known||typeof d.path!=='string'||d.path.indexOf('sns/'+d.source+'/')!==0)return;
    if(I.toast)I.toast(T.shared);
    readShared();
  }
  if(typeof window.addEventListener==='function')window.addEventListener('ror-shared',onShared);
  function shareReady(){var N=nat();if(N&&typeof N.ready==='function')return N.ready();}   /* after the first scan, so the two never read the same file */

  /* ------------------------------------------------------------------ wiring */
  M.card=card;M.consent=consent;M.refresh=refresh;M.update=update;M.folder=folder;M.importFiles=importFiles;M.setConsent=setConsent;
  M.dueNow=dueNow;   /* RORMind.due / RORMind.ics themselves (the pure rules) come from ror-mind-remind.js */
  M.pending=function(){return pending.length;};M.measuresNow=function(){return last;};
  M._ui={folderScreen:folderScreen,draw:draw,SOURCES:SOURCES,zipSource:zipSource,setChunk:function(n){if(n>0)chunk=n;}};   /* for tools/test/mind-page.test.js */
  doc.addEventListener('ror:score',function(){update();band();});   /* stage 2 was recomputed elsewhere (form, unlock): put SNS back if it fell out */
  usageFollow(sourcesOn(),sourcesOn());   /* the app collects only what is on here */
  /* the app's notices are planned again on every visit (tellApp reads only ls, so a locked vault does not stop it) */
  function tellOnLoad(){if(anyOn())tellApp();}
  folderInit().then(function(){return dirState==='granted'&&anyOn()?refresh():update();}).then(band).catch(function(){}).then(tellOnLoad).then(openFromHash).then(shareReady).catch(function(){});
  if(typeof window.addEventListener==='function')window.addEventListener('hashchange',openFromHash);
})();
