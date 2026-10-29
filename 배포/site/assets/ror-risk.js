/* ROR Labs — 위험 영역 상세 (행성 이름표를 누르면 열림).
   1) 행성 %가 어떻게 나왔는지  2) 이 영역의 1단계 점수  3) 그 점수를 만든 단계별 근거와 자료.
   근거는 엔진이 stage1에서 기록한 trace(더한 값 그대로)와 엔진 표(TABLES), 지역 통계(RORRegion)에서 온다.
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

  var L=KO?{
    eb:'행성 자세히',peak:'행성 크기',score:'1단계 점수',sampleScore:'샘플 점수',scoreS2:'점수',loss:'이 위험의 1년 예상 손해',
    howT:'이 %는 이렇게 나왔어요',
    how:function(n,w,s,p){return '9개 영역마다 "전국 1인당 연 손해 × 2^((500 − 점수) ÷ 100)"를 내 연 소득에 맞춰 1년 예상 손해로 바꾸고, 전체에서 차지하는 비율을 행성 크기로 썼어요. '+eun(n)+' 전국 손해 비중 '+w+'%, 점수 '+s+'점이라 '+p+'%예요. 점수가 100점 내려가면 손해가 두 배가 돼요.';},
    stepsT:function(n,s){return n+' '+s+'점은 이렇게 나왔어요';},
    stepsS2:function(n,a,b){return '1단계 '+a+'점에 2단계 연결 자료를 더해 '+b+'점이 됐어요. 아래는 1단계 계산이에요.';},
    base:'출발점 · 전국 평균',
    baseD:function(c){return c?'우리나라 성인 1명이 이 위험으로 1년에 잃는 돈은 평균 '+won0(c.perAdult)+'이에요 ('+L.qN[c.quality]+'). 이 평균을 500점으로 두고, 내 연 소득에 맞춰 손해 금액을 계산해요.':'모든 사람이 같은 점수에서 시작해요 (모델 기본값).';},
    qN:{official:'공식 통계',survey:'가계 조사',news:'공공기관 발표 인용',proxy:'가장 가까운 통계로 대신 계산',narrow:'진료비만 셈, 실제보다 작게 잡힘',assumption:'가정이 들어간 추정'},
    medAge:function(x){return '나이 · 의료비 '+(x.from>=80?'80세 이상':x.from===10?'10대':x.from+'대');},
    medAgeD:function(x){return '이 나이대 1인당 진료비는 성인 평균의 '+x.rr+'배예요 (건보공단 지역별의료이용통계). 건강 손해가 그만큼 커지거나 작아져요.';},
    suicide:function(x){return '나이·성별 · '+(x.from>=90?'90세 이상':x.from+'~'+(x.from+4)+'세')+' '+(x.sex==='f'?'여성':'남성');},
    suicideD:function(x){return '사망원인통계('+x.year+')에서 이 나이·성별의 자살률은 성인 평균(10만 명당 '+x.adultRate+'명)의 '+x.rr+'배예요. 마음 위험의 절반을 이 차이로 봐요.';},
    tenure:function(x){return '사는 집 · '+opt(7,x.i)+(x.p!=null?' · '+L.depN[x.p]:(x.i===1||x.i===2?' · 보증금 보호 모름':''));},
    depN:['보증보험 가입','1순위','선순위 대출·깡통 위험'],
    tenureD:function(x){var t='끝내 못 돌려받은 전세보증금(HUG 미회수)이 집 손해의 '+pct(x.s)+'예요. 보증금 크기대로 나누면 '+opt(7,x.i)+'는 성인 평균의 '+x.rr0+'배예요 (자가 0, 보증부 월세는 전세의 30%, 월세는 5%로 가정).';
      if(x.p!=null)t+=' '+['보증보험에 가입했으면','1순위면','선순위 대출이 있거나 깡통 위험이면'][x.p]+' 떼였을 때 실제로 잃는 몫이 전세 평균의 '+x.k+'배라서 ×'+x.rr+'예요.'+(x.p===1?' 1순위는 경매 배당에서 보증금을 먼저 받아요.':x.p===0?' 보증기관이 대신 돌려줘요.':'');
      else if(x.i===1||x.i===2)t+=' 보증금 보호 상태를 알려주면 정확해져요. 1순위면 평균 수준, 보증보험이면 훨씬 안전하게 계산돼요.';
      return t+(x.raw!==x.v?' 한 단계가 너무 커지지 않게 ±200점에서 잘랐어요.':'');},
    hazard:function(x){return '사는 곳 · 화재·자연재난 피해 · '+(x.level==='district'&&x.sgg?x.sgg:(SHORT_SIDO[x.sido]||x.sido));},
    hazardD:function(x){var t='';
      if(x.fire)t+=x.years+'년 이 지역 화재 재산피해는 1인당 연 '+won0(x.fire.perCap)+'로 전국('+won0(x.natFire)+')의 '+x.rrFraw+'배예요'+(x.rrF!==x.rrFraw?' (한쪽으로 치우친 값이라 '+x.rrF+'배로 잘랐어요)':'')+'. 5년 동안 화재 '+x.fire.n.toLocaleString('ko-KR')+'건, 사망 '+x.fire.dead+'명, 부상 '+x.fire.inj+'명이 있었어요 (소방청). ';
      t+='자연재난 사유시설 피해는 '+(SHORT_SIDO[x.sido]||x.sido)+' 기준 전국의 '+x.rrD+'배예요 (행정안전부). 재해 손해는 화재가 '+pct(1-x.sD)+', 자연재난이 '+pct(x.sD)+'라서 둘을 그 비율로 섞으면 ×'+x.factor+'예요.';
      return t;},
    disaster:function(x){return '사는 곳 · 자연재난 피해 · '+(SHORT_SIDO[x.sido]||x.sido);},
    disasterD:function(x){return '최근 5년 자연재난 사유시설 피해가 1인당 전국의 '+x.rr+'배예요 (행정안전부). 재해 손해 중 자연재난 몫('+pct(x.s)+')만큼 반영해요.';},
    court:function(x){return '사는 곳 · 소송 건수 · '+(x.part?(x.part==='north'?'의정부지법 관할':'수원지법 관할'):(SHORT_SIDO[x.sido]||x.sido));},
    courtD:function(x){return '관할 법원의 인구 대비 1심 본안사건이 전국의 '+x.rr+'배예요 (2026 사법연감, 2025년). 법 위험의 절반을 지역 차이로 봐요.'+(x.sido==='서울특별시'?' 서울은 서울행정·회생법원 사건이 함께 잡혀 높게 나와요.':'');},
    invest:function(x){return '투자 · 1년 예상 손실 '+won0(x.loss);},
    investD:function(x){var I=(E.CAL||{}).invest||{};return x.items.map(function(i){return L.invN[i.k]+' '+man(i.won)+' × '+pct(i.rate)+' = '+man(i.loss);}).join(' · ')+'. 합계를 내 돈 위험(투자 전 연 '+won0(x.before)+')에 더했어요. 손실률은 떨어진 해의 손실을 해마다 평균 낸 값이에요: 주식은 코스피 '+(I.stock?I.stock.years:'')+', 코인은 비트코인 '+(I.coin?I.coin.years:'')+', 옵션·선물은 증거금 10%(10배)로 계산했어요. 예·적금은 예금자보호로 0이에요.';},
    invN:{dep:'예·적금',stock:'주식',deriv:'옵션·선물',coin:'코인'},
    s2T:'2단계 연결 자료로 바뀐 점',
    assets2:function(x){return '연결한 잔액 · 비상자금 '+x.months+'개월치';},invest2:function(x){return '연결한 투자 잔액 · 1년 예상 손실 '+won0(x.loss||0);},
    credit:function(x){return '신용점수 '+x.score;},dsr:function(x){return '소득 대비 원리금 '+x.dsr+'%';},debt:function(x){return '대출이 연 소득의 '+x.ratio+'배';},
    jobType:function(x){return '고용 형태 · '+['정규직','계약직','자영업','프리랜서','무직'][x.jt];},jobYears:function(x){return '근속 '+x.years+'년';},
    visits:function(x){return '병원 방문 연 '+x.n+'회';},chronic:function(x){return '만성질환 · '+['없음','1개','2개 이상'][x.c];},
    healthIns:function(){return '실손·건강보험 가입';},carIns:function(){return '자동차·운전자보험 가입';},pension:function(x){return '연금 월 '+x.monthly+'만 원';},
    empIns:function(){return '고용보험 가입';},driving:function(x){return '운전점수 '+x.score;},accidents:function(x){return '최근 3년 사고 '+x.n+'건';},
    steps:function(x){return '하루 '+x.n.toLocaleString('ko-KR')+'걸음';},screen:function(x){return '스마트폰 하루 '+x.h+'시간';},owned:function(){return '사는 집 소유(등기)';},
    jobTypeD:function(x){return '1단계 직업 표의 돈 칸('+sgn(x.replaced)+')을 대신해요.';},chronicD:function(x){return '1단계에서 스스로 답한 건강('+sgn(x.replaced)+')을 대신해요.';},
    age:function(x){return '나이 '+x+'세';},sex:function(x){return '성별 · '+(x==='f'?'여성':'남성');},
    occ:function(x){return '하는 일 · '+opt(2,x);},house:function(x){return '함께 사는 사람 · '+opt(3,x);},
    income:function(x){return '월 소득 '+x.income.toLocaleString('ko-KR')+'만 원';},health:function(x){return '요즘 건강 · '+opt(5,x);},
    assets:function(x){return '모아 둔 돈 · 비상자금 '+x.months+'개월치'+(x.risky?' · 옵션·선물·코인 '+x.risky+'%':'');},
    housing:function(x){return '사는 집 · '+opt(7,x);},
    district:function(x){return '사는 곳 · '+x.sido+(x.level==='district'?' '+x.sgg:' (시·도 평균)');},
    regionType:function(x){return '사는 곳 유형 · '+['서울','수도권 시·구','광역시·세종·특례시','도의 시','군'][x.cat];},
    roadAge:function(x){return '교통사고 피해 · '+(x.to?x.from+'~'+x.to+'세':x.from+'세 이상');},
    roadAgeD:function(x){return '교통사고로 다치거나 숨지는 비용이 전국 1인당 연 '+won0(x.perCap)+' (도로교통공단 '+x.year+')이고, 내 나이대는 ×'+x.rr+'예요. 사상자 비용은 전체 교통사고 비용의 '+Math.round(x.s*100)+'%라서 그 몫만 반영해요. 지역 차이는 위의 사는 곳 줄에 이미 들어 있어요.';},
    medCost:function(x){return '지역 의료비 수준 · '+(x.level==='district'?x.sgg:'시·도 평균');},
    medCostD:function(x){return '나이 구성을 감안하면 이 지역 사람들의 진료비가 전국의 '+x.i+'배예요 ('+x.year+'). 의료비 차이의 절반만 건강 위험으로 봐요. 나머지는 병원이 가까워서 더 다니는 차이일 수 있어요.'+(x.used!==x.i?' 극단값이라 '+x.used+'배로 잘랐어요.':'');},
    roadT:function(a){return '교통사고 비용 · '+a;},
    roadP:function(m,mine,natCas,a){return '교통사고로 우리나라가 1년에 치르는 비용은 '+eok(m.totalWon)+' (1인당 '+won0(m.totalPerCap)+')이에요. 다치거나 숨진 사람의 비용만 보면 전국 1인당 연 '+won0(natCas)+'이에요.'+(mine?' '+a+'에서는 '+won0(mine)+'이에요.':'');},
    roadPer:function(p){return '한 사람당 비용: 사망 '+eok(p.death)+' · 중상 '+man(p.serious)+' · 경상 '+man(p.slight)+' · 부상신고 '+man(p.reported)+'.';},
    floodT:function(a){return '풍수해 보험금 · 최근 5년 · '+a;},
    floodP:function(o,all){return '주택 피해로 보험금을 받은 건 '+o.houseN.toLocaleString('ko-KR')+'건, 1건 평균 '+man(o.houseN?o.houseWon/o.houseN:0)+'이에요 (전국 '+all.houseN.toLocaleString('ko-KR')+'건, 평균 '+man(all.houseWon/all.houseN)+'). 보험에 든 사람만 집계돼서 점수에는 넣지 않았어요.';},
    occInj:function(x){return '하는 일 · '+opt(2,x.occ)+(x.work?' · 재해율 '+x.rate.toFixed(2)+'%':' · 일터 사고 없음');},
    occInjD:function(x){return x.work?'산업재해 통계에서 '+x.ind.join('·')+' 재해율은 '+x.rate.toFixed(2)+'%예요 (전체 '+x.allRate+'%, 고용노동부 '+x.year+'). 15세 이상 중 일하는 사람은 '+Math.round(x.e*100)+'%라서 평균적인 사람과 비교하면 ×'+x.ratio.toFixed(2)+'예요. 다친 사람 중 일하다 다친 비율('+pct(x.s)+', 질병관리청)만큼만 반영해요.'+(L.occNote[x.occ]||'')
      :'지금은 일터에서 다칠 일이 없어서, 사고 가운데 일하다 다치는 몫('+pct(x.s)+', 질병관리청)이 빠져요. 집이나 길에서 다치는 위험은 나이 줄에 들어 있어요.';},
    occNote:{5:' 간호·요양만 따로 나온 통계가 없어 전문·보건·교육 서비스업 전체 값을 썼어요. 실제보다 낮게 나올 수 있어요.',7:' 운전 중 교통사고는 교통 점수에 따로 들어가서, 여기에는 창고·운수관련 서비스업(상하차 등) 재해율을 써요.',8:' 자영업자는 산재보험에 든 사람이 적어 도소매·음식·숙박업 근로자 값을 대신 써요.',9:' 공무원은 산재보험 대신 공무원 재해보상을 받아서 사무직이 많은 업종 값으로 대신해요.'},
    hours:function(x){return '일하는 시간 · 주 '+x.band;},
    hoursD:function(x){return '근로환경조사('+x.year+')에서 이 근무시간대는 일 때문에 우울하거나 불안하다는 사람이 '+x.work.toFixed(1)+'%예요 (일하는 사람 전체 '+x.workAll.toFixed(1)+'%). 일과 상관없는 몫은 같다고 보고 비교하면 ×'+x.ratio.toFixed(2)+'이고, 마음 위험의 절반을 우울·불안으로 보고 반영해요.'+(x.raw!==x.v?' 적게 일하는 쪽은 나이·건강 차이가 섞여 있어 +'+x.v+'점까지만 인정해요.':'');},
    joblessD:' 정규직이던 청년이 실업을 겪으면 번아웃이 5점 척도로 0.10~0.18점 오른다는 연구가 있어요 (청년패널 2018→2020, 통계연구 2024).',
    workT:function(n){return '일하다 다치면 · '+n;},
    workP:function(x,m){return m.year+'년 산재로 인정된 사람은 '+m.allInjured.toLocaleString('ko-KR')+'명, 일하는 사람 100명당 '+m.allRate+'명이에요. '+x.ind.join('·')+'에서는 100명당 '+x.rate.toFixed(2)+'명이 다치고 1만 명당 '+x.death+'명이 숨졌어요. 산재보험 급여를 받은 사람은 한 해 1명당 평균 '+man(x.pay.perHead)+'을 받았어요 ('+x.pay.cats.map(payName).join('·')+', 근로복지공단 '+m.payYear+').';},
    payN:{'기타의사업':'서비스업 등 기타의 사업','금융및보험업':'금융·보험업','운송창고및통신업':'운수·창고·통신업','제조업':'제조업','건설업':'건설업'},
    hsT:function(a){return '사고 잦은 교차로 · '+a;},
    hsP:function(o,m,st,sa){return m.span+'년에 사망사고 3건 이상 또는 크게 다친 사고 10건 이상이 난 교차로가 '+o.n+'곳 있어요 ('+sa+' 전체 '+st.n+'곳).'+(m.prevYear?' 한 해 전 기준으로는 '+o.prev+'곳이었어요.':'');},
    hsNone:function(a,m,st,sa){return m.span+'년 기준으로 '+a+'에는 국토교통부가 원인을 조사하는 사고 잦은 교차로가 없어요'+(st&&st.n?' ('+sa+' 전체 '+st.n+'곳).':'.');},
    hsN:function(n,d){return '사고 '+n+'건'+(d?' · 사망 '+d+'건':'');},
    hsNote:'여기서 난 사고는 위의 사는 곳 줄(인구 10만 명당 사상자)에 이미 들어 있어서 점수에 따로 더하지 않아요. 이름을 누르면 지도에서 위치를 볼 수 있어요.',
    hsScale:function(y){return '대형·중대 사고가 되풀이된 곳 ('+y+')';},
    rwT:'지금 근처 고속도로 날씨',rwNote:'고속도로 CCTV 영상을 분석한 기상청 값이에요. 시·군 이름이 붙은 가까운 CCTV만 보여드려요.',
    rwWx:{'현상없음':'비·눈·안개 없음','비':'비','눈':'눈','안개':'안개','약':'약한','중':'','강':'강한','화면이상':'확인 불가','흔들림':'확인 불가'},
    courtT:'소송은 얼마나 흔할까',
    courtP:function(c){var y=c.civil.firstInstance,cl=c.civil.claim2025;return '2025년 1심 민사소송이 '+Math.round(y['2025']/1e4)+'만 건 접수됐어요. 인구 100명당 '+(c.civil.perPerson['2025']*100).toFixed(1)+'건이에요. 그중 '+Math.round(cl.upTo10m/cl.total*100)+'%는 다투는 금액이 1,000만 원 이하예요. 10년 전('+Math.round(y['2016']/1e4)+'만 건)보다는 줄었어요.';},
    insolT:'빚 때문에 법원을 찾는 사람',
    insolP:function(c){var r=c.insolvency.personalRehab,b=c.insolvency.personalBankruptcy;return '2025년 개인회생 신청이 '+(r['2025']/1e4).toFixed(1)+'만 건으로 2021년('+(r['2021']/1e4).toFixed(1)+'만 건)의 '+(r['2025']/r['2021']).toFixed(1)+'배가 됐어요. 개인파산은 '+(b['2025']/1e4).toFixed(1)+'만 건이에요. 1단계 질문으로는 개인별 차이를 아직 계산하지 않고, 참고로 보여드려요.';},
    fraud:function(x){return '보이스피싱 · '+x.band+(x.agency?' · '+x.agency+'경찰청 관할':'');},
    fraudD:function(x){return '전국 1인당 연 '+x.perCap.toLocaleString('ko-KR')+'원 (경찰청 '+x.year+', 한 건 평균 '+Math.round(x.perCase/1e4).toLocaleString('ko-KR')+'만 원) × 내 나이대 ×'+x.rrAge+' × 사는 지역 ×'+x.rrRegion+' = 나는 연 약 '+x.mine.toLocaleString('ko-KR')+'원. 재산범죄 피해 중 보이스피싱 몫('+Math.round(x.f*1000)/10+'%, '+x.fYear+')만큼만 범죄·보안 손해에 반영해요.';},
    total:'합계',s2adj:'2단계 연결 자료로 조정',
    ageD:function(tbl){return '나이별 표: '+tbl+'. 사이 나이는 비율로 이어요.';},
    sexD:function(m,f){return '남성 '+pts(m)+', 여성 '+pts(f)+'.';},
    occD:function(n,t){return '직업별 표 · '+n+': '+t+'.';},houseD:function(n,t){return '가구 형태별 표 · '+n+': '+t+'.';},
    incomeD:function(ref){return ref+'만 원을 기준으로 두 배면 +25점, 절반이면 −25점 (최대 +25, 최소 −30).';},
    healthD:function(tbl){return '건강 상태별 표: '+tbl+'.';},
    assetsD:'비상자금 = (예·적금 + 주식×0.7) ÷ (월 소득×0.7). 0개월 −40 · 1개월 −15 · 3개월 +10 · 6개월 +25 · 12개월 +30. 투자해서 잃을 수 있는 돈은 아래 투자 줄에서 따로 계산해요.',
    housingD:function(tbl){return '주거 형태별 표: '+tbl+'.';},
    typeD:'이 지역은 시·군·구 통계가 없어 지역 유형별 값을 썼어요.',
    grade:function(n,g,w){return n+' '+g+'등급 (1 좋음 ~ 5 나쁨, 3등급 기준 등급당 '+w+'점)';},
    rate:function(n,v,u,ref){return n+' '+v+u+' (전국 중앙값 '+ref+u+')';},
    gN:['교통안전','화재안전','범죄안전','생활안전','자살','감염병'],
    tiN:'교통사고 부상',tdN:'교통사고 사망',frN:'화재',per100k:'명/10만 명',per10k:'건/1만 명',
    npT:function(r){return '아프면 내는 비급여 비용 · '+r;},npNat:'전국',npMine:'내 지역',npGj:'전남·광주',
    npNote:'건강보험이 적용되지 않아 내가 모두 내는 금액이에요. 병원마다 다르니 중간값으로 보여드려요. 실손보험이 있으면 일부 돌려받을 수 있어요. 이 표는 점수에 반영하지 않는 참고 정보예요.',
    npSrc:function(d){return '건강보험심사평가원 비급여진료비정보 (공공데이터포털) · 기준일 '+d;},
    srcT:'자료',model:function(v){return 'ROR Labs 위험 엔진 v'+v+' — 위 표와 식이 전부예요. 통계 모델이 내놓은 추정치이고, 지금은 검증 4단계 중 1단계예요.';},
    none:'1단계 질문으로는 아직 움직이지 않는 영역이에요. 모든 사람이 같은 점수에서 출발하고, 반영할 자료를 준비하고 있어요.',
    sampleT:'지금 보이는 건 샘플이에요',
    sample:function(n,b){return '아직 내 답이 없어서 모든 사람의 출발점('+b+'점)으로 그린 행성이에요. 질문 8개에 답하면 '+n+' 행성이 내 숫자로 다시 그려져요.';},
    movesT:'이 행성을 움직이는 질문',
    lockedT:'내 정보가 잠겨 있어요',locked:'잠금을 열면 내 점수와 근거로 보여드려요.',
    fN:{age:'나이',sex:'성별',region:'사는 곳 (행정안전부·소방청 지역 통계)',occ:'하는 일',hours:'일하는 시간',house:'함께 사는 사람',income:'월 소득',health:'요즘 건강',assets:'모아 둔 돈과 투자',housing:'사는 집'},
    start:'질문 8개로 내 점수 보기',unlock:'내 정보 열기',s2:'2단계로 더 정확하게',all:'9개 영역 한눈에',close:'닫기',other:'다른 행성'
  }:{
    eb:'Planet details',peak:'Planet size',score:'Stage-1 score',sampleScore:'Sample score',scoreS2:'Score',loss:'Its yearly expected loss',
    howT:'How this % is worked out',
    how:function(n,w,s,p){return 'For each of the 9 areas, "national loss per person × 2^((500 − score) ÷ 100)" is scaled to your yearly income as expected loss, and the size of the planet shows its share of the total. '+n+' is '+w+'% of national losses and scores '+s+', so '+p+'%. Every 100 points lower doubles the loss.';},
    stepsT:function(n,s){return 'How '+n+' got to '+s;},
    stepsS2:function(n,a,b){return 'Stage 1 gave '+a+'; the data you connected in stage 2 moved it to '+b+'. Below is the stage-1 working.';},
    base:'Starting point · national average',
    baseD:function(c){return c?'An adult in Korea loses '+Math.round(c.perAdult).toLocaleString('en-US')+' KRW a year to this risk on average ('+L.qN[c.quality]+'). That average is 500; your money amount is scaled to your income.':'Everyone starts from the same score (model default).';},
    qN:{official:'official statistics',survey:'household survey',news:'public-agency figures via press',proxy:'nearest available statistic',narrow:'care costs only, an undercount',assumption:'estimate with assumptions'},
    medAge:function(x){return 'Age · medical costs '+(x.from>=80?'80+':x.from+'s');},
    medAgeD:function(x){return 'Medical cost per person at this age is x'+x.rr+' the adult average (NHIS).';},
    suicide:function(x){return 'Age and sex · '+(x.from>=90?'90+':x.from+'-'+(x.from+4))+' '+(x.sex==='f'?'female':'male');},
    suicideD:function(x){return 'The suicide rate for this age and sex is x'+x.rr+' the adult average ('+x.adultRate+' per 100k, cause-of-death statistics '+x.year+'). Half of the mind area follows it.';},
    tenure:function(x){return 'Home · '+opt(7,x.i)+(x.p!=null?' · '+L.depN[x.p]:'');},
    depN:['deposit insured','first priority','junior to a mortgage'],
    tenureD:function(x){return 'Rental deposits never recovered (HUG) are '+pct(x.s)+' of home losses. Split by deposit size, this tenure is x'+x.rr0+' the average'+(x.p!=null?'; with '+L.depN[x.p]+' the loss if the landlord defaults is x'+x.k+', so x'+x.rr:'')+'.'+(x.raw!==x.v?' Capped at ±200 points.':'');},
    hazard:function(x){return 'Area · fire and natural-disaster damage';},
    hazardD:function(x){return (x.fire?'Fire damage here was '+won0(x.fire.perCap)+' per person a year in '+x.years+', x'+x.rrFraw+' the national figure'+(x.rrF!==x.rrFraw?' (capped at x'+x.rrF+')':'')+'; '+x.fire.n+' fires, '+x.fire.dead+' deaths, '+x.fire.inj+' injuries (NFA). ':'')+'Private natural-disaster damage in this region is x'+x.rrD+' the national rate (MOIS). Fire is '+pct(1-x.sD)+' of disaster losses and natural disasters '+pct(x.sD)+', so together x'+x.factor+'.';},
    disaster:function(x){return 'Area · natural-disaster damage';},
    disasterD:function(x){return 'Private natural-disaster damage per person over 5 years is x'+x.rr+' the national figure (MOIS). Only the disaster share ('+pct(x.s)+') of this area is scaled.';},
    court:function(x){return 'Area · lawsuits';},
    courtD:function(x){return 'First-instance cases per person in your court district are x'+x.rr+' the national rate (Judicial Yearbook 2026). Half of the legal area follows it.';},
    invest:function(x){return 'Investments · expected loss '+won0(x.loss)+' a year';},
    investD:function(x){return x.items.map(function(i){return L.invN[i.k]+' '+won0(i.won)+' × '+pct(i.rate)+' = '+won0(i.loss);}).join(' · ')+'. Added to your money risk (before investments '+won0(x.before)+' a year). Rates are the average yearly loss in down years: KOSPI for shares, Bitcoin for crypto, options and futures at 10x leverage; deposits are insured.';},
    invN:{dep:'Deposits',stock:'Shares',deriv:'Options/futures',coin:'Crypto'},
    s2T:'What your connected data changed',
    assets2:function(x){return 'Connected balances · '+x.months+' months of cover';},invest2:function(x){return 'Connected investments · expected loss '+won0(x.loss||0);},
    credit:function(x){return 'Credit score '+x.score;},dsr:function(x){return 'Debt service '+x.dsr+'% of income';},debt:function(x){return 'Loans '+x.ratio+'x yearly income';},
    jobType:function(x){return 'Employment · '+['permanent','contract','self-employed','freelance','not working'][x.jt];},jobYears:function(x){return x.years+' years in the job';},
    visits:function(x){return x.n+' clinic visits a year';},chronic:function(x){return 'Chronic conditions · '+['none','one','two or more'][x.c];},
    healthIns:function(){return 'Health insurance';},carIns:function(){return 'Car insurance';},pension:function(x){return 'Pension '+x.monthly+' a month';},
    empIns:function(){return 'Employment insurance';},driving:function(x){return 'Driving score '+x.score;},accidents:function(x){return x.n+' accidents in 3 years';},
    steps:function(x){return x.n+' steps a day';},screen:function(x){return x.h+' h screen time a day';},owned:function(){return 'Own your home';},
    jobTypeD:function(x){return 'Replaces the money column of the stage-1 job table ('+sgn(x.replaced)+').';},chronicD:function(x){return 'Replaces your stage-1 self-rated health ('+sgn(x.replaced)+').';},
    age:function(x){return 'Age '+x;},sex:function(x){return 'Sex · '+(x==='f'?'female':'male');},
    occ:function(x){return 'Work · '+opt(2,x);},house:function(x){return 'Household · '+opt(3,x);},
    income:function(x){return 'Monthly income '+x.income;},health:function(x){return 'Health · '+opt(5,x);},
    assets:function(x){return 'Savings · '+x.months+' months of cover'+(x.risky?' · options/futures/crypto '+x.risky+'%':'');},
    housing:function(x){return 'Home · '+opt(7,x);},
    district:function(x){return 'Area · '+x.sido+(x.level==='district'?' '+x.sgg:' (region average)');},
    regionType:function(x){return 'Area type · '+['Seoul','Capital-area city','Metro city','Provincial city','County'][x.cat];},
    roadAge:function(x){return 'Road injuries · age '+(x.to?x.from+'-'+x.to:x.from+'+');},
    roadAgeD:function(x){return 'Road casualties cost '+won0(x.perCap)+' per person a year nationally (KoROAD '+x.year+'); your age group is x'+x.rr+'. Casualties are '+Math.round(x.s*100)+'% of all road-accident cost, so only that share is scaled. The regional difference is already in the area line above.';},
    medCost:function(x){return 'Local medical spending · '+(x.level==='district'?x.sgg:'region average');},
    medCostD:function(x){return 'After allowing for age, people here spend '+x.i+'x the national amount on care ('+x.year+'). We read half of that gap as health risk; the rest may just be easier access to hospitals.'+(x.used!==x.i?' Capped at '+x.used+'x.':'');},
    roadT:function(a){return 'Cost of road accidents · '+a;},
    roadP:function(m,mine,natCas,a){return 'Road accidents cost Korea '+eok(m.totalWon)+' a year ('+won0(m.totalPerCap)+' per person). Counting only people hurt or killed, that is '+won0(natCas)+' per person'+(mine?'; in '+a+' it is '+won0(mine)+'.':'.');},
    roadPer:function(p){return 'Per person: death '+eok(p.death)+' · serious '+man(p.serious)+' · slight '+man(p.slight)+' · minor '+man(p.reported)+'.';},
    floodT:function(a){return 'Storm and flood insurance · last 5 years · '+a;},
    floodP:function(o,all){return o.houseN.toLocaleString('en-US')+' home claims paid, '+man(o.houseN?o.houseWon/o.houseN:0)+' on average (Korea: '+all.houseN.toLocaleString('en-US')+', '+man(all.houseWon/all.houseN)+'). Only insured homes are counted, so this is not scored.';},
    occInj:function(x){return 'Work · '+opt(2,x.occ)+(x.work?' · injury rate '+x.rate.toFixed(2)+'%':' · no workplace exposure');},
    occInjD:function(x){return x.work?'Korean workplace-injury statistics put '+x.ind.join(' & ')+' at '+x.rate.toFixed(2)+'% (all industries '+x.allRate+'%, Ministry of Employment '+x.year+'). Only '+Math.round(x.e*100)+'% of people 15+ work, so against the average person that is x'+x.ratio.toFixed(2)+'. Only the share of injuries that happen at work ('+pct(x.s)+', KDCA) is scaled.'+(L.occNote[x.occ]||'')
      :'You have no workplace exposure right now, so the at-work share of injuries ('+pct(x.s)+', KDCA) drops out. Injuries at home or outdoors are in the age line.';},
    occNote:{5:' There is no separate figure for nursing and care, so the wider professional, health and education services value is used; it may be low.',7:' Road crashes while driving are in the transport area, so this uses the non-driving transport services rate (loading, warehousing).',8:' Few self-employed people carry workplace-injury insurance, so the retail, food and lodging employee rate stands in.',9:' Public servants have their own compensation scheme, so office-heavy industries stand in.'},
    hours:function(x){return 'Weekly hours · '+x.band;},
    hoursD:function(x){return 'In the Korean Working Conditions Survey ('+x.year+'), '+x.work.toFixed(1)+'% of people working these hours report work-related depression or anxiety (all workers '+x.workAll.toFixed(1)+'%). Holding the non-work part fixed that is x'+x.ratio.toFixed(2)+', and half of the mind area is read as depression and anxiety.'+(x.raw!==x.v?' Short hours mix in age and health differences, so the gain is capped at +'+x.v+'.':'');},
    joblessD:' A panel study of young Koreans found that losing a regular job raises burnout by 0.10–0.18 on a 5-point scale (Journal of the Korean Official Statistics, 2024).',
    workT:function(n){return 'If you get hurt at work · '+n;},
    workP:function(x,m){return m.allInjured.toLocaleString('en-US')+' people had a work injury recognised in '+m.year+', '+m.allRate+' per 100 workers. In '+x.ind.join(' & ')+' it was '+x.rate.toFixed(2)+' per 100, with '+x.death+' deaths per 10,000. People receiving workplace-injury benefits got '+man(x.pay.perHead)+' each on average that year (KCOMWEL '+m.payYear+').';},
    payN:{},
    hsT:function(a){return 'Accident-prone junctions · '+a;},
    hsP:function(o,m,st,sa){return 'In '+m.span.replace('~','–')+', '+o.n+' junction'+(o.n>1?'s':'')+' here had 3+ fatal or 10+ serious-injury crashes ('+st.n+' in '+sa+').'+(m.prevYear?' The year before it was '+o.prev+'.':'');},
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
    fraudD:function(x){return 'National loss per person '+x.perCap.toLocaleString('en-US')+' KRW/yr (Korean National Police '+x.year+', average case '+(x.perCase/1e6).toFixed(1)+'M KRW) × your age group ×'+x.rrAge+' × your area ×'+x.rrRegion+' = about '+x.mine.toLocaleString('en-US')+' KRW/yr for you. Only the voice-phishing share of property-crime damage ('+Math.round(x.f*1000)/10+'%, '+x.fYear+') feeds the crime area.';},
    total:'Total',s2adj:'Adjusted by stage-2 data',
    ageD:function(tbl){return 'Age table: '+tbl+'. Ages in between are interpolated.';},
    sexD:function(m,f){return 'Male '+pts(m)+', female '+pts(f)+'.';},
    occD:function(n,t){return 'Occupation table · '+n+': '+t+'.';},houseD:function(n,t){return 'Household table · '+n+': '+t+'.';},
    incomeD:function(ref){return 'Against a reference of '+ref+': double it is +25, half is −25 (capped +25 / −30).';},
    healthD:function(tbl){return 'Health table: '+tbl+'.';},
    assetsD:'Cover = (savings + shares×0.7) ÷ (income×0.7). 0 months −40 · 1 −15 · 3 +10 · 6 +25 · 12 +30. What your investments could lose is worked out in the investments line.',
    housingD:function(tbl){return 'Housing table: '+tbl+'.';},
    typeD:'No district statistics here, so the area-type value is used.',
    grade:function(n,g,w){return n+' grade '+g+' (1 best – 5 worst, '+w+' pts per grade from 3)';},
    rate:function(n,v,u,ref){return n+' '+v+u+' (national median '+ref+u+')';},
    gN:['Traffic safety','Fire safety','Crime safety','Everyday safety','Suicide','Infectious disease'],
    tiN:'Road injuries',tdN:'Road deaths',frN:'Fires',per100k:' per 100k',per10k:' per 10k',
    npT:function(r){return 'Non-covered costs if you get ill · '+r;},npNat:'Korea',npMine:'Your area',npGj:'Jeonnam·Gwangju',
    npNote:'National health insurance does not cover these, so you pay all of it. Prices vary by hospital, so we show the median. Private medical insurance may pay part of it back. This table is for information and does not change your score.',
    npSrc:function(d){return 'HIRA non-covered price data (data.go.kr) · as of '+d;},
    srcT:'Sources',model:function(v){return 'ROR Labs risk engine v'+v+' — the tables and formulas above are all of it. It is a statistical estimate, now at stage 1 of 4 in validation.';},
    none:'Stage-1 questions do not move this area yet. Everyone starts from the same score while we prepare data for it.',
    sampleT:'This is a sample',
    sample:function(n,b){return 'You have not answered yet, so the planet uses everyone\'s starting point ('+b+'). Answer 8 questions and the '+n+' planet redraws to your numbers.';},
    movesT:'Questions that move this planet',
    lockedT:'Your details are locked',locked:'Unlock to see your own score and its working.',
    fN:{age:'Age',sex:'Sex',region:'Where you live (government area statistics)',occ:'Work',hours:'Weekly hours',house:'Household',income:'Monthly income',health:'Health',assets:'Savings and investments',housing:'Home'},
    start:'Get my score in 8 questions',unlock:'Unlock my details',s2:'Sharpen it in stage 2',all:'All 9 areas',close:'Close',other:'Other planets'
  };
  /* which stage-1 answers can move each area */
  var MOVES={M1:['age','sex','region','health'],M2:['age','sex','region','occ'],M3:['age','region','occ'],M4:['occ','house','income','assets','housing'],
             M5:['housing'],M6:['sex','region','age'],M7:['region'],M8:['age','sex','region','occ','hours','house'],M9:['region']};

  var css=document.createElement('style');
  css.textContent='.rk-top{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 4px}.rk-top div{flex:1 1 120px;background:var(--surface-2,#F3F0FE);border-radius:14px;padding:10px 12px}'+
    '.rk-top .k{font-size:12px;color:var(--muted,#4A4463)}.rk-top .v{font-size:22px;font-weight:800;letter-spacing:-.03em}'+
    '.rk-h{font-size:15px;font-weight:800;margin:18px 0 6px}.rk-p{font-size:14px;color:var(--muted,#4A4463);line-height:1.55}'+
    '.rk-steps{list-style:none;margin:6px 0 0;padding:0;border-top:1px solid var(--line,#E6E1F7)}'+
    '.rk-steps li{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:9px 0;border-bottom:1px solid var(--line,#E6E1F7)}'+
    '.rk-steps b{font-size:14px;font-weight:700}.rk-steps .v{font-weight:800;text-align:right;font-variant-numeric:tabular-nums}'+
    '.rk-steps .v.dn{color:var(--bad,#C63B3B)}.rk-steps .v.up{color:var(--good,#1C8E5A)}'+
    '.rk-steps small{grid-column:1/-1;font-size:12px;color:var(--muted,#4A4463);line-height:1.5}'+
    '.rk-steps li.sum{border-bottom:0}.rk-steps li.sum b,.rk-steps li.sum .v{font-size:15px}'+
    '.rk-src{margin:6px 0 0;padding-left:18px;font-size:12px;color:var(--muted,#4A4463);display:grid;gap:4px}'+
    '.rk-np{width:100%;border-collapse:collapse;margin-top:6px;font-size:14px}.rk-np th{font-size:12px;font-weight:600;color:var(--muted,#4A4463);text-align:right;padding:4px 0 6px}.rk-np th:first-child{text-align:left}'+
    '.rk-np td{padding:7px 0;border-top:1px solid var(--line,#E6E1F7);text-align:right;font-variant-numeric:tabular-nums}.rk-np td:first-child{text-align:left}.rk-np td small{display:block;font-size:11px;color:var(--muted,#4A4463)}.rk-np td.me{font-weight:800}.rk-np td a{color:inherit;text-decoration:underline;text-decoration-color:var(--line,#C9C1EE);text-underline-offset:3px}'+
    '.rk-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.rk-chips button{border:1px solid var(--line,#E6E1F7);background:var(--surface,#fff);color:var(--ink,#120E26);border-radius:999px;padding:7px 11px;font-size:13px;font-weight:600;cursor:pointer;min-height:36px}'+
    '.rk-chips button.on{background:var(--navy,#8A76F7);border-color:var(--navy,#8A76F7);color:#fff}';
  document.head.appendChild(css);

  function won0(v){return T.curr?T.curr(v):Math.round(v).toLocaleString();}
  function eok(v){return KO?(v>=1e12?(v/1e12).toFixed(1)+'조 원':(v/1e8).toFixed(1).replace(/\.0$/,'')+'억 원'):(v>=1e12?(v/1e12).toFixed(1)+' trillion KRW':(v/1e6).toFixed(0)+'M KRW');}
  function man(v){return KO?Math.round(v/1e4).toLocaleString('ko-KR')+'만 원':(v/1e6).toFixed(1)+'M KRW';}
  /* 은/는 by the last syllable's final consonant */
  function eun(w){var c=String(w).charCodeAt(String(w).length-1);return w+(c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28?'은':'는');}
  function pct(v){return Math.round(v*1000)/10+'%';}
  function payName(c){return L.payN[c]||c;}
  function tableText(pairs){return pairs.map(function(p){return p[0]+' '+sgn(p[1]);}).join(' · ');}
  function detail(k,s){
    var TB=E.TABLES||{},x=s.x;
    switch(s.f){
      case 'base':return L.baseD(E.CAL&&E.CAL.L[k]);
      case 'age':return L.ageD(tableText((TB.AGE||[]).map(function(a){return [(KO?a[0]+'세':String(a[0])),a[1][k]||0];})));
      case 'sex':return L.sexD((TB.SEX.m||{})[k]||0,(TB.SEX.f||{})[k]||0);
      case 'occ':var oc=(TB.OCC||[])[x]||[],skip=KO&&!!(E.workEffect&&E.workEffect(x));   /* KR stage 1 scores M2 from injury statistics instead */
        return L.occD(opt(2,x),tableText(['M2','M3','M4','M8'].map(function(q,i){return [T.mods[q],oc[i]||0];}).filter(function(p,i){return !(skip&&i===0);})))+(k==='M8'&&x===13?L.joblessD:'');
      case 'occInj':return L.occInjD(x);
      case 'medAge':return L.medAgeD(x);case 'suicide':return L.suicideD(x);case 'tenure':return L.tenureD(x);
      case 'disaster':return L.disasterD(x);case 'hazard':return L.hazardD(x);case 'court':return L.courtD(x);case 'invest':case 'invest2':return x&&x.items?L.investD(x):'';
      case 'jobType':return L.jobTypeD(x);case 'chronic':return L.chronicD(x);
      case 'hours':return L.hoursD(x);
      case 'house':var ho=(TB.HOUSE||[])[x]||[];return L.houseD(opt(3,x),tableText(['M8','M4'].map(function(q,i){return [T.mods[q],ho[i]||0];})));
      case 'income':return L.incomeD(x.ref);
      case 'health':return L.healthD(tableText((TB.HEALTH||[]).map(function(v,i){return [opt(5,i),v];})));
      case 'assets':return L.assetsD;
      case 'housing':var col=k==='M5'?0:1;return L.housingD(tableText((TB.HOUSING||[]).map(function(v,i){return [opt(7,i),v[col]];})));
      case 'regionType':return L.typeD;
      case 'district':return districtText(k,x);
      case 'fraud':return L.fraudD(x);
      case 'roadAge':return L.roadAgeD(x);
      case 'medCost':return L.medCostD(x);
    }
    return '';
  }
  function districtText(k,x){
    var o=x.src||{},g=o.g||[],RD=window.RORRegion||{meta:{}},ref=RD.meta.ref||{},out=[];
    function gr(i,w){if(g[i]!=null)out.push(L.grade(L.gN[i],g[i],w));}
    if(k==='M3'){gr(0,7);if(o.ti!=null)out.push(L.rate(L.tiN,o.ti,L.per100k,ref.ti));if(o.td!=null)out.push(L.rate(L.tdN,o.td,L.per100k,ref.td));}
    else if(k==='M7'){gr(1,6);if(o.fr!=null)out.push(L.rate(L.frN,o.fr,L.per10k,ref.fr));}
    else if(k==='M6'){gr(2,8);gr(3,3);}
    else if(k==='M2')gr(3,5);
    else if(k==='M8')gr(4,4);
    else if(k==='M1')gr(5,3);
    return out.join(' · ');
  }
  /* 자료: agency names only, each once (the values themselves come from the server without table ids or figures) */
  var AGENCY=[['국가데이터처','Statistics Korea'],['통계청','Statistics Korea','국가데이터처'],['근로복지공단','Korea Workers’ Compensation & Welfare Service'],
    ['질병관리청','Korea Disease Control and Prevention Agency'],['도로교통공단','Korea Road Traffic Authority'],['주택도시보증공사','Korea Housing & Urban Guarantee Corporation'],
    ['소방청','National Fire Agency'],['검찰청','Supreme Prosecutors’ Office'],['행정안전부','Ministry of the Interior and Safety'],['국민건강보험공단','National Health Insurance Service'],
    ['법원행정처','National Court Administration'],['한국거래소','Korea Exchange'],['업비트','Upbit'],['금융감독원','Financial Supervisory Service'],['경찰청','Korean National Police Agency'],
    ['고용노동부','Ministry of Employment and Labor'],['한국산업안전보건공단','Korea Occupational Safety and Health Agency'],['국토교통부','Ministry of Land, Infrastructure and Transport'],
    ['건강보험심사평가원','Health Insurance Review and Assessment Service'],['기상청','Korea Meteorological Administration'],['KDI국제정책대학원','KDI School of Public Policy and Management'],
    ['통계개발원','Statistics Research Institute']];
  function sourcesFor(k,trace,trace2){
    var RD=window.RORRegion||{meta:{}},src=RD.meta.sources||[],CAL=E.CAL,seen={},out=[];
    function add(t){t=String(t||'');AGENCY.map(function(a){return[t.indexOf(a[0]),a];}).filter(function(x){return x[0]>-1;}).sort(function(a,b){return a[0]-b[0];})
      .forEach(function(x){var ko=x[1][2]||x[1][0],n=KO?ko:(AGENCY.filter(function(a){return a[0]===ko;})[0]||x[1])[1];if(!seen[n]){seen[n]=1;out.push(n);}});}
    var used=function(f){return (trace||[]).some(function(s){return s.f===f;});};
    var used2=function(f){return used(f)||(trace2||[]).some(function(s){return s.f===f;});};
    if(CAL&&CAL.L[k])add(CAL.L[k].source);
    if(used('district')){add(src[0]);if(k==='M3')add(src[1]);if(k==='M7')add(src[2]);}
    if(used('fraud')||(k==='M6'&&window.RORFraud))((window.RORFraud||{}).meta||{}).sources&&RORFraud.meta.sources.forEach(add);
    if(k==='M3'&&window.RORRoad)add(RORRoad.meta.source);
    if((k==='M1'&&window.RORHealth)||used('medCost'))(RORHealth.meta.sources||[]).forEach(add);
    if(CAL&&(used('suicide')||used('tenure')))add('국가데이터처');
    if(window.RORFire&&used('hazard'))add(RORFire.meta.source);
    if(CAL&&used('court'))add('법원행정처');
    if(CAL&&(used2('invest')||used2('invest2')))(CAL.invest.sources||[]).forEach(add);
    if(window.RORWork&&(used('occInj')||k==='M2'))(RORWork.meta.sources||[]).forEach(add);
    if(window.RORWork&&used('hours')){add(RORWork.meta.hoursSource);add('KDI국제정책대학원');}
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
  var SHORT_SIDO={'서울특별시':'서울','부산광역시':'부산','대구광역시':'대구','인천광역시':'인천','광주광역시':'광주','대전광역시':'대전','울산광역시':'울산','세종특별자치시':'세종','경기도':'경기','강원특별자치도':'강원','충청북도':'충북','충청남도':'충남','전북특별자치도':'전북','전라남도':'전남','경상북도':'경북','경상남도':'경남','제주특별자치도':'제주'};
  function npaySection(body,st){
    var NP=window.RORNpay,sido=st&&st.s1&&!st.locked?st.s1.sido:null;
    var area=sido?(sido==='광주광역시'&&NP.meta.mergedGwangju?L.npGj:(SHORT_SIDO[sido]||sido)):null;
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
    var o=H.d[key],sa=SHORT_SIDO[sido]||sido,a=sgg||sa,stt=H.sido[sido];
    body.appendChild(el('div','rk-h',esc(L.hsT(a))));
    var map=function(p){return KO?'https://map.kakao.com/link/map/'+encodeURIComponent(p[0])+','+p[4]+','+p[5]:'https://www.openstreetmap.org/?mlat='+p[4]+'&mlon='+p[5]+'#map=18/'+p[4]+'/'+p[5];};
    var rows=function(list,tag){var tb=el('table','rk-np');list.forEach(function(p){
      tb.appendChild(el('tr','','<td><a href="'+esc(map(p))+'" target="_blank" rel="noopener">'+esc(p[0])+'</a>'+(tag&&p[3]?'<small>'+esc(p[3])+'</small>':'')+'</td><td class="me">'+esc(L.hsN(p[1],p[2]))+'</td>'));});return tb;};
    if(!o||!o.n){body.appendChild(el('p','rk-p',esc(L.hsNone(a,H.meta,stt,sa))));}
    else{body.appendChild(el('p','rk-p',esc(L.hsP(o,H.meta,stt,sa))));body.appendChild(rows(o.top));}
    if(o&&o.scale&&o.scale.length){body.appendChild(el('div','rk-h',esc(L.hsScale(H.meta.scale.year))));body.appendChild(rows(o.scale,true));}
    if(o&&o.n)body.appendChild(el('p','rk-p',esc(L.hsNote)));
  }
  /* reference figures per area (information only) */
  function factSections(k,body,st){
    var sido=st&&st.s1&&!st.locked?st.s1.sido:null,area=sido?(SHORT_SIDO[sido]||sido):null;
    var add=function(h,p){body.appendChild(el('div','rk-h',esc(h)));body.appendChild(el('p','rk-p',esc(p)));};
    if(k==='M3'&&window.RORRoad){var R=RORRoad,mine=sido&&R.region[sido]?R.region[sido].perCap:null;
      add(L.roadT(area||L.npNat),L.roadP(R.meta,mine,R.meta.natPerCap,area));body.appendChild(el('p','rk-p',esc(L.roadPer(R.meta.perCasualty))));}
    if(k==='M3'&&st&&st.s1&&!st.locked)hotspotSection(body,st.s1.sido,st.s1.sgg);
    if(k==='M3'&&st&&st.s1&&!st.locked)roadWeather(body,st.s1.sido,st.s1.sgg);
    if(k==='M2'&&st&&st.s1&&!st.locked&&E.workEffect&&st.s1.country!=='US'){var we=E.workEffect(st.s1.occ);if(we&&we.work)add(L.workT(opt(2,we.occ)),L.workP(we,RORWork.meta));}
    if(k==='M7'&&window.RORFacts){var F=RORFacts.flood,mineF=sido&&F.sido[sido];add(L.floodT(mineF?area:L.npNat),L.floodP(mineF||F.all,F.all));}
    if(k==='M9'&&window.RORFacts)add(L.courtT,L.courtP(RORFacts.court));
    if(k==='M4'&&window.RORFacts)add(L.insolT,L.insolP(RORFacts.court));
  }
  function build(k,m){
    var r=_.cur(),st=_.state||{},name=(T.mods&&T.mods[k])||k;
    var share=(r.shares&&r.shares[k])||0,pct=Math.round(share*100),score=r.m[k];
    var body=el('div','ob-body');
    body.appendChild(el('div','ob-eb',esc(L.eb)));
    body.appendChild(el('h3','ob-q',esc(name)+' · '+pct+'%'));
    var top=el('div','rk-top');
    top.innerHTML='<div><div class="k">'+esc(r.stage===2?L.scoreS2:r.stage?L.score:L.sampleScore)+'</div><div class="v">'+score+'</div></div>'+
      '<div><div class="k">'+esc(L.peak)+'</div><div class="v">'+pct+'%</div></div>'+
      '<div><div class="k">'+esc(L.loss)+'</div><div class="v">'+esc(T.curr?T.curr(r.el*share):Math.round(r.el*share))+'</div></div>';
    body.appendChild(top);

    body.appendChild(el('div','rk-h',esc(L.howT)));
    body.appendChild(el('p','rk-p',esc(L.how(name,Math.round(E.W[k]*100),score,pct))));

    var trace=r.trace&&r.trace[k];
    if(!r.stage){                                             /* sample, or details locked */
      var locked=st.locked&&st.vault;
      body.appendChild(el('div','rk-h',esc(locked?L.lockedT:L.sampleT)));
      body.appendChild(el('p','rk-p',esc(locked?L.locked:L.sample(name,E.BASE[k]))));
      body.appendChild(el('div','rk-h',esc(L.movesT)));
      if(MOVES[k].length){var ul=el('ul','rk-src');MOVES[k].forEach(function(f){ul.appendChild(el('li','',esc(L.fN[f])));});body.appendChild(ul);}
      else body.appendChild(el('p','rk-p',esc(L.none)));
    } else {
      var s1=r.stage===2&&r.m1?r.m1[k]:score;
      body.appendChild(el('div','rk-h',esc(L.stepsT(name,s1))));
      if(r.stage===2&&r.m1)body.appendChild(el('p','rk-p',esc(L.stepsS2(name,r.m1[k],score))));
      var ol=el('ol','rk-steps');
      (trace||[{f:'base',v:E.BASE[k]}]).forEach(function(s){
        var label=s.f==='base'?L.base:(L[s.f]?L[s.f](s.x):s.f);
        var v=s.f==='base'?String(s.v):pts(s.v),cls=s.f==='base'?'':(s.v<0?' dn':' up');
        var d=detail(k,s);
        ol.appendChild(el('li','','<b>'+esc(label)+'</b><span class="v'+cls+'">'+esc(v)+'</span>'+(d?'<small>'+esc(d)+'</small>':'')));
      });
      var t2=r.stage===2&&r.trace2&&r.trace2[k];
      if(t2&&t2.length){ol.appendChild(el('li','sum','<b>'+esc(L.s2T)+'</b><span class="v"></span>'));
        t2.forEach(function(s){var lb=L[s.f]?L[s.f](s.x||{}):s.f,d2=detail(k,s);ol.appendChild(el('li','','<b>'+esc(lb)+'</b><span class="v'+(s.v<0?' dn':' up')+'">'+esc(pts(s.v))+'</span>'+(d2?'<small>'+esc(d2)+'</small>':'')));});}
      else if(r.stage===2&&r.m1){var dv=score-r.m1[k];if(dv)ol.appendChild(el('li','','<b>'+esc(L.s2adj)+'</b><span class="v'+(dv<0?' dn':' up')+'">'+esc(pts(dv))+'</span>'));}
      ol.appendChild(el('li','sum','<b>'+esc(L.total)+'</b><span class="v">'+score+'</span>'));
      body.appendChild(ol);
      if(!trace||trace.length<2)body.appendChild(el('p','rk-p',esc(L.none)));
    }

    if(k==='M1'&&window.RORNpay)npaySection(body,st);
    factSections(k,body,st);

    body.appendChild(el('div','rk-h',esc(L.srcT)));
    var src=el('ul','rk-src');sourcesFor(k,trace,r.trace2&&r.trace2[k]).forEach(function(t){src.appendChild(el('li','',esc(t)));});body.appendChild(src);

    body.appendChild(el('div','rk-h',esc(L.other)));
    var chips=el('div','rk-chips');
    KEYS.forEach(function(q){var b=el('button',q===k?'on':'',esc((T.mods&&T.mods[q])||q)+' '+Math.round(((r.shares||{})[q]||0)*100)+'%');b.type='button';
      b.onclick=function(){m.innerHTML='';m.appendChild(m._x);build(q,m);m.scrollTop=0;};chips.appendChild(b);});
    body.appendChild(chips);

    var ft=el('div','ob-ft');ft.style.justifyContent='center';ft.style.flexWrap='wrap';
    function btn(txt,cls,fn){var b=el('button','ob-b '+cls,esc(txt));b.type='button';b.onclick=fn;ft.appendChild(b);}
    if(!r.stage){if(st.locked&&st.vault)btn(L.unlock,'pri',R.openUnlock);else btn(L.start,'pri',R.openOnboard);}
    else if(r.stage===1&&R.openStage2)btn(L.s2,'pri',R.openStage2);
    if(R.openWhy)btn(L.all,'gh',R.openWhy);
    btn(L.close,'gh',function(){_.close();});
    body.appendChild(ft);m.appendChild(body);
  }

  R.openRisk=function(k){
    if(KEYS.indexOf(k)<0)k='M1';
    _.open(function(m){m._x=m.querySelector('.ob-x');build(k,m);});
  };
})();
