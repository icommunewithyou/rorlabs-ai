/* ROR Labs — 이 건물 확인 (building check) + 숙박시설 안전 알림.
   · 건물 카드: 주소·건물명 검색 또는 지금 위치 → /api/building/search (도로명주소) → /api/building/info (건축물대장 표제부).
     The server gets an address, never coordinates, and stores nothing.
   · 숙박시설: 소방청 특정소방대상물(좌표·취약대상·보험 기록) + 소방시설(스프링클러) files under /assets/lodging/ (tools/build-lodging.js).
   · 알림: lodgings with no sprinkler or designated large-fire vulnerable. In the browser the check runs on the device while the
     page is open; in the app the list goes to native geofences (window.RORNative.geofence) so it works with the app closed.
     Location never leaves the device. At most one alert per building per day and three a day in total.
   Not part of the safety score. Public: RORLabs.openBuilding(). */
(function(){
  'use strict';
  var R=window.RORLabs;if(!R||!R._)return;
  var _=R._,el=_.el,esc=_.esc;
  var KO=/^ko/i.test(document.documentElement.lang||'');
  var API=(window.ROR_API_BASE||'')+'/api';
  var NG=window.RORNative&&window.RORNative.geofence;
  var T=KO?{
    title:'이 건물 확인',lead:'주소나 건물 이름을 넣거나, 지금 있는 곳으로 찾아요. 이 카드는 안전점수에 들어가지 않아요.',
    ph:'예: 해운대해변로 296, 세종대로 175',go:'찾기',here:'지금 위치로',busy:'찾는 중…',none:'찾은 건물이 없어요. 도로명 주소로 다시 넣어 보세요.',
    fail:'지금은 건물 정보를 가져오지 못했어요. 잠시 뒤 다시 해 주세요.',denied:'위치 권한이 없어요. 주소로 찾아 주세요.',pick:'이 중에서 고르세요',
    reg:'건축물대장',purpose:'용도',structure:'구조',floors:function(g,b){return '지상 '+g+'층'+(b?' · 지하 '+b+'층':'');},
    approved:function(y,a){return y+'년 사용승인 · 지은 지 '+a+'년';},old:'지은 지 30년이 넘었어요',
    quakeY:'건축물대장에 내진설계 적용으로 적혀 있어요',quakeN:'건축물대장에 내진설계 적용 표시가 없어요 (의무가 생기기 전 건물이거나 기록이 비어 있을 수 있어요)',
    strFire:function(n,rr,y){return n+' 건물은 불이 났을 때 사상자가 전체 건물 화재 평균의 '+rr+'배예요 (소방청 '+y+'). 구조별 차이는 크지 않아요.';},
    lodgeT:'숙박시설 소방 정보',sprN:'스프링클러가 없는 숙박시설이에요 · 들어가면 비상구 위치를 먼저 확인하세요',sprY:'스프링클러가 설치돼 있어요',sprU:'스프링클러 기록이 없어요',
    vuln:'소방청이 지정한 대형화재 취약대상이에요',ins:function(d){return '소방청 기록상 화재보험 만기일 '+d.slice(0,4)+'-'+d.slice(4,6)+' · 갱신이 늦게 반영될 수 있어 경보로 쓰지 않아요';},
    lodgeNone:'이 건물은 소방청 숙박시설 목록에서 찾지 못했어요.',warn:'주의',info:'정보',src:'자료',
    srcReg:'국토교통부 건축HUB 건축물대장 · 도로명주소 API (행정안전부)',srcFire:'소방청 특정소방대상물정보·소방시설정보 (숙박시설)',
    alT:'숙박시설 안전 알림',alLead:'스프링클러가 없거나 대형화재 취약대상인 숙박시설 50m 안에 들어가면 알려드려요. 위치는 폰 밖으로 나가지 않아요. 건물마다 하루 1번, 하루 최대 3번이에요.',
    alApp:'앱이 닫혀 있어도 알려드려요. 위치 권한을 "항상 허용"으로 바꿔 주세요.',alWeb:'브라우저에서는 이 페이지가 열려 있을 때만 확인해요. 앱에서는 닫혀 있어도 알려드려요.',
    alOn:'알림 켜기',alOff:'알림 끄기',alNow:function(n){return '켜졌어요 · 근처 숙박시설 '+n+'곳을 지켜봐요';},alOffNow:'껐어요',alErr:'알림을 켜지 못했어요. 위치·알림 권한을 확인해 주세요.',
    cover:function(n,t){return '지금은 좌표가 있는 '+n.toLocaleString('ko-KR')+'곳(전국 '+t.toLocaleString('ko-KR')+'곳 중)만 알림 대상이에요. 주로 서울·대구예요.';},
    nTitle:'근처 숙소 안전 정보',nBody:function(r){return r[2]+(r[4]===0?'은(는) 스프링클러가 없어요':'')+(r[5]===1?(r[4]===0?', ':'은(는) ')+'대형화재 취약대상이에요':'')+(r[3]&&new Date().getFullYear()-r[3]>=30?' ('+r[3]+'년 사용승인)':'')+'. 들어가면 비상구부터 확인하세요.';},
    btn:'🏢 이 건물 확인'
  }:{
    title:'Check this building',lead:'Type an address or building name, or use where you are now. This card does not change your safety score.',
    ph:'e.g. 296 Haeundaehaebyeon-ro',go:'Find',here:'Use my location',busy:'Looking…',none:'No building found. Try the street address.',
    fail:'Could not get building data right now. Please try again shortly.',denied:'Location permission is off. Search by address instead.',pick:'Pick one',
    reg:'Building register',purpose:'Use',structure:'Structure',floors:function(g,b){return g+' floors'+(b?' · '+b+' below ground':'');},
    approved:function(y,a){return 'Approved '+y+' · '+a+' years old';},old:'Over 30 years old',
    quakeY:'Seismic design is recorded',quakeN:'No seismic design recorded (may predate the rule or be missing)',
    strFire:function(n,rr,y){return 'When this structure type ('+n+') catches fire, casualties are x'+rr+' the average building fire (NFA '+y+'). Differences by structure are small.';},
    lodgeT:'Lodging fire-safety record',sprN:'No sprinklers in this lodging · find the emergency exit first',sprY:'Sprinklers installed',sprU:'No sprinkler record',
    vuln:'Designated large-fire vulnerable building (NFA)',ins:function(d){return 'Fire insurance on record ends '+d.slice(0,4)+'-'+d.slice(4,6)+' · renewals show up late, so this is not used for alerts';},
    lodgeNone:'Not in the NFA lodging list.',warn:'Caution',info:'Info',src:'Sources',
    srcReg:'MOLIT building register · road-address API (MOIS)',srcFire:'NFA specific fire-object and fire-facility data (lodging)',
    alT:'Lodging safety alerts',alLead:'Get an alert within 50 m of a lodging with no sprinklers or a designated large-fire risk. Your location stays on your phone. Once per building per day, three a day at most.',
    alApp:'Works with the app closed. Set location permission to "Always".',alWeb:'In the browser this checks only while the page is open. The app alerts even when closed.',
    alOn:'Turn on',alOff:'Turn off',alNow:function(n){return 'On · watching '+n+' lodgings';},alOffNow:'Off',alErr:'Could not turn alerts on. Check location and notification permissions.',
    cover:function(n,t){return 'For now only the '+n+' lodgings with coordinates (of '+t+') are covered, mostly Seoul and Daegu.';},
    nTitle:'Lodging safety nearby',nBody:function(r){return r[2]+(r[4]===0?' has no sprinklers':'')+(r[5]===1?(r[4]===0?' and ':' ')+'is a designated large-fire risk':'')+'. Find the emergency exit first.';},
    btn:'🏢 Check a building'
  };
  var SIDO_CODE={'서울특별시':'11','부산광역시':'21','대구광역시':'22','인천광역시':'23','광주광역시':'24','대전광역시':'25','울산광역시':'26','세종특별자치시':'29','경기도':'31',
    '강원특별자치도':'32','강원도':'32','충청북도':'33','충청남도':'34','전북특별자치도':'35','전라북도':'35','전라남도':'36','경상북도':'37','경상남도':'38','제주특별자치도':'39'};

  /* ---------------------------------------------------------------- data */
  var files={};
  function getJSON(u){if(!files[u])files[u]=fetch(u).then(function(r){if(!r.ok)throw r.status;return r.json();}).catch(function(e){delete files[u];throw e;});return files[u];}
  function lodging(code){return getJSON('/assets/lodging/'+code+'.json');}
  function alerts(){return getJSON('/assets/lodging/alerts.json');}
  function api(p){return fetch(API+p).then(function(r){return r.json();});}
  function dist(a,b,c,d){var R0=6371000,t=Math.PI/180,x=(d-b)*t*Math.cos((a+c)/2*t),y=(c-a)*t;return Math.sqrt(x*x+y*y)*R0;}
  function norm(s){return String(s||'').replace(/\(.*?\)|주식회사|\s|[·.,\-]/g,'').toLowerCase();}
  function structClass(name){var B=window.RORBuilding;if(!B||!name)return null;for(var i=0;i<B.map.length;i++)if(name.indexOf(B.map[i][0])>-1)return B.classes[B.map[i][1]]?B.map[i][1]:null;return null;}
  /* find the lodging record for a building: nearest within 60 m when we know where the user is, else same 동 + similar name */
  function matchLodging(item,info,pos){
    var code=SIDO_CODE[item.sido];if(!code)return Promise.resolve(null);
    return lodging(code).then(function(rows){
      if(pos){var best=null,bd=61;rows.forEach(function(r){var d=dist(pos.lat,pos.lon,r[0],r[1]);if(d<bd){bd=d;best=r;}});if(best)return best;}
      var names=[norm(item.name)].concat((info||[]).map(function(b){return norm(b.name);})).filter(function(n){return n.length>=2;});
      if(!names.length)return null;
      return rows.find(function(r){if(r[8]!==item.emd&&r[7]!==item.sgg)return false;var n=norm(r[2]);return n.length>=2&&names.some(function(m){return m.indexOf(n)>-1||n.indexOf(m)>-1;});})||null;
    }).catch(function(){return null;});
  }

  /* ---------------------------------------------------------------- card */
  function sig(kind,text){return el('li','bc-'+kind,'<b>'+esc(kind==='w'?T.warn:T.info)+'</b><span>'+esc(text)+'</span>');}
  function card(item,info,lodge){
    var box=el('div','bc-card');
    box.appendChild(el('div','bc-h',esc(item.name||((info[0]||{}).name)||'')+'<small>'+esc(item.road||'')+'</small>'));
    var ul=el('ul','bc-sig');
    if(lodge){
      if(lodge[4]===0)ul.appendChild(sig('w',T.sprN));
      if(lodge[5]===1)ul.appendChild(sig('w',T.vuln));
    }
    var now=new Date().getFullYear();
    (info||[]).slice(0,3).forEach(function(b){
      var head=[b.dong||b.name,b.purpose,b.structure,T.floors(b.floors,b.basement)].filter(Boolean).join(' · ');ul.appendChild(sig('i',head));
      if(b.approved){var y=+b.approved.slice(0,4);ul.appendChild(sig('i',T.approved(y,now-y)+(now-y>=30?' · '+T.old:'')));}
      var sc=structClass(b.structure),B=window.RORBuilding;if(sc)ul.appendChild(sig('i',T.strFire(B.classes[sc].name,B.classes[sc].rr,B.meta.year)));
      if(b.quake!=null)ul.appendChild(sig('i',b.quake?T.quakeY:T.quakeN));
    });
    box.appendChild(ul);
    var lt=el('div','bc-sub',esc(T.lodgeT));box.appendChild(lt);
    if(lodge){var u2=el('ul','bc-sig');if(lodge[4]===1)u2.appendChild(sig('i',T.sprY));else if(lodge[4]==null)u2.appendChild(sig('i',T.sprU));if(lodge[3])u2.appendChild(sig('i',T.approved(lodge[3],now-lodge[3])));if(lodge[6])u2.appendChild(sig('i',T.ins(lodge[6])));box.appendChild(u2);}
    else box.appendChild(el('p','ob-h',esc(T.lodgeNone)));
    box.appendChild(el('p','bc-src',esc(T.src+': '+T.srcReg+' · '+T.srcFire+(window.RORBuilding?' · '+window.RORBuilding.meta.source:''))));
    return box;
  }

  /* ---------------------------------------------------------------- alerts */
  var LOG='ror-bld-log',ON='ror-bld-alert';
  function ls(k,v){try{if(v===undefined){var x=localStorage.getItem(k);return x?JSON.parse(x):null;}if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}}
  function allow(id){var d=new Date().toISOString().slice(0,10),g=ls(LOG)||{};if(g.d!==d)g={d:d,n:0,ids:{}};if(g.n>=3||g.ids[id])return false;g.n++;g.ids[id]=1;ls(LOG,g);return true;}
  function notify(r){var id=r[0]+','+r[1];if(!allow(id))return;try{if('Notification' in window&&Notification.permission==='granted')new Notification(T.nTitle,{body:T.nBody(r),tag:'bld-'+id});}catch(e){}}
  var timer=null;
  function check(){
    if(document.hidden||!navigator.geolocation)return;
    navigator.geolocation.getCurrentPosition(function(p){var c=p.coords;alerts().then(function(a){a.rows.forEach(function(r){if(dist(c.latitude,c.longitude,r[0],r[1])<=50)notify(r);});}).catch(function(){});},function(){},{maximumAge:60000,timeout:15000});
  }
  function startWeb(){if(timer)return;check();timer=setInterval(check,5*60*1000);}
  function stopWeb(){if(timer){clearInterval(timer);timer=null;}}
  function candidates(){return alerts().then(function(a){return a.rows.map(function(r){return {id:r[0]+','+r[1],lat:r[0],lon:r[1],title:T.nTitle,body:T.nBody(r)};});});}
  function enable(){
    ls(ON,true);
    if(NG)return candidates().then(function(list){return NG.enable(list,60).then(function(){return list.length;});});
    var perm='Notification' in window?(Notification.permission==='granted'?Promise.resolve('granted'):Notification.requestPermission()):Promise.resolve('denied');
    return perm.then(function(p){if(p!=='granted')throw 'denied';startWeb();return alerts().then(function(a){return a.rows.length;});});
  }
  function disable(){ls(ON,null);stopWeb();return NG?NG.disable():Promise.resolve();}
  if(ls(ON)&&!NG){if('Notification' in window&&Notification.permission==='granted')startWeb();}
  if(ls(ON)&&NG)candidates().then(function(list){return NG.enable(list,60);}).catch(function(){});        /* refresh the native list with each new build */

  /* ---------------------------------------------------------------- modal */
  var css=document.createElement('style');
  css.textContent='.bc-row{display:flex;gap:8px;margin-top:10px}.bc-row input{flex:1;min-width:0;height:44px;border:1.5px solid var(--line,#E6E1F7);border-radius:12px;padding:0 12px;font:inherit;background:var(--surface,#fff);color:inherit}'+
    '.bc-list{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:6px}.bc-list button{width:100%;text-align:left;border:1px solid var(--line,#E6E1F7);background:var(--surface,#fff);color:inherit;border-radius:12px;padding:10px 12px;font:inherit;font-size:14px;cursor:pointer}.bc-list small{display:block;color:var(--muted,#4A4463);font-size:12px}'+
    '.bc-card{margin-top:14px;border:1px solid var(--line,#E6E1F7);border-radius:16px;padding:14px}.bc-h{font-weight:800;font-size:16px}.bc-h small{display:block;font-weight:500;font-size:12px;color:var(--muted,#4A4463);margin-top:2px}'+
    '.bc-sig{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:6px}.bc-sig li{display:grid;grid-template-columns:auto 1fr;gap:8px;font-size:14px;line-height:1.45}.bc-sig b{font-size:11px;border-radius:999px;padding:2px 8px;height:fit-content;white-space:nowrap}'+
    '.bc-w b{background:#FDE7E7;color:#B42318}.bc-i b{background:var(--surface-2,#F3F0FE);color:var(--muted,#4A4463)}.bc-sub{font-weight:700;font-size:13px;margin-top:12px}.bc-src{font-size:11px;color:var(--muted,#4A4463);margin-top:10px;line-height:1.5}'+
    '.bc-al{margin-top:18px;border-top:1px solid var(--line,#E6E1F7);padding-top:14px}';
  document.head.appendChild(css);

  function openBuilding(){
    _.open(function(m){
      var body=el('div','ob-body');m._onBack=null;
      body.appendChild(el('div','ob-eb','🏢'));body.appendChild(el('h3','ob-q',esc(T.title)));body.appendChild(el('p','ob-h',esc(T.lead)));
      var row=el('div','bc-row'),inp=document.createElement('input');inp.type='search';inp.placeholder=T.ph;inp.maxLength=80;inp.setAttribute('aria-label',T.title);
      var go=el('button','ob-b pri sm',esc(T.go));go.type='button';row.appendChild(inp);row.appendChild(go);body.appendChild(row);
      var hb=el('button','ob-b gh sm',esc('📍 '+T.here));hb.type='button';hb.style.marginTop='8px';body.appendChild(hb);
      var out=el('div','');body.appendChild(out);
      function msg(t,warn){out.innerHTML='';out.appendChild(el('div','ob-note'+(warn?' warn':''),esc(t)));}
      function show(item,pos){
        msg(T.busy);
        api('/building/info?'+new URLSearchParams({adm:item.adm,bun:item.bun,ji:item.ji||'0',mt:item.mt?'1':'0'})).then(function(j){
          if(!j||!j.ok)throw 'info';
          return matchLodging(item,j.items,pos).then(function(lodge){out.innerHTML='';out.appendChild(card(item,j.items,lodge));});
        }).catch(function(){msg(T.fail,true);});
      }
      function find(q,pos){
        if(!q||q.length<2)return;msg(T.busy);
        api('/building/search?q='+encodeURIComponent(q)).then(function(j){
          if(!j||!j.ok)throw 'search';if(!j.items.length){msg(T.none,true);return;}
          if(j.items.length===1||pos){show(j.items[0],pos);return;}
          out.innerHTML='';out.appendChild(el('div','ob-lbl',esc(T.pick)));var ul=el('ul','bc-list');
          j.items.forEach(function(it){var b=el('button','',it.name?esc(it.name)+'<small>'+esc(it.road)+'</small>':esc(it.road));b.type='button';b.onclick=function(){show(it,null);};var li=el('li');li.appendChild(b);ul.appendChild(li);});out.appendChild(ul);
        }).catch(function(){msg(T.fail,true);});
      }
      go.onclick=function(){find(inp.value.trim(),null);};
      inp.onkeydown=function(e){if(e.key==='Enter')find(inp.value.trim(),null);};
      hb.onclick=function(){
        if(!navigator.geolocation){msg(T.denied,true);return;}msg(T.busy);
        navigator.geolocation.getCurrentPosition(function(p){
          var c=p.coords,pos={lat:c.latitude,lon:c.longitude};
          /* the street address comes from OpenStreetMap on the device; only that address goes to our server */
          fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=ko&lat='+c.latitude.toFixed(5)+'&lon='+c.longitude.toFixed(5),{headers:{'Accept':'application/json'}})
            .then(function(r){return r.json();}).then(function(a){var d=a&&a.address||{};var q=[d.borough||d.city_district||d.county||d.city,d.road,d.house_number].filter(Boolean).join(' ');if(!d.road)q=(a.display_name||'').split(',').slice(0,3).reverse().join(' ');find(q.trim(),pos);})
            .catch(function(){msg(T.fail,true);});
        },function(){msg(T.denied,true);},{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
      };
      /* alerts */
      var al=el('div','bc-al');al.appendChild(el('div','ob-lbl','🔔 '+esc(T.alT)));al.appendChild(el('p','ob-h',esc(T.alLead+' '+(NG?T.alApp:T.alWeb))));
      var cov=el('p','ob-h','');al.appendChild(cov);getJSON('/assets/lodging/index.json').then(function(ix){var n=0,t=0;for(var k in ix.flagged)n+=ix.flagged[k];for(var k2 in ix.counts)t+=ix.counts[k2];cov.textContent=T.cover(n,t);}).catch(function(){});
      var ab=el('button','ob-b pri',esc(ls(ON)?T.alOff:T.alOn));ab.type='button';
      ab.onclick=function(){ab.disabled=true;(ls(ON)?disable().then(function(){_.toast(T.alOffNow);}):enable().then(function(n){_.toast(T.alNow(n));})).catch(function(){ls(ON,null);_.toast(T.alErr);}).then(function(){ab.disabled=false;ab.textContent=ls(ON)?T.alOff:T.alOn;});};
      al.appendChild(ab);body.appendChild(al);
      var ft=el('div','ob-ft');ft.style.justifyContent='flex-end';var cl=el('button','ob-b gh',KO?'닫기':'Close');cl.type='button';cl.onclick=function(){_.close();};ft.appendChild(cl);body.appendChild(ft);
      m.appendChild(body);setTimeout(function(){try{inp.focus({preventScroll:true});}catch(e){}},50);
    });
  }
  R.openBuilding=openBuilding;
  window.RORBuildingUI={button:function(){var b=el('button','ob-b gh sm',esc(T.btn));b.type='button';b.style.marginTop='8px';b.onclick=function(){_.close();setTimeout(openBuilding,60);};return b;}};
})();