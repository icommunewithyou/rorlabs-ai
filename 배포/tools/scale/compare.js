const E = require('../../api/engine.js');
const C = E.CAL.meta.F;            // 0.085747  national average burden rate
const T = 1/12;                    // ANCHOR: one month of income per year  = 8.3333%
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));

// --- the three candidate transforms ---
const OLD = b => clip(Math.round(500 + 100*Math.log2(C/b)), 0, 1000);       // today: anchored on the national average
const A_IDX = b => Math.round(b/T*100);                                     // A: risk index, 100 = one month, lower better
const B_SAFE = b => clip(Math.round(85 - 20*Math.log2(b/T)), 0, 100);       // B: safety score, 85 = the one-month line
const C_RE  = b => clip(Math.round(500 + 100*Math.log2(T/b)), 0, 1000);     // C: keep 0-1000, just re-anchor

const cases = [
 ['가장 안전한 쪽 (30세 건강·자가·고소득)', {sido:'서울특별시',sgg:'서초구',age:30,sex:'f',occ:0,hours:1,house:1,income:600,health:0,housing:0,deposit:0,country:'KR',assets:{dep:5000,stock:0,deriv:0,coin:0}}],
 ['전형 (40세 사무·월 363만)',            {sido:'서울특별시',sgg:'서초구',age:40,sex:'m',occ:0,hours:2,house:1,income:363,health:1,housing:1,deposit:0,country:'KR',assets:{dep:1000,stock:500,deriv:0,coin:0}}],
 ['전세 선순위 (35세·월 300만)',           {sido:'경기도',sgg:'수원시*',age:35,sex:'m',occ:0,hours:2,house:1,income:300,health:1,housing:2,deposit:2,country:'KR',assets:{dep:500,stock:0,deriv:0,coin:0}}],
 ['코인·선물 비중 큼 (45세·월 400만)',      {sido:'서울특별시',sgg:'강남구',age:45,sex:'m',occ:0,hours:2,house:1,income:400,health:1,housing:0,deposit:0,country:'KR',assets:{dep:500,stock:1000,deriv:2000,coin:2000}}],
 ['가장 위험한 쪽 (72세 투병·저소득)',       {sido:'전라남도',sgg:'신안군',age:72,sex:'m',occ:13,hours:0,house:3,income:150,health:3,housing:2,deposit:2,country:'KR',assets:{dep:0,stock:500,deriv:3000,coin:3000}}],
];
console.log('기준선 T = 월소득 1개월분/년 = '+(T*100).toFixed(3)+'%   (참고: 현재 전국 평균 C = '+(C*100).toFixed(2)+'% = '+(C*12).toFixed(2)+'개월)\n');
console.log('사례'.padEnd(34)+'EL(연)'.padStart(10)+'개월'.padStart(7)+' | '+'현재'.padStart(5)+' | A지수'.padStart(7)+' | B점수'.padStart(7)+' | C재앵커'.padStart(8));
console.log('-'.repeat(96));
const keep=[];
for (const [lbl,s] of cases){
  const r=E.stage1(s), b=r.el/r.A; keep.push([lbl,b,r]);
  console.log(lbl.padEnd(30)+(Math.round(r.el/10000).toLocaleString()+'만').padStart(10)+(b*12).toFixed(2).padStart(7)+' | '
    +String(OLD(b)).padStart(5)+' | '+String(A_IDX(b)).padStart(6)+' | '+String(B_SAFE(b)).padStart(6)+' | '+String(C_RE(b)).padStart(7));
}
console.log('\n--- 눈금 활용도 (실제 도달 가능한 구간) ---');
const bLo=keep[0][1], bHi=keep[4][1];
for (const [n,f,max] of [['현재 0~1000',OLD,1000],['A 지수(하한없음)',A_IDX,null],['B 0~100',B_SAFE,100],['C 0~1000',C_RE,1000]]){
  const lo=f(bHi), hi=f(bLo), span=Math.abs(hi-lo);
  console.log(n.padEnd(18)+'실제 '+String(Math.min(lo,hi)).padStart(4)+' ~ '+String(Math.max(lo,hi)).padStart(4)
    +(max?('   → 전체의 '+(span/max*100).toFixed(0)+'%만 사용'):'   → 상한 없음(꼬리 그대로 표현)'));
}
console.log('\n--- 한 칸의 뜻 ---');
console.log('현재: 100점 = 손해 2배   A: 1점 = 월소득의 1%   B: 20점 = 손해 2배   C: 100점 = 손해 2배');
console.log('\n--- A안 띠(절대, 고정 공표) ---');
const bands=[[0,50,'매우 안전','연 손해가 보름치 월급 미만'],[50,75,'안전','보름~3주치'],[75,100,'양호','3주~한 달치'],[100,150,'주의','한 달~한 달 반'],[150,300,'위험','한 달 반~석 달치'],[300,1e9,'매우 위험','석 달치 이상']];
for(const [lo,hi,nm,d] of bands) console.log(('지수 '+lo+(hi>1e8?'+':'~'+hi)).padEnd(14)+nm.padEnd(8)+d);
console.log('\n--- 모듈별 금액 (전형 사례) ---');
const r=keep[1][2], NAMES={M1:'건강',M2:'사고',M3:'교통',M4:'돈',M5:'주거',M6:'범죄',M7:'재난',M8:'마음',M9:'법·제도'};
Object.keys(r.shares).sort((a,b)=>r.shares[b]-r.shares[a]).forEach(k=>{
  const won=r.el*r.shares[k];
  console.log('  '+NAMES[k].padEnd(7)+(Math.round(won/10000).toLocaleString()+'만원/년').padStart(12)+'  '+(r.shares[k]*100).toFixed(1).padStart(5)+'%   지수 '+String(Math.round(won/r.A/T*100)).padStart(3));
});
