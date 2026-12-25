/* ROR Labs — 위험 영역 상세 (첫 화면의 위험 카드를 누르면 열림).
   1) 카드의 %가 어떻게 나왔는지  2) 이 영역의 지수와 1년 예상 손해  3) 그 값을 만든 단계별 근거와 자료.
   단계는 점수가 아니라 '이 단계가 이 영역 손해를 몇 % 바꿨는지'로 보여준다 (+v점 = 손해 ×2^(-v/100)).
   단계 목록은 엔진 코어가 넘겨주는 trace(내 답 + 올림/내림)로 만들고, 계수·표·통계값은 보여주지 않는다. 자료는 기관 이름만.
   onboard의 모달·문구·상태를 window.RORLabs._ 로 빌려 쓴다. 공개 함수: RORLabs.openRisk('M1'…'M9'). */
(function(){
  'use strict';
  var R=window.RORLabs;if(!R||!R._||!R.engine)return;
  var _=R._,E=R.engine,T=_.T,el=_.el,esc=_.esc;
  var KO=/^ko/i.test(document.documentElement.lang||'');
  var KEYS=['M1','M2','M3','M4','M5','M6','M7','M8','M9'];
  var Q=T.q||[];
  function opt(i,x){var o=Q[i]&&Q[i].o;return o&&o[x]!=null?o[x]:'—';}
  function sgn(v){v=Math.round(v*10)/10;return (v>0?'+':v<0?'−':'')+Math.abs(v);}
  function pts(v){return sgn(v)+(KO?'점':'');}
  /* a step worth +v module points multiplies this area's expected loss by 2^(-v/100) */
  function lossPct(v){return Math.round((Math.pow(2,-v/100)-1)*100);}
  /* the rule changes (law, law2) alone can take an area past 0 points, where the index stops. `at` = the points before the
     step: what is shown is what it did to the index. 0: it did nothing, and is no line */
  function isLaw(s){return s.f==='law'||s.f==='law2';}
  function onScale(p){return Math.max(0,Math.min(1000,p));}
  function moved(s,at){return isLaw(s)?onScale(at+s.v)-onScale(at):s.v;}
  /* this area's starting index, recovered from the result: mi = start x 2^((500-m)/100) */
  function startIdx(r,k){var mi=r.mi&&r.mi[k];return mi==null||!r.m||r.m[k]==null?null:mi*Math.pow(2,(r.m[k]-500)/100);}
  function idxAt(r,k,p){var st=startIdx(r,k);return st==null?null:st*Math.pow(2,(500-p)/100);}
  function fx1(v){return v==null?'—':(Math.round(v*10)/10).toFixed(1);}

  var L=KO?{
    eb:'위험 자세히',peak:'차지하는 몫',score:'1단계 지수',sampleScore:'샘플 지수',scoreS2:'지수',loss:'이 위험의 1년 예상 손해',
    howT:'이 %는 이렇게 나왔어요',
    how:function(n,s,p,t){return '9개 영역마다 내 연 소득에 맞춘 1년 예상 손해를 계산하고, 전체에서 차지하는 비율을 카드에 %로 적었어요. '+n+' 지수는 '+_.afterNum(s,'이에요','예요')+'. 종합 지수 '+t+' 중 '+p+'%를 차지해요. 영역 지수를 그대로 다 더하면 종합 지수가 돼요.';},
    stepsT:function(n,s){return n+' 지수 '+_.afterNum(s,'은','는')+' 이렇게 나왔어요';},
    stepsS2:function(n,a,b){return '1단계 지수 '+a+'에 2단계 연결 자료를 더해 '+_.afterNum(b,'이','가')+' 됐어요. 아래는 1단계 계산이에요.';},
    base:'출발점 · 전국 평균',
            medAge:function(x){return '나이 · 의료비 '+(x.from>=80?'80세 이상':x.from===10?'10대':x.from+'대');},
        suicide:function(x){return '나이·성별 · '+(x.from>=90?'90세 이상':x.from+'~'+(x.from+4)+'세')+' '+(x.sex==='f'?'여성':'남성');},
        tenure:function(x){return '사는 집 · '+opt(7,x.i)+(x.p!=null?' · '+L.depN[x.p]:(x.i===1||x.i===2?' · 보증금 보호 모름':''));},
    depN:['보증보험 가입','1순위','선순위 대출·깡통 위험'],
        hazard:function(x){return '사는 곳 · 공기·화재·자연재난 피해 · '+(x.level==='district'&&x.sgg?x.sgg:(SHORT_SIDO[x.sido]||x.sido));},
        disaster:function(x){return '사는 곳 · 자연재난 피해 · '+(SHORT_SIDO[x.sido]||x.sido);},
        court:function(x){return '사는 곳 · 소송 건수 · '+(x.part?(x.part==='north'?'의정부지법 관할':'수원지법 관할'):(SHORT_SIDO[x.sido]||x.sido));},
        invest:function(x){return '투자 · 1년 예상 손실 '+won0(x.loss);},
        macro:function(x){return '환율·대출금리 상승 · 1년 예상 '+won0(x.loss);},macro2:function(x){return '환율·대출금리 다시 계산 · 1년 예상 '+won0(x.loss);},
            s2T:'2단계 연결 자료로 바뀐 점',
    assets2:function(x){return '연결한 잔액 · 비상자금 '+x.months+'개월치';},invest2:function(x){return '연결한 투자 잔액 · 1년 예상 손실 '+won0(x.loss||0);},
    credit:function(x){return '신용점수 '+x.score;},dsr:function(x){return '소득 대비 원리금 '+x.dsr+'%';},debt:function(x){return '대출이 연 소득의 '+x.ratio+'배';},
    jobType:function(x){return '고용 형태 · '+['정규직','계약직','자영업','프리랜서','무직'][x.jt];},jobYears:function(x){return '근속 '+x.years+'년';},
    visits:function(x){return '병원 방문 연 '+x.n+'회';},chronic:function(x){return '만성질환 · '+['없음','1개','2개 이상'][x.c];},
    krChronic:function(x){return '만성질환 '+['없음','1개','2개','3개 이상'][x.n];},krCredit:function(x){return 'KCB 신용점수 '+x.score;},
    krJobYears:function(x){return '지금 직장 재직 '+x.years+'년';},krCarYears:function(x){return '자동차보험 가입경력 '+['1년 미만','1~2년','2~3년','3년 이상'][x.i];},
    healthIns:function(){return '실손·건강보험 가입';},carIns:function(){return '자동차·운전자보험 가입';},pension:function(x){return '연금 월 '+x.monthly+'만 원';},
    empIns:function(){return '고용보험 가입';},driving:function(x){return '운전점수 '+x.score;},accidents:function(x){return '최근 3년 사고 '+x.n+'건';},
    steps:function(x){return '하루 '+x.n.toLocaleString('ko-KR')+'걸음';},screen:function(x){return '스마트폰 하루 '+x.h+'시간';},owned:function(){return '사는 집 소유(등기)';},
    snsUse:function(x){return '하루 SNS 이용'+snsChg(x)+(x&&x.over===true?' · 하루 3시간을 넘어요':'');},snsNight:function(x){return '밤 사용'+snsChg(x);},snsHarsh:function(x){return '거친 말'+snsChg(x);},
    snsBurden:function(x){return '마음 부담 신호'+snsChg(x);},snsCare:function(x){return '상대에게 관심'+snsChg(x);},snsWidth:function(x){return '관계 폭'+snsChg(x);},
    law:function(){return '제도 변화로 달라지는 돈';},law2:function(){return '제도 변화로 달라지는 돈';},noFines:function(){return '운전하지 않아 교통 과태료를 뺐어요';},
    snsOwn:'공공 통계가 아니라 내 기록의 변화로 계산했어요',snsOver:'내 기록의 변화와, 연구에서 쓴 하루 3시간 기준으로 계산했어요. 공공 통계는 아니에요',
    
    age:function(x){return '나이 '+x+'세';},sex:function(x){return '성별 · '+(x==='f'?'여성':'남성');},
    occ:function(x){return '하는 일 · '+opt(2,x);},house:function(x){return '함께 사는 사람 · '+opt(3,x);},
    income:function(x){return '월 소득 '+x.income.toLocaleString('ko-KR')+'만 원';},health:function(x){return '요즘 건강 · '+opt(5,x);},
    assets:function(x){return '모아 둔 돈 · 비상자금 '+x.months+'개월치'+(x.risky?' · 옵션·선물·코인 '+x.risky+'%':'');},
    housing:function(x){return '사는 집 · '+opt(7,x);},
    district:function(x){return '사는 곳 · '+x.sido+(x.level==='district'?' '+x.sgg:' (시·도 평균)');},
    regionType:function(x){return '사는 곳 유형 · '+['서울','수도권 시·구','광역시·세종·특례시','도의 시','군'][x.cat];},
    roadAge:function(x){return '교통사고 피해 · '+(x.to?x.from+'~'+x.to+'세':x.from+'세 이상');},
        medCost:function(x){return '지역 의료비 수준 · '+(x.level==='district'?x.sgg:'시·도 평균');},
        roadT:function(a){return '교통사고 비용 · '+a;},
    roadP:function(m){return '교통사고로 우리나라가 1년에 치르는 비용은 '+eok(m.totalWon)+' (1인당 '+won0(m.totalPerCap)+')이에요. 다치거나 숨진 사람의 비용만 보면 전국 1인당 연 '+won0(m.natPerCap)+'이에요.';},
    roadPer:function(p){return '한 사람당 비용: 사망 '+eok(p.death)+' · 중상 '+man(p.serious)+' · 경상 '+man(p.slight)+' · 부상신고 '+man(p.reported)+'.';},
    floodT:function(a){return '풍수해 보험금 · 최근 5년 · '+a;},
    floodP:function(o,all){return '주택 피해로 보험금을 받은 건 '+o.houseN.toLocaleString('ko-KR')+'건, 1건 평균 '+man(o.houseN?o.houseWon/o.houseN:0)+'이에요 (전국 '+all.houseN.toLocaleString('ko-KR')+'건, 평균 '+man(all.houseWon/all.houseN)+'). 보험에 든 사람만 집계돼서 지수에는 넣지 않았어요.';},
    accT:'교통사고는 제외했어요',accP:'교통사고로 생기는 손해는 ‘교통’ 항목에서 따로 계산해요. 여기에는 넘어지거나 떨어지고, 부딪히고, 베이고, 데는 것처럼 생활하다 다치는 사고와 일하다 다치는 사고만 들어가요.',
    injury:function(x){return '나이'+(x.sex==='all'?'':'·성별')+' · '+(x.to?x.from+'~'+x.to+'세':x.from+'세 이상')+(x.sex==='all'?'':x.sex==='f'?' 여성':' 남성');},
    occInj:function(x){return '하는 일 · '+opt(2,x.occ)+(x.work?'':' · 일터 사고 없음');},
            hours:function(x){return '일하는 시간 · 주 '+x.band;},
            workT:function(n){return '일하다 다치면 · '+n;},
    workP:function(x){return x.year+'년 산재로 인정된 사람은 '+x.allInjured.toLocaleString('ko-KR')+'명, 일하는 사람 100명당 '+x.allRate+'명이에요.'+(x.pay?' 산재보험 급여를 받은 사람은 한 해 1명당 평균 '+man(x.pay.perHead)+'을 받았어요 ('+x.pay.cats.map(payName).join('·')+', 근로복지공단 '+x.payYear+').':'');},
    payN:{'기타의사업':'서비스업 등 기타의 사업','금융및보험업':'금융·보험업','운송창고및통신업':'운수·창고·통신업','제조업':'제조업','건설업':'건설업'},
    aliasNote:function(n,o){return n+'의 지역 통계는 아직 옛 '+o+' 자료를 써요.';},
    mergedNote:function(o){return '광주광역시와 전라남도가 2026년 7월 전남광주통합특별시로 합쳐졌어요. 지역 통계는 아직 옛 '+o+' 자료를 써요.';},
    hsT:function(a){return '사고 잦은 교차로 · '+a;},
    hsP:function(o,m,st,sa){return m.span+'년에 사망사고 3건 이상 또는 크게 다친 사고 10건 이상이 난 교차로가 '+o.n+'곳 있어요 ('+sa+' 전체 '+st.n+'곳).'+(m.prevYear&&typeof o.prev==='number'?' 한 해 전 기준으로는 '+o.prev+'곳이었어요.':'');},
    hsNone:function(a,m,st,sa){return m.span+'년 기준으로 '+a+'에는 국토교통부가 원인을 조사하는 사고 잦은 교차로가 없어요'+(st&&st.n?' ('+sa+' 전체 '+st.n+'곳).':'.');},
    hsN:function(n,d){return '사고 '+n+'건'+(d?' · 사망 '+d+'건':'');},
    hsNote:'여기서 난 사고는 위의 사는 곳 줄(인구 10만 명당 사상자)에 이미 들어 있어서 지수에 따로 더하지 않아요. 이름을 누르면 지도에서 위치를 볼 수 있어요.',
    hsScale:function(y){return '대형·중대 사고가 되풀이된 곳 ('+y+')';},
    rwT:'지금 근처 고속도로 날씨',rwNote:'고속도로 CCTV 영상을 분석한 기상청 값이에요. 시·군 이름이 붙은 가까운 CCTV만 보여드려요.',
    rwWx:{'현상없음':'비·눈·안개 없음','비':'비','눈':'눈','안개':'안개','약':'약한','중':'','강':'강한','화면이상':'확인 불가','흔들림':'확인 불가'},
    fineT:'교통 과태료는 얼마나 될까',
    fineP:function(f){var eok=Math.round(f.won/1e8);return f.year+'년에 매긴 교통 과태료와 범칙금은 '+Math.floor(eok/1e4)+'조 '+(eok%1e4).toLocaleString('ko-KR')+'억 원이에요. 어른 한 사람 몫으로 나누면 1년에 약 '+(Math.round(f.perAdult/100)*100).toLocaleString('ko-KR')+'원이에요. '+f.org+' 자료를 인용한 보도의 값이고, 회사 차에 매긴 돈도 섞여 있어요.';},
    courtT:'소송은 얼마나 흔할까',
    courtP:function(c){var y=c.civil.firstInstance,cl=c.civil.claim2025;return '2025년 1심 민사소송이 '+Math.round(y['2025']/1e4)+'만 건 접수됐어요. 인구 100명당 '+(c.civil.perPerson['2025']*100).toFixed(1)+'건이에요. 그중 '+Math.round(cl.upTo10m/cl.total*100)+'%는 다투는 금액이 1,000만 원 이하예요. 10년 전('+Math.round(y['2016']/1e4)+'만 건)보다는 줄었어요.';},
    insolT:'빚 때문에 법원을 찾는 사람',
    insolP:function(c){var r=c.insolvency.personalRehab,b=c.insolvency.personalBankruptcy;return '2025년 개인회생 신청이 '+(r['2025']/1e4).toFixed(1)+'만 건으로 2021년('+(r['2021']/1e4).toFixed(1)+'만 건)의 '+(r['2025']/r['2021']).toFixed(1)+'배가 됐어요. 개인파산은 '+(b['2025']/1e4).toFixed(1)+'만 건이에요. 1단계 질문으로는 개인별 차이를 아직 계산하지 않고, 참고로 보여드려요.';},
    mcT:'환율과 금리가 오르면',mcYear:'평균적인 1년',mcWorst:'가장 많이 오른 1년',
    mcWon:'물건값이 오르는 만큼',mcWonOf:function(x){return '1년에 쓰는 돈 '+man(x.spend)+'으로 계산';},
    mcLoan:'대출 이자가 느는 만큼',mcLoanOf:function(x){return !x.debt?'변동금리 대출이 없어요':'변동금리 대출 '+man(x.debt)+(x.own?' · 내가 적은 잔액':' · 비슷한 사람의 평균으로 어림');},
    mcP:function(x){return '평균적인 1년은 '+x.since+'년(대출금리는 통계가 시작된 '+x.loan.since+'년)부터 지금까지 매달을 시작점으로 잡고, 그 뒤 1년 동안 환율과 대출금리가 올라서 더 낸 돈을 평균한 값이에요. 내린 때는 0으로 셌어요. 가장 많이 오른 1년은 환율이 '+ym(x.won.from)+', 대출금리가 '+ym(x.loan.from)+'에 시작했어요. 돈 지수에는 평균적인 1년 금액만 들어가요.';},
    mcGuess:'변동금리 대출이 얼마인지 몰라서 같은 나이대와 집 형태의 평균 빚으로 어림했어요. 2단계에서 잔액을 적으면 그 금액으로 다시 계산해요.',
    mcSample:'지금 금액은 샘플 인물의 것이에요. 질문에 답하면 내 금액으로 바뀌어요.',
    mcNot:'환율이나 금리 때문에 일자리와 집값이 바뀌는 영향은 넣지 않았어요.',
    downT:'증시 하락장 점검',
    downP:function(hasInvest){return hasInvest?'투자하고 계시면, 급락장에서 증권사 쪽 사정으로 더 잃는 길과 증권사별 공시 숫자를 먼저 보세요.':'급락장에서 계좌가 잃는 세 가지 길과 증권사별 공시 숫자예요.';},
    insT:'보험금 점검',
    insP:function(has){return has?'보험금을 청구할 때 회사 쪽 사정으로 덜 받거나 늦게 받는 길과 보험사별 공시 숫자를 먼저 보세요.':'보험금을 받을 때 생기는 세 가지 문제와 보험사별 공시 숫자예요.';},
    fraud:function(x){return '보이스피싱 · '+x.band+(x.agency?' · '+x.agency+'경찰청 관할':'');},
        qd:{base:'이 영역의 전국 평균에서 출발해요. 내 답에 따라 아래 줄들이 예상 손해를 늘리거나 줄여요.',
      age:'나이에 따라 다치거나 아플 가능성이 달라져요.',medAge:'같은 나이대 사람들이 병원비를 얼마나 쓰는지 반영해요.',sex:'성별에 따른 통계 차이를 반영해요.',
      suicide:'같은 나이·성별의 마음건강 통계를 반영해요.',district:'사는 지역의 안전 통계(교통·화재·범죄 등)를 반영해요.',districtM2:'사는 지역의 생활안전 등급(행정안전부 지역안전지수)을 반영해요. 교통 등급은 넣지 않았어요.',regionType:'시·군·구 통계가 없어 지역 유형으로 대신했어요.',
      hazard:'사는 지역의 초미세먼지, 가까운 공장·발전소·소각장, 화재와 자연재난 피해 통계를 반영해요.',disaster:'사는 지역의 자연재난 피해 통계를 반영해요.',court:'관할 법원의 소송 통계를 반영해요.',
      law:'확정된 제도 변화로 앞으로 1년에 늘어나는 돈을 반영해요.',law2:'2단계 답까지 넣어 다시 계산했어요. 1단계에서 넣은 금액과 달라진 만큼이에요.',
      fraud:'나이대와 지역의 보이스피싱 피해 통계를 반영해요.',roadAge:'나이대별 교통사고 피해 통계를 반영해요.',medCost:'사는 지역의 의료비 수준을 반영해요.',
      injury:'같은 나이대와 성별이 사고로 입원하는 비율을 반영해요. 교통사고와 일하다 다친 사고는 빼고 셌어요.',
      occInj:'하는 일의 업종별 산업재해 통계를 반영해요.',occInj0:'지금은 일터에서 다칠 일이 없어서 일하다 다치는 위험이 빠져요.',occ:'하는 일에 따라 이 위험이 달라져요.',
      hours:'근무시간대별 일 스트레스 통계를 반영해요.',house:'함께 사는 사람에 따라 이 위험이 달라져요.',income:'소득이 많을수록 돈 위험을 버틸 힘이 커요.',
      health:'스스로 답한 건강 상태를 반영해요.',assets:'모아 둔 돈으로 몇 달을 버틸 수 있는지 반영해요.',tenure:'사는 집 형태와 보증금 보호 상태에 따른 보증금 위험을 반영해요.',
      housing:'사는 집 형태에 따른 차이를 반영해요.',invest:'투자 금액과 종류별로 값이 떨어졌던 해의 손실을 반영해요.',invest2:'연결한 투자 잔액으로 투자 손실을 다시 계산했어요.',
      macro:'환율이 올라 물건값이 비싸지거나 대출금리가 올라서 더 내는 돈이에요. 자세한 금액은 아래 ‘환율과 금리가 오르면’에 있어요.',macro2:'2단계 답을 넣어 환율과 대출금리 몫을 다시 계산했어요.',
      assets2:'연결한 잔액으로 버틸 수 있는 기간을 다시 계산했어요.',jobType:'1단계 직업 추정 대신 실제 고용 형태를 썼어요.',chronic:'1단계 건강 답 대신 만성질환 정보를 썼어요.',
      krChronic:'1단계 건강 답 대신, 만성질환 수에 따른 같은 나이대 의료비 통계를 썼어요.',krCredit:'점수대별 불량률 통계를 반영해요. 반영 몫 25%는 우리가 정한 가정이에요.',
      krJobYears:'근속 기간별 일자리 이동 통계를 반영해요. 실직만 센 통계가 아니라 근사치이고, 반영 몫 25%는 우리가 정한 가정이에요.',krCarYears:'보험 가입기간별 사고 발생률 통계를 반영해요. 운전자 기준 통계라 근사치이고, 반영 몫 25%는 우리가 정한 가정이에요.'},
    joblessQ:' 청년이 일자리를 잃으면 번아웃이 높아진다는 연구가 있어요.',
    mag:function(v){if(Math.abs(v)<2)return '거의 그대로';var p=lossPct(v);return '손해 '+(p>0?'+':'−')+Math.abs(p)+'%';},
    total:'합계',s2adj:'2단계 연결 자료로 조정',
            
                                    
    npT:function(r){return '아프면 내는 비급여 비용 · '+r;},npNat:'전국',npMine:'내 지역',npGj:'전남·광주',
    npNote:'건강보험이 적용되지 않아 내가 모두 내는 금액이에요. 병원마다 다르니 중간값으로 보여드려요. 실손보험이 있으면 일부 돌려받을 수 있어요. 이 표는 지수에 반영하지 않는 참고 정보예요.',
    npSrc:function(d){return '건강보험심사평가원 비급여진료비정보 (공공데이터포털) · 기준일 '+d;},
    srcT:'자료',model:function(v){return 'ROR Labs 위험 엔진 v'+v+' — 공공 통계로 만든 추정치이고, 지금은 검증 4단계 중 1단계예요.';},
    none:'1단계 질문으로는 아직 움직이지 않는 영역이에요. 모든 사람이 같은 출발점에서 시작하고, 반영할 자료를 준비하고 있어요.',
    sampleT:'지금 보이는 건 샘플이에요',
    who:function(a,occ){return (SHORT_SIDO[a.sido]||a.sido)+' '+a.sgg+', '+a.age+'세, '+occ+', 월 소득 '+a.income.toLocaleString('ko-KR')+'만 원';},
    sample:function(n,w){return '아직 내 답이 없어서 예시 인물('+w+')로 계산했어요. 질문 8개에 답하면 '+n+' 카드가 내 숫자로 바뀌어요.';},
    movesT:'이 위험을 움직이는 질문',
    lockedT:'내 정보가 잠겨 있어요',locked:'잠금을 열면 내 지수와 근거로 보여드려요.',
    /* what each question does in the legal area; more = the second-stage groups of ror-law.js */
    fN9:{region:'사는 곳 (관할 법원의 소송 건수, 서울은 하수도 요금)',age:'나이 (국민연금을 내는 나이)',occ:'하는 일 (연금과 건강보험을 내는 방식)',income:'월 소득 (보험료)',more:'2단계 답 (집, 집을 팔 계획, 차, 연말정산, 연금)'},
    fN:{age:'나이',sex:'성별',region:'사는 곳 (행정안전부·소방청·기후에너지환경부 등 지역 통계)',occ:'하는 일',hours:'일하는 시간',house:'함께 사는 사람',income:'월 소득',health:'요즘 건강',assets:'모아 둔 돈과 투자',housing:'사는 집'},
    start:'질문 8개로 내 지수 보기',unlock:'내 정보 열기',s2:'2단계에서 내 정보 더하기',all:'9개 영역 한눈에',back:'이전',backTo:'이전으로',backAria:'이전 화면으로 돌아가기',close:'닫기',other:'다른 위험'
  }:{
    eb:'Risk details',peak:'Share of loss',score:'Stage-1 index',sampleScore:'Sample index',scoreS2:'Index',loss:'Its yearly expected loss',
    howT:'How this % is worked out',
    how:function(n,s,p,t){return 'For each of the 9 areas we work out your expected yearly loss from your income, and the card shows its share of the total. '+'Your '+n+' index is '+s+', which is '+p+'% of your total index of '+t+'. Add up the area indices and you get the total exactly.';},
    stepsT:function(n,s){return 'How '+n+' got to '+s;},
    stepsS2:function(n,a,b){return 'Stage 1 gave '+a+'; the data you connected in stage 2 moved it to '+b+'. Below is the stage-1 working.';},
    base:'Starting point · national average',
            medAge:function(x){return 'Age · medical costs '+(x.from>=80?'80+':x.from+'s');},
        suicide:function(x){return 'Age and sex · '+(x.from>=90?'90+':x.from+'-'+(x.from+4))+' '+(x.sex==='f'?'female':'male');},
        tenure:function(x){return 'Home · '+opt(7,x.i)+(x.p!=null?' · '+L.depN[x.p]:'');},
    depN:['deposit insured','first priority','junior to a mortgage'],
        hazard:function(x){return 'Area · air, fire and natural-disaster damage';},
        disaster:function(x){return 'Area · natural-disaster damage';},
        court:function(x){return 'Area · lawsuits';},
        macro:function(x){return 'Weaker won and dearer loans · '+won0(x.loss)+' a year';},macro2:function(x){return 'Weaker won and dearer loans, recalculated · '+won0(x.loss)+' a year';},
        invest:function(x){return 'Investments · expected loss '+won0(x.loss)+' a year';},
            s2T:'What your connected data changed',
    assets2:function(x){return 'Connected balances · '+x.months+' months of cover';},invest2:function(x){return 'Connected investments · expected loss '+won0(x.loss||0);},
    credit:function(x){return 'Credit score '+x.score;},dsr:function(x){return 'Debt service '+x.dsr+'% of income';},debt:function(x){return 'Loans '+x.ratio+'x yearly income';},
    jobType:function(x){return 'Employment · '+['permanent','contract','self-employed','freelance','not working'][x.jt];},jobYears:function(x){return x.years+' years in the job';},
    visits:function(x){return x.n+' clinic visits a year';},chronic:function(x){return 'Chronic conditions · '+['none','one','two or more'][x.c];},
    healthIns:function(){return 'Health insurance';},carIns:function(){return 'Car insurance';},pension:function(x){return 'Pension '+x.monthly+' a month';},
    empIns:function(){return 'Employment insurance';},driving:function(x){return 'Driving score '+x.score;},accidents:function(x){return x.n+' accidents in 3 years';},
    steps:function(x){return x.n+' steps a day';},screen:function(x){return x.h+' h screen time a day';},owned:function(){return 'Own your home';},
    law:function(){return 'Rule changes over the next year';},law2:function(){return 'Rule changes over the next year';},noFines:function(){return 'No traffic fines: you do not drive';},
    
    age:function(x){return 'Age '+x;},sex:function(x){return 'Sex · '+(x==='f'?'female':'male');},
    occ:function(x){return 'Work · '+opt(2,x);},house:function(x){return 'Household · '+opt(3,x);},
    income:function(x){return 'Monthly income '+x.income;},health:function(x){return 'Health · '+opt(5,x);},
    assets:function(x){return 'Savings · '+x.months+' months of cover'+(x.risky?' · options/futures/crypto '+x.risky+'%':'');},
    housing:function(x){return 'Home · '+opt(7,x);},
    district:function(x){return 'Area · '+x.sido+(x.level==='district'?' '+x.sgg:' (region average)');},
    regionType:function(x){return 'Area type · '+['Seoul','Capital-area city','Metro city','Provincial city','County'][x.cat];},
    roadAge:function(x){return 'Road injuries · age '+(x.to?x.from+'-'+x.to:x.from+'+');},
        medCost:function(x){return 'Local medical spending · '+(x.level==='district'?x.sgg:'region average');},
        roadT:function(a){return 'Cost of road accidents · '+a;},
    roadP:function(m){return 'Road accidents cost Korea '+eok(m.totalWon)+' a year ('+won0(m.totalPerCap)+' per person). Counting only people hurt or killed, that is '+won0(m.natPerCap)+' per person.';},
    roadPer:function(p){return 'Per person: death '+eok(p.death)+' · serious '+man(p.serious)+' · slight '+man(p.slight)+' · minor '+man(p.reported)+'.';},
    floodT:function(a){return 'Storm and flood insurance · last 5 years · '+a;},
    floodP:function(o,all){return o.houseN.toLocaleString('en-US')+' home claims paid, '+man(o.houseN?o.houseWon/o.houseN:0)+' on average (Korea: '+all.houseN.toLocaleString('en-US')+', '+man(all.houseWon/all.houseN)+'). Only insured homes are counted, so it is not in the index.';},
    injury:function(x){return 'Age'+(x.sex==='all'?'':' and sex')+' · '+(x.to?x.from+'-'+x.to:x.from+'+')+(x.sex==='all'?'':x.sex==='f'?' female':' male');},
    occInj:function(x){return 'Work · '+opt(2,x.occ)+(x.work?'':' · no workplace exposure');},
            hours:function(x){return 'Weekly hours · '+x.band;},
            workT:function(n){return 'If you get hurt at work · '+n;},
    workP:function(x){return x.allInjured.toLocaleString('en-US')+' people had a work injury recognised in '+x.year+', '+x.allRate+' per 100 workers.'+(x.pay?' People receiving workplace-injury benefits got '+man(x.pay.perHead)+' each on average that year (KCOMWEL '+x.payYear+').':'');},
    payN:{},
    aliasNote:function(n,o){return 'Statistics for '+n+' still use the former '+o+' data.';},
    mergedNote:function(o){return 'Gwangju and Jeollanam-do merged into 전남광주통합특별시 in July 2026. Statistics here still use the former '+o+' data.';},
    hsT:function(a){return 'Accident-prone junctions · '+a;},
    hsP:function(o,m,st,sa){return 'In '+m.span.replace('~','–')+', '+o.n+' junction'+(o.n>1?'s':'')+' here had 3+ fatal or 10+ serious-injury crashes ('+st.n+' in '+sa+').'+(m.prevYear&&typeof o.prev==='number'?' The year before it was '+o.prev+'.':'');},
    hsNone:function(a,m,st,sa){return 'No junction in '+a+' was on the transport ministry crash-investigation list for '+m.span.replace('~','–')+(st&&st.n?' ('+st.n+' in '+sa+').':'.');},
    hsN:function(n,d){return n+' crashes'+(d?' · '+d+' fatal':'');},
    hsNote:'These crashes are already in the area line above (casualties per 100k people), so they are not added again. Tap a name to see it on a map.',
    hsScale:function(y){return 'Repeated major crashes ('+y+')';},
    rwT:'Expressway weather near you now',rwNote:'KMA reading from expressway CCTV images. Only nearby cameras named after your town are shown.',
    rwWx:{'현상없음':'no rain, snow or fog','비':'rain','눈':'snow','안개':'fog','약':'light','중':'','강':'heavy','화면이상':'no reading','흔들림':'no reading'},
    courtT:'How common are lawsuits?',
    courtP:function(c){var y=c.civil.firstInstance,cl=c.civil.claim2025;return Math.round(y['2025']/1e3)+'k first-instance civil cases were filed in 2025, '+(c.civil.perPerson['2025']*100).toFixed(1)+' per 100 people. '+Math.round(cl.upTo10m/cl.total*100)+'% were for 10 million won or less.';},
    insolT:'People going to court over debt',
    insolP:function(c){var r=c.insolvency.personalRehab,b=c.insolvency.personalBankruptcy;return 'Personal rehabilitation filings reached '+Math.round(r['2025']/1e3)+'k in 2025, '+(r['2025']/r['2021']).toFixed(1)+'x 2021. Personal bankruptcy: '+Math.round(b['2025']/1e3)+'k. Shown for context; not yet personalised.';},
    fraud:function(x){return 'Phone scams · '+x.band+(x.agency?' · '+x.agency:'');},
        qd:{base:'Everyone starts at the national average for this area. Each line below raises or lowers the expected loss from your answers.',
      age:'Age changes how likely you are to get hurt or ill.',medAge:'Reflects how much people your age spend on medical care.',sex:'Reflects statistical differences by sex.',
      suicide:'Reflects mental-health statistics for your age and sex.',district:'Reflects your area\'s safety statistics (traffic, fire, crime and more).',regionType:'No district statistics here, so the area type is used instead.',
      hazard:'Reflects fine dust, nearby factories, power plants and incinerators, and fire and natural-disaster losses in your area.',disaster:'Reflects natural-disaster losses in your area.',court:'Reflects lawsuit statistics for your court district.',
      fraud:'Reflects voice-phishing losses for your age group and area.',roadAge:'Reflects road-casualty statistics for your age group.',medCost:'Reflects the level of medical spending in your area.',
      injury:'Reflects how often people of your age and sex are admitted to hospital for accidents, without road crashes and work injuries.',
      occInj:'Reflects workplace-injury statistics for your industry.',occInj0:'You are not exposed to workplace accidents right now, so that part is left out.',occ:'Your work changes this risk.',
      hours:'Reflects work-stress statistics by weekly hours.',house:'Who you live with changes this risk.',income:'A higher income gives you more room to absorb money shocks.',
      health:'Reflects the health you reported.',assets:'Reflects how many months your savings would last.',tenure:'Reflects deposit risk for your type of home and how the deposit is protected.',
      housing:'Reflects differences by type of home.',invest:'Reflects what you invest and the losses each asset type has had in down years.',invest2:'Investment loss recalculated from your linked balances.',
      macro:'Reflects what you would pay more when the won weakens or loan rates rise.',macro2:'Recalculated with your second-stage answers.',
      assets2:'Savings runway recalculated from your linked balances.',jobType:'Your actual employment type replaces the stage-1 guess.',chronic:'Chronic-condition data replaces your stage-1 health answer.'},
    joblessQ:' Research finds that losing a job raises burnout among young people.',
    mag:function(v){if(Math.abs(v)<2)return 'About the same';var p=lossPct(v);return 'Loss '+(p>0?'+':'−')+Math.abs(p)+'%';},
    total:'Total',s2adj:'Adjusted by stage-2 data',
            
                                    
    npT:function(r){return 'Non-covered costs if you get ill · '+r;},npNat:'Korea',npMine:'Your area',npGj:'Jeonnam·Gwangju',
    npNote:'National health insurance does not cover these, so you pay all of it. Prices vary by hospital, so we show the median. Private medical insurance may pay part of it back. This table is for information and does not change your index.',
    npSrc:function(d){return 'HIRA non-covered price data (data.go.kr) · as of '+d;},
    srcT:'Sources',model:function(v){return 'ROR Labs risk engine v'+v+' — an estimate built from public statistics, now at stage 1 of 4 in validation.';},
    none:'Stage-1 questions do not move this area yet. Everyone starts from the same point while we prepare data for it.',
    sampleT:'This is a sample',
    who:function(a,occ){return 'age '+a.age+', '+occ+', $'+a.income.toLocaleString('en-US')+' a month';},
    sample:function(n,w){return 'You have not answered yet, so this uses a sample person ('+w+'). Answer 8 questions and the '+n+' card switches to your numbers.';},
    movesT:'Questions that move this risk',
    lockedT:'Your details are locked',locked:'Unlock to see your own index and its working.',
    fN:{age:'Age',sex:'Sex',region:'Where you live (government area statistics)',occ:'Work',hours:'Weekly hours',house:'Household',income:'Monthly income',health:'Health',assets:'Savings and investments',housing:'Home'},
    start:'Get my index in 8 questions',unlock:'Unlock my details',s2:'Add my records in stage 2',all:'All 9 areas',close:'Close',other:'Other risks'
  };
  /* which stage-1 answers can move each area */
  var MOVES={M1:['age','sex','region','health'],M2:['age','sex','region','occ'],M3:['age','region','occ'],M4:(KO?['age']:[]).concat('occ','house','income','assets','housing'),
             M5:['housing'],M6:['sex','region','age'],M7:['region'],M8:['age','sex','region','occ','hours','house'],M9:KO?['region','age','occ','income']:['region']};   /* the English page is not told of the rule changes */

  var css=document.createElement('style');
  css.textContent='.rk-top{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 4px}.rk-top div{flex:1 1 120px;background:var(--surface-2,#F6F6F6);border-radius:14px;padding:10px 12px}'+
    '.rk-top .k{font-size:12px;color:var(--muted,#5C5C66)}.rk-top .v{font-size:22px;font-weight:800;letter-spacing:-.03em}'+
    '.rk-go{display:inline-flex;margin-top:4px;align-items:center;min-height:var(--btn-h,40px);padding:0 18px;border:1px solid var(--navy,#3F39FC);border-radius:var(--radius-btn,10px);background:var(--navy-soft,#DAE0FE);color:var(--navy,#3F39FC);font-size:15px;font-weight:800;text-decoration:none}.rk-go:hover{text-decoration:underline}.rk-go:focus-visible{outline:2px solid var(--navy,#3F39FC);outline-offset:3px}'+
    '.rk-h{font-size:15px;font-weight:800;margin:18px 0 6px}.rk-p{font-size:14px;color:var(--muted,#5C5C66);line-height:1.55}'+
    '.rk-steps{list-style:none;margin:6px 0 0;padding:0;border-top:1px solid var(--line,#E4E4EA)}'+
    '.rk-steps li{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:9px 0;border-bottom:1px solid var(--line,#E4E4EA)}'+
    '.rk-steps b{font-size:14px;font-weight:700}.rk-steps .v{font-weight:800;text-align:right;font-variant-numeric:tabular-nums}'+
    '.rk-steps .v.dn{color:var(--bad,#C63B3B)}.rk-steps .v.up{color:var(--good,#1C8E5A)}'+
    '.rk-steps small{grid-column:1/-1;font-size:12px;color:var(--muted,#5C5C66);line-height:1.5}'+
    '.rk-steps li.sum{border-bottom:0}.rk-steps li.sum b,.rk-steps li.sum .v{font-size:15px}'+
    '.rk-src{margin:6px 0 0;padding-left:18px;font-size:12px;color:var(--muted,#5C5C66);display:grid;gap:4px}'+
    '.rk-np{width:100%;border-collapse:collapse;margin-top:6px;font-size:14px}.rk-np th{font-size:12px;font-weight:600;color:var(--muted,#5C5C66);text-align:right;padding:4px 0 6px}.rk-np th:first-child{text-align:left}'+
    '.rk-np td{padding:7px 0;border-top:1px solid var(--line,#E4E4EA);text-align:right;font-variant-numeric:tabular-nums}.rk-np td:first-child{text-align:left}.rk-np th+th,.rk-np td+td{padding-left:12px}.rk-np td small{display:block;font-size:11px;color:var(--muted,#5C5C66)}.rk-np td.me{font-weight:800}.rk-np td a{color:inherit;text-decoration:underline;text-decoration-color:var(--line,#C9C1EE);text-underline-offset:3px}'+
    '.rk-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.rk-chips button{border:1px solid var(--line,#E4E4EA);background:var(--surface,#fff);color:var(--ink,#141414);border-radius:var(--radius-btn,10px);padding:7px 11px;font-size:13px;font-weight:600;cursor:pointer;min-height:36px}'+
    '.rk-chips button.on{background:var(--navy,#3F39FC);border-color:var(--navy,#3F39FC);color:#fff}';
  document.head.appendChild(css);

  function won0(v){return T.curr?T.curr(v):Math.round(v).toLocaleString();}
  function eok(v){return KO?(v>=1e12?(v/1e12).toFixed(1)+'조 원':(v/1e8).toFixed(1).replace(/\.0$/,'')+'억 원'):(v>=1e12?(v/1e12).toFixed(1)+' trillion KRW':(v/1e6).toFixed(0)+'M KRW');}
  function man(v){return KO?Math.round(v/1e4).toLocaleString('ko-KR')+'만 원':(v/1e6).toFixed(1)+'M KRW';}
  /* 은/는 by the last syllable's final consonant */
  function eun(w){var c=String(w).charCodeAt(String(w).length-1);return w+(c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28?'은':'는');}
  function pct(v){return Math.round(v*1000)/10+'%';}
  function snsChg(x){var c=x&&x.change;if(typeof c!=='number'||!isFinite(c))return '';var p=Math.round(Math.abs(c)*100);return p<5?' · 평소와 비슷해요':' · 평소보다 '+p+'% '+(c>0?'늘었어요':'줄었어요');}   /* SNS steps (마음·관계): how far my own record moved */
  function payName(c){return L.payN[c]||c;}
  /* each step says what it reflects in plain words — the coefficients stay inside the engine */
  /* a district-level line for a 구 that borrows the former 구's statistics (인천 2026-07-01): say so, where the numbers are read */
  /* the 시·도 name the statistics use: a place in 전남광주통합특별시 reads its former 시·도 (merged 2026-07-01) */
  function dsOf(sido,sgg){return E.dataSido?E.dataSido(sido,sgg):sido;}
  function aliasNote(x){
    if(!x||x.level!=='district'||!x.sido||!x.sgg||!E.KR_ALIAS)return '';
    var old=E.KR_ALIAS[x.sido+'|'+x.sgg];
    if(old)return L.aliasNote(x.sgg,old);
    var ds=dsOf(x.sido,x.sgg);
    return ds!==x.sido?L.mergedNote(ds):'';
  }
  function detail(k,s){
    var Q=L.qd||{};
    if(s.x&&s.x.own===true)return (s.x.over===true&&s.f==='snsUse'?L.snsOver:L.snsOwn)||'';   /* SNS steps come from the person's own record, not a public statistic */
    if(s.f==='occInj'&&s.x&&!s.x.work)return Q.occInj0||'';
    if(k==='M2'&&s.f==='district'&&Q.districtM2)return Q.districtM2;
    var t=Q[s.f]||'';
    if(s.f==='occ'&&k==='M8'&&s.x===13)t+=L.joblessQ;
    return t;
  }
  /* 자료: agency names only, each once (the values themselves come from the server without table ids or figures) */
  var AGENCY=[['국가데이터처','Statistics Korea'],['통계청','Statistics Korea','국가데이터처'],['근로복지공단','Korea Workers’ Compensation & Welfare Service'],
    ['질병관리청','Korea Disease Control and Prevention Agency'],['도로교통공단','Korea Road Traffic Authority'],['주택도시보증공사','Korea Housing & Urban Guarantee Corporation'],
    ['소방청','National Fire Agency'],['검찰청','Supreme Prosecutors’ Office'],['행정안전부','Ministry of the Interior and Safety'],['국민건강보험공단','National Health Insurance Service'],
    ['법원행정처','National Court Administration'],['한국거래소','Korea Exchange'],['업비트','Upbit'],['금융감독원','Financial Supervisory Service'],['경찰청','Korean National Police Agency'],
    ['고용노동부','Ministry of Employment and Labor'],['한국산업안전보건공단','Korea Occupational Safety and Health Agency'],['국토교통부','Ministry of Land, Infrastructure and Transport'],
    ['건강보험심사평가원','Health Insurance Review and Assessment Service'],['기상청','Korea Meteorological Administration'],['보험개발원','Korea Insurance Development Institute'],['중앙재난안전대책본부','Central Disaster and Safety Countermeasures Headquarters'],['기후에너지환경부','Ministry of Climate, Energy and Environment'],['WHO','World Health Organization'],['한국국토정보공사','Korea Land and Geospatial Informatix Corporation'],['KDI국제정책대학원','KDI School of Public Policy and Management'],
    ['통계개발원','Statistics Research Institute'],['한국은행','Bank of Korea'],['국제통화기금','International Monetary Fund']];
  function sourcesFor(k,trace,trace2,country){
    var seen={},out=[];
    function add(t){t=String(t||'');AGENCY.map(function(a){return[t.indexOf(a[0]),a];}).filter(function(x){return x[0]>-1;}).sort(function(a,b){return a[0]-b[0];})
      .forEach(function(x){var ko=x[1][2]||x[1][0],n=KO?ko:(AGENCY.filter(function(a){return a[0]===ko;})[0]||x[1])[1];if(!seen[n]){seen[n]=1;out.push(n);}});}
    var used=function(f){return (trace||[]).some(function(s){return s.f===f;});};
    (E.sources?E.sources(k,trace,trace2,country):[]).forEach(add);
    if(KO)(trace2||[]).forEach(function(s){var o=s.x&&s.x.org,n=out.length;if(!o)return;add(o);if(out.length===n&&!AGENCY.some(function(a){return o.indexOf(a[0])>-1;})&&!seen[o]){seen[o]=1;out.push(o);}});   /* second-stage statistics carry their publisher */
    if(used('hours'))add('KDI국제정책대학원');
    if(k==='M8'&&(trace||[]).some(function(s){return s.f==='occ'&&s.x===13;}))add('통계개발원');
    if(k==='M7'&&window.RORFacts)add(RORFacts.flood.source);
    if(k==='M3'&&window.RORHotspot)add(RORHotspot.meta.source);
    if(k==='M3')add('기상청');
    if((k==='M9'||k==='M4')&&window.RORFacts)add(RORFacts.court.source);
    if(k==='M1'&&window.RORNpay)add('건강보험심사평가원');
    out.push(L.model(E.VERSION));
    return out;
  }

  /* health only: what common non-covered care costs in the user's 시·도 (HIRA medians) — information, not scored */
  var SHORT_SIDO={'서울특별시':'서울','부산광역시':'부산','대구광역시':'대구','인천광역시':'인천','광주광역시':'광주','전남광주통합특별시':'광주특별시','대전광역시':'대전','울산광역시':'울산','세종특별자치시':'세종','경기도':'경기','강원특별자치도':'강원','충청북도':'충북','충청남도':'충남','전북특별자치도':'전북','전라남도':'전남','경상북도':'경북','경상남도':'경남','제주특별자치도':'제주'};
  function npaySection(body,st){
    var NP=window.RORNpay,sido=st&&st.s1&&!st.locked?dsOf(st.s1.sido,st.s1.sgg):null;
    var area=sido?((sido==='광주광역시'||sido==='전남광주통합특별시')&&NP.meta.mergedGwangju?L.npGj:(SHORT_SIDO[sido]||sido)):null;
    body.appendChild(el('div','rk-h',esc(L.npT(area||L.npNat))));
    var won=function(v){return v==null?'—':(T.curr?T.curr(v):v.toLocaleString());};
    var tb=el('table','rk-np');
    tb.innerHTML='<tr><th></th>'+(area?'<th>'+esc(L.npMine)+'</th>':'')+'<th>'+esc(L.npNat)+'</th></tr>';
    NP.items.forEach(function(i){
      var mine=sido?i.sido[sido]:null;
      tb.appendChild(el('tr','','<td>'+esc(KO?i.ko:i.en)+'<small>'+esc(KO?i.unitKo:i.unitEn)+'</small></td>'+
        (area?'<td class="me">'+esc(mine!=null?won(mine):L.npNat)+'</td>':'')+'<td'+(area?'':' class="me"')+'>'+esc(won(i.all.mid))+'</td>'));
    });
    body.appendChild(tb);
    body.appendChild(el('p','rk-p',esc(L.npNote)));
  }
  /* 기상청 weatherNm like "비/약", "안개,비/강", "현상없음" → plain words */
  function wxText(w){
    return String(w||'').split(',').map(function(part){var a=part.split('/'),base=L.rwWx[a[0]]!=null?L.rwWx[a[0]]:a[0],lv=a[1]!=null?L.rwWx[a[1]]:'';
      return (lv?lv+' ':'')+base;}).join(' · ');
  }
  function roadWeather(body,sido,sgg){
    if(!sido||!sgg||!window.fetch)return;
    var box=el('div','');body.appendChild(box);
    fetch('/api/road-weather?sido='+encodeURIComponent(sido)+'&sgg='+encodeURIComponent(sgg)).then(function(r){return r.json();}).then(function(j){
      if(!j||!j.ok||!j.items||!j.items.length)return;
      box.appendChild(el('div','rk-h',esc(L.rwT)));
      var tb=el('table','rk-np');
      j.items.forEach(function(it){var t=String(it.time||'');
        tb.appendChild(el('tr','','<td>'+esc(it.name)+'<small>'+esc(it.road||'')+'</small></td><td class="me">'+esc(wxText(it.weather))+'<small>'+esc(t.slice(0,2)+':'+t.slice(2,4))+'</small></td>'));});
      box.appendChild(tb);box.appendChild(el('p','rk-p',esc(L.rwNote)));
    }).catch(function(){});
  }
  /* 국토교통부 사고누적지점 in the user's district (information only; the casualty rate is already scored) */
  function hotspotSection(body,sido,sgg){
    var H=window.RORHotspot;if(!H||!sido)return;
    var key=sido+'|'+(sido==='세종특별자치시'?'':(sgg||''));if(!sgg&&sido!=='세종특별자치시')return;
    var ds=dsOf(sido,sgg),o=H.d[key]||(E.districtKey&&sgg?H.d[E.districtKey(sido,sgg)]:null),sa=SHORT_SIDO[ds]||ds,a=sgg||sa,stt=H.sido[ds];
    body.appendChild(el('div','rk-h',esc(L.hsT(a))));
    var map=function(p){return KO?'https://map.kakao.com/link/map/'+encodeURIComponent(p[0])+','+p[4]+','+p[5]:'https://www.openstreetmap.org/?mlat='+p[4]+'&mlon='+p[5]+'#map=18/'+p[4]+'/'+p[5];};
    var rows=function(list,tag){var tb=el('table','rk-np');list.forEach(function(p){
      tb.appendChild(el('tr','','<td><a href="'+esc(map(p))+'" target="_blank" rel="noopener">'+esc(p[0])+'</a>'+(tag&&p[3]?'<small>'+esc(p[3])+'</small>':'')+'</td><td class="me">'+esc(L.hsN(p[1],p[2]))+'</td>'));});return tb;};
    if(!o||!o.n){body.appendChild(el('p','rk-p',esc(L.hsNone(a,H.meta,stt,sa))));}
    else{body.appendChild(el('p','rk-p',esc(L.hsP(o,H.meta,stt,sa))));body.appendChild(rows(o.top));}
    if(o&&o.scale&&o.scale.length){body.appendChild(el('div','rk-h',esc(L.hsScale(H.meta.scale.year))));body.appendChild(rows(o.scale,true));}
    if(o&&o.n)body.appendChild(el('p','rk-p',esc(L.hsNote)));
  }
  /* 200808 → 2008년 8월 */
  function ym(v){v=String(v);return v.slice(0,4)+'년 '+(+v.slice(4))+'월';}
  /* what a weaker won and dearer loans cost this person (r.macro, api/engine.js macroEffect): a usual year, which is in the
     index, and the year they rose most, which is not. Korean page only; an older saved model has no such numbers */
  function macroSection(body,r){
    var x=KO&&r.macro;if(!x||!x.won||!x.loan)return;
    var line=function(name,of,p){return '<tr><td>'+esc(name)+'<small>'+esc(of)+'</small></td><td class="me">'+esc(won0(p.loss))+'</td><td>'+esc(won0(p.worst))+'</td></tr>';};
    body.appendChild(el('div','rk-h',esc(L.mcT)));
    if(!r.stage)body.appendChild(el('p','rk-p',esc(L.mcSample)));
    body.appendChild(el('table','rk-np','<tr><th></th><th>'+esc(L.mcYear)+'</th><th>'+esc(L.mcWorst)+'</th></tr>'+line(L.mcWon,L.mcWonOf(x.won),x.won)+line(L.mcLoan,L.mcLoanOf(x.loan),x.loan)));
    body.appendChild(el('p','rk-p',esc(L.mcP(x))));
    if(r.stage&&!x.loan.own)body.appendChild(el('p','rk-p',esc(L.mcGuess)));
    body.appendChild(el('p','rk-p',esc(L.mcNot)));
  }
  /* reference figures per area (information only) */
  function factSections(k,body,st){
    var sido=st&&st.s1&&!st.locked?dsOf(st.s1.sido,st.s1.sgg):null,area=sido?(SHORT_SIDO[sido]||sido):null;
    var add=function(h,p){body.appendChild(el('div','rk-h',esc(h)));body.appendChild(el('p','rk-p',esc(p)));};
    var RF=k==='M3'&&E.facts&&E.facts('road');
    if(RF){add(L.roadT(L.npNat),L.roadP(RF));if(RF.perCasualty)body.appendChild(el('p','rk-p',esc(L.roadPer(RF.perCasualty))));}
    if(k==='M3'&&st&&st.s1&&!st.locked)hotspotSection(body,st.s1.sido,st.s1.sgg);
    if(k==='M3'&&st&&st.s1&&!st.locked)roadWeather(body,st.s1.sido,st.s1.sgg);
    if(k==='M2'&&st&&st.s1&&!st.locked&&E.facts&&st.s1.country!=='US'){var wf=E.facts('work',st.s1.occ);if(wf)add(L.workT(opt(2,st.s1.occ)),L.workP(wf));}
    if(k==='M7'&&window.RORFacts){var F=RORFacts.flood,mineF=sido&&F.sido[sido];add(L.floodT(mineF?area:L.npNat),L.floodP(mineF||F.all,F.all));}
    if(k==='M9'&&KO&&window.RORFacts&&RORFacts.fines)add(L.fineT,L.fineP(RORFacts.fines));
    if(k==='M9'&&window.RORFacts)add(L.courtT,L.courtP(RORFacts.court));
    if(k==='M4'&&window.RORFacts)add(L.insolT,L.insolP(RORFacts.court));
    if(k==='M4'&&KO){var inv=+((st&&st.s2&&st.s2.invest)||0)>0||+((st&&st.s1&&st.s1.assets&&st.s1.assets.stock)||0)>0;add(L.downT,L.downP(inv));body.appendChild(el('p','rk-p','<a class="rk-go" href="/downturn.html">증시 하락장 점검 보기 →</a>'));}   /* Korean site only: KOFIA numbers, no ranking */
    if(k==='M1'&&KO){add(L.insT,L.insP(!!(st&&st.s2&&st.s2.healthIns)));body.appendChild(el('p','rk-p','<a class="rk-go" href="/insurance.html">보험금 점검 보기 →</a>'));}   /* Korean site only: insurer disclosures, no ranking */
    if(k==='M3'&&KO){add(L.insT,L.insP(!!(st&&st.s2&&st.s2.carIns)));body.appendChild(el('p','rk-p','<a class="rk-go" href="/insurance.html#auto">자동차보험 보험금 점검 보기 →</a>'));}
  }
  /* each rule change with its amount, day and law (ror-law.js, Korean page only). Without that file, or with an older saved
     model that has no rules, the screen goes on as it was. Before any answer, or while locked, r is the sample person's:
     the section says so, and there is no form to open yet. true: the section was drawn */
  function lawSection(body,r,st){
    var U=KO&&window.RORLawUI,SEEN='ror-law-seen',info=U&&U.section&&E.lawInfo?E.lawInfo():null;if(!info)return false;
    var won=function(v){return Math.round(v).toLocaleString('ko-KR')+'원';};
    if(!r.stage)return U.section(body,r,info,{el:el,won:won,s1:_.exampleAnswers(),s2:null,sample:sampleWho(),month:E.month()});
    var first=U.widened(_.sealed?_.sealed.get('hist'):null,_.ls(SEEN));
    var drawn=U.section(body,r,info,{el:el,won:won,openForm:lawForm,s1:st.s1,s2:st.s2,first:first});
    if(drawn&&first)_.ls(SEEN,true);
    return drawn;
  }
  /* who the numbers on the page belong to before any answer */
  function sampleWho(){var a=_.exampleAnswers();return L.who(a,opt(2,a.occ));}
  /* the second-stage form, with the group of this question in view */
  function lawForm(field){
    _.open(function(m){m.appendChild(el('div','ob-body'));_.renderForm(m);});
    var x=document.getElementById('lw-'+field),g=x&&x.closest('.ob-grp');if(!g)return;
    g.scrollIntoView({block:'start'});x.focus({preventScroll:true});
  }
  /* the screens before this one, as functions that show them again: the overall screen first when it was opened from there,
     then the areas looked at. Korean page only, as the overall screen is. */
  function goBack(m){var last=m._trail.pop();if(!last)return false;last();return true;}
  function show(k,m,top){m.innerHTML='';m.appendChild(m._x);build(k,m);var h=m.querySelector('.ob-q');if(h)h.focus({preventScroll:true});m.scrollTop=top||0;}
  function toArea(q,k,m){
    if(q!==k&&KO){var top=m.scrollTop;m._trail.push(function(){show(k,m,top);});}
    show(q,m);
  }
  function build(k,m){
    if(m._trail.length){var bk=el('button','ob-bk','← '+L.back);bk.type='button';bk.setAttribute('aria-label',L.backAria);bk.onclick=function(){goBack(m);};m.appendChild(bk);}
    var r=_.cur(),st=_.state||{},name=(T.mods&&T.mods[k])||k;
    var share=(r.shares&&r.shares[k])||0,pct=Math.round(share*100);
    var score=fx1(r.mi&&r.mi[k]);                       /* the number the user sees: this area's index */
    var body=el('div','ob-body');
    body.appendChild(el('div',KO?'ob-eb lg':'ob-eb',esc(L.eb)));
    var h3=el('h3','ob-q',esc(name)+' · '+pct+'%');h3.setAttribute('tabindex','-1');body.appendChild(h3);
    var top=el('div','rk-top');
    top.innerHTML='<div><div class="k">'+esc(r.stage===2?L.scoreS2:r.stage?L.score:L.sampleScore)+'</div><div class="v">'+score+'</div></div>'+
      '<div><div class="k">'+esc(L.peak)+'</div><div class="v">'+pct+'%</div></div>'+
      '<div><div class="k">'+esc(L.loss)+'</div><div class="v">'+esc(T.curr?T.curr(r.el*share):Math.round(r.el*share))+'</div></div>';
    body.appendChild(top);
    var lawDrawn=k==='M9'&&lawSection(body,r,st);

    body.appendChild(el('div','rk-h',esc(L.howT)));
    body.appendChild(el('p','rk-p',esc(L.how(name,score,pct,Math.round(r.idx||0)))));
    if(k==='M2'&&KO){body.appendChild(el('div','rk-h',esc(L.accT)));body.appendChild(el('p','rk-p',esc(L.accP)));}

    var trace=r.trace&&r.trace[k];
    if(!r.stage){                                             /* sample, or details locked */
      var locked=st.locked&&st.vault;
      body.appendChild(el('div','rk-h',esc(locked?L.lockedT:L.sampleT)));
      body.appendChild(el('p','rk-p',esc(locked?L.locked:L.sample(name,sampleWho()))));
      body.appendChild(el('div','rk-h',esc(L.movesT)));
      if(MOVES[k].length){var ul=el('ul','rk-src');var own=lawDrawn&&L.fN9;MOVES[k].concat(own?['more']:[]).forEach(function(f){ul.appendChild(el('li','',esc((own||L.fN)[f])));});body.appendChild(ul);}
      else body.appendChild(el('p','rk-p',esc(L.none)));
    } else {
      var s1=r.stage===2&&r.m1?fx1(idxAt(r,k,r.m1[k])):score;
      body.appendChild(el('div','rk-h',esc(L.stepsT(name,s1))));
      if(r.stage===2&&r.m1)body.appendChild(el('p','rk-p',esc(L.stepsS2(name,fx1(idxAt(r,k,r.m1[k])),score))));
      var ol=el('ol','rk-steps'),at=0,lines=0;
      (trace||[{f:'base',v:E.BASE[k]}]).forEach(function(s){
        var mv=moved(s,at);at+=s.v;if(isLaw(s)&&!mv)return;lines++;
        var label=s.f==='base'?L.base:(L[s.f]?L[s.f](s.x):s.f);
        /* the base line is this area's starting index; every other line is what that step did to the loss */
        var v=s.f==='base'?fx1(startIdx(r,k)):L.mag(mv),cls=s.f==='base'||Math.abs(mv)<2?'':(mv<0?' dn':' up');
        var d=detail(k,s);
        var li=el('li','','<b>'+esc(label)+'</b><span class="v'+cls+'">'+esc(v)+'</span>'+(d?'<small>'+esc(d)+'</small>':''));
        var an=aliasNote(s.x);if(an){var sm=el('small','rk-alias','');sm.textContent=an;li.appendChild(sm);}   /* names go in as text, never as markup */
        ol.appendChild(li);
      });
      var t2=r.stage===2&&r.trace2&&r.trace2[k];
      if(t2)t2=t2.map(function(s){var mv=moved(s,at);at+=s.v;return {f:s.f,x:s.x,v:mv};}).filter(function(s){return !isLaw(s)||s.v;});
      if(t2&&t2.length){ol.appendChild(el('li','sum','<b>'+esc(L.s2T)+'</b><span class="v"></span>'));
        t2.forEach(function(s){var lb=L[s.f]?L[s.f](s.x||{}):s.f,d2=detail(k,s);ol.appendChild(el('li','','<b>'+esc(lb)+'</b><span class="v'+(Math.abs(s.v)<2?'':s.v<0?' dn':' up')+'">'+esc(L.mag(s.v))+'</span>'+(d2?'<small>'+esc(d2)+'</small>':'')));});}
      else if(r.stage===2&&r.m1){var dv=r.m[k]-r.m1[k];if(dv)ol.appendChild(el('li','','<b>'+esc(L.s2adj)+'</b><span class="v'+(Math.abs(dv)<2?'':dv<0?' dn':' up')+'">'+esc(L.mag(dv))+'</span>'));}
      ol.appendChild(el('li','sum','<b>'+esc(L.total)+'</b><span class="v">'+score+'</span>'));
      body.appendChild(ol);
      if((!trace||lines<2)&&!(k==='M9'&&r.law))body.appendChild(el('p','rk-p',esc(L.none)));
    }

    if(k==='M1'&&window.RORNpay)npaySection(body,st);
    if(k==='M4')macroSection(body,r);
    factSections(k,body,st);
    if(k==='M8'&&KO&&window.RORMind&&window.RORMind.card)window.RORMind.card(body);   /* 내 SNS 기록 (ror-mind-ui.js) */

    var ab=window.RORActions?window.RORActions.areaBlock(k):null;if(ab)body.appendChild(ab);
    var cb=window.RORCare?window.RORCare.block(k):null;if(cb)body.appendChild(cb);   /* a painting and one calming thing to try (ror-care.js) */
    body.appendChild(el('div','rk-h',esc(L.srcT)));
    var src=el('ul','rk-src');sourcesFor(k,trace,r.trace2&&r.trace2[k],KO&&!(st.s1&&st.s1.country==='US')?'KR':'US').forEach(function(t){src.appendChild(el('li','',esc(t)));});body.appendChild(src);

    body.appendChild(el('div','rk-h',esc(L.other)));
    var chips=el('div','rk-chips');
    KEYS.forEach(function(q){var b=el('button',q===k?'on':'',esc((T.mods&&T.mods[q])||q)+' '+Math.round(((r.shares||{})[q]||0)*100)+'%');b.type='button';
      b.onclick=function(){toArea(q,k,m);};chips.appendChild(b);});
    body.appendChild(chips);

    var ft=el('div','ob-ft');ft.style.justifyContent='center';ft.style.flexWrap='wrap';
    function btn(txt,cls,fn){var b=el('button','ob-b '+cls,esc(txt));b.type='button';b.onclick=fn;ft.appendChild(b);}
    if(!r.stage){if(st.locked&&st.vault)btn(L.unlock,'pri',R.openUnlock);else btn(L.start,'pri',R.openOnboard);}
    else if(r.stage===1&&R.openStage2)btn(L.s2,'pri',R.openStage2);
    var toTotal=m._fromTotal&&m._trail.length===1;   /* the screen before is the overall one: one button for one place */
    if(m._trail.length)btn(L.backTo,'gh',function(){goBack(m);});
    if(!toTotal&&(R.openTotal||R.openWhy))btn(L.all,'gh',function(){(R.openTotal||R.openWhy)();});   /* the overall screen (ror-total.js, Korean page, loaded after this file) */
    btn(L.close,'gh',function(){_.close();});
    body.appendChild(ft);m.appendChild(body);
    /* a page opened from here (.rk-go) leads back to this sheet: the history entry remembers which one it was */
    [].forEach.call(body.querySelectorAll('.rk-go'),function(a){a.onclick=function(){try{history.replaceState(m._fromTotal?{ror:1,risk:k,total:1}:{ror:1,risk:k},'');}catch(e){}};});
  }

  /* the name of one step of the engine's record, as this page writes it; ror-ask.js uses it for its reasons */
  R.stepLabel=function(s){try{var x=s.x==null?{}:s.x,S2=(R._&&R._.T&&R._.T.s2Lbl)||{};return s.f==='base'?L.base:L[s.f]?L[s.f](x):S2[s.f]?S2[s.f](x):s.f;}catch(e){return s.f;}};
  R._aliasNote=aliasNote;   /* test hook */
  R._hsP=function(o,m,st,sa){return L.hsP(o,m,st,sa);};   /* test hook: the hotspot sentence */
  /* back: shows the screen this one was opened from (given by ror-total.js only) */
  R.openRisk=function(k,back){
    if(KEYS.indexOf(k)<0)k='M1';
    var from=KO&&typeof back==='function'?back:null;
    _.open(function(m){m._x=m.querySelector('.ob-x');m._trail=from?[from]:[];m._fromTotal=!!from;m._onBack=function(){return goBack(m);};build(k,m);});
  };
  var left=window.history&&history.state||{};
  if(KEYS.indexOf(left.risk)>=0)setTimeout(function(){R.openRisk(left.risk,left.total&&function(){R.openTotal();});},0);
})();
