const E = require('../../api/engine.js');
const C = E.CAL.meta.F, Yref = E.CAL.meta.Yref;
console.log('C (national avg burden rate) =', (C*100).toFixed(3)+'%', ' = ', (C*12).toFixed(3), 'months of income');
console.log('Yref =', Yref.toLocaleString(), 'won/yr  national per-adult loss =', Math.round(C*Yref).toLocaleString(), 'won/yr');

// plausible population: sample over the engine's own input space
const sidos = Object.keys(E.KR_REGIONS);
function pick(a){ return a[Math.floor(Math.random()*a.length)]; }
function rnd(a,b){ return a + Math.random()*(b-a); }

const rows=[];
for (let i=0;i<20000;i++){
  const sido = pick(sidos);
  const sggs = E.KR_REGIONS[sido].split(' ');
  const age = Math.floor(rnd(20,80));
  const occ = Math.floor(rnd(0,15));
  const income = Math.round(rnd(150,900));            // 만원/월
  const s = { age, sex: Math.random()<.5?'m':'f', sido, sgg: pick(sggs), occ,
    hours: Math.floor(rnd(0,5)), house: Math.floor(rnd(0,4)), income,
    health: Math.floor(rnd(0,4)), housing: Math.floor(rnd(0,5)),
    deposit: Math.floor(rnd(0,3)), country:'KR',
    assets: { dep: Math.round(rnd(0,5000)), stock: Math.round(rnd(0,3000)), deriv: Math.random()<.1?Math.round(rnd(0,1000)):0, coin: Math.random()<.2?Math.round(rnd(0,1500)):0 } };
  const r = E.stage1(s);
  rows.push({ total:r.total, b: r.el/r.A, el:r.el, A:r.A, m:r.m });
}
rows.sort((x,y)=>x.b-y.b);
const q = p => rows[Math.min(rows.length-1, Math.floor(p*rows.length))];
console.log('\n--- distribution of b (burden = yearly expected loss / yearly income) ---');
console.log('pct   b%      months  EL(만원)  old score');
for (const p of [0.01,0.05,0.10,0.25,0.50,0.75,0.90,0.95,0.99]){
  const r=q(p);
  console.log(String((p*100).toFixed(0)).padStart(3)+'%  '+(r.b*100).toFixed(2).padStart(6)+'  '+(r.b*12).toFixed(2).padStart(6)+'  '+Math.round(r.el/10000).toLocaleString().padStart(8)+'  '+String(r.total).padStart(4));
}
const tot = rows.map(r=>r.total).sort((a,b)=>a-b);
console.log('\nold score: min',tot[0],'p5',tot[Math.floor(.05*tot.length)],'median',tot[Math.floor(.5*tot.length)],'p95',tot[Math.floor(.95*tot.length)],'max',tot[tot.length-1]);
const bs=rows.map(r=>r.b);
console.log('b: min',(bs[0]*100).toFixed(2)+'%','max',(bs[bs.length-1]*100).toFixed(2)+'%','ratio',(bs[bs.length-1]/bs[0]).toFixed(1)+'x  = '+Math.log2(bs[bs.length-1]/bs[0]).toFixed(1)+' octaves');
