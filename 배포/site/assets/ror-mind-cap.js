/* ROR Labs — a screenshot of the phone's weekly usage report, on the page: read it on this device (ror-ocr.js), let the
   person check or type the numbers, keep them as screen-time rows (ror-mind-week.js has the rules). ror-mind-ui.js calls it.

   RORMindCap(h) → {isCapture(file), read(blob, file, cx), guide(parent)}
     h   {I: the page's window opener, t, btn: element makers, isOn(), kept(): the rows of every device, keepRows(rows), eb: heading line}
     cx  {ask: may a window open, nth, of: this capture's place among those being read}; closed is set when the person
         closed the reading window, so the caller opens no more of them
     read → '' kept · 'week' waits for the person (nothing was read when !cx.ask) · 'skip' not wanted · 'off' screen time is off
   Words go on the page as text. The picture is shown from this device's memory only and is not kept. */
(function(){
  'use strict';
  var PIC_RE=/\.(?:png|jpe?g|webp)$/i,WHOLE_RE=/^\d{1,4}$/,HOUR=60,DAY_MS=86400000,OLD_DAYS=60,USAGE='screentime';
  var T={
    title:'주간 이용시간을 확인해 주세요',how:'캡처는 이 기기 안에서만 읽어요. 다르게 읽었으면 고쳐 주세요. 캡처에 없는 앱은 비워 두세요.',
    unread:'캡처에서 SNS 앱 시간을 읽지 못했어요. 화면을 보고 직접 적어 주세요.',
    day:'하루치 화면 같아요. "주" 화면을 다시 캡처해 넣어 주세요. 하루치를 저장하면 이용시간이 실제와 다르게 계산돼요.',
    dayAgain:'하루치 화면 같아요. 한 주 화면이 맞으면 저장을 한 번 더 눌러 주세요.',
    waitT:'캡처를 읽고 있어요',waitP:'이 기기 안에서 읽어요. 처음에는 조금 걸려요. 닫으면 나중에 다시 할 수 있어요.',pic:'넣은 캡처',
    avg:function(h){return '휴대폰 전체 하루 평균 '+h;},change:function(n){return '지난주보다 '+Math.abs(n)+'% '+(n<0?'줄었어요':'늘었어요');},
    week:'어느 주인가요',kind:{last:'지난주',now:'캡처한 날까지',read:'캡처에 적힌 주',past:''},had:' · 저장한 기록 있음',
    per:'적힌 시간은',pers:{week:'한 주를 더한 시간',day:'하루 평균'},h:'시간',m:'분',doubt:'다시 확인해 주세요',
    save:'저장',later:'나중에',skip:'이 그림은 쓰지 않기',none:'앱 시간을 하나 이상 적어 주세요.',much:'하루에 24시간을 넘어요. 시간을 다시 확인해 주세요.',
    bad:'시간과 분은 숫자로만 적어 주세요.',moved:'앞서 고른 주에는 다른 시간이 저장돼 있어 그 앞 주로 골랐어요. 주가 맞으면 저장을 한 번 더 눌러 주세요.',again:'이 주에 저장한 시간과 달라요. 주를 확인해 주세요. 새 시간으로 바꾸려면 저장을 한 번 더 눌러 주세요.',
    repT:'휴대폰 주간 리포트로 이용시간 넣기',
    repP:'한 주 사용시간이 늘거나 줄었다는 알림이 오면 화면을 캡처해 여기에 넣어 주세요. 3주 치가 모이면 계산에 써요. 지난 주 화면이 남아 있으면 함께 넣어도 돼요.',
    steps:['아이폰: 설정 → 스크린 타임 → 앱 및 웹 사이트 활동 보기에서 "주"를 골라 주세요.','안드로이드: 설정 → 디지털 웰빙에서 주간 리포트를 열어 주세요.','앱 이름과 시간이 함께 보이게 캡처한 뒤 "파일 직접 넣기"로 골라 주세요.']};

  window.RORMindCap=function(h){
    var I=h.I,t=h.t,btn=h.btn,W=window.RORMindWeek;

    function isCapture(d){return !!W&&PIC_RE.test(d.name||'')&&(!d.src||d.src===USAGE);}
    function hm(min){var a=Math.floor(min/HOUR),b=min%HOUR;return (a?a+T.h+(b?' ':''):'')+(b||!a?b+T.m:'');}
    function dayWords(k){return (+k.slice(5,7))+'월 '+(+k.slice(8,10))+'일';}
    /* when the picture was made: weeks are counted back from there. A file with no usable date counts as today's */
    function shotAt(d){var now=Date.now(),at=d.mtime;return typeof at==='number'&&at<=now&&now-at<OLD_DAYS*DAY_MS?at:now;}
    /* the reader takes a real Blob only; the app's folder hands over a stand-in */
    function realBlob(b){
      if(typeof Blob==='undefined'||b instanceof Blob)return Promise.resolve(b);
      return b.arrayBuffer().then(function(ab){return new Blob([ab]);});
    }
    /* a window that says it is reading, so nothing else is opened over it. closed → 'week' at once when the person closes it */
    function waiting(cx){
      var mine=true,closed;
      var gone=new Promise(function(res){closed=res;});
      I.open(function(m){
        if(m.parentNode)m.parentNode._cleanup=function(){if(mine){cx.closed=true;closed('week');}};
        var body=t('div','ob-body mc');body.setAttribute('role','status');
        body.appendChild(t('div','ob-eb',h.eb));body.appendChild(t('h3','ob-q',T.waitT+(cx.of>1?' ('+cx.nth+'/'+cx.of+')':'')));body.appendChild(t('p','ob-h',T.waitP));
        m.appendChild(body);
      });
      return {closed:gone,end:function(){mine=false;}};
    }
    /* read twice: Korean and English together for the app names, Korean only for the times. '' when it cannot be read */
    function readText(b,at){
      var O=window.ROROcr;
      function ocr(langs){return O?O.toText(b,langs).then(null,function(){return '';}):Promise.resolve('');}
      return ocr().then(function(mixed){return mixed?ocr(['kor']).then(function(kor){return W.read(mixed,at,kor);}):W.read('',at);});
    }

    function pickOne(body,words,act,opts,val){
      var lab=t('label','mc-src mc-cap',words),sel=t('select','ob-sel');sel.setAttribute('data-act',act);
      opts.forEach(function(o){var op=t('option','',o[1]);op.value=o[0];sel.appendChild(op);});
      sel.value=val;lab.appendChild(sel);body.appendChild(lab);return sel;
    }
    function numBox(row,act,words,val){
      var inp=t('input','');inp.type='text';inp.setAttribute('inputmode','numeric');inp.setAttribute('maxlength','4');inp.setAttribute('data-act',act);inp.setAttribute('aria-label',words);
      inp.value=val;row.appendChild(inp);return inp;
    }
    function appRow(body,a,got){
      var row=t('div','mc-src mc-cap'),v=got.apps[a.id],has=v!==undefined;row.appendChild(t('span','',a.name));
      var x=numBox(row,'week-h:'+a.id,a.name+' '+T.h,has?String(Math.floor(v/HOUR)):'');row.appendChild(t('small','',T.h));
      var y=numBox(row,'week-m:'+a.id,a.name+' '+T.m,has?String(v%HOUR):'');row.appendChild(t('small','',T.m));
      if(got.doubt[a.id])row.appendChild(t('small','mc-chk',T.doubt));
      body.appendChild(row);return {id:a.id,h:x,m:y};
    }
    /* {apps} typed so far, or {bad}: a blank app is left out */
    function typed(fields){
      var apps={},bad=false;
      fields.forEach(function(f){
        var x=String(f.h.value||'').trim(),y=String(f.m.value||'').trim();
        if(!x&&!y)return;
        if((x&&!WHOLE_RE.test(x))||(y&&!WHOLE_RE.test(y))){bad=true;return;}
        apps[f.id]=(+x||0)*HOUR+(+y||0);
      });
      return bad?{bad:true}:{apps:apps};
    }
    function picture(body,b){
      if(!window.URL||!URL.createObjectURL)return function(){};
      var url=URL.createObjectURL(b),img=t('img','mc-pic');img.alt=T.pic;img.src=url;body.appendChild(img);
      return function(){URL.revokeObjectURL(url);};
    }
    /* → {rows} · {skip} · null (나중에, × or Esc) */
    function check(got,b,d,cx,kept,at){
      return new Promise(function(res){
        var over=false,free=function(){};
        function end(v){if(over)return;over=true;free();res(v);}
        function done(v){var first=!over;end(v);if(first&&I.close)I.close();}
        I.open(function(m){
          if(m.parentNode)m.parentNode._cleanup=function(){end(null);};
          var body=t('div','ob-body mc'),some=Object.keys(got.apps).length>0,weeks=W.weeks(at,got.range),sure=null,first=got.range?0:W.likely(weeks,got.per,got.apps,kept),chosen=false,dayOk=!got.day;
          body.appendChild(t('div','ob-eb',h.eb));body.appendChild(t('h3','ob-q',T.title));body.appendChild(t('p','ob-h',some?T.how:T.unread));
          if(got.day)body.appendChild(t('p','ob-note',T.day));
          body.appendChild(t('p','ob-note',(cx.of>1?cx.nth+'/'+cx.of+' · ':'')+(d.name||'')));
          free=picture(body,b);
          var said=(got.avg===null?[]:[T.avg(hm(got.avg))]).concat(got.change===null?[]:[T.change(got.change)]);
          if(said.length)body.appendChild(t('p','ob-note',said.join(' · ')));
          var wk=pickOne(body,T.week,'week-which',weeks.map(function(w,i){
            return [String(i),(T.kind[w.kind]?T.kind[w.kind]+' ':'')+dayWords(w.from)+'~'+dayWords(w.to)+(Object.keys(W.saved(kept,w)).length?T.had:'')];
          }),String(first));
          wk.onchange=function(){chosen=true;};
          var per=pickOne(body,T.per,'week-per',['week','day'].map(function(k){return [k,T.pers[k]];}),got.per);
          var fields=W.APPS.map(function(a){return appRow(body,a,got);});
          var err=t('p','ob-h','');err.setAttribute('role','alert');body.appendChild(err);
          var ft=t('div','ob-ft');
          btn(ft,'ob-b gh',T.later,'week-later',function(){done(null);});
          btn(ft,'ob-b gh',T.skip,'week-skip',function(){done({skip:true});});
          btn(ft,'ob-b pri',T.save,'week-save',function(){
            var x=typed(fields),w=weeks[+wk.value]||weeks[0];
            if(x.bad){err.textContent=T.bad;return;}
            if(!Object.keys(x.apps).length){err.textContent=T.none;return;}
            var rows=W.rows(w,per.value,x.apps,Date.now());
            if(!rows){err.textContent=T.much;return;}
            if(!dayOk){dayOk=true;err.textContent=T.dayAgain;return;}
            if(first>0&&!chosen&&sure!==w){sure=w;err.textContent=T.moved;return;}   /* the week was guessed from the numbers */
            if(W.differs(w,per.value,x.apps,kept)&&sure!==w){sure=w;err.textContent=T.again;return;}
            done({rows:rows});
          });
          body.appendChild(ft);m.appendChild(body);
        });
      });
    }

    function read(b,d,cx){
      if(!h.isOn())return Promise.resolve('off');
      if(!cx.ask)return Promise.resolve('week');
      var at=shotAt(d),wait=waiting(cx),real=null;
      var done=realBlob(b).then(function(x){real=x;return readText(x,at);}).then(function(got){
        if(cx.closed)return 'week';
        if(!h.isOn()){wait.end();if(I.close)I.close();return 'off';}
        return h.kept().then(function(kept){
          if(cx.closed)return null;
          wait.end();
          return check(got,real,d,cx,kept,at);
        }).then(function(v){
          if(!v)return 'week';
          if(v.skip)return 'skip';
          return h.isOn()?h.keepRows(v.rows).then(function(){return '';}):'off';   /* turned off meanwhile: nothing is kept */
        });
      });
      return Promise.race([done,wait.closed]);   /* what the reader finds after that is dropped */
    }
    function guide(parent){
      var box=t('div','mc-guide'),ol=t('ol','');box.appendChild(t('b','',T.repT));box.appendChild(t('p','ob-h',T.repP));
      T.steps.forEach(function(x){ol.appendChild(t('li','',x));});box.appendChild(ol);parent.appendChild(box);
    }
    return {isCapture:isCapture,read:read,guide:guide};
  };
})();
