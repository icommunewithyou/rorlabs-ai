/* ROR Labs — 내 장소·이동 알림 (places & alerts).
   Home / work / trip districts live in the encrypted vault. "Where am I now" uses the phone's location on the device,
   turns it into a district name, and compares that district's risk profile with home using the same engine.
   Push alerts: the browser subscribes with the server's VAPID key; the server keeps only the push endpoint,
   the district names of the registered places, and the opted-in topics. Coordinates never leave the device. */
(function(){
  'use strict';
  if(!window.RORLabs||!window.RORLabs._){return;}
  var I=window.RORLabs._, state=I.state, el=I.el, open=I.open, close=I.close, toast=I.toast, ls=I.ls, E=window.ROREngine;
  var KO=/^ko/i.test(document.documentElement.lang||'')||/[가-힣]/.test((document.querySelector('.hero h1')||{}).textContent||'');
  var API='/api';
  var T=KO?{
    nav:'📍 내 장소·알림', title:'내 장소와 이동 알림',
    lead:'집·직장·다녀올 곳을 두면 지역마다 다른 위험을 비교해요. 위치와 동네 이름은 이 기기에서만 다뤄요.',
    home:'집', work:'직장', trip:'다녀올 곳', tripWhen:'언제', sido:'시·도', sgg:'시·군·구', none:'아직 안 정함',
    cmpTitle:'집과 비교하면', same:'집과 같은 유형의 지역이라 점수 차이가 없어요.', worse:'위험이 올라가요', better:'위험이 내려가요', total:'총점',
    hereBtn:'지금 위치로 확인', hereBusy:'위치 확인 중…', here:'지금 여기', hereDenied:'위치 권한이 없어요. 아래에서 동네를 직접 골라 주세요.', hereFail:'동네 이름을 찾지 못했어요. 직접 골라 주세요.',
    hereNote:'위치는 폰에서 읽고, 동네 이름을 알아내려고 좌표만 지도 서비스(OpenStreetMap)에 보내요. 우리 서버로는 가지 않아요.',
    manual:'동네 직접 고르기', srcNote:function(y){return '시·군·구 통계 기준 · 행정안전부 지역안전지수 '+y.grades+'년, 교통사고 '+y.traffic+'년, 화재 '+y.fire+'년 (통계청 KOSIS)';}, srcType:'이 동네는 통계표에 없어 지역 유형(도시·군 등)으로만 비교해요.', noS1:'1단계 답변이 없어 기준 인물(40세)로 비교해요. 질문 8개에 답하면 내 기준으로 바뀌어요.',
    alTitle:'알림', alLead:'앱을 열지 않아도 알림을 받으려면 켜 두세요. 서버에는 알림 주소와 동네 이름(시·군·구)만 저장돼요. 이름·좌표·입력값은 안 가요.',
    alOn:'위험 알림 켜기', alOff:'알림 끄기', alOnNow:'알림이 켜졌어요', alOffNow:'알림을 껐어요', alTest:'테스트 알림 보내기', alTestSent:'보냈어요. 잠시 뒤 알림이 와요.',
    alRisk:'내 장소의 위험 변화 알림', alNews:'참여·혜택 소식도 받기 (선택)', alNA:'이 브라우저는 알림을 지원하지 않아요.', alIOS:'아이폰은 공유 → 홈 화면에 추가한 뒤 앱에서 켜야 알림이 와요.',
    alDenied:'알림이 차단돼 있어요. 브라우저 설정에서 허용해 주세요.', alErr:'알림 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    alStatusOn:'켜짐', alStatusOff:'꺼짐', save:'저장', saved:'저장했어요', localAlert:function(n){return '지금 있는 곳은 집보다 총점이 '+n+'점 낮아요.';}
  }:{
    nav:'📍 Places & alerts', title:'My places and travel alerts',
    lead:'Set home, work and a trip so the score can compare each area. Location and district names stay on this device.',
    home:'Home', work:'Work', trip:'Trip', tripWhen:'When', sido:'Region', sgg:'District', none:'not set',
    cmpTitle:'Compared with home', same:'Same kind of area as home, so no score difference.', worse:'risk goes up', better:'risk goes down', total:'Total',
    hereBtn:'Check my location now', hereBusy:'Locating…', here:'Right here', hereDenied:'Location permission missing. Pick the district below.', hereFail:'Could not name this district. Pick it below.',
    hereNote:'Location is read on the phone; only the coordinates go to a map service (OpenStreetMap) to get the district name. Nothing goes to our server.',
    manual:'Pick district manually', srcNote:function(y){return 'District statistics · MOIS regional safety index '+y.grades+', traffic '+y.traffic+', fires '+y.fire+' (KOSIS)';}, srcType:'This district is not in the table, so only the area type is compared.', noS1:'No stage-1 answers yet, so this compares a reference person (40). Answer the 8 questions to make it yours.',
    alTitle:'Alerts', alLead:'Turn this on to be notified without opening the app. The server keeps only the push address and district names. No name, coordinates or inputs.',
    alOn:'Turn on risk alerts', alOff:'Turn off', alOnNow:'Alerts are on', alOffNow:'Alerts are off', alTest:'Send a test alert', alTestSent:'Sent. It should arrive shortly.',
    alRisk:'Risk changes for my places', alNews:'Also send participation and offers (optional)', alNA:'This browser does not support notifications.', alIOS:'On iPhone, add to Home Screen first (Share → Add to Home Screen), then turn alerts on from the app.',
    alDenied:'Notifications are blocked. Allow them in the browser settings.', alErr:'Could not reach the alert server. Try again later.',
    alStatusOn:'on', alStatusOff:'off', save:'Save', saved:'Saved', localAlert:function(n){return 'Where you are now scores '+n+' points below home.';}
  };
  var css='.pl-grid{display:grid;gap:10px;margin-top:10px}.pl-row{border:1px solid var(--line,#E6E1F7);border-radius:14px;padding:12px 14px}.pl-row .h{display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:14px;margin-bottom:8px}.pl-row .h small{color:var(--muted,#4A4463);font-weight:600}'+
  '.pl-cmp{display:grid;gap:6px;margin-top:10px}.pl-cmp div{display:flex;justify-content:space-between;background:var(--surface-2,#F3F0FE);border-radius:12px;padding:10px 12px;font-size:14px}.pl-cmp b{font-variant-numeric:tabular-nums}.pl-cmp .dn{color:var(--bad,#C63B3B)}.pl-cmp .up{color:var(--good,#1C8E5A)}'+
  '.pl-here{border:1.5px solid var(--navy,#8A76F7);border-radius:16px;padding:14px;margin-top:12px;background:var(--navy-soft,#EDE8FF)}.pl-here .t{font-size:12px;font-weight:700;color:var(--navy,#8A76F7);letter-spacing:.06em;text-transform:uppercase}.pl-here .n{font-size:20px;font-weight:800;margin:4px 0 6px}'+
  '.pl-al{display:grid;gap:8px;margin-top:10px}.pl-al label{display:flex;gap:8px;align-items:center;font-size:14px}.pl-al input{width:18px;height:18px}.pl-st{font-size:13px;color:var(--muted,#4A4463)}.pl-st b.on{color:var(--good,#1C8E5A)}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  /* ------------------------------------------------------------------ places (in the vault, or plain storage when the user skipped the lock) */
  function getPlaces(){var p=state.places||(!state.vault?ls('ror-places'):null)||{};if(!p.home&&state.s1&&state.s1.sido)p.home={sido:state.s1.sido,sgg:state.s1.sgg||null};return p;}
  function setPlaces(p){state.places=p;if(state.key){I.persist();}else{ls('ror-places',p);}if(pushOn())syncSub();}
  function placeList(p){var out=[];['home','work','trip'].forEach(function(r){if(p[r]&&p[r].sido)out.push({role:r,sido:p[r].sido,sgg:p[r].sgg||null});});return out;}

  /* ------------------------------------------------------------------ compare: same person, different district */
  function baseS1(){return state.s1||{age:40,sex:'m',occ:0,house:0,income:350,health:2,assets:{},housing:0,country:'KR',fx:10000};}
  function scoreAt(sido,sgg){var s=JSON.parse(JSON.stringify(baseS1()));s.sido=sido;s.sgg=sgg||null;delete s.regionCat;return E.stage1(s);}
  function compare(home,there){
    if(!home||!home.sido||!there||!there.sido)return null;
    var a=scoreAt(home.sido,home.sgg),b=scoreAt(there.sido,there.sgg),rows=[];
    Object.keys(a.m).forEach(function(k){var d=Math.round(b.m[k]-a.m[k]);if(d)rows.push({k:k,d:d});});
    var lvl=(E.districtEffect&&E.districtEffect(there.sido,there.sgg)||{}).level||'type';
    return {total:Math.round(b.total-a.total),rows:rows,level:lvl};
  }
  function cmpBlock(c){
    var box=el('div','pl-cmp');
    if(!c||(!c.total&&!c.rows.length)){box.appendChild(el('div','','<span>'+T.same+'</span>'));return box;}
    c.rows.forEach(function(r){box.appendChild(el('div','','<span>'+(I.T.mods[r.k]||r.k)+'</span><b class="'+(r.d<0?'dn':'up')+'">'+(r.d>0?'+':'')+r.d+'</b>'));});
    box.appendChild(el('div','','<span><strong>'+T.total+'</strong> · '+(c.total<0?T.worse:T.better)+'</span><b class="'+(c.total<0?'dn':'up')+'">'+(c.total>0?'+':'')+c.total+'</b>'));
    var RD=window.RORRegion;var note=el('p','ob-h pl-src',c.level==='type'||!RD?T.srcType:T.srcNote(RD.meta.years));note.style.margin='6px 0 0';note.style.fontSize='12px';box.appendChild(note);
    return box;
  }

  /* ------------------------------------------------------------------ where am I: device location → district name */
  function norm(s){return String(s||'').replace(/\s/g,'');}
  function matchSido(names){var keys=Object.keys(E.KR_REGIONS);for(var i=0;i<names.length;i++){var n=norm(names[i]);if(!n)continue;for(var j=0;j<keys.length;j++){var k=keys[j];if(k===n||k.slice(0,2)===n.slice(0,2)&&(n.length<=4||k.indexOf(n.slice(0,2))===0))return k;}}return null;}
  function matchSgg(sido,names){var list=E.regionList(sido).map(function(r){return r.name;});for(var i=0;i<names.length;i++){var n=norm(names[i]);if(!n)continue;for(var j=0;j<list.length;j++){if(list[j]===n||n.indexOf(list[j])===0||list[j].indexOf(n)===0)return list[j];}}return null;}
  function locate(){
    return new Promise(function(res,rej){if(!navigator.geolocation)return rej('na');navigator.geolocation.getCurrentPosition(function(p){res(p.coords);},function(){rej('denied');},{timeout:12000,maximumAge:60000});})
      .then(function(c){return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=ko&lat='+c.latitude.toFixed(4)+'&lon='+c.longitude.toFixed(4),{headers:{'Accept':'application/json'}}).then(function(r){return r.json();});})
      .then(function(j){var a=j&&j.address||{};var sido=matchSido([a.city,a.province,a.state,a.region]);if(!sido)throw 'nomatch';var sgg=matchSgg(sido,[a.borough,a.city_district,a.county,a.city,a.town,a.municipality]);return {sido:sido,sgg:sgg};});
  }

  /* ------------------------------------------------------------------ push subscription */
  var PUSH_OK=('serviceWorker' in navigator)&&('PushManager' in window)&&('Notification' in window);
  var IOS=/iP(hone|ad|od)/.test(navigator.userAgent)&&!window.MSStream;
  var STANDALONE=window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  function pushOn(){var p=ls('ror-push');return !!(p&&p.endpoint);}
  function api(path,body,method){return fetch(API+path,{method:method||'POST',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,credentials:'omit'}).then(function(r){if(!r.ok)throw new Error('http '+r.status);return r.json();});}
  function u8(b64){var s=(b64+'='.repeat((4-b64.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/');var raw=atob(s);var out=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out;}
  function syncSub(topics){
    var p=ls('ror-push')||{};topics=topics||p.topics||{risk:true,news:false};
    return navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription();}).then(function(sub){
      if(!sub)return false;
      return api('/push/subscribe',{sub:sub.toJSON(),token:state.token||null,places:placeList(getPlaces()),topics:topics,lang:KO?'ko':'en'}).then(function(){ls('ror-push',{endpoint:sub.endpoint,topics:topics,at:Date.now()});return true;});
    });
  }
  function enablePush(topics){
    return Notification.requestPermission().then(function(perm){
      if(perm!=='granted')throw 'denied';
      return api('/push/key',null,'GET');
    }).then(function(k){return navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription().then(function(s){return s||reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(k.key)});});});})
      .then(function(){return syncSub(topics);});
  }
  function disablePush(){
    return navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription();}).then(function(sub){
      if(sub){api('/push/unsubscribe',{endpoint:sub.endpoint}).catch(function(){});return sub.unsubscribe();}
    }).then(function(){ls('ror-push',null);});
  }

  /* ------------------------------------------------------------------ screen */
  function sel(opts,val,ph,onch){return I.mkSel(opts,val,onch,ph);}
  function placeRow(label,key,p,onChange){
    var row=el('div','pl-row');var cur=p[key]||{};
    row.appendChild(el('div','h','<span>'+label+'</span><small>'+(cur.sido?cur.sido+(cur.sgg?' '+cur.sgg:''):T.none)+'</small>'));
    var grid=el('div','ob-row');
    var sidos=Object.keys(E.KR_REGIONS).map(function(s){return [s,s];});
    var sgg=sel([],cur.sgg,T.sgg,function(v){cur.sgg=v||null;onChange(key,cur);});
    function fill(){sgg.innerHTML='';var o0=document.createElement('option');o0.value='';o0.textContent=T.sgg;sgg.appendChild(o0);E.regionList(cur.sido).forEach(function(r){var op=document.createElement('option');op.value=r.name;op.textContent=r.name;if(cur.sgg===r.name)op.selected=true;sgg.appendChild(op);});}
    var sido=sel(sidos,cur.sido,T.sido,function(v){cur.sido=v||null;cur.sgg=null;fill();onChange(key,cur);});
    if(cur.sido)fill();
    grid.appendChild(sido);grid.appendChild(sgg);row.appendChild(grid);
    if(key==='trip'){var w=document.createElement('input');w.type='date';w.className='ob-num';w.style.fontSize='15px';w.style.marginTop='8px';w.value=cur.when||'';w.setAttribute('aria-label',T.tripWhen);w.onchange=function(){cur.when=w.value||null;onChange(key,cur);};row.appendChild(w);}
    return row;
  }
  function openPlaces(){
    if(state.locked){window.RORLabs.openUnlock(openPlaces);return;}
    open(function(m){
      var p=JSON.parse(JSON.stringify(getPlaces()));var body=el('div','ob-body');
      body.appendChild(el('div','ob-eb',T.nav));body.appendChild(el('h3','ob-q',T.title));body.appendChild(el('p','ob-h',T.lead));
      if(!state.s1)body.appendChild(el('div','ob-note warn',T.noS1));
      var grid=el('div','pl-grid');var cmpWrap=el('div','');
      function redraw(){cmpWrap.innerHTML='';['work','trip'].forEach(function(k){if(p[k]&&p[k].sido&&p.home&&p.home.sido){cmpWrap.appendChild(el('div','ob-lbl',T.cmpTitle+' · '+(k==='work'?T.work:T.trip)+' '+p[k].sido+(p[k].sgg?' '+p[k].sgg:'')));cmpWrap.appendChild(cmpBlock(compare(p.home,p[k])));}});}
      function onChange(k,v){p[k]=v;grid.querySelectorAll('.pl-row .h small')[['home','work','trip'].indexOf(k)].textContent=v.sido?v.sido+(v.sgg?' '+v.sgg:''):T.none;redraw();}
      grid.appendChild(placeRow(T.home,'home',p,onChange));grid.appendChild(placeRow(T.work,'work',p,onChange));grid.appendChild(placeRow(T.trip,'trip',p,onChange));
      body.appendChild(grid);body.appendChild(cmpWrap);redraw();
      /* here & now */
      var here=el('div','pl-here');here.appendChild(el('div','t',T.here));var hn=el('div','n','—');here.appendChild(hn);var hc=el('div','');here.appendChild(hc);
      var hb=el('button','ob-b nv sm',T.hereBtn);hb.type='button';hb.style.marginTop='8px';
      hb.onclick=function(){hb.disabled=true;hb.textContent=T.hereBusy;locate().then(function(d){hn.textContent=d.sido+(d.sgg?' '+d.sgg:'');hc.innerHTML='';var c=compare(p.home,d);hc.appendChild(cmpBlock(c));if(c&&c.total<0&&'Notification' in window&&Notification.permission==='granted'){try{new Notification('ROR Labs',{body:T.localAlert(-c.total),icon:'/icons/icon-192.png'});}catch(e){}}})
        .catch(function(e){hn.textContent='—';hc.innerHTML='';hc.appendChild(el('div','ob-note warn',e==='denied'?T.hereDenied:T.hereFail));}).then(function(){hb.disabled=false;hb.textContent=T.hereBtn;});};
      here.appendChild(hb);here.appendChild(el('p','ob-h',T.hereNote)).style.margin='8px 0 0';body.appendChild(here);
      /* alerts */
      body.appendChild(el('div','ob-lbl','🔔 '+T.alTitle));body.appendChild(el('p','ob-h',T.alLead));
      var al=el('div','pl-al');var pushRec=ls('ror-push')||{};var topics={risk:true,news:!!(pushRec.topics&&pushRec.topics.news)};
      var stt=el('div','pl-st','');function drawSt(){stt.innerHTML=(KO?'상태: ':'Status: ')+'<b class="'+(pushOn()?'on':'')+'">'+(pushOn()?T.alStatusOn:T.alStatusOff)+'</b>';}drawSt();
      if(!PUSH_OK){al.appendChild(el('div','ob-note warn',IOS&&!STANDALONE?T.alIOS:T.alNA));}
      else{
        var l1=el('label','');var c1=document.createElement('input');c1.type='checkbox';c1.checked=true;c1.disabled=true;l1.appendChild(c1);l1.appendChild(document.createTextNode(T.alRisk));al.appendChild(l1);
        var l2=el('label','');var c2=document.createElement('input');c2.type='checkbox';c2.checked=topics.news;c2.onchange=function(){topics.news=c2.checked;if(pushOn())syncSub(topics).catch(function(){});};l2.appendChild(c2);l2.appendChild(document.createTextNode(T.alNews));al.appendChild(l2);
        if(IOS&&!STANDALONE)al.appendChild(el('div','ob-note',T.alIOS));
        al.appendChild(stt);
        var row=el('div','ob-ft');row.style.marginTop='6px';
        var on=el('button','ob-b pri',pushOn()?T.alOff:T.alOn);on.type='button';
        on.onclick=function(){on.disabled=true;(pushOn()?disablePush().then(function(){toast(T.alOffNow);}):enablePush(topics).then(function(ok){toast(ok?T.alOnNow:T.alErr);})).catch(function(e){toast(e==='denied'||(Notification.permission==='denied')?T.alDenied:T.alErr);}).then(function(){on.disabled=false;on.textContent=pushOn()?T.alOff:T.alOn;tb.hidden=!pushOn();drawSt();});};
        var tb=el('button','ob-b gh',T.alTest);tb.type='button';tb.hidden=!pushOn();tb.onclick=function(){var pr=ls('ror-push');if(!pr)return;api('/push/test',{endpoint:pr.endpoint}).then(function(){toast(T.alTestSent);}).catch(function(){toast(T.alErr);});};
        row.appendChild(tb);row.appendChild(on);al.appendChild(row);
      }
      body.appendChild(al);
      var ft=el('div','ob-ft');ft.style.justifyContent='flex-end';var sv=el('button','ob-b pri',T.save);sv.type='button';sv.onclick=function(){setPlaces(p);toast(T.saved);close();};ft.appendChild(sv);body.appendChild(ft);
      m.appendChild(body);
    });
  }

  /* nav entry */
  function addNav(){var nav=document.querySelector('.nav .wrap');if(!nav||nav.querySelector('.ob-placebtn'))return;var b=el('button','ob-placebtn',T.nav);b.type='button';b.style.cssText='border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:8px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap';b.onclick=openPlaces;var ref=nav.querySelector('.ob-lockbtn,.ob-listbtn,.theme,.lang');nav.insertBefore(b,ref||null);}
  addNav();
  /* keep the server's copy of places/topics fresh after a page load when alerts are on */
  if(PUSH_OK&&pushOn()&&!state.locked){setTimeout(function(){syncSub().catch(function(){});},4000);}
  window.RORPlaces={open:openPlaces,compare:compare,locate:locate};
})();
