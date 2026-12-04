const E = require('../../api/engine.js');
const C=E.CAL.meta.F, T=1/12, W=E.W;
const idx = b => b/T*100;

console.log('=== 1) 부분의 합 = 전체 (A안) vs 현재 눈금의 쏠림 보정 ===');
const s={sido:'서울특별시',sgg:'서초구',age:40,sex:'m',occ:0,hours:2,house:1,income:363,health:1,housing:1,deposit:0,country:'KR',assets:{dep:1000,stock:500,deriv:0,coin:0}};
const r=E.stage1(s), b=r.el/r.A;
let sum=0; for(const k in r.shares) sum += idx(r.el*r.shares[k]/r.A);
console.log('  모듈 지수 합계 =', sum.toFixed(2), ' / 전체 지수 =', idx(b).toFixed(2), ' → 차이', (sum-idx(b)).toFixed(6));
// current scale: modules do NOT add, hence the delta hack
let wS=0; for(const k in r.m) wS += W[k]*r.m[k];
console.log('  현재 눈금: Σw·S_d =', wS.toFixed(1), ' 전체 S =', r.total, ' → 쏠림 Δ =', (wS-r.total).toFixed(1), '(A안에서는 이 보정이 필요 없음)');

console.log('\n=== 2) 소득이 바뀌면 지수와 금액이 각각 어떻게 움직이나 ===');
console.log('  월소득    EL(연)      개월  지수');
for (const inc of [150,250,363,500,800,1200]){
  const rr=E.stage1({...s,income:inc}), bb=rr.el/rr.A;
  console.log('  '+(inc+'만').padStart(6)+(Math.round(rr.el/10000).toLocaleString()+'만').padStart(10)+(bb*12).toFixed(2).padStart(8)+String(Math.round(idx(bb))).padStart(6)
    +(rr.A===18000000?'   ← 소득 하한 1,800만 적용':''));
}
console.log('  → 지수는 위험 "성향", 금액은 "내 노출 규모". 둘 다 필요하다는 근거.');

console.log('\n=== 3) 절대 눈금이 드러내는 모델 문제 (상대 눈금에서는 숨던 것) ===');
let n=0, over=0, over3=0;
const sidos=Object.keys(E.KR_REGIONS);
for(let i=0;i<20000;i++){
  const sd=sidos[Math.floor(Math.random()*sidos.length)], sg=E.KR_REGIONS[sd].split(' ');
  const rr=E.stage1({age:20+Math.floor(Math.random()*60),sex:Math.random()<.5?'m':'f',sido:sd,sgg:sg[Math.floor(Math.random()*sg.length)],
    occ:Math.floor(Math.random()*15),hours:Math.floor(Math.random()*5),house:Math.floor(Math.random()*4),
    income:150+Math.round(Math.random()*750),health:Math.floor(Math.random()*4),housing:Math.floor(Math.random()*5),
    deposit:Math.floor(Math.random()*3),country:'KR',assets:{dep:Math.round(Math.random()*5000),stock:Math.round(Math.random()*3000),
    deriv:Math.random()<.1?Math.round(Math.random()*1000):0,coin:Math.random()<.2?Math.round(Math.random()*1500):0}});
  const bb=rr.el/rr.A; n++; if(bb*12>3) over++; if(bb*12>6) over3++;
}
console.log('  연 예상 손해가 월급 3개월분 넘는 비율:', (over/n*100).toFixed(1)+'%');
console.log('  연 예상 손해가 월급 6개월분 넘는 비율:', (over3/n*100).toFixed(1)+'%');
console.log('  → "기대값"으로 소득의 절반이 매년 사라진다는 뜻. 상대 눈금(191점)에서는 그냥 "낮은 점수"로 보여 눈에 안 띔.');
