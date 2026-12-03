const E = require('../../api/engine.js');
const C = E.CAL.meta.F;
function show(label, s){
  const r = E.stage1(s), b = r.el/r.A;
  console.log(label.padEnd(26), 'score', String(r.total).padStart(4),
    ' b', (b*100).toFixed(2).padStart(6)+'%',
    ' months', (b*12).toFixed(2).padStart(5),
    ' EL', (Math.round(r.el/10000).toLocaleString()+'만원').padStart(11),
    ' A', (Math.round(r.A/10000).toLocaleString()+'만원').padStart(10));
  return b;
}
const base = { sido:'서울특별시', sgg:'서초구', country:'KR', assets:{dep:0,stock:0,deriv:0,coin:0} };
// deliberately safest plausible
const best = show('best: 30 healthy owner', {...base, age:30, sex:'f', occ:0, hours:1, house:1, income:600, health:0, housing:0, deposit:0, assets:{dep:5000,stock:0,deriv:0,coin:0}});
// typical
show('typical: 40 office 363만', {...base, age:40, sex:'m', occ:0, hours:2, house:1, income:363, health:1, housing:1, deposit:0, assets:{dep:1000,stock:500,deriv:0,coin:0}});
// deliberately worst plausible
const worst = show('worst: 72 ill, deriv, 선순위', {...base, sido:'전라남도', sgg:'신안군', age:72, sex:'m', occ:13, hours:0, house:3, income:150, health:3, housing:2, deposit:2, assets:{dep:0,stock:500,deriv:3000,coin:3000}});
console.log('\nplausible span:', (worst/best).toFixed(1)+'x =', Math.log2(worst/best).toFixed(2), 'octaves');
console.log('national avg C =', (C*100).toFixed(2)+'% =', (C*12).toFixed(2), 'months');
console.log('best is', (C/best).toFixed(2)+'x better than avg;  worst is', (worst/C).toFixed(2)+'x worse');
console.log('\n--- how many points of the 0-1000 scale are actually reachable? ---');
const sB = 500+100*Math.log2(C/best), sW = 500+100*Math.log2(C/worst);
console.log('best ->', sB.toFixed(0), ' worst ->', sW.toFixed(0), ' => uses', (sB-sW).toFixed(0), 'of 1000 points =', ((sB-sW)/10).toFixed(0)+'%');
