/* 안전 순위(1만 명 중 몇 위)의 기준이 되는 가상 인구.
   실제 사용자 데이터가 아니다. 공개 통계의 대략적인 분포(아래 W_*)로 성인 10만 명을 뽑아 엔진 1단계를 돌리고,
   지수의 분위수 표(0~100%, 1% 간격)를 만든다. 순위 = 나보다 지수가 낮은(더 안전한) 사람 수 + 1, 1만 명 기준.
   같은 시드면 같은 표가 나온다.  실행: node tools/scale/population.js [--json]
   한국 사람은 RANK_MONTH 달의 법령 변화를 넣고 계산한다(2단계 답은 없음). 미국 표는 사이트에 있는 값을 그대로 둔다.
   분포 출처(반올림한 근사치):
   - 시·도 인구: 행정안전부 주민등록인구 2024년 말
   - 연령: 같은 자료의 20~79세 10세 구간 비중
   - 취업 여부·직업: 통계청 경제활동인구조사 2024 연령별 고용률, 직업 대분류 비중을 사이트 직업 목록에 맞춰 묶음
   - 월 소득(취업자): 통계청 일자리행정통계 2023 임금근로자 월평균 363만·중위 250만 → 로그정규 근사
   - 점유 형태: 국토부 주거실태조사 2023 (자가 57·전세 15·보증부 월세 등 28)
   - 미국판: Census ACS 2023 근사 (자가 65%, 개인 소득 중위 약 월 $4,000) */
const E = require('../../api/engine.js');

const RANK_MONTH = '2027-01';   /* 순위 표의 기준월. tools/law-check.js 도 이 값을 읽는다 */

function rng(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const R = rng(20261203);
const pickW = w => { const tot=w.reduce((a,b)=>a+b,0); let x=R()*tot; for(let i=0;i<w.length;i++){ x-=w[i]; if(x<0) return i; } return w.length-1; };
const pick = a => a[Math.floor(R()*a.length)];
const normal = () => { let u=0,v=0; while(!u)u=R(); while(!v)v=R(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };
const logn = (median, sigma) => median*Math.exp(sigma*normal());

/* 옛 17개 시·도 순서(W_SIDO와 같은 순서). 광주·전남은 2026-12에 전남광주통합특별시 하나가 됐어요:
   뽑힌 사람은 통합시로 넣고, 시·군·구는 옛 시·도 목록(E.KR_MERGED)에서 골라요. */
const OLD17 = ['서울특별시','부산광역시','대구광역시','인천광역시','광주광역시','대전광역시','울산광역시','세종특별자치시','경기도',
  '강원특별자치도','충청북도','충청남도','전북특별자치도','전라남도','경상북도','경상남도','제주특별자치도'];
const MERGED_INTO = {};
Object.keys(E.KR_MERGED || {}).forEach(function(to){ Object.keys(E.KR_MERGED[to]).forEach(function(from){ MERGED_INTO[from] = to; }); });
const SIDO = OLD17.map(function(name){
  const to = MERGED_INTO[name];
  const list = to ? E.KR_MERGED[to][name] : E.KR_REGIONS[name];
  if (!list) throw new Error('population.js: no district list for ' + name);
  return { sido: to || name, sgg: list.split(' ') };
});
const W_SIDO = [934,327,237,302,141,144,110,39,1369,152,159,213,174,179,255,325,67];   /* 만 명 */
const W_AGE = [63,68,79,86,76,40];            /* 20대 … 70대, 십만 명 */
const EMP = [.60,.77,.78,.76,.60,.35];        /* 연령대별 고용률 */
/* 취업자 직업: 사무 전문 IT 영업·서비스 교육 의료·돌봄 현장 운전 자영업 공무원 예술 */
const W_OCC = [25,6,4,16,5,5,17,6,12,4,2];
const W_HOURS = [8,10,45,20,17];
const W_HOUSE = [33,18,20,15,8,2,2,2];
const W_HEALTH = [[14,38,36,10,2],[10,34,40,13,3],[6,26,44,19,5]];   /* 20~39, 40~59, 60+ */

function person(country){
  const KR = country==='KR';
  const band = pickW(W_AGE), age = 20 + band*10 + Math.floor(R()*10);
  const emp = R() < EMP[band];
  let occ, hours = null, income;
  if (emp){
    occ = pickW(W_OCC); hours = pickW(W_HOURS);
    const ageF = [0.75,1.0,1.12,1.05,0.75,0.6][band];
    income = KR ? logn(250*ageF, .62) : logn(4000*ageF, .7);
  } else {
    if (age < 30) occ = R()<.5 ? 11 : 13;
    else if (age < 60) occ = R()<.6 ? 12 : 13;
    else occ = R()<.7 ? 14 : 12;
    income = occ===14 ? (KR ? logn(90,.6) : logn(1800,.5)) : occ===11 ? (KR ? logn(40,.8) : logn(800,.8)) : (KR ? logn(30,1) : logn(600,1));
  }
  const yrs = Math.max(0, age-24);
  const dep = Math.round(logn(KR ? 200+90*yrs : 2000+900*yrs, 1.0));
  const stock = R()<.45 ? Math.round(logn(KR ? 800 : 8000, 1.1)) : 0;
  const deriv = R()<.03 ? Math.round(logn(KR ? 500 : 5000, 1)) : 0;
  const coin = R()<.15 ? Math.round(logn(KR ? 300 : 3000, 1.2)) : 0;
  const own = KR ? [.25,.45,.6,.68,.74,.78][band] : [.3,.55,.65,.72,.78,.8][band];
  let housing;
  if (R() < own) housing = 0;
  else if (KR) housing = pickW([35,12,53]) + 1;      /* 전세 · 반전세 · 월세 (자가 제외 비중) */
  else housing = R()<.02 ? 2 : 3;
  const s = { age, sex: R()<.5?'m':'f', occ, hours, house: pickW(W_HOUSE), income: Math.round(income),
    health: pickW(W_HEALTH[band<2?0:band<4?1:2]), housing, country, assets: {dep, stock, deriv, coin} };
  if (KR){ s.asOf = RANK_MONTH; const sd = SIDO[pickW(W_SIDO)]; s.sido = sd.sido; s.sgg = pick(sd.sgg); s.fx = 10000;
    if (housing===1||housing===2) s.deposit = pickW([30,55,15]); }
  else { s.fx = 1; s.regionCat = pickW([15,50,15,10,10]); }
  return s;
}

function table(country, n){
  const xs = [];
  for (let i=0;i<n;i++) xs.push(E.stage1(person(country)).idx);
  xs.sort((a,b)=>a-b);
  const q = [];
  for (let p=0;p<=100;p++) q.push(Math.round(xs[Math.min(n-1, Math.round(p/100*(n-1)))]*10)/10);
  return q;
}

const N = 100000;
module.exports = { RANK_MONTH };
/* required as a module: only the month, the population is not drawn */
if (require.main === module) {
  const out = { KR: table('KR', N), US: table('US', N) };
  if (process.argv.includes('--json')) console.log(JSON.stringify(out));
  else
  for (const c of ['KR','US']) {
    const q = out[c];
    console.log(c, ' p1', q[1], ' p10', q[10], ' p25', q[25], ' p50', q[50], ' p75', q[75], ' p90', q[90], ' p99', q[99]);
  }
}
