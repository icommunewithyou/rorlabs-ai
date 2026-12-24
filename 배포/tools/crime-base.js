/* M6 base = property crime people bear, net of what was recovered (api/fraud-data.js, tools/build-fraud-risk.js).
   검찰청 범죄분석 gives the loss by crime but not by victim. For fraud, 98% of it, the share of companies and the state is
   taken out by the number of victims (경찰청 범죄통계 피해자 유형, KOSIS 132/DT_132004_A074). No statistic gives it by amount:
   if a company loses more per case than a person does, the real personal loss is smaller still.
   The other eight areas keep their loss per adult, and what F and W were for the U.S. stays (meta.us): a full rebuild
   starts from grossLoss, law-base.js keeps the U.S. values, and withCrime comes last.
   node tools/crime-base.js --write : apply it to api/calib-data.js without rebuilding the rest of the calibration */
'use strict';
const { shareOut, rewrite } = require('./calib-file.js');

const GROSS = '검찰청 범죄분석 재산피해 − 회수, 개인이 피해자인 죄명만 (KOSIS 135/DT_13501N_A016)';
const SOURCE = GROSS + ' − 경찰청 범죄통계 사기 피해자 유형의 법인·국가 몫 (KOSIS 132/DT_132004_A074) · ';

/* the share of fraud victims who are people; cases without a victim are not counted */
function personalShare(v) {
  const n = v ? [v.all, v.none, v.company, v.state] : [], known = n[0] - n[1], out = n[2] + n[3];
  if (n.length !== 4 || !n.every(x => Number.isFinite(x) && x >= 0) || known <= 0 || out > known) throw new Error('crime-base: victim counts do not fit');
  return 1 - out / known;
}
/* with companies and the state still in: the base the U.S. values were taken from */
function grossLoss(meta) {
  const eok = Object.values(meta.crimeByType).reduce((s, x) => s + x.lossEok - x.recoveredEok, 0);
  return { won: eok * 1e8, source: GROSS + ' · ' + meta.fYear };
}
function crimeLoss(meta) {
  if (!(meta && meta.crimeLossEok > 0 && meta.fYear)) throw new Error('crime-base: fraud table has no loss or year');
  return { won: meta.crimeLossEok * 1e8, source: SOURCE + meta.fYear };
}
/* a new calibration with the crime loss of the fraud table; applying it again changes nothing */
function withCrime(cal, meta) {
  const loss = crimeLoss(meta), perAdult = Math.round(loss.won / cal.meta.adults), f = perAdult / cal.meta.Yref;
  const M6 = Object.assign({}, cal.L.M6, loss, { perAdult: perAdult, f: f });
  return shareOut(Object.assign({}, cal, { L: Object.assign({}, cal.L, { M6: M6 }) }), 'M6', f);
}

module.exports = { personalShare, grossLoss, withCrime };

if (require.main === module) {
  if (process.argv[2] !== '--write') { console.error('usage: node tools/crime-base.js --write'); process.exit(1); }
  const data = rewrite(cal => withCrime(cal, require('../api/fraud-data.js').meta));
  process.stdout.write('M6 perAdult ' + data.L.M6.perAdult + ', F ' + data.meta.F + ', W ' + data.W.M6 + '\n');
}
