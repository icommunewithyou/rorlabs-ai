/* ROR Labs — weekly summary. Pure logic (this part): index history, visit log, summary cards.
   Everything here runs on this device from its own records; nothing in this file sends anything anywhere. */
(function(root,factory){if(typeof module==='object'&&module.exports){module.exports=factory();}else{root.RORWeek=factory();}})(typeof self!=='undefined'?self:this,function(){
  var DAY=86400000,HOUR=3600000;
  var HIST_DAYS=400,VISIT_DAYS=90,WEEK_DAYS=7,BASE_MAX_DAYS=60,MAX_CARDS=6,MAX_PLACES=3,R_EARTH=6371000;

  var WORDS={
    ko:{
      area:{M1:'건강',M2:'사고',M3:'교통',M4:'돈',M5:'집',M6:'범죄·보안',M7:'재해·환경',M8:'마음·관계',M9:'법·제도'},
      kind:{child:'보행어린이',old:'보행노인',bike:'자전거',ice:'결빙',lg:'지자체별'},
      k:{index:'지수',risky:'위험한 곳',local:'우리 동네 특보',family:'가족',mine:'내 할 일',tryOne:'이번 주 해 볼 일'},
      today:'오늘',
      start:'기록을 시작했어요. 다음 주부터 비교해요',
      same:'지수 {v}, 그대로예요',
      up:'지수가 {n} 올랐어요',
      down:'지수가 {n} 내렸어요',
      range:'{d} {a} → 오늘 {b}',
      moved:'가장 많이 움직인 영역은 {area}',
      reasonAnswers:'답을 바꿨어요',
      reasonVersion:'계산 기준이 새로워졌어요',
      dateFmt:'{m}월 {d}일',
      riskyTitle:'지난 7일 동안 위험한 곳 {n}곳을 지났어요',
      riskyTitleOne:'지난 7일 동안 위험한 곳 {n}곳을 지났어요',
      times:'{n}번',
      timesOne:'{n}번',
      accidents:'2024년 사고 {n}건',
      accidentsOne:'2024년 사고 {n}건',
      kindArea:'{kind} 사고다발지역',
      offerTitle:'위험한 곳을 지난 기록을 남겨 볼까요',
      offerBody:'위치는 이 기기에서만 다루고, 지난 지점 이름과 시각만 기기에 남아요. 앱을 열어 둔 동안만 기록돼요.',
      localTitle:'지난 7일 우리 동네 특보 {n}건',
      localTitleOne:'지난 7일 우리 동네 특보 {n}건',
      familyTitle:'지난 7일 가족에게 온 특보 {n}건',
      familyTitleOne:'지난 7일 가족에게 온 특보 {n}건',
      mineTitle:'이번 주 담은 일 {a}개, 한 일 {b}개',
      mineBody:'이번 주 담은 일 {a}개, 한 일 {b}개예요',
      tryTitle:'이번 주 해 볼 일 하나',
      exampleNotice:'예시예요. 질문에 답하면 내 요약이 돼요',
      ex:{
        indexTitle:'지수가 3.0 올랐어요',indexBody:'11월 30일 512.0 → 오늘 515.0 · 가장 많이 움직인 영역은 돈 · 답을 바꿨어요',
        riskyTitle:'지난 7일 동안 위험한 곳 2곳을 지났어요',riskyBody:'예시 교차로 · 3번 · 2024년 사고 7건 / 예시 사거리 · 1번 · 2024년 사고 4건',
        localTitle:'지난 7일 우리 동네 특보 2건',localBody:'12월 3일 · 호우 · 예시구 / 12월 5일 · 한파 · 예시구',
        familyTitle:'지난 7일 가족에게 온 특보 1건',familyBody:'12월 4일 · 폭염 · 예시시',
        mineTitle:'이번 주 담은 일 2개, 한 일 1개',mineBody:'이번 주 담은 일 2개, 한 일 1개예요',
        tryTitle:'이번 주 해 볼 일 하나',tryBody:'국가건강검진 받기'
      }
    },
    en:{
      area:{M1:'Health',M2:'Accidents',M3:'Transport',M4:'Money',M5:'Home',M6:'Crime',M7:'Disaster',M8:'Mind',M9:'Legal'},
      kind:{child:'child pedestrian',old:'older pedestrian',bike:'bicycle',ice:'icy road',lg:'local government'},
      k:{index:'Index',risky:'Risky places',local:'Local alerts',family:'Family',mine:'My to-do',tryOne:'One thing to try'},
      today:'today',
      start:'Recording has started. We compare from next week',
      same:'Index {v}, unchanged',
      up:'Index rose {n}',
      down:'Index fell {n}',
      range:'{d} {a} → {b} today',
      moved:'Biggest move: {area}',
      reasonAnswers:'You changed your answers',
      reasonVersion:'The calculation was updated',
      dateFmt:'{m} {d}',
      riskyTitle:'You passed {n} risky places in the last 7 days',
      riskyTitleOne:'You passed {n} risky place in the last 7 days',
      times:'{n} times',
      timesOne:'{n} time',
      accidents:'{n} accidents in the data year',
      accidentsOne:'{n} accident in the data year',
      kindArea:'{kind} hotspot',
      offerTitle:'Keep a record of risky places you pass?',
      offerBody:'Your location stays on this device. Only the place name and time are kept, and only while the app is open.',
      localTitle:'{n} local alerts in the last 7 days',
      localTitleOne:'{n} local alert in the last 7 days',
      familyTitle:'{n} family alerts in the last 7 days',
      familyTitleOne:'{n} family alert in the last 7 days',
      mineTitle:'Added {a}, done {b} this week',
      mineBody:'You added {a} and finished {b} this week',
      tryTitle:'One thing to try this week',
      exampleNotice:'This is an example. Answer the questions to make it yours.',
      ex:{
        indexTitle:'Index rose 3.0',indexBody:'Nov 30 512.0 → 515.0 today · Biggest move: Money · You changed your answers',
        riskyTitle:'You passed 2 risky places in the last 7 days',riskyBody:'Sample Junction · 3 times · 7 accidents in the data year / Sample Crossing · 1 time · 4 accidents in the data year',
        localTitle:'2 local alerts in the last 7 days',localBody:'Dec 3 · Heavy rain · Sample County / Dec 5 · Cold wave · Sample County',
        familyTitle:'1 family alert in the last 7 days',familyBody:'Dec 4 · Heat · Sample City',
        mineTitle:'Added 2, done 1 this week',mineBody:'You added 2 and finished 1 this week',
        tryTitle:'One thing to try this week',tryBody:'Get your national health screening'
      }
    }
  };
  var MONTHS_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  function fill(s,o){return String(s).replace(/\{(\w+)\}/g,function(_,k){return o[k]===undefined?'':o[k];});}
  function pl(w,key,n){return n===1&&w[key+'One']?w[key+'One']:w[key];}
  function W(ko){return ko?WORDS.ko:WORDS.en;}
  function one(x){return (Math.round(x*10)/10).toFixed(1);}
  function dayMs(d){var p=String(d).split('-');return Date.UTC(+p[0],+p[1]-1,+p[2]);}
  function daysBetween(a,b){return Math.round((dayMs(b)-dayMs(a))/DAY);}
  function fmtDay(d,ko){
    var p=String(d).split('-'),m=+p[1],dd=+p[2],w=W(ko);
    return fill(w.dateFmt,{m:ko?m:MONTHS_EN[m-1],d:dd});
  }
  function fmtAt(at,ko){var t=new Date(at);return fill(W(ko).dateFmt,{m:ko?t.getMonth()+1:MONTHS_EN[t.getMonth()],d:t.getDate()});}

  function sortKeys(x){
    if(Array.isArray(x))return x.map(sortKeys);
    if(x&&typeof x==='object'){var o={};Object.keys(x).sort().forEach(function(k){o[k]=sortKeys(x[k]);});return o;}
    return x;
  }
  function fingerprint(s1,s2){
    var s=JSON.stringify(sortKeys({s1:s1,s2:s2})),h=0x811c9dc5;
    for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
    return ('00000000'+(h>>>0).toString(16)).slice(-8);
  }
  function dayEntry(r,fp,day){
    return {d:day,v:Math.round(Number(r.idx)*10)/10,m:r.mi,st:r.stage||1,ver:String(r.version||''),fp:fp};
  }
  function addDay(hist,entry){
    var out=(hist||[]).filter(function(x){return x.d!==entry.d;}).concat([entry]);
    out=out.filter(function(x){return daysBetween(x.d,entry.d)<=HIST_DAYS;});
    out.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0;});
    return out;
  }
  function baseline(hist){
    if(!hist||!hist.length)return null;
    var last=hist[hist.length-1],best=null;
    for(var i=0;i<hist.length-1;i++){
      var gap=daysBetween(hist[i].d,last.d);
      if(gap>=WEEK_DAYS&&gap<=BASE_MAX_DAYS&&(!best||hist[i].d>best.d))best=hist[i];
    }
    return best;
  }
  function movedArea(a,b){
    var best=null,max=0;
    Object.keys(WORDS.ko.area).forEach(function(k){
      var d=Math.abs(((b.m||{})[k]||0)-((a.m||{})[k]||0));
      if(d>max){max=d;best=k;}
    });
    return best;
  }
  function indexCard(hist,ko){
    var w=W(ko),last=hist&&hist.length?hist[hist.length-1]:null,base=baseline(hist);
    if(!last||!base)return {k:w.k.index,v:last?one(last.v):'',t:w.start,d:''};
    var diff=Math.round((last.v-base.v)*10)/10,parts=[];
    parts.push(fill(w.range,{d:fmtDay(base.d,ko),a:one(base.v),b:one(last.v)}));
    if(diff===0)return {k:w.k.index,v:one(last.v),t:fill(w.same,{v:one(last.v)}),d:parts[0]};
    var area=movedArea(base,last);
    if(area)parts.push(fill(w.moved,{area:w.area[area]}));
    if(base.fp!==last.fp)parts.push(w.reasonAnswers);
    else if(base.ver!==last.ver)parts.push(w.reasonVersion);
    return {k:w.k.index,v:one(last.v),t:fill(diff>0?w.up:w.down,{n:one(Math.abs(diff))}),d:parts.join(' · ')};
  }

  function near(lat,lon,points,radiusM){
    var best=null,bestD=Infinity,cosL=Math.cos(lat*Math.PI/180),rad=Math.PI/180;
    (points||[]).forEach(function(p){
      var x=(p[3]-lon)*rad*cosL*R_EARTH,y=(p[2]-lat)*rad*R_EARTH,d=Math.sqrt(x*x+y*y);
      var lim=typeof p[8]==='number'?p[8]:radiusM;
      if(d<=lim&&d<bestD){best=p;bestD=d;}
    });
    return best;
  }
  function addVisit(visits,point,at){
    var out=(visits||[]).filter(function(v){return at-v.at<=VISIT_DAYS*DAY;});
    var dup=out.some(function(v){return v.id===point[0]&&Math.abs(at-v.at)<HOUR;});
    return dup?out:out.concat([{id:point[0],n:point[1],at:at}]);
  }

  function riskyCard(visits,points,now,ko,w){
    var by={};
    (visits||[]).forEach(function(v){
      if(now-v.at>WEEK_DAYS*DAY||v.at>now)return;
      var g=by[v.id]||(by[v.id]={id:v.id,n:v.n,c:0,at:0});
      g.c++;if(v.at>g.at)g.at=v.at;
    });
    var gs=Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return b.c-a.c||b.at-a.at;}).slice(0,MAX_PLACES);
    if(!gs.length)return null;
    var total=Object.keys(by).length;
    var lines=gs.map(function(g){
      var p=(points||[]).filter(function(x){return x[0]===g.id;})[0],s=g.n+' · '+fill(pl(w,'times',g.c),{n:g.c});
      if(p){
        var kind=p[7];
        if(kind&&kind!=='molit'&&w.kind[kind])s+=' · '+fill(w.kindArea,{kind:w.kind[kind]});
        else s+=' · '+fill(pl(w,'accidents',p[4]),{n:p[4]});
      }
      return s;
    });
    return {k:w.k.risky,v:String(total),t:fill(pl(w,'riskyTitle',total),{n:total}),d:lines.join(' / ')};
  }
  function alertCard(alerts,fam,now,ko,w){
    var items=(alerts||[]).filter(function(a){return !!a.fam===fam&&a.at<=now&&now-a.at<=WEEK_DAYS*DAY;}).sort(function(a,b){return b.at-a.at;});
    if(!items.length)return null;
    return {k:fam?w.k.family:w.k.local,v:String(items.length),t:fill(pl(w,fam?'familyTitle':'localTitle',items.length),{n:items.length}),
      d:items.map(function(a){return fmtAt(a.at,ko)+' · '+a.k+' · '+a.a;}).join(' / ')};
  }
  function mineCard(list,now,w){
    var a=0,b=0;
    (list||[]).forEach(function(x){
      if(x.added&&now-x.added<=WEEK_DAYS*DAY&&x.added<=now)a++;
      if(x.done&&x.doneAt&&now-x.doneAt<=WEEK_DAYS*DAY&&x.doneAt<=now)b++;
    });
    if(!a&&!b)return null;
    return {k:w.k.mine,v:String(b),t:fill(w.mineTitle,{a:a,b:b}),d:fill(w.mineBody,{a:a,b:b})};
  }
  function tryCard(top,checks,list,ko,w){
    var haveT={},haveI={};(list||[]).forEach(function(x){haveT[x.title]=true;if(x.id)haveI[x.id]=true;});
    for(var i=0;i<(top||[]).length;i++){
      for(var j=0;j<(checks||[]).length;j++){
        var c=checks[j],title=ko?c.ko:c.en;
        if(c.area===top[i]&&!haveT[title]&&!haveI[c.id])return {k:w.k.tryOne,v:'',t:w.tryTitle,d:title,add:{id:c.id,kind:'check',title:title,area:c.area}};
      }
    }
    return null;
  }
  function examples(ko){
    var w=W(ko),x=w.ex,k=w.k;
    var cards=[
      {k:k.index,v:'515.0',t:x.indexTitle,d:w.exampleNotice+' · '+x.indexBody},
      {k:k.risky,v:'2',t:x.riskyTitle,d:x.riskyBody},
      {k:k.local,v:'2',t:x.localTitle,d:x.localBody},
      {k:k.family,v:'1',t:x.familyTitle,d:x.familyBody},
      {k:k.mine,v:'1',t:x.mineTitle,d:x.mineBody},
      {k:k.tryOne,v:'',t:x.tryTitle,d:x.tryBody}
    ];
    return cards.map(function(c){c.ex=true;return c;});
  }
  function buildCards(o){
    var ko=o.ko!==false,w=W(ko);
    if(!o.hasScore)return examples(ko);
    var now=o.now,cards=[];
    if(o.hist&&o.hist.length)cards.push(indexCard(o.hist,ko));
    if(!o.visitsOn)cards.push({k:w.k.risky,t:w.offerTitle,d:w.offerBody,offer:'visits'});
    else cards.push(riskyCard(o.visits,o.points,now,ko,w));
    cards.push(alertCard(o.alerts,false,now,ko,w));
    cards.push(alertCard(o.alerts,true,now,ko,w));
    cards.push(mineCard(o.list,now,w));
    cards.push(tryCard(o.top,o.checks,o.list,ko,w));
    return cards.filter(Boolean).slice(0,MAX_CARDS);
  }

  return {fingerprint:fingerprint,dayEntry:dayEntry,addDay:addDay,baseline:baseline,indexCard:indexCard,near:near,addVisit:addVisit,buildCards:buildCards,WORDS:WORDS};
});
