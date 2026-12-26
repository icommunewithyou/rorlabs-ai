/* ROR Labs — landing page behaviours. Started by the device core (ror-core.js), which hands over window.ROREngine while the page scripts load.
   Stage 1: 8 self-reported questions, scored on the device.
   Stage 2: connected data (credit, tax income & job, loans, health-insurance visits, cover) → sharper score,
            computed by a no-store server endpoint when reachable, otherwise on the device.
   Inputs stay on the device (localStorage + optional backup file). The server keeps only score, band,
   bucketed factors and a pseudonymous token. */
(function(){
  'use strict';
  /* three significant figures: an expected yearly loss is not known to the won */
  function sig3(n){n=+n||0;if(!n)return 0;var e=Math.floor(Math.log10(Math.abs(n)))-2,p=Math.pow(10,Math.max(0,e));return Math.round(n/p)*p;}
  var E=window.ROREngine; if(!E){console.warn('ROREngine missing');return;}
  var KO = /^ko/i.test(document.documentElement.lang||'') || /[가-힣]/.test((document.querySelector('.hero h1')||{}).textContent||'');
  /* the optional questions about homes, cars and year-end tax (ror-law.js, Korean page only); without them the form is the eight fields */
  var LAW=KO&&E.month?window.RORLawUI||null:null;
  /* their names, for a save when that script did not load: the stored answers are kept as they are */
  var LAW_KEYS='homesHouse homesMine joint gongMine gongLive holdYears liveYears sellYm sellPrice sellGain sellShare sellGong sellAdj sellKind tollYear carKind carYm carPrice rentMonth cardYear transitYear pensionKind';
  var API = (window.ROR_API_BASE||'')+'/api'; /* the native app sets ROR_API_BASE to https://rorlabs.ai */
  /* safety rank: where the index falls among 10,000 simulated adults built from public statistics
     (tools/scale/population.js, seed 20261203). Not real users. The table is the index at every 1% of that
     population; rank 1 is the safest. Regenerate it whenever the engine scale changes. */
  var RANK_Q=KO?[65.3,77.6,79.6,81.1,82.2,83.2,84,84.8,85.5,86.2,86.9,87.5,88.1,88.7,89.3,89.9,90.5,91.1,91.6,92.2,92.8,93.4,94,94.5,95.1,95.7,96.3,96.9,97.5,98.1,98.7,99.4,100,100.6,101.3,102,102.7,103.3,104,104.8,105.5,106.3,107.2,108.1,109.1,110,111.1,112.1,113.3,114.5,115.7,116.9,118.3,119.5,120.7,121.9,123.1,124.3,125.5,126.6,127.9,129.2,130.4,131.8,133.1,134.5,136.1,137.8,139.6,141.5,143.3,145.4,147.4,149.6,151.8,154.3,156.7,159.2,161.7,164.2,166.8,169.8,172.8,176.1,179.5,183,186.8,190.9,195.6,200.9,206.8,213.8,222,232.3,245,261.4,283,314.4,364.9,469.3,900.3]
    :[82.3,94.7,96.6,97.8,98.8,99.6,100.4,101,101.7,102.3,102.8,103.3,103.9,104.4,104.8,105.3,105.7,106.2,106.6,107.1,107.5,108,108.4,108.8,109.2,109.7,110.1,110.5,110.9,111.3,111.8,112.2,112.7,113.1,113.6,114.1,114.5,115,115.5,115.9,116.4,116.9,117.4,117.9,118.4,119,119.5,120,120.5,121.1,121.6,122.2,122.7,123.3,123.9,124.5,125.1,125.7,126.3,127,127.6,128.3,129,129.7,130.4,131.2,132,132.9,133.8,134.7,135.7,136.7,137.9,139.1,140.4,141.6,143,144.4,146,147.8,149.6,151.4,153.6,156,158.5,161.1,164.1,167.4,171.3,175.9,181,187.1,194.1,202.7,212.9,225.7,244.1,269,307.8,389.8,839.8];
  function rankOf(idx){var q=RANK_Q,n=q.length-1;if(!(idx>q[0]))return 1;if(idx>=q[n])return 10000;for(var i=1;i<=n;i++){if(idx<q[i]){var f=(i-1+(idx-q[i-1])/(q[i]-q[i-1]))/n;return Math.max(1,Math.min(10000,Math.round(f*10000)));}}return 10000;}
  /* the index is the yearly loss as a share of yearly income, times 1,200: index / 12 = % of yearly income */
  function incPct(r){return (Math.round(r.idx/12*10)/10).toFixed(1);}

  /* ------------------------------------------------------------------ copy */
  var T = KO ? {
    close:'닫기', exit:'나가기', back:'이전', next:'다음', done:'점수 보기', pick:'하나를 고르세요',
    dRetired:'인천 구가 2026년 7월에 바뀌었어요. 다시 골라 주세요.', dBorrowed:function(n,o){return n+'의 지역 통계는 아직 옛 '+o+' 자료를 써요.';},
    dMerged:function(o){return '광주광역시와 전라남도가 2026년 7월 전남광주통합특별시로 합쳐졌어요. 지역 통계는 아직 옛 '+o+' 자료를 써요.';},
    s1Title:'질문 8개', step:function(i){return '질문 '+i+' / 8';},
    q:[
      {type:'agesex',t:'나이와 성별은?',hint:'만 나이 기준이에요. 숫자를 직접 쓰거나 목록에서 고르세요.',ph:'예: 47',pick:'목록에서 고르기',sex:['남성','여성']},
      {type:'region',t:'사는 곳은?',hint:'시·도를 고르면 시·군·구 목록이 나와요.',p1:'시·도 선택',p2:'시·군·구 선택'},
      {type:'opts',t:'하는 일은?',o:['사무·관리','전문직(의료·법률·회계)','IT·개발','영업·서비스','교육·연구','의료·돌봄(간호·요양)','현장·생산·건설','운전·배달·운송','자영업·소상공인','공무원·공공기관','예술·프리랜서','학생','주부·가사','구직·무직','은퇴'],hours:{t:'일주일에 보통 몇 시간 일해요?',o:['20시간 이하','21~34시간','35~40시간','41~47시간','48시간 이상'],hint:'초과근무를 포함해 주세요. 모르면 고르지 않고 다음으로 넘어가도 돼요.'}},
      {type:'opts',t:'함께 사는 사람은?',o:['혼자','배우자','배우자와 자녀','배우자와 자녀 2인 이상','부모님','배우자와 부모님','배우자와 부모님과 자녀','배우자와 부모님과 자녀 2인 이상']},
      {type:'income',t:'월 소득은?',hint:'세전 월 소득, 만 원 단위예요. 숫자를 쓰거나 구간을 고르세요.',ph:'예: 420',unit:'만 원',pick:'구간에서 고르기',brackets:[['100만 원 미만',80],['100~200만 원',150],['200~300만 원',250],['300~400만 원',350],['400~500만 원',450],['500~700만 원',600],['700~1,000만 원',850],['1,000만 원 이상',1200],['1,500만 원 이상',1800]]},
      {type:'opts',t:'요즘 건강은?',o:['아주 좋음','좋음','보통','좋지 않음','아주 좋지 않음']},
      {type:'assets',t:'모아 둔 돈과 투자는?',hint:'대략의 금액을 만 원 단위로 적어 주세요. 없으면 0.',unit:'만 원',fields:[['dep','예·적금'],['stock','주식'],['deriv','옵션·선물'],['coin','코인']]},
      {type:'opts',t:'지금 사는 집은?',o:['자가','전세','부분전세(반전세)','월세'],deposit:{t:'보증금은 어떻게 지키고 있나요?',o:['전세보증보험에 가입했어요','1순위예요 (전입신고·확정일자, 선순위 대출 없음)','선순위 대출이 있거나 보증금이 집값의 80%를 넘어요'],hint:'등기부등본의 을구(근저당)와 확정일자를 보면 알 수 있어요. 모르면 고르지 않고 넘어가도 돼요. 그러면 전세 세입자 평균으로 계산해요.'}}
    ],
    resTitle:'1단계 · 내가 입력한 정보로 본 결과', resBand:'오차 범위', resEl:'1년에 예상되는 손해',
    resTop:'돈이 가장 많이 나가는 곳 3가지',
    resIdx:'위험 지수', incLine:function(p){return '연소득의 '+p+'% 손실위험';}, rankLine:function(n){return '안전 순위 '+n.toLocaleString('ko-KR')+'위 / 1만 명';},
    resIdxNote:'지수를 12로 나누면 연소득의 몇 %를 잃을 위험인지가 돼요. 지수 100이면 연소득의 8.3%예요. 낮을수록 좋아요. 안전 순위는 통계로 만든 가상의 성인 1만 명과 비교한 참고값이에요.',
    resNote:'이 계산은 지금 이 브라우저 안에서만 이루어졌어요. 질문 8개로 낸 값이라 오차 범위가 넓어요. 2단계에서 내 정보를 더하면 내 사정이 숫자에 더 반영돼요.',
    apply:'첫 화면에서 보기', share:'공유 카드 만들기', retry:'다시 답하기', goStage2:'2단계 · 찐위험 보기',
    s2Title:'2단계 · 나의 모든 정보로 찐위험', s2Lead:'금융·투자·세금·건강 정보를 더하면 내 사정이 숫자에 더 반영돼요. 오차 범위가 꼭 좁아지는 것은 아니에요. 기관 앱에서 내려받은 파일을 넣거나, 확인한 값을 직접 적으면 돼요.', s2DeviceNote:'<i class="ph ph-lock" aria-hidden="true"></i> 불러온 정보는 내 기기에만 저장돼요. 파일과 값은 기기 밖으로 나가지 않고, 점수 계산도 기기 안에서 해요. 「잠근 사본 맡겨 두기」를 켠 경우에만, 내 비밀구절로 잠근 사본이 서버에 보관돼요(우리는 열 수 없어요).', s2FormLead:'각 기관 앱에서 확인한 값을 넣어 주세요. 입력한 값은 내 기기에만 저장돼요.',
    s2Sources:[['credit','신용점수','KCB 올크레딧'],['tax','소득·재직 기간','국세청 홈택스 · 건강보험 자격득실확인서'],['bank','예금·금융투자','은행·증권 (어카운트인포)'],['loan','변동금리 대출','은행 앱 대출 계좌 · 대출 약정서'],['nhis','만성질환','건강보험공단 · 나의건강기록'],['mobility','자동차보험 가입경력','내 자동차보험 증권 · 보험사 앱']],
    s2Files:'기관에서 내려받기 · 내 파일 보관함', s2Device:'계산: 내 기기에서 (파일과 값은 기기 밖으로 나가지 않아요)',
    s2Manual:'직접 입력으로 계속', s2Saved:'이 기기에 저장된 값으로 계산', s2Need1:'먼저 1단계 질문 8개에 답해 주세요. 2단계는 그 위에 정보를 더해요.', s2Start1:'1단계 시작',
    s2Groups:[
      {k:'credit',t:'신용점수',f:[['credit','KCB(올크레딧) 신용점수 (0~1000)','num','예: 820']]},
      {k:'tax',t:'소득·직장',f:[['annualIncome','연소득 (만 원)','num','예: 5200'],['tenure','지금 직장 재직 기간 (년)','num','예: 6']]},
      {k:'bank',t:'은행·증권 (예금·금융투자)',f:[['deposits','예·적금 잔액 (만 원)','num','예: 3000'],['invest','금융투자 평가액 · 주식·펀드·채권 (만 원)','num','예: 1500'],['derivCoin','옵션·선물·코인 평가액 (만 원)','num','예: 200']]},
      {k:'loan',t:'대출',n:'변동금리 대출과 1년 안에 금리가 바뀌는 대출을 모두 더해 주세요. 주택담보대출, 전세대출, 신용대출이 들어가요.',f:[['floatLoan','변동금리 대출 잔액 (만 원, 없으면 0)','num','예: 20000']]},
      {k:'nhis',t:'건강',f:[['chronicN','진단받은 만성질환 수','sel',['없음','1개','2개','3개 이상']]]},
      {k:'mobility',t:'운전',f:[['carYears','자동차보험 가입경력','sel',['1년 미만','1~2년','2~3년','3년 이상','운전 안 함']]]}
    ],
    s2Keep:'이 기기에 저장해서 다음에도 쓰기', s2Compute:'찐위험 계산', s2Computing:'계산 중…',
    s2ResTitle:'2단계 · 찐위험 점수', s2Vs:'1단계보다', s2Synced:'서버에 반영됨 · 점수와 오차 범위, 위험 구간만', s2NotSynced:'서버 반영 대기 · 연결되면 자동으로 보내요', s2Stored:'입력값은 이 기기에만 저장됐어요',
    s2UsedT:'이번 계산에 쓴 통계', s2UsedNone:'입력한 값 가운데 통계로 반영된 항목이 아직 없어요.',
    s2Step:{krChronic:function(x){return '만성질환 '+['없음','1개','2개','3개 이상'][x.n]+' · '+(x.band==='old'?'65세 이상':'19~64세')+'의 만성질환 수별 의료비를 같은 나이대 평균과 견줬어요';},
      krCredit:function(x){return '신용점수 '+x.score+' · 이 점수대의 불량률(장기 연체 비율)을 전체 평균과 견줬어요';},
      krJobYears:function(x){return '재직 '+x.years+'년 · 이 근속 구간에서 1년 뒤 일자리 명부에 없는 비율을 전체 평균과 견줬어요';},
      krCarYears:function(x){return '보험 가입경력 '+['1년 미만','1~2년','2~3년','3년 이상'][x.i]+' · 이 가입기간의 사고 발생률을 전체 평균과 견줬어요';},
      macro2:function(){return '환율·금리 · 2단계 답을 넣어 물건값과 대출 이자가 오르는 몫을 다시 계산했어요';},
      law2:function(){return '제도 변화 · 2단계 답을 넣어 세금·보험료 규칙으로 다시 계산했어요';}},
    s2LawOrg:'국가법령정보센터', s2MacroOrg:'한국은행 · 국가데이터처', s2Approx:'근사치', s2Assumed:'얼마나 반영할지는 우리가 정한 가정',
    s2Why:{under19:'만성질환 · 19세 미만은 통계가 없어 반영하지 않았어요.',notWorking:'재직 기간 · 1단계에서 지금 일하지 않는다고 답해 반영하지 않았어요.',noDrive:'운전 · 운전하지 않는다고 답해 반영하지 않았어요.'},
    s2Edit:'값 수정', backup:'백업 파일 내려받기', restore:'백업 파일 불러오기', restored:'백업을 불러왔어요',
    chTitle:'내 위험 지수', chLead:'두 가지 방식으로 볼 수 있어요.', ch1:'1단계 · 내가 입력한 정보로', ch2:'2단계 · 나의 모든 정보로 찐위험', chNone:'아직 없음', chGo1:'질문 8개 시작', chGo2:'정보 연결·입력', chView:'자세히', chBand:'오차',
    shareTitle:'공유 카드', shareHint:'점수와 오차 범위, 영역 이름만 들어갑니다. 입력값은 카드에 들어갈 수 없어요.',
    amt:'예상 손해 금액도 넣기', export:'카드 이미지로 저장', studio:'스튜디오에서 더 꾸미기', exported:'저장했어요. 카드 이미지는 내 기기에만 있습니다.',
    curr:function(n){return '₩'+sig3(n).toLocaleString('ko-KR');},
    month:(function(){var d=new Date();return d.getFullYear()+'년 '+(d.getMonth()+1)+'월';})(), cardTop:'위험 지수', cardSub:'100 = 연소득의 8.3% · 낮을수록 안전', cardFoot:'내 기기에서 계산했어요', strongest:'가장 안전', working:'손보는 중', rankTile:'안전 순위',
    mods:{M1:'건강',M2:'사고',M3:'교통',M4:'돈',M5:'집',M6:'범죄·보안',M7:'재해·환경',M8:'마음·관계',M9:'법·제도'},
    grades:{'safe+':'매우 안전','safe':'안전','ok':'양호','watch':'주의','risk':'위험','risk+':'매우 위험'},
    whyTitle:'지수는 이렇게 나왔어요', whyHead:['영역','지수','비중','손해 몫'],
    whyRule:'지수를 12로 나누면 연소득의 몇 %를 잃을 위험인지가 돼요. 지수 100이면 연소득의 8.3%, 지수 60이면 5%예요. 이 기준선은 고정이라 다른 사람이 어떻든 움직이지 않고, 낮을수록 좋아요. 안전 순위만 다른 사람과 비교한 값인데, 실제 사용자가 아니라 통계로 만든 가상의 성인 1만 명과 비교해요. 영역별 예상 손해는 각 위험의 전국 1인당 손해를 내 연 소득에 맞춰 계산해요. 같은 위험이라도 소득이 크면 손해 금액이 커요. 영역 지수를 그대로 다 더하면 종합 지수가 돼요. 모두 통계로 낸 추정치이고, 금융·보험·의료 조언이 아니에요.',
    whyEx:'아직 질문에 답하지 않아 예시 프로필의 값입니다.', whyMine:'내가 입력한 정보로 계산한 값입니다.', whyBtn:'질문 8개로 내 지수 내기',
    stTitle:'예시 요약',
    stories:[
      {k:'교통',v:'+0.9',t:'교통이 1년에 ₩33,000 더 나가요',d:'출퇴근 운전이 주 9시간에서 11시간으로 늘었고, 그중 야간 비율이 30%예요. 노출시간이 이 영역 손해의 38%를 차지합니다.'},
      {k:'갱신',v:'↻',t:'위험 계산 기준이 새로워졌어요',d:'이번 달 최신 통계로 내 기기에서 다시 계산했어요. 지수 변화는 0.1 이내였어요.'},
      {k:'호우',v:'<i class="ph ph-umbrella" aria-hidden="true"></i>',t:'집중호우 예보가 있었어요',d:'주거 영역에 짧은 노출이 있었지만 지수는 그대로예요. 지하 주차장 침수 이력이 없는 동네예요.'},
      {k:'이번 달',v:'−0.4',t:'이번 달 전체는 지수 0.4 내려갔어요',d:'돈 −0.7, 건강 −0.3, 범죄·보안 −0.3이 교통 +0.9를 덮었어요. 비상자금이 늘어난 게 가장 컸어요.'},
      {k:'마음',v:'3.6',t:'마음·관계는 8주째 안정',d:'지수 3.6. 고립·직장 압박·돌봄 부담 지표가 모두 기준 안에 있어요. 주 1회 관계 시간을 유지 중이에요.'}
    ],
    askTitle:'물어보기',
    /* the three answers that are facts about this site, in its own words; the rest is worked out in ror-ask.js */
    askFacts:{
      how:function(r){return '지수를 12로 나누면 연소득의 몇 %를 잃을 위험인지가 돼요. 지수 100이면 연소득의 8.3%고, 이 선은 고정이라 다른 사람이 어떻든 안 움직여요. 낮을수록 좋아요. 지금 내 지수 '+Math.round(r.idx)+'에서는 연소득의 '+incPct(r)+'%고, 이 지수는 영역 지수를 그대로 다 더한 값이에요. 돈으로는 1년에 '+T.curr(r.el)+'이에요.';},
      rank:function(r){return '통계로 만든 가상의 성인 1만 명 중에서 '+rankOf(r.idx).toLocaleString('ko-KR')+'번째로 안전해요. 실제 사용자 순위가 아니라, 나이·지역·소득 분포를 공개 통계에 맞춰 만든 1만 명과 비교한 참고값이에요.';},
      data:function(){return '입력값은 이 브라우저에만 있어요. 서버에는 지수·오차 범위·위험 구간·무작위 번호만 가요. 피드 맨 아래 "영수증"에서 확인할 수 있어요. 「잠근 사본 맡겨 두기」를 켠 경우에만, 내 비밀구절로 잠근 사본이 서버에 보관돼요(우리는 열 수 없어요).';}
    },
    upDone:'공감했어요', upUndo:'공감을 취소했어요', cmTitle:'댓글', cmHint:'댓글은 코호트 이름으로만 달려요. 이름·프로필은 없어요.', cmPh:'댓글 쓰기…', cmSend:'올리기',
    cmSeed:[['서울 · 40대 · 사무직','주 2회 재택으로 바꾸고 다음 달에 +9 나왔어요.'],['경기 · 30대 · 운전·배달','저는 야간만 줄였는데 +7. 낮 운전은 그대로.'],['서울 · 50대 · 사무직','기차 통근 3주째. 아직 재계산 전이라 기다리는 중.']],
    addDone:'내 할 일에 담았어요', addDup:'이미 담겨 있어요', listTitle:'내 할 일', listEmpty:'아직 담은 게 없어요.', listNote:'이 목록은 이 브라우저에만 있어요.', listBtn:'할 일',
    saveDone:'저장했어요', saveUndo:'저장을 취소했어요', shareDone:'링크를 복사했어요', shareTitleEv:'ROR Labs · 근거 글',
    rcTitle:'내 개인정보 (데이터 영수증)', rcAgree:'동의한 내용', rcLeft:'서버가 보관하는 것', rcStay:'이 기기에만 있는 것', rcNone:'아직 없음',
    rcLeftRows:function(s){return s.synced?[['무작위 번호','····'+s.token.slice(-4)],['점수·오차 범위 ('+(s.stage2?'1·2단계':'1단계')+')','있음'],['영역 지수 (건강 제외)','8개'],['위험 구간 (금액 아님)','상위 3개'],['그룹 표시 (나라·나이대·시·도·직업군)','있음'],['소득·건강·상세 주소·입력값','없음'],['2단계 입력값','보내지 않음']]:[];},
    rcStayRows:function(s){return [['1단계 답변',s.s1?'있음':'없음'],['2단계 연결·입력값',s.s2?'있음':'없음'],['계산된 점수',s.res?'있음':'없음'],['내 할 일',s.list+'개'],['저장한 글',s.saved+'개'],['공감·댓글',s.reacts+'개'],['내 기준 가중치',s.myw?'있음':'없음']];},
    rcNote:'지수 기록은 무작위 번호로만 저장하고, 아이디는 함께 저장하지 않아요. 알림을 켜면 알림 받는 브라우저 정보 옆에 이 번호가 함께 저장돼요. 알림과 기업 제안을 둘 다 켜면 그 브라우저를 통해 계정과 이 번호가 서버에서 이어질 수 있어요. 소득·건강 정보와 상세 주소는 서버에 저장하지 않아요. 알림이나 장소 연결을 켜면 시·군·구 이름까지 저장돼요.',
    delTitle:'전부 삭제할까요?', delBody:'답변, 연결한 정보와 파일, 지수 결과, 할 일, 저장한 글, 공감·댓글, 오늘의 촉 기록을 이 브라우저에서 지워요. 서버에 있는 내 지수 기록, 계정(복구 봉인 포함), 맡겨 둔 잠근 사본, 알림 등록, 장소 목록도 함께 지워요. 고장에 대비한 서버 백업에 남은 기록도 길어도 8주 안에 사라져요. 이 계정을 다른 기기에서도 쓰고 있다면 그 기기에서도 계정을 쓸 수 없게 돼요. 이 컴퓨터에서 직접 고른 폴더(ROR-vault)의 파일은 남으니 직접 지워 주세요.', delYes:'네, 전부 삭제', delNo:'취소', delDone:'전부 지웠어요.', delFail:'서버에 연결하지 못해서 아무것도 지우지 않았어요. 잠시 뒤 다시 해 주세요.', delLocked:'내 정보가 잠겨 있어요. 폰과 PC의 장소를 연결해 뒀다면, 먼저 잠금을 풀어야 서버의 장소 목록까지 지울 수 있어요.',
    vTitle:'내 정보 잠그기', vLead:'1단계 답변과 2단계 정보를 이 기기에 암호화해 저장해요. 비밀구절은 서버에 없고 우리도 모르기 때문에, 잊으면 복구할 수 없어요.', vMigrate:'이전에 저장한 정보가 아직 암호화되지 않았어요. 비밀구절을 만들면 지금 바로 잠급니다.',
    vPass:'비밀구절 (6자 이상)', vPass2:'한 번 더', vCreate:'잠그고 저장', vShort:'6자 이상 20자 이내로 만들어 주세요', vMismatch:'두 비밀구절이 달라요', vSkip:'암호화 없이 저장 (권장하지 않음)', vHint:'한글, 영문, 숫자, 기호 다 돼요. 띄어쓰기도 괜찮아요. 확인 칸은 눈 모양을 눌러 보이게 할 수 있어요.', vShow:'비밀구절 보기', vHide:'비밀구절 숨기기',
    vUnlockTitle:'내 정보 열기', vUnlockLead:'이 기기에 암호화되어 있는 내 정보를 열려면 비밀구절을 입력하세요.', vUnlock:'열기', vWrong:'비밀구절이 맞지 않아요', vForgot:'잊었어요 · 전부 지우고 새로 시작', vForgotConfirm:'비밀구절 없이는 복구할 수 없어요. 이 기기의 정보를 모두 지우고 새로 시작할까요?',
    vLockNow:'지금 잠그기', vLocked:'잠갔어요. 다음엔 비밀구절로 여세요.', vUnlocked:'열었어요', vChange:'비밀구절 변경', vChanged:'비밀구절을 바꿨어요', vNavLock:'내 정보 열기', vNavUnlock:'잠그기 · 나가기',
    vRow:'암호화 저장', vOn:'켜짐 · AES-256, 비밀구절로 잠금', vOff:'꺼짐 · 암호화 없이 저장됨', vNoCrypto:'이 브라우저는 암호화를 지원하지 않아요', vSaved:'암호화해서 저장했어요'
  } : {
    close:'Close', exit:'Exit', back:'Back', next:'Next', done:'See my score', pick:'Pick one',
    dRetired:"Incheon's districts changed in July 2026. Please pick yours again.", dBorrowed:function(n,o){return 'Statistics for '+n+' still use the former '+o+' data.';},
    dMerged:function(o){return 'Gwangju and Jeollanam-do merged into 전남광주통합특별시 in July 2026. Statistics here still use the former '+o+' data.';},
    s1Title:'8 questions', step:function(i){return 'Question '+i+' of 8';},
    q:[
      {type:'agesex',t:'Your age and sex?',hint:'Type a number or pick from the list.',ph:'e.g. 47',pick:'Pick from list',sex:['Male','Female']},
      {type:'opts',t:'Where do you live?',o:['Big city core','Suburbs','Mid-size city','Small town','Rural']},
      {type:'opts',t:'What do you do?',o:['Office / admin','Professional (medical, legal, finance)','IT / engineering','Sales / service','Education / research','Care / nursing','Trades / factory / construction','Driving / delivery / transport','Self-employed','Public sector','Arts / freelance','Student','Homemaker','Between jobs','Retired']},
      {type:'opts',t:'Who do you live with?',o:['Alone','Partner','Partner and a child','Partner and 2+ children','Parents','Partner and parents','Partner, parents and a child','Partner, parents and 2+ children']},
      {type:'income',t:'Monthly income?',hint:'Before tax, in dollars. Type a number or pick a range.',ph:'e.g. 5200',unit:'$ / month',pick:'Pick a range',brackets:[['Under $2k',1500],['$2k–3k',2500],['$3k–4k',3500],['$4k–5k',4500],['$5k–7k',6000],['$7k–10k',8500],['$10k+',12000],['$15k+',18000]]},
      {type:'opts',t:'Your health lately?',o:['Excellent','Good','Fair','Poor','Very poor']},
      {type:'assets',t:'Savings and investments?',hint:'Rough amounts in dollars. 0 if none.',unit:'$',fields:[['dep','Savings / deposits'],['stock','Stocks'],['deriv','Options / futures'],['coin','Crypto']]},
      {type:'opts',t:'Your home?',o:['Own','Long-term deposit lease','Part deposit, part rent','Rent']}
    ],
    resTitle:'Stage 1 · from what you told us', resBand:'Range', resEl:'Expected loss per year', resTop:'Where the money actually goes',
    resIdx:'Risk index', incLine:function(p){return p+'% of yearly income at risk';}, rankLine:function(n){return 'Safety rank '+n.toLocaleString('en-US')+' of 10,000';},
    resIdxNote:'Divide the index by 12 and you get the share of your yearly income you could lose in a year. An index of 100 is 8.3%. Lower is better. The safety rank compares you with 10,000 simulated adults built from public statistics — a reference, not a ranking of real users.',
    resNote:'Computed inside this browser. Eight answers give a wide range; stage 2 brings more of your own situation into the number.',
    apply:'See it on the page', share:'Make a share card', retry:'Answer again', goStage2:'Stage 2 · real risk',
    s2Title:'Stage 2 · your real risk, from all your data', s2Lead:'Adding credit, tax, banking and health records brings more of your own situation into the number. The range does not always get narrower. Drop in files you downloaded from each provider, or type the values you see there.', s2DeviceNote:'<i class="ph ph-lock" aria-hidden="true"></i> Everything you bring in is stored only on this device. Files and values never leave it, and the score is computed here too. Only if you turn on “Keep a locked copy”, a copy locked with your passphrase is kept on our server (we can’t open it).', s2FormLead:'Enter the values you see in each provider’s app. They are stored only on this device.',
    s2Sources:[['credit','Credit, loans & guarantees','bureau'],['tax','Income & employer','tax office'],['bank','Deposits, loans, investments & cards','banks · brokers · cards'],['nhis','Visits, check-ups & prescriptions','health insurance'],['ins','Insurance & pension','aggregators'],['mobility','Driving, vehicle & accidents','navigation · vehicle history'],['life','Life records','steps · screen time · telecom']],
    s2Files:'Download from the provider · my file vault', s2Device:'Computed on your device (files and values never leave it)',
    s2Manual:'Continue with manual entry', s2Saved:'Use values saved on this device', s2Need1:'Answer the 8 stage-1 questions first. Stage 2 builds on them.', s2Start1:'Start stage 1',
    s2Groups:[
      {k:'credit',t:'Credit',f:[['credit','Credit score (0–1000)','num','e.g. 820']]},
      {k:'tax',t:'Income & employer',f:[['annualIncome','Annual income ($)','num','e.g. 62000'],['jobType','Employment','sel',['Permanent','Contract','Self-employed','Freelance','Not working']],['tenure','Years in job','num','e.g. 6']]},
      {k:'bank',t:'Banking & brokerage',f:[['deposits','Deposits & savings ($)','num','e.g. 30000'],['invest','Investments · stocks, funds, bonds ($)','num','e.g. 15000'],['derivCoin','Options, futures & crypto ($)','num','e.g. 2000'],['loanBalance','Loan balance ($)','num','e.g. 120000'],['monthlyRepay','Monthly repayment ($)','num','e.g. 850']]},
      {k:'nhis',t:'Health insurance',f:[['visits','Visits in the last year','num','e.g. 4'],['chronic','Chronic conditions','sel',['None','One','Two or more']]]},
      {k:'ins',t:'Cover',f:[['healthIns','Health / medical cover','sel',['No','Yes']],['carIns','Car / driver cover','sel',['No','Yes']]]},
      {k:'pension',t:'Pension & unemployment cover',f:[['pensionMonthly','Expected monthly pension ($)','num','e.g. 950'],['employmentInsured','Unemployment insurance','sel',['No','Yes']]]},
      {k:'mobility',t:'Driving',f:[['drivingScore','Driving score (0–100)','num','e.g. 82'],['accidents','Accidents in the last 3 years','num','e.g. 0']]},
      {k:'life',t:'Health & life records',f:[['steps','Average daily steps','num','e.g. 6500'],['screenHours','Daily phone screen time (h)','num','e.g. 4.5'],['propertyOwned','Own the home you live in','sel',['No','Yes']]]}
    ],
    s2Keep:'Save on this device for next time', s2Compute:'Compute real risk', s2Computing:'Computing…',
    s2ResTitle:'Stage 2 · real risk', s2Vs:'vs stage 1', s2Synced:'Sent to server · score, range and risk buckets only', s2NotSynced:'Waiting to sync · sends automatically when online', s2Stored:'Inputs saved only on this device',
    s2Edit:'Edit values', backup:'Download backup file', restore:'Restore from backup', restored:'Backup restored',
    chTitle:'Your risk index', chLead:'Two ways to see it.', ch1:'Stage 1 · from what you told us', ch2:'Stage 2 · real risk from all your data', chNone:'Not yet', chGo1:'Start 8 questions', chGo2:'Connect or enter data', chView:'Details', chBand:'range',
    shareTitle:'Share card', shareHint:'Score, range and domain names only. Inputs can never appear on a card.',
    amt:'Include expected loss', export:'Save card as image', studio:'Open the studio', exported:'Saved. The image exists only on your device.',
    curr:function(n){return '$'+sig3(n).toLocaleString('en-US');},
    month:(function(){var d=new Date();return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+' '+d.getFullYear();})(), cardTop:'Risk Index', cardSub:'100 = 8.3% of yearly income · lower is safer', cardFoot:'Scored on my device', strongest:'Strongest', working:'Working on', rankTile:'Safety rank',
    mods:{M1:'Health',M2:'Accidents',M3:'Transport',M4:'Money',M5:'Home',M6:'Crime',M7:'Disaster',M8:'Mind',M9:'Legal'},
    grades:{'safe+':'Very safe','safe':'Safe','ok':'OK','watch':'Watch','risk':'At risk','risk+':'High risk'},
    whyTitle:'How the index was built', whyHead:['Domain','Index','Weight','Loss share'],
    whyRule:'Divide the index by 12 and you get the share of your yearly income you could lose in a year: 100 is 8.3%, 60 is 5%. That line is fixed — it does not move when other people change — and lower is better. Only the safety rank compares you with others, and those others are 10,000 simulated adults built from public statistics, not real users. Each area\'s expected loss is the national loss per person scaled to your yearly income, so the same risk costs more in money when you earn more. Add up the area indices and you get the total exactly.',
    whyEx:'You have not answered yet, so these are the example profile’s numbers.', whyMine:'Computed from what you entered.', whyBtn:'Get my score with 8 questions',
    stTitle:'Your week',
    stories:[
      {k:'Transport',v:'+0.9',t:'Transport costs $43 more a year',d:'Commute driving went from 9 to 11 hours a week, 30% of it at night. Exposure time is 38% of this domain’s expected loss.'},
      {k:'Update',v:'↻',t:'The risk model was refreshed',d:'Recalculated on your device with this month’s statistics. The index moved less than 0.1.'},
      {k:'Rain',v:'<i class="ph ph-umbrella" aria-hidden="true"></i>',t:'A heavy-rain alert came in',d:'Short exposure in the home domain, index unchanged.'},
      {k:'Month',v:'−0.4',t:'The month nets out at −0.4',d:'Money −0.7, health −0.3 and crime −0.3 outweighed transport +0.9.'},
      {k:'Mind',v:'3.6',t:'Mind & relationships steady 8 weeks',d:'Index 3.6. Isolation, workplace strain and care load all inside baseline.'}
    ],
    askTitle:'Ask',
    /* the three answers that are facts about this site, in its own words; the rest is worked out in ror-ask.js */
    askFacts:{
      how:function(r){return 'Divide the index by 12 and you get the share of your yearly income lost in a year: 100 is 8.3%. That line is fixed, so it does not move when other people change. Lower is better. Your '+Math.round(r.idx)+' is '+incPct(r)+'% of your yearly income — the area indices added up, '+T.curr(r.el)+' a year.';},
      rank:function(r){return 'Among 10,000 simulated adults built from public statistics, you are number '+rankOf(r.idx).toLocaleString('en-US')+' from the safest. It is a reference, not a ranking of real users.';},
      data:function(){return 'Your inputs stay in this browser. The server gets the index, its range, risk buckets and a pseudonymous token. See the receipt at the bottom of the feed. Only if you turn on “Keep a locked copy”, a copy locked with your passphrase is kept on our server (we can’t open it).';}
    },
    upDone:'Upvoted', upUndo:'Upvote removed', cmTitle:'Comments', cmHint:'Comments carry a cohort name only.', cmPh:'Write a comment…', cmSend:'Post',
    cmSeed:[['Seoul · 40s · office','Two remote days a week, +9 the next month.'],['Gyeonggi · 30s · delivery','I only cut night driving: +7.'],['Seoul · 50s · office','Third week on the train. Waiting for the recalculation.']],
    addDone:'Added to my list', addDup:'Already on your list', listTitle:'My list', listEmpty:'Nothing yet.', listNote:'This list lives only in this browser.', listBtn:'List',
    saveDone:'Saved', saveUndo:'Unsaved', shareDone:'Link copied', shareTitleEv:'ROR Labs · Evidence',
    rcTitle:'My privacy (data receipt)', rcAgree:'What you agreed to', rcLeft:'Kept on our server', rcStay:'Only on this device', rcNone:'Nothing yet',
    rcLeftRows:function(s){return s.synced?[['Pseudonymous token','····'+s.token.slice(-4)],['Score & range ('+(s.stage2?'stages 1·2':'stage 1')+')','yes'],['Area indexes (without health)','8'],['Risk buckets (no amounts)','top 3'],['Group label (country, age band, region, job group)','yes'],['Income, health, street address, inputs','never'],['Stage-2 inputs','not sent']]:[];},
    rcStayRows:function(s){return [['Stage-1 answers',s.s1?'yes':'none'],['Stage-2 data',s.s2?'yes':'none'],['Computed scores',s.res?'yes':'none'],['My list',s.list],['Saved posts',s.saved],['Upvotes & comments',s.reacts],['My own weights',s.myw?'yes':'none']];},
    rcNote:'The index record is stored under a random anonymous number only, without your ID. If you turn alerts on, this number is stored next to the browser that gets them. With both alerts and business offers on, through that browser the server can connect your account and this number. Income, health details and your street address are not stored on the server. With alerts or place pairing on, district names are stored.',
    delTitle:'Delete everything?', delBody:'This removes your answers, connected data and files, index results, list, saved posts, reactions and your 오늘의 촉 game record from this browser, and deletes your index, your account, any locked copy you kept and your alert subscription from the server. Copies in the server’s backups are gone within 8 weeks at most. If you use this account on other devices, it stops working there too. Files in a folder you chose on this computer stay there; delete that folder yourself.', delYes:'Yes, delete everything', delNo:'Cancel', delDone:'Deleted.', delFail:'Couldn’t reach the server, so nothing was deleted. Please try again.', delLocked:'Your data is locked. If you linked your places between devices, unlock first so that list can be deleted from the server too.',
    vTitle:'Lock my data', vLead:'Your stage-1 answers and stage-2 data are encrypted on this device. The passphrase never reaches the server and we cannot recover it.', vMigrate:'Data saved earlier is not encrypted yet. Create a passphrase to lock it now.',
    vPass:'Passphrase (6+ characters)', vPass2:'Repeat it', vCreate:'Lock and save', vShort:'Use 6 to 20 characters', vMismatch:'The two passphrases differ', vSkip:'Save without encryption (not recommended)', vHint:'Any characters work: letters, numbers, symbols, even spaces. Tap the eye to reveal the second box.', vShow:'Show passphrase', vHide:'Hide passphrase',
    vUnlockTitle:'Unlock my data', vUnlockLead:'Enter your passphrase to open the data encrypted on this device.', vUnlock:'Unlock', vWrong:'Wrong passphrase', vForgot:'Forgot it · wipe and start over', vForgotConfirm:'Without the passphrase nothing can be recovered. Wipe this device’s data and start over?',
    vLockNow:'Lock now', vLocked:'Locked. Use your passphrase next time.', vUnlocked:'Unlocked', vChange:'Change passphrase', vChanged:'Passphrase changed', vNavLock:'Unlock my data', vNavUnlock:'Lock · sign out',
    vRow:'Encrypted storage', vOn:'On · AES-256, passphrase-locked', vOff:'Off · saved unencrypted', vNoCrypto:'This browser cannot encrypt', vSaved:'Encrypted and saved'
  };

  /* ------------------------------------------------------------------ storage & state */
  function ls(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}}
  function uuid(){if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){var r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16);});}
  var state={i:0,s1:null,s2:null,r1:null,r2:null,list:ls('ror-list')||[],saved:ls('ror-saved')||{},ups:ls('ror-ups')||{},cm:ls('ror-cm')||{},token:ls('ror-token'),synced:ls('ror-synced')||null,where:null,vault:ls('ror-vault')||null,key:null,locked:false,plain:false,needsMigration:false};
  if(!state.token){state.token=uuid();ls('ror-token',state.token);}
  var CRYPTO=!!(window.crypto&&crypto.subtle&&window.TextEncoder);
  var draft={assets:{}},s2draft={};
  /* answers saved under 광주광역시·전라남도 read as 전남광주통합특별시 (merged 2026-07-01, same 시·군·구, same statistics); stored so at the next save */
  function nowSido(s){if(!s||!s.sido||!E.currentSido)return s;var n=E.currentSido(s.sido);if(n===s.sido)return s;var c=JSON.parse(JSON.stringify(s));c.sido=n;return c;}
  function hydrate(){state.s1=nowSido(state.s1);draft=state.s1?JSON.parse(JSON.stringify(state.s1)):{assets:{}};s2draft=state.s2?JSON.parse(JSON.stringify(state.s2)):{};state.r1=state.s1?E.stage1(state.s1):null;state.r2=(state.s1&&state.s2)?E.stage2(state.s1,state.s2):null;}
  if(state.vault){state.locked=true;}
  else{var lg1=ls('ror-s1'),lg2=ls('ror-s2');if(lg1||lg2){state.s1=lg1;state.s2=lg2;state.plain=true;state.needsMigration=CRYPTO;}}
  hydrate();

  /* ---- Encrypted Vault: PBKDF2-SHA256 (250k) → AES-256-GCM, passphrase never leaves the device ---- */
  var enc=new TextEncoder(),dec=new TextDecoder();
  function b64(u8){var s='';for(var i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s);}
  function unb64(str){var b=atob(str),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
  /* sealed on-device lists (index history, visit log): never in the backup file or the vault blob */
  var sealed=window.RORSealed?window.RORSealed.create({ls:ls,subtle:crypto.subtle,getKey:function(){return state.key;},getVault:function(){return state.vault;}}):null;
  if(sealed)sealed.loadAll();
  function deriveKey(pass,salt){return crypto.subtle.importKey('raw',enc.encode(pass.normalize?pass.normalize('NFC'):pass),'PBKDF2',false,['deriveKey']).then(function(km){return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:250000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);});}
  function vaultWrite(){ /* encrypt {s1,s2} with the in-memory key */
    if(!state.key)return Promise.reject(new Error('locked'));
    var iv=crypto.getRandomValues(new Uint8Array(12));var data=enc.encode(JSON.stringify({s1:state.s1,s2:state.s2,pl:state.places||null,t:Date.now()}));
    return crypto.subtle.encrypt({name:'AES-GCM',iv:iv},state.key,data).then(function(ct){state.vault={v:1,kdf:'PBKDF2-SHA256-250k',salt:state.vault.salt,iv:b64(iv),ct:b64(new Uint8Array(ct))};ls('ror-vault',state.vault);ls('ror-s1',null);ls('ror-s2',null);state.plain=false;state.needsMigration=false;if(window.RORKeep)window.RORKeep.changed();return sealed?sealed.resealAll():undefined;});
  }
  function vaultCreate(pass){var salt=crypto.getRandomValues(new Uint8Array(16));return deriveKey(pass,salt).then(function(k){state.key=k;state.vault={salt:b64(salt)};state.locked=false;return vaultWrite();});}
  function vaultOpen(pass){var v=state.vault;return deriveKey(pass,unb64(v.salt)).then(function(k){return crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(v.iv)},k,unb64(v.ct)).then(function(pt){var o=JSON.parse(dec.decode(pt));state.key=k;state.s1=o.s1||null;state.s2=o.s2||null;state.places=o.pl||null;state.locked=false;hydrate();if(window.RORKeep)window.RORKeep.opened();return sealed?sealed.loadAll().then(function(){if(window.RORWeek){window.RORWeek.record();if(window.RORWeek.watchStart)window.RORWeek.watchStart();}}):undefined;});});}
  function vaultLock(){state.key=null;if(window.RORWeek&&window.RORWeek.watchStop)window.RORWeek.watchStop();if(sealed)sealed.clear();state.s1=null;state.s2=null;state.places=null;state.locked=!!state.vault;hydrate();updateLockBadge();if(window.RORFiles&&window.RORFiles.reset)window.RORFiles.reset();try{document.dispatchEvent(new CustomEvent('ror:lock'));}catch(e){}applyToPage(cur());}
  function persistSensitive(cb){ /* save s1/s2 on device; sets up the vault on first use */
    if(!CRYPTO||state.plain&&!state.vault&&state.skipVault){ls('ror-s1',state.s1);ls('ror-s2',state.s2);state.plain=true;cb&&cb();return;}
    if(state.key){vaultWrite().then(function(){updateLockBadge();cb&&cb();});return;}
    /* locked data on this device: ask for its passphrase, never start a new sign-up over it. What was just answered is kept. */
    if(state.vault&&state.locked){var s1=state.s1,s2=state.s2;openUnlock(function(){if(s1)state.s1=s1;if(s2)state.s2=s2;hydrate();applyToPage(cur());persistSensitive(cb);});return;}
    openSetup(function(){cb&&cb();},false);
  }
  function reopenWith(render){open(function(mm){mm.appendChild(el('div','ob-body'));render(mm);});}
  function gate(fn){return function(){if(state.locked)openUnlock(fn);else fn();};}

  /* the sample shown before anyone answers: a real engine run on an average-wage 40-year-old, so it can never
     drift away from what the engine actually produces. The Korean one is counted for the month of the rank table above
     (RANK_MONTH in tools/scale/population.js), so its rank, and the numbers written in the page, hold in every month. */
  var EXAMPLE=null;
  function exampleAnswers(){
    return KO?{sido:'서울특별시',sgg:'서초구',age:40,sex:'m',occ:0,hours:2,house:1,income:363,health:1,housing:1,deposit:0,country:'KR',asOf:'2027-01',assets:{dep:1000,stock:500,deriv:0,coin:0}}
            :{age:40,sex:'m',occ:0,house:1,income:4500,health:1,housing:1,country:'US',fx:1,assets:{dep:12000,stock:6000,deriv:0,coin:0}};
  }
  function example(){
    if(EXAMPLE)return EXAMPLE;
    try{EXAMPLE=E.stage1(exampleAnswers());EXAMPLE.stage=0;}catch(e){EXAMPLE={m:{},mi:{},idx:0,idxLo:0,idxHi:0,grade:'ok',el:0,elMonths:0,top:[],best:'M7',shares:{},stage:0};}
    return EXAMPLE;
  }
  function cur(){return state.r2||state.r1||example();}

  /* ------------------------------------------------------------------ styles */
  var css='.ob-ov{position:fixed;inset:0;background:rgba(17,14,34,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);z-index:60;display:flex;align-items:center;justify-content:center;padding:16px}'+
  '.ob-m{width:min(600px,100%);max-height:92vh;max-height:92dvh;overflow:auto;background:var(--surface,#fff);color:var(--ink,#141414);border:1px solid var(--line,#E4E4EA);border-radius:24px;padding:26px 26px 22px;box-shadow:0 30px 80px rgba(0,0,0,.35);position:relative}'+
  /* scrollbar: a thin rounded bar inside the window, clear of its rounded corners. Phones keep their own. */
  '@media (hover:hover) and (pointer:fine) and (forced-colors:none){.ob-ov *::-webkit-scrollbar{width:12px;height:12px}.ob-ov *::-webkit-scrollbar-button{display:none}.ob-ov *::-webkit-scrollbar-track,.ob-ov *::-webkit-scrollbar-corner{background:transparent}.ob-ov *::-webkit-scrollbar-thumb{border:3px solid transparent;border-radius:999px;background:color-mix(in srgb,var(--muted,#5C5C66) 65%,transparent);background-clip:content-box}.ob-ov *::-webkit-scrollbar-thumb:hover{background-color:var(--muted,#5C5C66)}.ob-m::-webkit-scrollbar-track{margin:20px 0}}'+
  '@supports not selector(::-webkit-scrollbar){.ob-ov *{scrollbar-width:thin;scrollbar-color:var(--muted,#5C5C66) transparent}}'+
  '.ob-x{position:absolute;top:10px;right:10px;height:var(--btn-h,40px);padding:0 12px 0 14px;border-radius:var(--radius-btn,10px);border:1px solid var(--line,#E4E4EA);background:var(--surface-2,#F6F6F6);color:var(--ink,#141414);font:inherit;font-size:13px;font-weight:700;cursor:pointer;line-height:1;z-index:1;display:inline-flex;align-items:center;gap:6px}.ob-x:hover{border-color:var(--navy,#3F39FC)}.ob-x b{font-size:18px;font-weight:400}.ob-m>.ob-body>.ob-eb:first-child{padding-right:96px;min-height:26px}.ob-pw{position:relative;display:flex;min-width:0}.ob-pw .ob-num{padding-right:48px}.ob-eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:var(--muted,#5C5C66);cursor:pointer;display:grid;place-items:center}.ob-eye:hover{background:var(--surface-2,#F6F6F6)}.ob-eye[aria-pressed=true]{color:var(--navy,#3F39FC)}.ob-eye svg{width:20px;height:20px}.ob-pwh{margin-top:8px}'+
  '.ob-eb{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--navy,#3F39FC)}.ob-eb.lg{font-size:18px;letter-spacing:0;line-height:1.4;margin-bottom:2px}'+
  /* the way back inside a window (ror-risk.js): the same button as the exit, on the other side, with a row of its own */
  '.ob-bk{position:absolute;top:10px;left:26px;height:var(--btn-h,40px);padding:0 16px 0 14px;border-radius:var(--radius-btn,10px);border:1px solid var(--line,#E4E4EA);background:var(--surface-2,#F6F6F6);color:var(--ink,#141414);font:inherit;font-size:15px;font-weight:700;cursor:pointer;line-height:1;z-index:1}.ob-bk:hover{border-color:var(--navy,#3F39FC)}.ob-bk:focus-visible{outline:3px solid var(--blue,#3F39FC);outline-offset:2px}.ob-bk+.ob-body{padding-top:42px}.ob-q[tabindex]:focus{outline:none}'+
  '.ob-prog{display:flex;gap:5px;margin:12px 0 18px}.ob-prog i{flex:1;height:5px;border-radius:99px;background:var(--line,#E4E4EA)}.ob-prog i.on{background:var(--navy,#3F39FC)}'+
  '.ob-q{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:0 0 4px;line-height:1.2}.ob-h{color:var(--muted,#5C5C66);font-size:13px;margin:0 0 14px;line-height:1.5}'+
  '.ob-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ob-opts.c3{grid-template-columns:1fr 1fr 1fr}.ob-opt{border:1.5px solid var(--line,#E4E4EA);background:var(--surface,#fff);color:var(--ink,#141414);border-radius:14px;padding:13px 14px;font:inherit;font-size:14px;font-weight:600;text-align:left;cursor:pointer;transition:border-color .12s,background .12s}'+
  '.ob-opt:hover{border-color:var(--navy,#3F39FC)}.ob-opt.on{border-color:var(--navy,#3F39FC);background:var(--navy-soft,#DAE0FE)}.ob-opt:focus-visible,.ob-b:focus-visible{outline:3px solid var(--blue,#3F39FC);outline-offset:2px}'+
  '.ob-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ob-num,.ob-sel{border:1.5px solid var(--line,#E4E4EA);background:var(--surface,#fff);color:var(--ink,#141414);border-radius:14px;padding:13px 14px;font:inherit;font-size:17px;font-weight:700;width:100%;min-width:0}.ob-num:focus,.ob-sel:focus{outline:none;border-color:var(--navy,#3F39FC)}.ob-num.bad{border-color:var(--bad,#C63B3B)}.ob-num::-webkit-outer-spin-button,.ob-num::-webkit-inner-spin-button{-webkit-appearance:none}.ob-num{-moz-appearance:textfield}'+
  '.ob-lbl{font-size:12px;color:var(--muted,#5C5C66);margin:10px 0 6px;font-weight:700}.ob-field{display:flex;flex-direction:column}.ob-field .ob-lbl{margin-top:0}.ob-field .u{font-size:11px;color:var(--muted,#5C5C66);margin-top:4px}'+
  '.ob-ft{display:flex;justify-content:space-between;gap:10px;margin-top:20px;flex-wrap:wrap}'+
  '.ob-b{min-height:var(--btn-h,40px);border-radius:var(--radius-btn,10px);padding:8px 18px;font:inherit;font-weight:700;font-size:15px;line-height:1.45;border:1px solid transparent;cursor:pointer;white-space:nowrap}'+
  '.ob-b.pri{background:var(--accent,#DAE0FE);color:var(--accent-ink,#1A1466)}.ob-b.pri:disabled{opacity:.45;cursor:not-allowed}.ob-b.gh{background:transparent;border-color:var(--line,#E4E4EA);color:var(--ink,#141414)}.ob-b.nv{background:var(--navy,#3F39FC);color:#fff}.ob-b.bad{background:var(--bad,#C63B3B);color:#fff}.ob-b.sm{padding:6px 12px;font-size:13px;min-height:calc(var(--btn-h,40px) - 4px)}'+
  '.ob-res{text-align:center}.ob-big{font-size:clamp(34px,7.4vw,58px);font-weight:800;letter-spacing:-.04em;line-height:1.05;margin-top:6px;font-variant-numeric:tabular-nums}'+
  '.ob-sub{font-size:15px;font-weight:600;color:var(--muted);margin-top:8px}.ob-delta{font-size:15px;font-weight:700;margin-top:4px}.ob-delta.up{color:var(--good,#1C8E5A)}.ob-delta.dn{color:var(--bad,#C63B3B)}'+
  '.ob-kv{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:18px 0 14px;text-align:left}.ob-kv>div{background:var(--surface-2,#F6F6F6);border-radius:14px;padding:12px 14px}.ob-kv .k{font-size:12px;color:var(--muted,#5C5C66)}.ob-kv .v{font-size:20px;font-weight:800;letter-spacing:-.02em;margin-top:2px;font-variant-numeric:tabular-nums}.ob-kv .full{grid-column:span 2}'+
  '.ob-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.ob-chip{background:var(--navy-soft,#DAE0FE);color:var(--navy,#3F39FC);border-radius:8px;padding:4px 10px;font-size:13px;font-weight:700;border:0;font-family:inherit;cursor:pointer}'+
  
  '.ob-note{font-size:12px;color:var(--muted,#5C5C66);text-align:left;background:var(--surface-2,#F6F6F6);border-radius:12px;padding:10px 12px;margin-top:6px;line-height:1.5}.ob-note.ok{color:var(--good,#1C8E5A)}.ob-note.warn{color:var(--warn,#D98A1C)}'+
  '.ob-res .ob-ft{justify-content:center}'+
  '.ob-src{display:grid;gap:8px;margin-top:12px}.ob-src>div{display:flex;align-items:center;gap:12px;border:1px solid var(--line,#E4E4EA);border-radius:14px;padding:12px 14px}.ob-src i{width:36px;height:36px;border-radius:10px;background:var(--navy-soft,#DAE0FE);display:grid;place-items:center;color:var(--navy,#3F39FC);font-weight:900;font-size:14px;font-style:normal;flex:none}.ob-src b{display:block;font-size:14px}.ob-src small{color:var(--muted,#5C5C66);font-size:12px}.ob-src .st{margin-left:auto;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:var(--surface-2,#F6F6F6);color:var(--muted,#5C5C66);white-space:nowrap}.ob-src .st.on{background:var(--good-soft,#DDF3E6);color:var(--good,#1C8E5A)}'+
  '.ob-certs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.ob-certs button{border:1.5px solid var(--line,#E4E4EA);background:var(--surface,#fff);color:var(--ink,#141414);border-radius:14px;padding:12px 8px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.ob-certs button:hover{border-color:var(--navy,#3F39FC)}'+
  '.ob-grp{border:1px solid var(--line,#E4E4EA);border-radius:14px;padding:12px 14px;margin-top:10px}.ob-grp .gt{font-size:13px;font-weight:800;margin-bottom:8px;display:flex;align-items:center;gap:8px}.ob-grp .gt i{width:8px;height:8px;border-radius:50%;background:var(--navy,#3F39FC)}'+
  '.ob-sw{display:flex;align-items:center;gap:8px;font-size:14px;margin-top:12px}.ob-sw input{width:18px;height:18px}'+
  '.ob-ch{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}.ob-ch>div{border:1.5px solid var(--line,#E4E4EA);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:6px}.ob-ch .t{font-size:13px;font-weight:700;color:var(--muted,#5C5C66)}.ob-ch .s{font-size:44px;font-weight:800;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}.ob-ch .s small{font-size:13px;color:var(--muted,#5C5C66);font-weight:500;letter-spacing:0;margin-left:6px}.ob-ch .ob-b{margin-top:auto;align-self:flex-start}.ob-ch>div.on{border-color:var(--navy,#3F39FC);background:var(--navy-soft,#DAE0FE)}'+
  '.ob-tbl{width:100%;border-collapse:collapse;font-size:14px;margin-top:10px}.ob-tbl th{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#5C5C66);text-align:left;padding:6px 4px;border-bottom:1px solid var(--line,#E4E4EA)}.ob-tbl td{padding:8px 4px;border-bottom:1px solid var(--line,#E4E4EA);vertical-align:middle;font-variant-numeric:tabular-nums}.ob-tbl td.r{text-align:right;font-weight:700}.ob-bar{height:8px;background:var(--gauge-track,#E4E4EA);border-radius:99px;overflow:hidden;min-width:80px}.ob-bar i{display:block;height:100%;background:var(--navy,#3F39FC);border-radius:99px}.ob-bar i.low{background:var(--warn,#D98A1C)}'+
  '.ob-share .card-share{margin:14px auto 0;max-width:340px}.ob-skins{display:flex;gap:10px;justify-content:center;margin-top:14px}.ob-skins button{width:38px;height:38px;border-radius:50%;border:2px solid var(--line,#E4E4EA);cursor:pointer}.ob-skins button.on{border-color:var(--ink,#141414)}.ob-skins .aurora{background:linear-gradient(160deg,#2A16C8,#3F39FC 55%,#09B9FB)}.ob-skins .ink{background:linear-gradient(160deg,#201E1E,#201E1E)}.ob-skins .paper{background:linear-gradient(160deg,#F6F6F6,#DAE0FE)}.ob-msg{font-size:13px;color:var(--good,#1C8E5A);text-align:center;min-height:18px;margin-top:8px}'+
  '.ob-st{background:linear-gradient(160deg,#201E1E,#2A16C8);color:#fff;border:0;padding:0;overflow:hidden;width:min(420px,100%);aspect-ratio:9/16;max-height:92vh;max-height:92dvh;display:flex;flex-direction:column;user-select:none}.ob-st .ob-x{background:rgba(255,255,255,.18);border-color:transparent;color:#fff}'+
  '.ob-stp{display:flex;gap:4px;padding:14px 14px 0}.ob-stp i{flex:1;height:3px;border-radius:99px;background:rgba(255,255,255,.3);overflow:hidden}.ob-stp i b{display:block;height:100%;width:0;background:#fff}.ob-stp i.done b{width:100%}.ob-stp i.run b{animation:obst 8s linear forwards}@keyframes obst{from{width:0}to{width:100%}}'+
  '.ob-sth{padding:16px 22px 0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.8}.ob-stb{flex:1;display:flex;flex-direction:column;justify-content:flex-end;padding:22px 24px 30px}.ob-stv{font-size:88px;font-weight:800;letter-spacing:-.05em;line-height:1}.ob-stt{font-size:24px;font-weight:800;margin-top:14px;letter-spacing:-.02em;line-height:1.2}.ob-std{font-size:15px;opacity:.9;margin-top:10px;line-height:1.5}.ob-stn{position:absolute;top:0;bottom:0;width:35%;cursor:pointer}.ob-stn.l{left:0}.ob-stn.r{right:0}.ob-stb .ob-ft,.ob-stb .ob-stsrc{position:relative;z-index:1}'+
  '.ob-chat{display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow:auto;padding:4px 0;margin-top:10px}.ob-u,.ob-a{max-width:86%;padding:10px 12px;border-radius:16px;font-size:14px;line-height:1.45}.ob-u{align-self:flex-end;background:var(--navy,#3F39FC);color:#fff;border-bottom-right-radius:4px}.ob-a{align-self:flex-start;background:var(--surface-2,#F6F6F6);border-bottom-left-radius:4px}'+
  '.ob-in{display:flex;gap:8px;margin-top:12px}.ob-in input{flex:1;min-width:0;border:1px solid var(--line,#E4E4EA);border-radius:var(--radius-btn,10px);padding:8px 14px;min-height:var(--btn-h,40px);font:inherit;font-size:16px;background:var(--surface,#fff);color:var(--ink,#141414)}'+
  '.ob-cm{display:grid;gap:10px;margin-top:10px;max-height:44vh;overflow:auto}.ob-cm div{background:var(--surface-2,#F6F6F6);border-radius:12px;padding:10px 12px;font-size:14px}.ob-cm b{display:block;font-size:12px;color:var(--muted,#5C5C66);margin-bottom:3px}'+
  '.ob-li{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:8px}.ob-li li{display:flex;justify-content:space-between;align-items:center;gap:10px;background:var(--surface-2,#F6F6F6);border-radius:12px;padding:10px 12px;font-size:14px}.ob-li li b{font-weight:600}.ob-li li span{color:var(--good,#1C8E5A);font-weight:800;white-space:nowrap}.ob-li li button{border:0;background:transparent;color:var(--muted,#5C5C66);cursor:pointer;font-size:16px}'+
  '.ob-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:var(--ink,#141414);color:var(--ground,#fff);padding:12px 18px;border-radius:999px;font-size:14px;font-weight:600;z-index:70;box-shadow:0 10px 30px rgba(0,0,0,.3);opacity:0;transition:opacity .2s;max-width:90vw;text-align:center}.ob-toast.on{opacity:1}'+
  '.react button.on{color:var(--navy,#3F39FC);font-weight:800}.t-score .foot,.t-story .foot,.t-ask .foot,.t-score .big,.hero .story{cursor:pointer}'+
  '@media (max-width:560px){.ob-opts,.ob-opts.c3,.ob-row,.ob-ch,.ob-certs{grid-template-columns:1fr}}'+
  '@media (prefers-reduced-motion:no-preference){.ob-m{animation:obin .22s ease-out}@keyframes obin{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  /* ------------------------------------------------------------------ modal, toast, helpers */
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function esc_(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  var lastFocus=null;
  function open(build,mcls){
    close();lastFocus=document.activeElement;
    var ov=el('div','ob-ov'),m=el('div','ob-m'+(mcls?' '+mcls:''));m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
    var x=el('button','ob-x','<span>'+T.exit+'</span><b>×</b>');x.type='button';x.setAttribute('aria-label',T.exit);x.onclick=function(){close();};
    m.appendChild(x);ov.appendChild(m);document.body.appendChild(ov);document.body.style.overflow='hidden';
    /* no backdrop-click dismiss: a stray tap outside must not throw the answers away */
    document.addEventListener('keydown',esc);
    build(m);
    if(!(history.state&&history.state.ror))try{history.pushState({ror:1},'');}catch(e){}
    var f=m.querySelector('input.ob-num,input,select,button.ob-opt,button.ob-b');if(f&&!m.classList.contains('ob-st'))try{f.focus({preventScroll:true});}catch(e){}m.scrollTop=0;
  }
  function esc(e){if(e.key==='Escape')close();}
  function close(fromPop){var ov=document.querySelector('.ob-ov');if(ov){if(ov._cleanup)ov._cleanup();ov.remove();}document.body.style.overflow='';document.removeEventListener('keydown',esc);if(lastFocus&&lastFocus.focus)try{lastFocus.focus();}catch(e){}
    if(ov&&fromPop!==true&&history.state&&history.state.ror){ignorePop=true;try{history.back();}catch(e){ignorePop=false;}}}
  /* Phone/browser back while a modal is open: step back inside it when it can, otherwise close it. Never leaves the page. */
  var ignorePop=false;
  window.addEventListener('popstate',function(){
    var ov=document.querySelector('.ob-ov'),m=ov&&ov.firstChild;
    if(ignorePop){ignorePop=false;if(ov&&!(history.state&&history.state.ror))try{history.pushState({ror:1},'');}catch(e){}return;}
    if(!ov)return;
    if(m&&m._onBack&&m._onBack()){if(!(history.state&&history.state.ror))try{history.pushState({ror:1},'');}catch(e){}return;}   /* a step back that opened a new window has pushed its own */
    close(true);
  });
  var toastT;function toast(msg){var t=document.querySelector('.ob-toast');if(!t){t=el('div','ob-toast');document.body.appendChild(t);}t.textContent=msg;requestAnimationFrame(function(){t.classList.add('on');});clearTimeout(toastT);toastT=setTimeout(function(){t.classList.remove('on');},2400);}
  function num(v){v=parseFloat(String(v).replace(/,/g,''));return isFinite(v)?v:null;}
  function mkNum(ph,val,onin){var n=document.createElement('input');n.type='number';n.inputMode='decimal';n.className='ob-num';n.placeholder=ph||'';if(val!=null&&val!=='')n.value=val;n.addEventListener('input',function(){onin(n.value,n);});return n;}
  function mkSel(opts,val,onch,ph){var s=document.createElement('select');s.className='ob-sel';if(ph){var o0=document.createElement('option');o0.value='';o0.textContent=ph;s.appendChild(o0);}opts.forEach(function(o){var op=document.createElement('option');op.value=o[0];op.textContent=o[1];if(val!=null&&String(val)===String(o[0]))op.selected=true;s.appendChild(op);});s.addEventListener('change',function(){onch(s.value,s);});return s;}

  /* a saved district that is no longer listed (인천 중구·동구·서구) must be picked again; a new one borrows its former district's statistics */
  function inRegionList(sido,sgg){return E.regionList(sido).some(function(r){return r.name===sgg;});}
  function districtNote(sido,sgg){
    if(!sido||!sgg)return null;
    if(!inRegionList(sido,sgg))return E.retiredDistricts(sido).indexOf(sgg)>=0?{cls:'ob-note warn',text:T.dRetired}:null;
    var old=E.KR_ALIAS[sido+'|'+sgg];if(old)return {cls:'ob-note',text:T.dBorrowed(sgg,old)};
    var ds=E.dataSido?E.dataSido(sido,sgg):sido;return ds!==sido?{cls:'ob-note',text:T.dMerged(ds)}:null;
  }
  function showDistrictNote(box,sido,sgg){var n=districtNote(sido,sgg);box.hidden=!n;if(n){box.className=n.cls;box.textContent=n.text;}}

  /* ------------------------------------------------------------------ server client */
  function api(path,body,method,refusals){
    return fetch(API+path,{method:method||'POST',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,credentials:'omit'})
      .then(function(r){
        if(r.ok)return r.json();
        /* a caller that passes refusals=true gets the server's own answer for a refusal ({error:'taken'}, {error:'rate'}…) */
        if(refusals&&r.status>=400&&r.status<500)return r.json().then(function(b){if(b&&typeof b.error==='string')return b;throw new Error('http '+r.status);},function(){throw new Error('http '+r.status);});
        throw new Error('http '+r.status);
      });
  }
  function sync(r){ /* only the whitelisted payload leaves the device */
    if(!state.s1||!r||!r.stage)return Promise.resolve(false);
    var p=E.serverPayload(state.token,state.s1,r);
    return api('/scores',p).then(function(res){state.synced={t:Date.now(),stage:r.stage,cohort:res.cohort||null};ls('ror-synced',state.synced);return true;}).catch(function(){return false;});
  }

  /* ------------------------------------------------------------------ vault modals */
  var EYE_ON='<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>',EYE_OFF='<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24\"/><line x1=\"1\" y1=\"1\" x2=\"23\" y2=\"23\"/></svg>';
  /* mode 'text': typed characters stay visible (first box). mode 'eye': hidden, with a show/hide toggle (confirm + unlock boxes). */
  function passField(ph,mode){var i=document.createElement('input');i.type=mode==='text'?'text':'password';i.className='ob-num';i.style.fontSize='16px';i.placeholder=ph;i.autocomplete=mode==='text'?'off':'new-password';i.autocapitalize='off';i.spellcheck=false;i.setAttribute('aria-label',ph);i.box=i;
    if(mode!=='eye')return i;
    var w=el('div','ob-pw'),b=el('button','ob-eye',EYE_OFF);b.type='button';b.setAttribute('aria-label',T.vShow);b.setAttribute('aria-pressed','false');b.tabIndex=-1;
    b.onclick=function(){var show=i.type==='password';i.type=show?'text':'password';b.innerHTML=show?EYE_ON:EYE_OFF;b.setAttribute('aria-label',show?T.vHide:T.vShow);b.setAttribute('aria-pressed',String(show));try{i.focus();}catch(e){}};
    w.appendChild(i);w.appendChild(b);i.box=w;return i;}
  function openSetup(cb,migrating){
    if(window.RORAccount)return window.RORAccount.setup(cb,migrating);
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-lock" aria-hidden="true"></i> '+T.vTitle));body.appendChild(el('p','ob-h',(migrating||state.needsMigration?T.vMigrate+' ':'')+T.vLead));
      var p1=passField(T.vPass,'text'),p2=passField(T.vPass2,'eye');var row=el('div','ob-row');row.appendChild(p1.box);row.appendChild(p2.box);body.appendChild(row);body.appendChild(el('p','ob-h ob-pwh',T.vHint));
      var err=el('div','ob-note warn','');err.hidden=true;body.appendChild(err);
      var ft=el('div','ob-ft');var go=el('button','ob-b pri',T.vCreate);go.type='button';
      function submit(){var a=p1.value,b=p2.value;if(a.length<6){err.textContent=T.vShort;err.hidden=false;return;}if(a!==b){err.textContent=T.vMismatch;err.hidden=false;return;}go.disabled=true;
        var salt=crypto.getRandomValues(new Uint8Array(16));
        deriveKey(a,salt).then(function(k){state.key=k;state.vault={salt:b64(salt)};state.locked=false;return vaultWrite();}).then(function(){updateLockBadge();toast(T.vSaved);close();cb&&cb();}).catch(function(){go.disabled=false;err.textContent=T.vNoCrypto;err.hidden=false;});}
      go.onclick=submit;p2.addEventListener('keydown',function(e){if(e.key==='Enter')submit();});
      var sk=el('button','ob-b gh sm',T.vSkip);sk.type='button';sk.onclick=function(){state.skipVault=true;ls('ror-s1',state.s1);ls('ror-s2',state.s2);state.plain=true;state.needsMigration=false;close();cb&&cb();};
      ft.appendChild(sk);ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }
  function openUnlock(cb){
    if(window.RORAccount)return window.RORAccount.unlock(cb);
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-lock" aria-hidden="true"></i> '+T.vUnlockTitle));body.appendChild(el('p','ob-h',T.vUnlockLead));
      var p1=passField(T.vPass,'eye');p1.autocomplete='current-password';body.appendChild(p1.box);var err=el('div','ob-note warn',T.vWrong);err.hidden=true;body.appendChild(err);
      var ft=el('div','ob-ft');var go=el('button','ob-b pri',T.vUnlock);go.type='button';
      function submit(){if(!p1.value||go.disabled)return;go.disabled=true;vaultOpen(p1.value).then(function(){updateLockBadge();applyToPage(cur());toast(T.vUnlocked);close();cb&&cb();}).catch(function(){go.disabled=false;err.hidden=false;p1.select();});}
      go.onclick=submit;p1.addEventListener('keydown',function(e){if(e.key==='Enter')submit();});
      ft.style.justifyContent='flex-end';ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }
  function openChangePass(){
    if(window.RORAccount)return window.RORAccount.changePass();
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb','<i class="ph ph-lock" aria-hidden="true"></i> '+T.vChange));
      var p1=passField(T.vPass,'text'),p2=passField(T.vPass2,'eye');var row=el('div','ob-row');row.appendChild(p1.box);row.appendChild(p2.box);body.appendChild(row);body.appendChild(el('p','ob-h ob-pwh',T.vHint));
      var err=el('div','ob-note warn','');err.hidden=true;body.appendChild(err);
      var ft=el('div','ob-ft');ft.style.justifyContent='center';var go=el('button','ob-b pri',T.vChange);go.type='button';
      go.onclick=function(){var a=p1.value,b=p2.value;if(a.length<6){err.textContent=T.vShort;err.hidden=false;return;}if(a!==b){err.textContent=T.vMismatch;err.hidden=false;return;}var salt=crypto.getRandomValues(new Uint8Array(16));deriveKey(a,salt).then(function(k){state.key=k;state.vault.salt=b64(salt);return vaultWrite();}).then(function(){toast(T.vChanged);close();});};
      ft.appendChild(go);body.appendChild(ft);m.appendChild(body);
    });
  }
  function updateLockBadge(){var b=document.querySelector('.ob-lockbtn');if(!state.vault&&!state.locked){if(b)b.hidden=true;return;}if(!b){var nav=document.querySelector('.nav .wrap');if(!nav)return;b=el('button','ob-lockbtn','');b.type='button';b.style.cssText='border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:var(--radius-btn,10px);padding:8px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap';var ref=nav.querySelector('.ob-listbtn,.theme,.lang');nav.insertBefore(b,ref||null);}b.hidden=false;var lt=state.locked?T.vNavLock:T.vNavUnlock;b.innerHTML='<i class="ph ph-'+(state.locked?'lock':'lock-open')+'" aria-hidden="true"></i><span class="lbl"> '+lt+'</span>';b.setAttribute('aria-label',lt);b.onclick=state.locked?function(){openUnlock();}:function(){vaultLock();toast(T.vLocked);};}

  /* ------------------------------------------------------------------ stage 1 */
  var OPT_KEY=['','','occ','house','','health','','housing'];
  function openOnboard(){state.i=0;open(renderQ);}
  function valid(i){
    var d=draft,q=T.q[i];
    switch(q.type){
      case 'agesex':return d.age>=15&&d.age<=99&&(d.sex==='m'||d.sex==='f');
      case 'region':return !!d.sido&&!!d.sgg&&inRegionList(d.sido,d.sgg);
      case 'opts':var key=OPT_KEY[i]||('q'+i);return d[key]!=null;
      case 'income':return d.income>0;
      case 'assets':return true;
    }
    return false;
  }
  function renderQ(m){
    var i=state.i,q=T.q[i],d=draft;
    var body=m.querySelector('.ob-body')||el('div','ob-body');body.innerHTML='';body.className='ob-body';
    body.appendChild(el('div','ob-eb',T.s1Title+' · '+T.step(i+1)));
    var prog=el('div','ob-prog');for(var k=0;k<8;k++){var b=el('i');if(k<=i)b.className='on';prog.appendChild(b);}body.appendChild(prog);
    body.appendChild(el('h3','ob-q',q.t));body.appendChild(el('p','ob-h',q.hint||T.pick));
    var nx=el('button','ob-b pri',i===7?T.done:T.next);nx.type='button';nx.onclick=go;
    function refresh(){nx.disabled=!valid(i);}
    var wrap=el('div');
    if(q.type==='agesex'){
      var row=el('div','ob-row');
      var ages=[];for(var a=15;a<=99;a++)ages.push([a,a]);
      var sel=mkSel(ages,d.age,function(v){d.age=parseInt(v,10)||null;n.value=d.age||'';refresh();},q.pick);
      var n=mkNum(q.ph,d.age,function(v,inp){var x=parseInt(v,10);if(x>=15&&x<=99){d.age=x;inp.classList.remove('bad');sel.value=String(x);}else{d.age=null;if(v)inp.classList.add('bad');}refresh();});n.min='15';n.max='99';n.setAttribute('aria-label',q.t);
      row.appendChild(n);row.appendChild(sel);wrap.appendChild(row);
      wrap.appendChild(el('div','ob-lbl',KO?'성별':'Sex'));
      var sx=el('div','ob-opts');[['m',q.sex[0]],['f',q.sex[1]]].forEach(function(o){var btn=el('button','ob-opt'+(d.sex===o[0]?' on':''),o[1]);btn.type='button';btn.onclick=function(){d.sex=o[0];[].forEach.call(sx.children,function(c){c.classList.remove('on')});btn.classList.add('on');refresh();};sx.appendChild(btn);});
      wrap.appendChild(sx);
    }else if(q.type==='region'){
      var row2=el('div','ob-row');
      var sidos=Object.keys(E.KR_REGIONS).map(function(s){return [s,s];});
      var dnote=el('div','ob-note');dnote.hidden=true;
      var sgg=mkSel([],d.sgg,function(v){d.sgg=v||null;showDistrictNote(dnote,d.sido,d.sgg);refresh();},q.p2);
      function fillSgg(){sgg.innerHTML='';var o0=document.createElement('option');o0.value='';o0.textContent=q.p2;sgg.appendChild(o0);E.regionList(d.sido).forEach(function(r){var op=document.createElement('option');op.value=r.name;op.textContent=r.name+(r.special?' (특례시)':'');if(d.sgg===r.name)op.selected=true;sgg.appendChild(op);});}
      var sido=mkSel(sidos,d.sido,function(v){d.sido=v||null;d.sgg=null;fillSgg();showDistrictNote(dnote,d.sido,d.sgg);refresh();},q.p1);
      if(d.sido)fillSgg();showDistrictNote(dnote,d.sido,d.sgg);
      row2.appendChild(sido);row2.appendChild(sgg);wrap.appendChild(row2);wrap.appendChild(dnote);
    }else if(q.type==='opts'){
      var key=OPT_KEY[i]||('q'+i);
      var opts=el('div','ob-opts'+(q.o.length>8?' c3':''));
      /* follow-up on the same screen (optional): workers pick weekly hours; 전세·반전세 pick how the deposit is protected */
      var FU=key==='occ'&&q.hours?{c:q.hours,k:'hours',on:function(j){return j!=null&&j<=10;}}:key==='housing'&&q.deposit?{c:q.deposit,k:'deposit',on:function(j){return j===1||j===2;}}:null;
      var hb=null;
      var showFU=function(scroll){if(!hb)return;hb.hidden=!FU.on(d[key]);if(scroll&&!hb.hidden&&hb.scrollIntoView)hb.scrollIntoView({block:'nearest',behavior:'smooth'});};
      q.o.forEach(function(o,j){var btn=el('button','ob-opt'+(d[key]===j?' on':''),o);btn.type='button';btn.onclick=function(){d[key]=j;[].forEach.call(opts.children,function(c){c.classList.remove('on')});btn.classList.add('on');refresh();
        if(FU){if(FU.on(j)){showFU(true);return;}delete d[FU.k];}setTimeout(go,160);};opts.appendChild(btn);});
      wrap.appendChild(opts);
      if(FU){
        hb=el('div','ob-hrs');hb.appendChild(el('div','ob-lbl',FU.c.t));
        var ho=el('div','ob-opts'+(FU.c.o.length>3?' c3':''));
        FU.c.o.forEach(function(o,j){var b=el('button','ob-opt'+(d[FU.k]===j?' on':''),o);b.type='button';b.onclick=function(){d[FU.k]=j;[].forEach.call(ho.children,function(c){c.classList.remove('on')});b.classList.add('on');setTimeout(go,160);};ho.appendChild(b);});
        hb.appendChild(ho);hb.appendChild(el('p','ob-h',FU.c.hint));wrap.appendChild(hb);showFU(false);
      }
    }else if(q.type==='income'){
      var row3=el('div','ob-row');
      var bsel=mkSel(q.brackets.map(function(b){return [b[1],b[0]];}),null,function(v){if(v){d.income=+v;inc.value=v;}refresh();},q.pick);
      var inc=mkNum(q.ph,d.income,function(v,inp){var x=num(v);if(x!=null&&x>=0){d.income=x;inp.classList.remove('bad');bsel.value='';}else{d.income=null;if(v)inp.classList.add('bad');}refresh();});inc.min='0';inc.setAttribute('aria-label',q.t);
      row3.appendChild(inc);row3.appendChild(bsel);wrap.appendChild(row3);
      wrap.appendChild(el('div','ob-lbl',q.unit));
    }else if(q.type==='assets'){
      d.assets=d.assets||{};var row4=el('div','ob-row');
      q.fields.forEach(function(f){var fd=el('div','ob-field');fd.appendChild(el('div','ob-lbl',f[1]));var n2=mkNum('0',d.assets[f[0]],function(v){var x=num(v);d.assets[f[0]]=x!=null&&x>=0?x:0;});n2.min='0';n2.setAttribute('aria-label',f[1]);fd.appendChild(n2);fd.appendChild(el('div','u',q.unit));row4.appendChild(fd);});
      wrap.appendChild(row4);
    }
    body.appendChild(wrap);
    var ft=el('div','ob-ft');
    var bk=el('button','ob-b gh',T.back);bk.type='button';bk.disabled=i===0;bk.onclick=function(){if(state.i>0){state.i--;renderQ(m);}};m._onBack=function(){if(state.i>0){state.i--;renderQ(m);return true;}return false;};
    ft.appendChild(bk);ft.appendChild(nx);body.appendChild(ft);refresh();
    if(!body.parentNode)m.appendChild(body);
    function go(){if(!valid(state.i))return;if(state.i<7){state.i++;renderQ(m);}else{finish1(m);}}
  }
  function finish1(m){
    var s1=JSON.parse(JSON.stringify(draft));s1.country=KO?'KR':'US';s1.fx=KO?10000:1;
    if(!KO){s1.regionCat=s1.q1!=null?s1.q1:2;}
    state.s1=s1;state.r1=E.stage1(s1);
    if(state.s2){state.r2=E.stage2(s1,state.s2);}
    applyToPage(cur());   /* now, not on a button: the window can be closed at any point after this */
    sync(state.r1);
    /* and once more when it is saved: the day's record, and the tile that reads it, begin only then */
    persistSensitive(function(){if(!state.r1)return;applyToPage(cur());if(m.isConnected)renderRes1(m);else reopenWith(renderRes1);});
  }
  function renderRes1(m){
    if(window.RORWeek)window.RORWeek.record();   /* the result is on screen: note today's index on this device */
    m._onBack=null;var r=state.r1,body=m.querySelector('.ob-body');body.innerHTML='';body.className='ob-body ob-res';
    body.appendChild(el('div','ob-eb',T.resTitle));
    body.appendChild(el('div','ob-big',T.curr(r.el)));
    body.appendChild(el('div','ob-sub',T.incLine(incPct(r))+' · '+T.resIdx+' '+Math.round(r.idx)+' · '+T.grades[r.grade]+' · '+T.rankLine(rankOf(r.idx))));
    body.appendChild(kvBlock(r));
    body.appendChild(el('div','ob-note',T.resIdxNote));
    body.appendChild(el('div','ob-note',T.resNote));
    var ft=el('div','ob-ft');
    var s2=el('button','ob-b nv',T.goStage2);s2.type='button';s2.onclick=openStage2;
    var ap=el('button','ob-b pri',T.apply);ap.type='button';ap.onclick=function(){close();var t=document.getElementById('today');if(t)t.scrollIntoView({behavior:'smooth'});};
    var sh=el('button','ob-b gh',T.share);sh.type='button';sh.onclick=openShare;
    var rt=el('button','ob-b gh',T.retry);rt.type='button';rt.onclick=function(){state.i=0;renderQ(m);};
    ft.appendChild(s2);ft.appendChild(ap);ft.appendChild(sh);ft.appendChild(rt);body.appendChild(ft);
  }
  function kvBlock(r){
    var kv=el('div','ob-kv');
    kv.appendChild(el('div','','<div class="k">'+T.resBand+'</div><div class="v">'+T.curr(r.elLo)+' ~ '+T.curr(r.elHi)+'</div>'));
    kv.appendChild(el('div','','<div class="k">'+T.resIdx+'</div><div class="v">'+Math.round(r.idx)+' <small style="font-weight:500;color:var(--muted)">'+Math.round(r.idxLo)+'~'+Math.round(r.idxHi)+'</small></div>'));
    var top=el('div','full','<div class="k">'+T.resTop+'</div>');var ch=el('div','ob-chips');
    r.top.forEach(function(k){var c=el('button','ob-chip',T.mods[k]+' '+T.curr((r.el||0)*((r.shares||{})[k]||0)));c.type='button';c.onclick=openWhy;ch.appendChild(c);});top.appendChild(ch);kv.appendChild(top);
    var ab=window.RORActions?window.RORActions.resultBlock(r):null;if(ab)kv.appendChild(ab);return kv;
  }

  /* ------------------------------------------------------------------ stage 2 */
  function openStage2(){
    if(!state.s1){open(function(m){var b=el('div','ob-body');b.appendChild(el('div','ob-eb',T.s2Title));b.appendChild(el('p','ob-h',T.s2Need1));var ft=el('div','ob-ft');var g=el('button','ob-b pri',T.s2Start1);g.type='button';g.onclick=openOnboard;ft.appendChild(g);b.appendChild(ft);m.appendChild(b);});return;}
    open(renderConnect);
  }
  function s2has(k){if(!state.s2)return false;if(k==='law')return LAW.filled(state.s2,state.s1,E.month())>0;var keys={ins:['ins','pension']}[k]||[k];var gs=T.s2Groups.filter(function(x){return keys.indexOf(x.k)>-1;});return gs.some(function(g){return g.f.some(function(f){var v=state.s2[f[0]];return v!=null&&v!==''&&v!==false;});});}
  function renderConnect(m){
    m._onBack=null;var body=m.querySelector('.ob-body')||el('div','ob-body');body.innerHTML='';body.className='ob-body';
    body.appendChild(el('div','ob-eb',T.s2Title));body.appendChild(el('p','ob-h',T.s2Lead));
    var src=el('div','ob-src');
    T.s2Sources.concat(LAW?LAW.SOURCES:[]).forEach(function(s,i){var has=s2has(s[0]);src.appendChild(el('div','','<i>'+(i+1)+'</i><div><b>'+s[1]+'</b><small>'+s[2]+'</small></div><span class="st'+(has?' on':'')+'">'+(has?(KO?'입력됨':'entered'):(KO?'입력 전':'not yet'))+'</span>'));});
    body.appendChild(src);
    var note=el('div','ob-note ok',T.s2DeviceNote);note.style.marginTop='12px';body.appendChild(note);
    var ft=el('div','ob-ft');
    var man=el('button','ob-b pri',T.s2Manual);man.type='button';man.onclick=function(){renderForm(m);};
    var fv=el('button','ob-b nv',T.s2Files);fv.type='button';fv.onclick=function(){if(window.RORFiles)window.RORFiles.open();};
    ft.appendChild(fv);ft.appendChild(man);
    if(state.s2){var sv=el('button','ob-b gh',T.s2Saved);sv.type='button';sv.onclick=function(){computeStage2(m,sv);};ft.appendChild(sv);}
    body.appendChild(ft);
    if(!body.parentNode)m.appendChild(body);
  }
  function renderForm(m){
    var body=m.querySelector('.ob-body');body.innerHTML='';body.className='ob-body';
    body.appendChild(el('div','ob-eb',T.s2Title));body.appendChild(el('p','ob-h',T.s2FormLead));
    T.s2Groups.forEach(function(g){
      var grp=el('div','ob-grp');grp.appendChild(el('div','gt','<i></i>'+g.t));
      if(g.n){var gn=el('div','ob-note',g.n);gn.style.margin='0 0 10px';grp.appendChild(gn);}
      var row=el('div','ob-row');
      g.f.forEach(function(f){var fd=el('div','ob-field');fd.appendChild(el('div','ob-lbl',f[1]));
        if(f[2]==='num'){var n=mkNum(f[3],s2draft[f[0]],function(v){var x=num(v);s2draft[f[0]]=x!=null?x:'';});n.min='0';n.setAttribute('aria-label',f[1]);fd.appendChild(n);}
        else{var opts=f[3].map(function(o,j){return [j,o];});var cur_=s2draft[f[0]];if(cur_===true)cur_=1;if(cur_===false)cur_=0;var s=mkSel(opts,cur_,function(v){s2draft[f[0]]=v===''?'':+v;},KO?'선택':'Select');fd.appendChild(s);}
        row.appendChild(fd);});
      grp.appendChild(row);body.appendChild(grp);
    });
    if(LAW)LAW.form(body,{el:el,mkNum:mkNum,mkSel:mkSel,get:function(){return s2draft;},set:function(k,v){s2draft[k]=v;},stored:function(){return state.s2;},s1:state.s1,month:E.month()});
    var keep=el('label','ob-sw');var kc=document.createElement('input');kc.type='checkbox';kc.checked=true;keep.appendChild(kc);keep.appendChild(document.createTextNode(' '+T.s2Keep));body.appendChild(keep);
    var ft=el('div','ob-ft');
    var bk=el('button','ob-b gh',T.back);bk.type='button';bk.onclick=function(){renderConnect(m);};m._onBack=function(){renderConnect(m);return true;};
    var go=el('button','ob-b pri',T.s2Compute);go.type='button';go.onclick=function(){state.s2=withSns(s2Clean(s2draft),state.s2);if(kc.checked){persistSensitive(function(){computeStage2(m,go);});}else{if(state.key)vaultWrite();else{ls('ror-s2',null);}computeStage2(m,go);}};
    ft.appendChild(bk);ft.appendChild(go);body.appendChild(ft);
  }
  /* what is kept from the form: in Korean only the fields the form shows (older saved names are dropped), and the answers of ror-law.js */
  function s2Clean(d){
    var shown={},out={},k;T.s2Groups.forEach(function(g){g.f.forEach(function(f){shown[f[0]]=1;});});
    for(k in d)if(d[k]!==''&&d[k]!=null&&(!KO||shown[k]))out[k]=d[k];
    if(KO){var law=LAW?LAW.clean(d):d;LAW_KEYS.split(' ').forEach(function(f){if(law[f]!=null&&law[f]!=='')out[f]=law[f];});}
    if(!KO){out.healthIns=out.healthIns===1||out.healthIns===true;out.carIns=out.carIns===1||out.carIns===true;}
    return out;
  }
  /* the SNS numbers are not in the form (ror-mind-ui.js puts them in): they stay as they are at this moment */
  function withSns(out,now){var next={},k;for(k in out)if(k!=='sns')next[k]=out[k];if(now&&now.sns)next.sns=now.sns;return next;}
  /* the statistics behind this result: one line per step, with who published it, the year, and what is approximate or assumed */
  function s2UsedBlock(r){
    if(!T.s2Step)return null;
    var box=el('div','ob-note'),ul=el('ul',''),n=0;ul.style.cssText='margin:6px 0 0;padding-left:18px';
    box.appendChild(el('b','',T.s2UsedT));
    Object.keys(r.trace2||{}).forEach(function(mod){(r.trace2[mod]||[]).forEach(function(s){
      var say=T.s2Step[s.f],x=s.x||{};if(!say)return;
      /* the core gives this step no source: its rules come from the law table. 0: these answers moved nothing */
      if(s.f==='law2'){if(!s.v)return;var law=E.lawInfo?E.lawInfo():null;x={org:T.s2LawOrg,year:law?String(law.read).slice(0,4):''};}
      if(s.f==='macro2')x={org:T.s2MacroOrg,year:r.macro?r.macro.since+'~'+r.macro.to:''};
      var tags=[esc_(x.org||'')+' '+esc_(x.year||'')];if(x.approx)tags.push(T.s2Approx);if(x.assumed)tags.push(T.s2Assumed);
      ul.appendChild(el('li','',esc_(say(x))+'<br><small>'+tags.join(' · ')+'</small>'));n++;});});
    (r.skipped2||[]).forEach(function(k){var why=T.s2Why[k.why];if(why){ul.appendChild(el('li','',esc_(why)));n++;}});
    if(n)box.appendChild(ul);else box.appendChild(el('div','',T.s2UsedNone));
    return box;
  }
  function computeStage2(m,btn){
    if(btn){btn.disabled=true;btn.textContent=T.s2Computing;}
    /* stage 2 is computed only on this device: its inputs never leave it (privacy policy §3). Only the score is synced. */
    state.r2=E.stage2(state.s1,state.s2);state.where='device';applyToPage(cur());
    sync(state.r2).then(function(ok){if(!state.r2)return;state.r2.synced=ok;if(m&&m.isConnected)renderRes2(m);else reopenWith(renderRes2);});
  }
  /* stage 2 again with what state.s2 holds now, no window opened (ror-mind-ui.js: the SNS numbers changed). Same flow as computeStage2. */
  function recompute(){if(!state.s1)return null;state.r2=state.s2?E.stage2(state.s1,state.s2):null;if(state.r2){state.where='device';sync(state.r2);}applyToPage(cur());return state.r2;}
  function renderRes2(m){
    if(window.RORWeek)window.RORWeek.record();
    var r=state.r2,body=m.querySelector('.ob-body');body.innerHTML='';body.className='ob-body ob-res';
    body.appendChild(el('div','ob-eb',T.s2ResTitle));
    body.appendChild(el('div','ob-big',T.curr(r.el)));
    body.appendChild(el('div','ob-sub',T.incLine(incPct(r))+' · '+T.resIdx+' '+Math.round(r.idx)+' · '+T.grades[r.grade]+' · '+T.rankLine(rankOf(r.idx))));
    var base=state.r1?state.r1.idx:(r.stage1Idx!=null?r.stage1Idx:r.idx);var d=Math.round((r.idx-base)*10)/10;
    /* the index falls when things are better, so a negative change is the good one */
    body.appendChild(el('div','ob-delta '+(d<=0?'up':'dn'),T.s2Vs+' '+T.resIdx+' '+(d>0?'+':'')+d));
    body.appendChild(kvBlock(r));
    var used=s2UsedBlock(r);if(used)body.appendChild(used);
    body.appendChild(el('div','ob-note',T.s2Device));
    body.appendChild(el('div','ob-note '+(r.synced?'ok':'warn'),r.synced?T.s2Synced:T.s2NotSynced));
    body.appendChild(el('div','ob-note',T.s2Stored));
    var ft=el('div','ob-ft');
    var ap=el('button','ob-b pri',T.apply);ap.type='button';ap.onclick=function(){close();var t=document.getElementById('today');if(t)t.scrollIntoView({behavior:'smooth'});};
    var sh=el('button','ob-b gh',T.share);sh.type='button';sh.onclick=openShare;
    var ed=el('button','ob-b gh',T.s2Edit);ed.type='button';ed.onclick=function(){renderForm(m);};
    var bu=el('button','ob-b gh',T.backup);bu.type='button';bu.onclick=downloadBackup;
    ft.appendChild(ap);ft.appendChild(sh);ft.appendChild(ed);ft.appendChild(bu);body.appendChild(ft);
  }

  /* ------------------------------------------------------------------ chooser (nav CTA) */
  function openChooser(){
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb',T.chTitle));body.appendChild(el('p','ob-h',T.chLead));
      var ch=el('div','ob-ch');
      function card(title,r,goLbl,goFn,viewFn){var c=el('div',r?'on':'');c.appendChild(el('div','t',title));c.appendChild(el('div','s',r?(T.curr(r.el)+'<small>'+T.resIdx+' '+Math.round(r.idx)+' · '+T.grades[r.grade]+'</small>'):'<small>'+T.chNone+'</small>'));var b=el('button','ob-b '+(r?'gh sm':'pri sm'),r?T.chView:goLbl);b.type='button';b.onclick=r?viewFn:goFn;c.appendChild(b);if(r){var b2=el('button','ob-b gh sm',goLbl);b2.type='button';b2.onclick=goFn;c.appendChild(b2);}return c;}
      ch.appendChild(card(T.ch1,state.r1,T.chGo1,openOnboard,function(){open(function(mm){mm.appendChild(el('div','ob-body'));renderRes1(mm);});}));
      ch.appendChild(card(T.ch2,state.r2,T.chGo2,openStage2,function(){open(function(mm){mm.appendChild(el('div','ob-body'));renderRes2(mm);});}));
      body.appendChild(ch);m.appendChild(body);
    });
  }

  /* ------------------------------------------------------------------ backup / restore */
  /* what a backup holds; the same content is what safekeeping locks and leaves on the server (ror-keep.js) */
  function backupData(){var data={v:3,t:Date.now(),token:state.token,list:state.list,vault:state.vault||null,files:ls('ror-files')||null,streak:window.RORStreak?window.RORStreak.get():(ls('ror-streak')||null)};   /* files: the record list (confirmed numbers and file names), still encrypted with the vault key; streak: the weekly goal and streak record */if(!state.vault){data.s1=state.s1;data.s2=state.s2;}return data;}
  function downloadBackup(){var data=backupData();var a=document.createElement('a');a.download='ror-backup-'+new Date().toISOString().slice(0,10)+'.json';a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(data));document.body.appendChild(a);a.click();a.remove();toast(KO?'백업 파일을 내려받았어요':'Backup downloaded');}
  /* the record list in a backup is an encrypted blob written as base64: anything else is left out */
  function okFiles(v){return typeof v==='string'&&v.length>0&&v.length<=4194304&&/^[A-Za-z0-9+\/=]+$/.test(v);}
  /* a backup with locked answers takes this device's place: still locked, to be opened with its passphrase */
  function adoptBackup(d){if(sealed)sealed.wipe();state.vault=d.vault;ls('ror-vault',d.vault);ls('ror-files',okFiles(d.files)?d.files:null);if(window.RORFiles&&window.RORFiles.reset)window.RORFiles.reset();ls('ror-s1',null);ls('ror-s2',null);state.key=null;state.locked=true;state.s1=null;state.s2=null;hydrate();if(d.token){state.token=d.token;ls('ror-token',d.token);}if(d.list){state.list=d.list;if(window.RORActions)window.RORActions.adopt();else ls('ror-list',d.list);}if(window.RORStreak)window.RORStreak.adopt(d.streak);updateLockBadge();applyToPage(cur());}
  function restoreBackup(){var inp=document.createElement('input');inp.type='file';inp.accept='application/json';inp.onchange=function(){var f=inp.files[0];if(!f)return;var rd=new FileReader();rd.onload=function(){try{var d=JSON.parse(rd.result);if(d.vault&&d.vault.ct){adoptBackup(d);toast(T.restored);openUnlock();return;}if(d.s1){state.s1=d.s1;ls('ror-s1',d.s1);draft=JSON.parse(JSON.stringify(d.s1));state.r1=E.stage1(d.s1);}if(d.s2){state.s2=d.s2;ls('ror-s2',d.s2);s2draft=JSON.parse(JSON.stringify(d.s2));if(state.s1)state.r2=E.stage2(state.s1,d.s2);}if(d.token){state.token=d.token;ls('ror-token',d.token);}if(d.list){state.list=d.list;if(window.RORActions)window.RORActions.adopt();else ls('ror-list',d.list);}if(window.RORStreak)window.RORStreak.adopt(d.streak);if(okFiles(d.files)){ls('ror-files',d.files);if(window.RORFiles&&window.RORFiles.reset)window.RORFiles.reset();}applyToPage(cur());toast(T.restored);close();if(d.s1||d.s2)persistSensitive();}catch(e){toast('!');}};rd.readAsText(f);};inp.click();}

  /* ------------------------------------------------------------------ apply numbers to page */
  /* a number and its particle: 0 1 3 6 7 8 are read with a final consonant (영 일 삼 육 칠 팔), 2 4 5 9 without */
  function afterNum(n,closed,open){return n+(/[013678]$/.test(String(n))?closed:open);}
  /* every place that shows one of these numbers names it itself, data-my="idx" and so on, and is written directly. Nothing is
     looked for by its old text: that text is another one in another month, with another engine or a saved older model. */
  function numbersOf(r){
    var idx=String(Math.round(r.idx)),rank=rankOf(r.idx);
    return {idx:idx,idxSubj:afterNum(idx,'이','가'),idxIf:afterNum(idx,'이면','면'),   /* 지수 96이, 109가 · 96이면, 104면 */
      pct:incPct(r)+'%',el:T.curr(r.el),range:Math.round(r.idxLo)+'~'+Math.round(r.idxHi),grade:T.grades[r.grade],
      rank:KO?rank.toLocaleString('ko-KR')+'위':rank.toLocaleString('en-US'),best:T.mods[r.best],top:T.mods[r.top[0]]};
  }
  function showNumbers(r,root){
    var v=numbersOf(r);root=root||document;
    [].forEach.call(root.querySelectorAll('[data-my]'),function(e){var t=v[e.getAttribute('data-my')];if(t!=null)e.textContent=t;});
    /* the example graph keeps its line, not its numbers: next to a result of one's own they would read as one's own.
       What was there is kept, and put back when the page shows the sample again (locked). */
    [].forEach.call(root.querySelectorAll('[data-own]'),function(e){swap(e,'data-own','data-sample',e.textContent,function(t){e.textContent=t;});});
    [].forEach.call(root.querySelectorAll('[data-own-label]'),function(e){swap(e,'data-own-label','data-sample-label',e.getAttribute('aria-label'),function(t){e.setAttribute('aria-label',t);});});
    function swap(e,own,kept,now,put){
      if(r.stage){if(!e.hasAttribute(kept))e.setAttribute(kept,now);put(e.getAttribute(own));}
      else if(e.hasAttribute(kept))put(e.getAttribute(kept));
    }
  }
  /* the result this device holds, or the sample (stage 0) when it holds none any more: everything on the page that listens
     to ror:score follows */
  function applyToPage(r){
    if(!r||!(r.idx>0))return;
    showNumbers(r);
    /* the ring is a burden meter: a full circle is index 200 (16.7% of yearly income), half is index 100 */
    var fill=Math.max(0,Math.min(100,r.idx/2));
    var ring=document.querySelector('.hero .ringmini');if(ring)ring.style.background='conic-gradient(var(--navy) 0 '+fill+'%,var(--gauge-track) '+fill+'% 100%)';
    try{document.dispatchEvent(new CustomEvent('ror:score',{detail:{idx:r.idx,idxLo:r.idxLo,idxHi:r.idxHi,grade:r.grade,shares:r.shares,mi:r.mi,el:r.el,elMonths:r.elMonths,incPct:incPct(r),rank:rankOf(r.idx),stage:r.stage}}));}catch(e){}
  }
  if(state.r1||state.r2)applyToPage(cur());
  else if(cur().idx>0)showNumbers(cur());   /* the sample: the same numbers as in the circle, whatever model this device has */

  /* ------------------------------------------------------------------ why */
  function openWhy(){
    open(function(m){
      var r=cur(),b=E.burden(r.m);
      var body=el('div','ob-body');
      body.appendChild(el('div','ob-eb',T.whyTitle+(r.stage?' · '+(KO?r.stage+'단계':'stage '+r.stage):'')));
      body.appendChild(el('h3','ob-q',T.curr(r.el)+' <span style="font-size:14px;font-weight:500;color:var(--muted)">· '+T.resIdx+' '+Math.round(r.idx)+' ('+Math.round(r.idxLo)+'~'+Math.round(r.idxHi)+') · '+T.grades[r.grade]+'</span>'));
      body.appendChild(el('p','ob-h',r.stage?T.whyMine:T.whyEx));
      var tb=el('table','ob-tbl');tb.innerHTML='<tr><th>'+T.whyHead[0]+'</th><th></th><th style="text-align:right">'+T.whyHead[1]+'</th><th style="text-align:right">'+T.whyHead[2]+'</th><th style="text-align:right">'+T.whyHead[3]+'</th></tr>';
      var W=E.weights?E.weights((state.s1||exampleAnswers()).country):E.W;   /* the U.S. keeps its own weights */
      var mi=r.mi||{},mx=0,k0;for(k0 in mi)if(mi[k0]>mx)mx=mi[k0];
      Object.keys(mi).sort(function(a,c){return mi[c]-mi[a];}).forEach(function(k){
        var share=(r.shares||{})[k]*100;
        tb.appendChild(el('tr','','<td>'+T.mods[k]+'</td><td><div class="ob-bar"><i class="'+(mi[k]>=15?'low':'')+'" style="width:'+(mx?mi[k]/mx*100:0)+'%"></i></div></td><td class="r">'+mi[k].toFixed(1)+'</td><td class="r" style="font-weight:500;color:var(--muted)">'+(W[k]*100).toFixed(0)+'%</td><td class="r">'+share.toFixed(0)+'%</td>'));
      });
      body.appendChild(tb);body.appendChild(el('div','ob-note',T.whyRule+' · '+T.resEl+' '+T.curr(r.el)));
      var ft=el('div','ob-ft');ft.style.justifyContent='center';
      if(!r.stage){var b1=el('button','ob-b pri',T.whyBtn);b1.type='button';b1.onclick=gate(openOnboard);ft.appendChild(b1);}
      var b2=el('button','ob-b gh',T.close);b2.type='button';b2.onclick=function(){close();};ft.appendChild(b2);
      body.appendChild(ft);m.appendChild(body);
    });
  }

  /* ------------------------------------------------------------------ stories */
  function openStories(start,cards,opts){
    opts=opts||{};
    open(function(m){
      var i=start||0,timer=null,S=cards||T.stories,title=opts.title||T.stTitle;
      var prog=el('div','ob-stp');S.forEach(function(){prog.appendChild(el('i','','<b></b>'));});
      var head=el('div','ob-sth',title),bd=el('div','ob-stb');var L=el('div','ob-stn l'),R=el('div','ob-stn r');
      m.appendChild(prog);m.appendChild(head);m.appendChild(bd);m.appendChild(L);m.appendChild(R);
      function show(n){if(n<0)n=0;if(n>=S.length){close();return;}i=n;var s=S[i];bd.innerHTML='<div class="ob-stv">'+s.v+'</div><div class="ob-stt">'+s.t+'</div><div class="ob-std">'+s.d+'</div>';
        [].forEach.call(prog.children,function(p,k){p.className=k<i?'done':(k===i?'run':'');if(k===i){var b=p.firstChild;b.style.animation='none';void b.offsetWidth;b.style.animation='';}});
        head.textContent=title+' · '+s.k+' · '+(i+1)+'/'+S.length;clearTimeout(timer);var hold=opts.decorate?opts.decorate(s,bd,function(){show(i+1);}):false;if(!hold)timer=setTimeout(function(){show(i+1);},8000);}
      L.onclick=function(){show(i-1);};R.onclick=function(){show(i+1);};
      function key(e){if(e.key==='ArrowRight')show(i+1);if(e.key==='ArrowLeft')show(i-1);}
      document.addEventListener('keydown',key);m.parentNode._cleanup=function(){clearTimeout(timer);document.removeEventListener('keydown',key);};show(i);
    },'ob-st');
  }

  /* ------------------------------------------------------------------ ask */
  /* the questions and their answers live in ror-ask.js, which loads after this file */
  function openAsk(){if(window.RORAsk)window.RORAsk.open();}

  /* ------------------------------------------------------------------ feed */
  function upvote(btn,id){var on=!!state.ups[id];var n=parseInt(btn.textContent.replace(/[^\d]/g,''),10)||0;n+=on?-1:1;if(on)delete state.ups[id];else state.ups[id]=1;ls('ror-ups',state.ups);btn.textContent='↑ '+n.toLocaleString();btn.classList.toggle('on',!on);toast(on?T.upUndo:T.upDone);}
  function openComments(id,btn){
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb',T.cmTitle));body.appendChild(el('p','ob-h',T.cmHint));
      var list=el('div','ob-cm');function render(){list.innerHTML='';T.cmSeed.concat(state.cm[id]||[]).forEach(function(c){list.appendChild(el('div','','<b>'+esc_(c[0])+'</b>'+esc_(c[1])));});list.scrollTop=list.scrollHeight;}
      render();var inp=el('div','ob-in');var ip=document.createElement('input');ip.placeholder=T.cmPh;var go=el('button','ob-b nv',T.cmSend);go.type='button';
      function post(){var v=ip.value.trim();if(!v)return;(state.cm[id]=state.cm[id]||[]).push([(window.RORAccount&&window.RORAccount.id())||(KO?'나 · 이 브라우저':'Me · this browser'),v]);ls('ror-cm',state.cm);ip.value='';render();if(btn){var n=parseInt(btn.textContent.replace(/[^\d]/g,''),10)||0;btn.innerHTML='<i class="ph ph-chat-circle" aria-hidden="true"></i> '+(n+1);}}
      go.onclick=post;ip.addEventListener('keydown',function(e){if(e.key==='Enter')post();});inp.appendChild(ip);inp.appendChild(go);body.appendChild(list);body.appendChild(inp);m.appendChild(body);
    });
  }
  function addToList(title,note){if(window.RORActions)window.RORActions.addNote(title,note);}   /* the list itself lives in ror-actions.js */
  function shareEvidence(post){var title=(post.querySelector('.body')||{}).textContent||'';var url='https://rorlabs.ai/';if(navigator.share){navigator.share({title:T.shareTitleEv,text:title,url:url}).catch(function(){});return;}if(navigator.clipboard){navigator.clipboard.writeText(url+' — '+title).then(function(){toast(T.shareDone);});}else toast(T.shareDone);}

  /* ------------------------------------------------------------------ receipt + delete */
  function openReceipt(){
    open(function(m){
      var body=el('div','ob-body');m.appendChild(body);
      /* a row is written as text: an ID is something a person typed */
      function tbl(rows){var t=el('table','ob-tbl');rows.forEach(function(r){var tr=document.createElement('tr'),k=document.createElement('td'),v=document.createElement('td');k.textContent=r[0];v.className='r';v.textContent=r[1];if(r[2])v.style.color=r[2];tr.appendChild(k);tr.appendChild(v);t.appendChild(tr);});return t;}
      function draw(){
        body.textContent='';body.appendChild(el('div','ob-eb',T.rcTitle));
        var pv=window.RORAccount&&window.RORAccount.privacy?window.RORAccount.privacy():null;
        var s={synced:!!state.synced,token:state.token,stage2:!!state.r2,s1:!!state.s1||state.locked,s2:!!state.s2||state.locked,res:!!(state.r1||state.r2),myw:!!ls('ror-myw'),list:state.list.length,saved:Object.keys(state.saved).length,reacts:Object.keys(state.ups).length+Object.keys(state.cm).reduce(function(a,k){return a+state.cm[k].length;},0)};
        /* 1. what was agreed to */
        var agreed=pv?pv.consents.slice():[];
        if(agreed.length){body.appendChild(el('h3','ob-q',T.rcAgree));body.appendChild(tbl(agreed));}
        /* 2. what the server keeps: the index record, then the account, then a locked copy */
        body.appendChild(el('h3','ob-q',T.rcLeft));
        var rows=T.rcLeftRows(s);if(pv)rows=rows.concat(pv.server);if(window.RORKeep&&window.RORKeep.isOn())rows=rows.concat([[window.RORKeep.words.row,window.RORKeep.words.rowOn]]);
        if(rows.length)body.appendChild(tbl(rows));else body.appendChild(el('div','ob-note ok',T.rcNone));
        /* 3. what stays on this device */
        body.appendChild(el('h3','ob-q',T.rcStay));
        body.appendChild(tbl(T.rcStayRows(s).concat([[T.vRow,state.vault?T.vOn:(CRYPTO?T.vOff:T.vNoCrypto),state.vault?'var(--good)':'var(--warn)']])));
        body.appendChild(el('div','ob-note',T.rcNote));
        var ft=el('div','ob-ft');ft.style.justifyContent='center';
        if(state.vault&&!state.locked){var lk=el('button','ob-b gh',T.vLockNow);lk.type='button';lk.onclick=function(){vaultLock();toast(T.vLocked);close();};var cp=el('button','ob-b gh',T.vChange);cp.type='button';cp.onclick=openChangePass;ft.appendChild(lk);ft.appendChild(cp);}
        else if(!state.vault&&CRYPTO&&(state.s1||state.s2)){var mk=el('button','ob-b nv',T.vTitle);mk.type='button';mk.onclick=function(){openSetup(null,true);};ft.appendChild(mk);}
        var bu=el('button','ob-b gh',T.backup);bu.type='button';bu.onclick=downloadBackup;var rs=el('button','ob-b gh',T.restore);rs.type='button';rs.onclick=restoreBackup;
        var d=el('button','ob-b bad',T.delYes.replace(/^(네, |Yes, )/,''));d.type='button';d.onclick=openDelete;
        if(window.RORKeep&&state.vault&&!state.locked&&window.RORAccount&&window.RORAccount.id()){var kp=el('button','ob-b gh','');kp.type='button';kp.textContent=window.RORKeep.words.title;kp.onclick=function(){window.RORKeep.panel();};ft.appendChild(kp);}
        ft.appendChild(bu);ft.appendChild(rs);ft.appendChild(d);
        if(pv){var mb=el('button','ob-b gh','');mb.type='button';mb.textContent=pv.label;mb.onclick=function(){close();pv.toggle();};ft.insertBefore(mb,d);}
        body.appendChild(ft);
      }
      draw();
      /* dates and counts come from the server while the window is open. A button at work there is left alone, and the focus stays on the same button. */
      if(window.RORAccount&&window.RORAccount.privacyRefresh)window.RORAccount.privacyRefresh(function(){if(!document.body.contains(body)||body.querySelector('button:disabled'))return;var bs=[].slice.call(body.querySelectorAll('button')),n=bs.indexOf(document.activeElement);draw();if(n>=0){var nb=body.querySelectorAll('button')[n];if(nb)nb.focus();}});
    });
  }
  /* "Delete everything" also clears what the server holds besides the score (the account, the alert subscription, a linked place list) and the files kept in this browser.
     The score and the account must be confirmed gone before anything local is removed: once the token and the account key are wiped here, nobody could ask for them again.
     The rest is best-effort. Requests are sent with keepalive so that the reload does not cut them off. */
  var WIPE_WAIT_MS=8000,WIPE_LOCAL_MS=1500;
  function wipeSend(path,body,method,alsoOk){
    return fetch(API+path,{method:method||'POST',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,credentials:'omit',keepalive:true})
      .then(function(r){if(!r.ok&&(alsoOk||[]).indexOf(r.status)<0)throw new Error('http '+r.status);});
  }
  function within(p,ms,onTimeout){return Promise.race([p,new Promise(function(res,rej){setTimeout(function(){onTimeout==='fail'?rej(new Error('timeout')):res();},ms);})]);}
  function wipeRemote(){
    var quiet=function(p){return Promise.resolve(p).catch(function(){});},must=[];
    if(state.token&&state.synced)must.push(wipeSend('/scores/'+state.token,null,'DELETE'));
    var acc=ls('ror-account');if(acc&&acc.id&&acc.token)must.push(wipeSend('/account/delete',{id:acc.id,token:acc.token},'POST',[403]));   /* 403: this account was never registered on the server */
    var pl=state.places||ls('ror-places');if(pl&&/^[0-9a-f]{24}$/.test(pl.sid||''))quiet(wipeSend('/places/'+pl.sid,null,'DELETE'));
    var pr=ls('ror-push');if(pr&&pr.endpoint)quiet(wipeSend('/push/unsubscribe',{endpoint:pr.endpoint}));
    return within(Promise.all(must),WIPE_WAIT_MS,'fail');
  }
  /* what this browser keeps outside localStorage: the push subscription, the private file folder and the remembered link to a folder the visitor chose */
  function wipeLocalStores(){
    var quiet=function(p){return Promise.resolve(p).catch(function(){});},jobs=[];
    try{
      if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)jobs.push(navigator.serviceWorker.getRegistration().then(function(reg){return reg&&reg.pushManager?reg.pushManager.getSubscription():null;}).then(function(sub){if(!sub)return null;quiet(wipeSend('/push/unsubscribe',{endpoint:sub.endpoint}));return sub.unsubscribe();}));
      if(navigator.storage&&navigator.storage.getDirectory)jobs.push(navigator.storage.getDirectory().then(function(dir){return dir.removeEntry('ror',{recursive:true});}));
      var NP=window.RORNative&&window.RORNative.push;if(NP&&NP.disable)jobs.push(NP.disable());
      if(window.indexedDB)jobs.push(new Promise(function(res){var rq=indexedDB.deleteDatabase('ror-fs');rq.onsuccess=rq.onerror=rq.onblocked=function(){res();};}));
    }catch(e){}
    return within(Promise.all(jobs.map(quiet)),WIPE_LOCAL_MS);
  }
  function openDelete(){
    open(function(m){
      var body=el('div','ob-body');body.appendChild(el('div','ob-eb',T.rcTitle));body.appendChild(el('h3','ob-q',T.delTitle));body.appendChild(el('p','ob-h',T.delBody));if(state.locked)body.appendChild(el('div','ob-note',T.delLocked));
      var ft=el('div','ob-ft');ft.style.justifyContent='center';
      var y=el('button','ob-b bad',T.delYes);y.type='button';y.onclick=function(){y.disabled=true;var done=function(){try{var NR=window.RORNative;if(NR&&typeof NR.remind==='function')NR.remind([]);}catch(e){}if(sealed)sealed.wipe();['ror-vault','ror-s1','ror-s2','ror-list','ror-saved','ror-ups','ror-cm','ror-token','ror-synced','ror-onboard','ror-account','ror-recover','ror-places','ror-files','ror-family-names','ror-family-in','ror-family-sent','ror-myw','ror-mind-consent','ror-mind-salt','ror-mind-seen','ror-mind-last','ror-mind-takeout','ror-mind-band','ror-mind-sync','ror-mind-others','ror-mind-dev','ror-law-seen','ror-play','ror-push','ror-keep','ror-visits-on','ror-visits-offer-closed','ror-feed-blocked','ror-feed-mine','ror-feed-view','ror-streak'].forEach(function(k){ls(k,null);});toast(T.delDone);setTimeout(function(){location.reload();},900);};wipeRemote().then(function(){return wipeLocalStores();}).then(done,function(){y.disabled=false;toast(T.delFail);});};
      var n=el('button','ob-b gh',T.delNo);n.type='button';n.onclick=function(){close();};ft.appendChild(y);ft.appendChild(n);body.appendChild(ft);m.appendChild(body);
    });
  }

  /* ------------------------------------------------------------------ share card */
  function openShare(){
    open(function(m){
      var src=document.getElementById('shareCard');var body=el('div','ob-body ob-share');
      body.appendChild(el('div','ob-eb',T.shareTitle));body.appendChild(el('p','ob-h',T.shareHint));
      var card=src?src.cloneNode(true):buildCard();card.removeAttribute('id');var amt=card.querySelector('#shareAmt');if(amt){amt.removeAttribute('id');amt.hidden=true;}
      body.appendChild(card);
      var sk=el('div','ob-skins');['aurora','ink','paper'].forEach(function(s){var b=el('button',s+(card.getAttribute('data-skin')===s?' on':''));b.type='button';b.setAttribute('aria-label',s);b.onclick=function(){[].forEach.call(sk.children,function(c){c.classList.remove('on')});b.classList.add('on');card.setAttribute('data-skin',s);};sk.appendChild(b);});
      body.appendChild(sk);
      var sw=el('label','ob-sw');sw.style.justifyContent='center';var cb=document.createElement('input');cb.type='checkbox';sw.appendChild(cb);sw.appendChild(document.createTextNode(' '+T.amt));body.appendChild(sw);cb.onchange=function(){if(amt)amt.hidden=!cb.checked;};
      var msg=el('div','ob-msg','');var ft=el('div','ob-ft');ft.style.justifyContent='center';
      var ex=el('button','ob-b pri',T.export);ex.type='button';ex.onclick=function(){exportCard(card,cb.checked);msg.textContent=T.exported;};
      var go=el('button','ob-b gh',T.studio);go.type='button';go.onclick=function(){close();var s=document.getElementById('share');if(s)s.scrollIntoView({behavior:'smooth'});};
      ft.appendChild(ex);ft.appendChild(go);body.appendChild(ft);body.appendChild(msg);m.appendChild(body);
    });
  }
  function buildCard(){var c=el('div','card-share');c.setAttribute('data-skin','aurora');c.innerHTML='<div class="orb"></div><div class="top"><span>'+T.cardTop+' · '+T.month+'</span><span>ROR Labs</span></div><div><div class="num-big" data-my="idx"></div><div class="sub"><span data-my="grade"></span> · '+T.cardSub+'</div></div><div class="row3"><div>'+T.strongest+'<b data-my="best">—</b></div><div>'+T.working+'<b data-my="top">—</b></div><div>'+T.rankTile+'<b data-my="rank">—</b></div></div><div class="bottom"><span>'+T.cardFoot+'</span></div>';showNumbers(cur(),c);return c;}
  function exportCard(card,withAmt){
    var skin=card.getAttribute('data-skin')||'aurora';var numTxt=(card.querySelector('.num-big')||{}).textContent||'';var band=(card.querySelector('.sub')||{}).textContent||'';
    var labels=[].map.call(card.querySelectorAll('.row3 div'),function(d){var b=d.querySelector('b');return [d.firstChild?d.firstChild.textContent:'',b?b.textContent:''];});
    var subs=card.querySelectorAll('.sub'),amtTxt=(withAmt&&subs[1])?subs[1].textContent:'';
    var W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;var g=c.getContext('2d');var grad=g.createLinearGradient(0,0,W,H);
    if(skin==='ink'){grad.addColorStop(0,'#201E1E');grad.addColorStop(1,'#201E1E');}else if(skin==='paper'){grad.addColorStop(0,'#FFFFFF');grad.addColorStop(1,'#FFFFFF');}else{grad.addColorStop(0,'#09B9FB');grad.addColorStop(.22,'#1D99FD');grad.addColorStop(.55,'#3F39FC');grad.addColorStop(.78,'#6939FF');grad.addColorStop(1,'#D8C4FE');}
    g.fillStyle=grad;g.fillRect(0,0,W,H);var ink=skin==='paper'?'#1A1466':'#FFFFFF';
    g.strokeStyle=skin==='paper'?'rgba(36,28,79,.10)':'rgba(255,255,255,.16)';g.lineWidth=70;g.beginPath();g.arc(W+20,-20,300,0,Math.PI*2);g.stroke();
    var F='Inter, "Pretendard Variable", Pretendard, "Nanum Gothic", Roboto, Arial, sans-serif';
    g.fillStyle=ink;g.globalAlpha=.85;g.font='600 30px '+F;g.textBaseline='top';g.fillText((T.cardTop+' · '+T.month).toUpperCase(),80,80);g.textAlign='right';g.fillText('ROR LABS',W-80,80);g.textAlign='left';g.globalAlpha=1;
    g.font='800 300px '+F;g.fillText(numTxt,70,400);g.font='500 38px '+F;g.globalAlpha=.92;g.fillText(band,80,730);if(amtTxt)g.fillText(amtTxt,80,790);g.globalAlpha=1;
    var bw=(W-160-40)/3,y=930;labels.forEach(function(l,i){var x=80+i*(bw+20);g.fillStyle=skin==='paper'?'rgba(36,28,79,.08)':'rgba(255,255,255,.14)';roundRect(g,x,y,bw,150,24);g.fill();g.fillStyle=ink;g.font='500 28px '+F;g.fillText(l[0],x+28,y+30);g.font='700 44px '+F;g.fillText(l[1],x+28,y+76);});
    g.fillStyle=ink;g.globalAlpha=.85;g.font='500 30px '+F;g.fillText(T.cardFoot,80,H-110);g.strokeStyle=ink;g.lineWidth=9;g.lineCap='round';g.beginPath();g.arc(W-116,H-90,32,Math.PI*.75,Math.PI*2.25);g.stroke();g.beginPath();g.arc(W-116,H-90,10,0,Math.PI*2);g.fill();g.globalAlpha=1;
    var a=document.createElement('a');a.download='ror-risk-index-'+numTxt+'.png';a.href=c.toDataURL('image/png');document.body.appendChild(a);a.click();a.remove();
  }
  function roundRect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}

  /* ------------------------------------------------------------------ wiring */
  (function(){var top=document.querySelector('#shareCard [data-card-top]');if(top)top.textContent=T.cardTop+' · '+T.month;})();
  function on(sel,fn){document.querySelectorAll(sel).forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();fn.call(a,e);});});}
  on('.hero .cta .btn-accent, [data-onboard]',gate(openOnboard));
  on('[data-stage2]',gate(openStage2));
  on('.nav .btn-accent, [data-scores]',gate(openChooser));
  on('.hero .cta .btn-ghost:not([data-stage2]), [data-share]',openShare);
  on('.t-share .foot a',openShare);
  on('.t-score .foot, .t-score .big',openWhy);
  on('.t-story .foot',function(){if(window.RORWeek&&window.RORWeek.open)window.RORWeek.open();else openStories(0);});
  document.querySelectorAll('.hero .story').forEach(function(s,i){s.addEventListener('click',function(){if(window.RORWeek&&window.RORWeek.open)window.RORWeek.open();else openStories(i);});s.setAttribute('role','button');s.tabIndex=0;});
  on('.t-ask .foot',openAsk);
  document.querySelectorAll('.phone .sinput').forEach(function(s){s.style.cursor='pointer';s.addEventListener('click',openAsk);});
  var exp=document.querySelector('#share .controls .btn-navy');if(exp)exp.addEventListener('click',function(e){e.preventDefault();var card=document.getElementById('shareCard');var amt=document.getElementById('amtToggle');exportCard(card,amt&&amt.checked);});
  document.querySelectorAll('.post').forEach(function(p,idx){
    var btns=p.querySelectorAll('.react button');if(!btns.length)return;var id='p'+idx;
    if(p.querySelector('.stat')){btns[0].addEventListener('click',function(){upvote(btns[0],id);});if(state.ups[id])btns[0].classList.add('on');if(btns[1])btns[1].addEventListener('click',function(){openComments(id,btns[1]);});if(btns[2]){var strong=p.querySelector('.body strong');var eff=(p.querySelector('.stat div:last-child .v')||{}).textContent||'';btns[2].addEventListener('click',function(){addToList(strong?strong.textContent:btns[2].textContent,eff);});}}
    else if(p.querySelector('.cats')){btns[0].addEventListener('click',function(){upvote(btns[0],id);});if(state.ups[id])btns[0].classList.add('on');if(btns[1]){if(state.saved[id])btns[1].classList.add('on');btns[1].addEventListener('click',function(){if(state.saved[id]){delete state.saved[id];btns[1].classList.remove('on');toast(T.saveUndo);}else{state.saved[id]=1;btns[1].classList.add('on');toast(T.saveDone);}ls('ror-saved',state.saved);});}if(btns[2])btns[2].addEventListener('click',function(){shareEvidence(p);});}
    else if(!p.querySelector('.poll')&&!p.querySelector('.vote')){btns[0].addEventListener('click',openReceipt);if(btns[1])btns[1].addEventListener('click',openDelete);}
  });
  updateLockBadge();
  if(state.needsMigration&&!/(^|[#&])week($|&)/.test(location.hash||'')&&!(history.state&&history.state.risk)){setTimeout(function(){openSetup(null,true);},800);}
  if(state.s1&&!state.synced){sync(cur());}
  window.RORLabs={_:{sealed:sealed,receipt:openReceipt,state:state,T:T,el:el,open:open,close:close,toast:toast,ls:ls,persist:persistSensitive,hydrate:hydrate,computeStage2:computeStage2,recompute:recompute,renderForm:renderForm,mkNum:mkNum,mkSel:mkSel,num:num,esc:esc_,b64:b64,unb64:unb64,setS2:function(v){state.s2=v;s2draft=JSON.parse(JSON.stringify(v));},deriveKey:deriveKey,vaultWrite:vaultWrite,vaultOpen:vaultOpen,vaultLock:vaultLock,updateLockBadge:updateLockBadge,applyToPage:applyToPage,afterNum:afterNum,cur:cur,exampleAnswers:exampleAnswers,rankOf:rankOf,incPct:incPct,passField:passField,api:api,backupData:backupData,adoptBackup:adoptBackup},openUnlock:openUnlock,openSetup:openSetup,lock:vaultLock,openOnboard:openOnboard,openStage2:openStage2,openChooser:openChooser,openShare:openShare,openWhy:openWhy,openStories:openStories,openAsk:openAsk,openReceipt:openReceipt,openList:function(){if(window.RORActions)window.RORActions.openList();},state:state,engine:E};
})();
