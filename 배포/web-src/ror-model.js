/* ROR Labs — model loader (source; the site serves the minified build from tools/build-public.js).
   The engine's calibration tables are not static files any more: this asks the server for them (GET /api/model —
   nothing personal is sent), decrypts the answer in memory and puts the tables under the globals the engine reads
   (RORCalib, RORRegion, …). Then it loads the engine and the scripts that use it, in order (data-load="a|b|c").
   Offline: the last answer (still encrypted) is kept in localStorage for 30 days. No answer at all: the scripts still
   load and the engine falls back to its built-in starting points. */
(function(){
  'use strict';
  var me=document.currentScript,list=((me&&me.getAttribute('data-load'))||'').split('|').filter(Boolean);
  var API=(window.ROR_API_BASE||'')+'/api/model',SALT='ror·model·v1',KEY='ror-m',DAY=864e5;
  function bytes(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
  function open(p){
    var raw=bytes(p.d),sub=window.crypto&&crypto.subtle;
    if(!sub)return Promise.reject(new Error('crypto'));
    return sub.digest('SHA-256',new TextEncoder().encode(SALT+p.t))
      .then(function(h){return sub.importKey('raw',h,'AES-GCM',false,['decrypt']);})
      .then(function(k){return sub.decrypt({name:'AES-GCM',iv:raw.slice(0,12)},k,raw.slice(12));})
      .then(function(b){return JSON.parse(new TextDecoder().decode(b));});
  }
  function fetchModel(){
    var ac=window.AbortController?new AbortController():null,tm=setTimeout(function(){if(ac)ac.abort();},6000);
    return fetch(API,{credentials:'omit',cache:'no-store',signal:ac?ac.signal:undefined})
      .then(function(r){clearTimeout(tm);if(!r.ok)throw new Error('http '+r.status);return r.json();});
  }
  function cached(){try{var c=JSON.parse(localStorage.getItem(KEY)||'null');return c&&c.t&&c.d&&Date.now()-(c.at||0)<30*DAY?c:null;}catch(e){return null;}}
  function keep(p){try{localStorage.setItem(KEY,JSON.stringify({v:p.v,t:p.t,d:p.d,at:Date.now()}));}catch(e){}}
  function install(m){for(var g in m)if(/^ROR[A-Z]\w+$/.test(g))window[g]=m[g];}
  function start(){list.forEach(function(src){var s=document.createElement('script');s.src=src;s.async=false;document.head.appendChild(s);});}
  var done=false;
  function go(m){if(done)return;done=true;if(m)install(m);start();}
  fetchModel().then(function(p){keep(p);return open(p);}).then(go,function(){
    var c=cached();
    if(c)open(c).then(go,function(){go(null);});else go(null);
  });
})();