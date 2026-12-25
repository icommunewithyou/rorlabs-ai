/* ROR Labs — device core (source). The site serves an obfuscated build of this file (tools/build-public.js),
   with api/law-tax.js, api/law-calc.js
   and api/engine.js inlined at the @ENGINE@ mark.
   One closure holds everything that touches the calibration:
     · the model loader: GET /api/model (nothing personal is sent) → AES-GCM decrypt in memory;
     · the engine, built from the model through a private get() — no tables on window;
     · a small facade for the page scripts: stage results with internal coefficients removed, agency-name sources,
       a few reference figures. The engine's tables and per-step functions are not exposed.
   The facade is offered as window.ROREngine while the page scripts load (data-load="a|b|c", in order) and withdrawn
   when they have it (window.ROREngine and RORLabs.engine are deleted).
   Offline: the last answer (still encrypted) is kept in localStorage for 30 days. No answer at all: the scripts still
   load and the engine falls back to its built-in starting points. */
(function(){
  'use strict';
  var me=document.currentScript,list=((me&&me.getAttribute('data-load'))||'').split('|').filter(Boolean);
  var API=(window.ROR_API_BASE||'')+'/api/model',SALT='ror·model·v1',KEY='ror-m',DAY=864e5;

  /* the two law modules leave their makers on this self, the engine its own: nothing reaches window */
  var parts=(function(){var self={__rorCore:1};
/*@ENGINE@*/
  ;return {engine:self.__rorFactory,law:self.__rorParts};})();

  /* ---------------- model */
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

  /* ---------------- facade */
  /* what each step may show: 1 = the user's own answer as given, [..] = these fields only (no coefficients) */
  var SHOW={age:1,sex:1,occ:1,house:1,health:1,housing:1,healthIns:1,carIns:1,empIns:1,owned:1,
    medAge:['from'],suicide:['from','sex'],district:['sido','sgg','level'],regionType:['cat'],hazard:['sido','sgg','level'],disaster:['sido'],
    court:['sido','part'],fraud:['band','agency'],roadAge:['from','to'],medCost:['level','sgg'],injury:['from','to','sex'],occInj:['occ','work'],hours:['band'],
    income:['income'],assets:['months','risky'],tenure:['i','p'],invest:['loss'],macro:['loss'],macro2:['loss'],
    assets2:['months'],invest2:['loss'],credit:['score'],dsr:['dsr'],debt:['ratio'],jobType:['jt'],jobYears:['years'],visits:['n'],chronic:['c'],
    pension:['monthly'],driving:['score'],accidents:['n'],steps:['n'],screen:['h'],
    krChronic:['n','band','org','year'],krCredit:['score','org','year','assumed'],krJobYears:['years','org','year','approx','assumed'],krCarYears:['i','org','year','approx','assumed'],
    law:[],law2:[],noFines:[],   /* the errors and unrounded points are the engine's own; the amounts are in r.law */
    snsUse:['change','own','over'],snsNight:['change','own','over'],snsHarsh:['change','own'],snsBurden:['change','own'],snsCare:['change','own'],snsWidth:['change','own']};   /* own: from the person's own record, not a public statistic. over: above the reference level too */
  var KEEP=['stage','m','mi','idx','idxLo','idxHi','grade','band','el','elLo','elHi','elMonths','A','T','top','best','shares','version','months','risky','region','stage1Idx','m1','dsr','skipped2','s2Filled','s2Fields','shared','law','macro'];   /* shared = the result without SNS steps: what leaves the device (api/engine.js serverPayload) */
  function step(s){
    var a=SHOW[s.f],x=s.x,o;
    if(a===1)o=x;
    else if(a&&x&&typeof x==='object'){o={};a.forEach(function(k){if(x[k]!=null)o[k]=x[k];});}
    return o===undefined?{f:s.f,v:s.v}:{f:s.f,v:s.v,x:o};
  }
  function trace(t){if(!t)return t;var o={};for(var k in t)o[k]=t[k].map(step);return o;}
  /* the law result, by name too: a field added to it in the engine stays there until it is named here */
  var LAW_OUT=['asOf','sum','used','over','items','missing','past'],LAW_ITEM=['id','won','day','change','total'];
  function only(x,keys){var o={};keys.forEach(function(k){if(x[k]!==undefined)o[k]=x[k];});return o;}
  function lawOut(l){
    var o=only(l,LAW_OUT);
    o.items=(l.items||[]).map(function(i){return only(i,LAW_ITEM);});o.missing=(l.missing||[]).slice();o.past=(l.past||[]).slice();
    return o;
  }
  function clean(r){
    if(!r)return r;var o={};KEEP.forEach(function(k){if(k in r)o[k]=r[k];});
    if(o.law)o.law=lawOut(o.law);
    o.trace=trace(r.trace);if(r.trace2)o.trace2=trace(r.trace2);return o;
  }
  function pick(list,keys){return (list||[]).map(function(x){var o={};keys.forEach(function(k){o[k]=x[k];});return o;});}
  function facade(M){
    var law={},get=function(g){return law[g]||(M&&M[g])||null;};
    law.RORLawTax=parts.law.RORLawTax();law.RORLawCalc=parts.law.RORLawCalc(get);
    var F=parts.engine(get);
    /* the month the rule changes are counted from, by the Korean calendar wherever the device is. The calculation says which
       month it takes (asked with no rules and no answers), so the form and r.law.asOf always agree */
    function month(){return law.RORLawCalc.compute({items:[]},null,new Date(Date.now()+9*36e5).toISOString().slice(0,7)).asOf;}
    /* a copy with the month: the answers the page saves never carry one. The engine reads it for Korean answers only */
    function dated(s){if(!s||s.asOf)return s;var o={},k;for(k in s)o[k]=s[k];o.asOf=month();return o;}
    /* the names and notes of the rules for the screen, never a rate or an amount of the table. null: a saved model without it */
    function lawInfo(){
      var L=get('RORLaw');if(!L)return null;var items={};
      L.items.forEach(function(i){items[i.id]={name:i.name,law:i.law,note:i.note};});
      return {read:L.read,items:items,soon:pick(L.soon,['name','state','when']),maybe:pick(L.maybe,['name','who'])};
    }
    /* the legal area's starting value names the police for its traffic fines, which only Korean people have. Any other
       country, or none given, is not told of them */
    function baseSource(t,k,country){return k==='M9'&&country!=='KR'?String(t||'').split(' · ').filter(function(a){return a!=='경찰청';}).join(' · '):t;}
    function sources(k,t1,t2,country){
      var out=[],cal=get('RORCalib'),R=get('RORRegion'),Fd=get('RORFraud'),Rd=get('RORRoad'),H=get('RORHealth'),Wk=get('RORWork'),Fi=get('RORFire'),Ai=get('RORAir');
      var used=function(f){return (t1||[]).some(function(s){return s.f===f;});},used2=function(f){return used(f)||(t2||[]).some(function(s){return s.f===f;});};
      var push=function(t){if(t)out.push(String(t));};
      if(cal&&cal.L&&cal.L[k])push(baseSource(cal.L[k].source,k,country));
      if(R&&used('district')){var rs=R.meta.sources||[];push(rs[0]);if(k==='M3')push(rs[1]);if(k==='M7')push(rs[2]);}
      if(Fd&&(used('fraud')||k==='M6'))(Fd.meta.sources||[]).forEach(push);
      if(Rd&&k==='M3')push(Rd.meta.source);
      if(H&&(k==='M1'||used('medCost')))(H.meta.sources||[]).forEach(push);
      if(cal&&(used('suicide')||used('tenure')))push('국가데이터처');
      if(Fi&&used('hazard'))push(Fi.meta.source);
      if(Ai&&used('hazard'))push(Ai.meta.source);
      if(cal&&used('court'))push('법원행정처');
      if(cal&&cal.invest&&(used2('invest')||used2('invest2')))(cal.invest.sources||[]).forEach(push);
      if(cal&&cal.macro&&(used2('macro')||used2('macro2')))push(cal.macro.source);
      if(Wk&&(used('occInj')||k==='M2'))(Wk.meta.sources||[]).forEach(push);
      if(Wk&&used('hours'))push(Wk.meta.hoursSource);
      return out;
    }
    /* reference figures for the information panels: national totals only, no table rows */
    function facts(name,arg){
      if(name==='road'){var Rd=get('RORRoad');if(!Rd)return null;var m=Rd.meta;
        return {totalWon:m.totalWon,totalPerCap:m.totalPerCap,natPerCap:m.natPerCap,perCasualty:m.perCasualty,year:m.year};}
      if(name==='work'){var Wk=get('RORWork');if(!Wk)return null;var o=Wk.occ[+arg||0];if(!o||!o.work)return null;var w=Wk.meta;
        return {ind:o.ind,pay:o.pay?{perHead:o.pay.perHead,cats:o.pay.cats}:null,year:w.year,payYear:w.payYear,allInjured:w.allInjured,allRate:w.allRate};}
      return null;
    }
    return Object.freeze({
      VERSION:F.VERSION,BASE:F.BASE,W:F.W,weights:F.weights,month:month,lawInfo:lawInfo,KR_REGIONS:F.KR_REGIONS,KR_ALIAS:F.KR_ALIAS,districtKey:F.districtKey,retiredDistricts:F.retiredDistricts,dataSido:F.dataSido,currentSido:F.currentSido,sameSido:F.sameSido,formerSidos:F.formerSidos,regionList:F.regionList,regionCat:F.regionCat,
      burden:F.burden,shares:F.shares,serverPayload:F.serverPayload,ageBand:F.ageBand,bucket:F.bucket,T:F.T,gradeOf:F.gradeOf,
      stage1:function(s){return clean(F.stage1(dated(s)));},
      stage2:function(a,b){return clean(F.stage2(dated(a),b));},   /* a = the first answers: stage 1 is worked out again with the same month */
      districtLevel:function(sido,sgg){var d=F.districtEffect(sido,sgg);return d?d.level:'type';},
      worksAt:function(occ){var w=F.workEffect(occ);return !!(w&&w.work);},
      regionYears:function(){var R=get('RORRegion');return R&&R.meta?R.meta.years:null;},
      sources:sources,facts:facts
    });
  }

  /* ---------------- start the page scripts with the facade, then withdraw it */
  function start(E){
    window.ROREngine=E;
    var last=null;
    list.forEach(function(src){var s=document.createElement('script');s.src=src;s.async=false;document.head.appendChild(s);last=s;});
    var done=function(){try{delete window.ROREngine;}catch(e){window.ROREngine=undefined;}if(window.RORLabs&&'engine' in window.RORLabs){try{delete window.RORLabs.engine;}catch(e){}}};
    if(last){last.addEventListener('load',function(){setTimeout(done,0);});last.addEventListener('error',done);}else done();
  }
  var started=false;
  function go(M){if(started)return;started=true;start(facade(M));}
  fetchModel().then(function(p){keep(p);return open(p);}).then(go,function(){
    var c=cached();
    if(c)open(c).then(go,function(){go(null);});else go(null);
  });
})();