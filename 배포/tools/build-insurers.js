/* Build the insurer disclosure tables of 보험금 점검 (site/insurance.html).
   Usage: node tools/build-insurers.js
   Reads the latest tools/data/insurers/insurers-*.json, checks it and writes site/assets/insurers-data.js
   (window.RORInsurerData). Stops with the list of problems, and writes nothing, if a check fails.

   The figures are copied by hand, each half-year (claims, sales, lawsuits) and quarter (solvency, complaints), from:
   - 생명보험협회 공시실 (pub.insure.or.kr) and 소비자포털 (consumer.insure.or.kr): 보험금 지급관련 비교공시,
     불완전판매비율 등 비교공시, 보험금청구지급관련 소송공시, 민원건수.
   - 손해보험협회 공시실 (kpub.knia.or.kr): 보험금 부지급률 등 비교공시 (장기·자동차), 보험판매 비교공시,
     보험금 청구·지급 관련 소송공시, 민원건수.
   - 금융감독원 파인 (fine.fss.or.kr): 지급여력비율, after transitional relief, for both sectors. 파인 shows 0 for an
     insurer that uses no transitional relief; that is not its ratio, so it is copied as null with a note.
   - 손해보험협회 소비자포털 (consumer.knia.or.kr): non-life 민원건수.
   A life insurer's claim figures sit in claims.long; claims.auto is for non-life car insurance only.
   A figure that is not published is null with a note saying why, never 0. Nothing here ranks the insurers. */
'use strict';
const fs = require('fs');
const path = require('path');
const BC = require('../site/assets/ror-brokers.js');
const C = require('../site/assets/ror-insurers.js');

const RAW_DIR = path.join(__dirname, 'data', 'insurers');
const OUT = path.join(__dirname, '..', 'site', 'assets', 'insurers-data.js');
const SOURCE_KEYS = ['lifeClaims', 'lifeSales', 'lifeSuits', 'nonlifeLong', 'nonlifeAuto', 'nonlifeSales', 'nonlifeSuits', 'solvency', 'lifeComplaints', 'nonlifeComplaints'];
const HOSTS = ['pub.insure.or.kr', 'consumer.insure.or.kr', 'kpub.knia.or.kr', 'consumer.knia.or.kr', 'fine.fss.or.kr', 'fisis.fss.or.kr', 'www.fss.or.kr'];
const HALF_ENDS = ['-06-30', '-12-31'];
const CLAIM = { unpaid: 'pct', cancelAfter: 'pct', fastRate: 'pct', fastDays: 'days', lateRate: 'pct', lateDays: 'days' };
const SALES = { missale: 'pct', withdraw: 'pct', keep13: 'pct', keep25: 'pct' };
const SUITS = { asPlaintiff: 'count', asDefendant: 'count', claims: 'count' };   /* claims: 보험금 청구건수 that half */
const COMPLAINT = { per100k: 'num', own: 'count', ext: 'count' };
const MEDICAL = { consults: 'count', unpaidAfter: 'count' };

const isDate = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};
const KIND = {
  pct: n => typeof n === 'number' && isFinite(n) && n >= 0 && n <= 100,
  days: n => typeof n === 'number' && isFinite(n) && n >= 0,
  num: n => typeof n === 'number' && isFinite(n) && n >= 0,
  real: n => typeof n === 'number' && isFinite(n),   /* a solvency ratio can be below zero */
  count: n => Number.isInteger(n) && n >= 0
};
const hostOk = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.hostname); } catch (e) { return false; } };
const noted = (f, key) => !!(f.notes && typeof f.notes[key] === 'string' && f.notes[key].trim());

function checkSources(raw, out) {
  if (!isDate(raw.copied)) out.push('copied: not a date');
  const src = raw.sources || {};
  /* FINE shows 0 for an insurer without transitional relief; its ratio is copied from FISIS instead */
  const fromFisis = (raw.firms || []).some(f => f.solvency && f.solvency.noRelief && KIND.real(f.solvency.after));
  SOURCE_KEYS.concat(src.medical ? ['medical'] : [], fromFisis || src.solvencyNoRelief ? ['solvencyNoRelief'] : []).forEach(k => {
    const s = src[k];
    if (!s) { out.push(k + ': source missing'); return; }
    if (!s.name) out.push(k + ': source name missing');
    if (!hostOk(s.url)) out.push(k + ': source must be https on ' + HOSTS.join(', '));
    if (s.urlNonlife !== undefined && !hostOk(s.urlNonlife)) out.push(k + ': urlNonlife must be https on ' + HOSTS.join(', '));
    if (!isDate(s.asOf)) out.push(k + ': asOf is not a date');
    if (C.MAX_DAYS[s.cycle] === undefined) out.push(k + ': cycle must be half or quarter');
    if (s.cycle === 'half' && isDate(s.asOf) && !HALF_ENDS.some(e => s.asOf.endsWith(e))) out.push(k + ': a half-year figure is as of 30 June or 31 December');
  });
  if (src.solvencyNoRelief && hostOk(src.solvencyNoRelief.url) && new URL(src.solvencyNoRelief.url).hostname !== 'fisis.fss.or.kr') out.push('solvencyNoRelief: source must be on fisis.fss.or.kr');
  if (src.solvency && src.solvency.basis !== 'after') out.push('solvency: basis must be after (transitional relief applied)');
  ['lifeComplaints', 'nonlifeComplaints'].forEach(k => {
    const q = src[k] && src[k].quarters;
    if (!Array.isArray(q) || q.length !== 4) out.push(k + ': four quarters expected');
  });
}

/* obj null → needs notes[key]; a field null → also needs notes[key]; otherwise each field must fit its kind */
function checkPart(f, key, obj, spec, out, label) {
  if (obj === null || obj === undefined) { if (!noted(f, key)) out.push(f.name + ': ' + label + ' missing without a note'); return; }
  Object.keys(spec).forEach(k => {
    const v = obj[k];
    if (v === null || v === undefined) { if (!noted(f, key)) out.push(f.name + ': ' + label + '.' + k + ' missing without a note'); return; }
    if (!KIND[spec[k]](v)) out.push(f.name + ': ' + label + '.' + k + ' = ' + v + ' is not a valid ' + spec[k]);
  });
}

function checkFirm(f, src, out) {
  if (!f.name) { out.push('an insurer without a name'); return; }
  if (f.sector !== 'life' && f.sector !== 'nonlife') { out.push(f.name + ': sector must be life or nonlife'); return; }
  const claims = f.claims || {};
  checkPart(f, 'claims', claims.long, CLAIM, out, 'claims.long');
  if (f.sector === 'life' && claims.auto !== null && claims.auto !== undefined) out.push(f.name + ': a life insurer has no car-insurance claims');
  if (f.sector === 'nonlife' && claims.auto) checkPart(f, 'claims', claims.auto, CLAIM, out, 'claims.auto');
  checkPart(f, 'sales', f.sales, SALES, out, 'sales');
  checkPart(f, 'suits', f.suits, SUITS, out, 'suits');
  if (f.solvency === null || f.solvency === undefined) { if (!noted(f, 'solvency')) out.push(f.name + ': solvency missing without a note'); }
  else if (f.solvency.noRelief) {
    /* no transitional relief: FINE shows 0; the ratio comes from FISIS (before = after), or stays empty with a note */
    if (!noted(f, 'solvency')) out.push(f.name + ': solvency noRelief without a note');
    if (f.solvency.after !== null && f.solvency.after !== undefined) {
      if (!KIND.real(f.solvency.after) || f.solvency.after === 0) out.push(f.name + ': solvency.after must be a non-zero number or null');
      else if (f.solvency.before !== f.solvency.after) out.push(f.name + ': without transitional relief solvency.before must equal solvency.after');
    }
  } else {
    if (!KIND.real(f.solvency.after)) out.push(f.name + ': solvency.after must be a number');
    else if (f.solvency.after === 0) out.push(f.name + ': solvency.after is 0 — FINE shows 0 for an insurer without transitional relief; copy it as noRelief');
    if (f.solvency.before !== null && f.solvency.before !== undefined && !KIND.real(f.solvency.before)) out.push(f.name + ': solvency.before must be a number or null');
  }
  const qs = (src[f.sector === 'life' ? 'lifeComplaints' : 'nonlifeComplaints'] || {}).quarters || [];
  qs.forEach(q => checkPart(f, 'complaints', (f.complaints || {})[q], COMPLAINT, out, 'complaints ' + q));
  if (f.medical) checkPart(f, 'medical', f.medical, MEDICAL, out, 'medical');
}

/** @returns {string[]} the problems found; empty when the figures can be published */
function validate(raw) {
  const out = [];
  checkSources(raw, out);
  const seen = new Set();
  (raw.firms || []).forEach(f => {
    if (seen.has(f.name)) out.push(f.name + ': listed twice');
    seen.add(f.name);
    checkFirm(f, raw.sources || {}, out);
  });
  if (!seen.size) out.push('no insurers');
  return out;
}

function row(f, claim, quarters) {
  const none = C.isNoClaims(claim);
  const complaintsQ = {};
  quarters.forEach(q => { complaintsQ[q] = (f.complaints || {})[q] || null; });
  const avg = C.avgComplaints(complaintsQ);
  return {
    name: f.name,
    unpaid: claim && !none ? claim.unpaid : null,
    late: claim && !none ? claim.lateRate : null,
    missale: f.sales ? f.sales.missale : null,
    solvency: f.solvency && KIND.real(f.solvency.after) ? f.solvency.after : null,
    noRelief: !!(f.solvency && f.solvency.noRelief),
    sector: f.sector,
    complaints: avg.value, complaintsN: avg.n,
    noClaims: none, claim: claim || null, sales: f.sales || null, suits: f.suits || null,
    solvencyDetail: f.solvency && KIND.real(f.solvency.after) ? f.solvency : null, complaintsQ: complaintsQ, medical: f.medical || null, notes: f.notes || {}
  };
}

function summarize(raw) {
  const src = raw.sources;
  const lifeQ = src.lifeComplaints.quarters, nonQ = src.nonlifeComplaints.quarters;
  const of = sector => raw.firms.filter(f => f.sector === sector);
  const views = {
    life: of('life').map(f => row(f, f.claims.long, lifeQ)),
    long: of('nonlife').filter(f => f.claims.long).map(f => row(f, f.claims.long, nonQ)),
    auto: of('nonlife').filter(f => f.claims.auto).map(f => row(f, f.claims.auto, nonQ))
  };
  const medians = {};
  Object.keys(views).forEach(v => {
    views[v] = BC.sortFirms(views[v], 'name', 'asc');
    medians[v] = {};
    C.VIEWS[v].filter(k => k !== 'name').forEach(k => { medians[v][k] = BC.median(views[v].map(r => r[k])); });
  });
  return { copied: raw.copied, sources: src, views: views, medians: medians };
}

function render(summary, from) {
  return '/* ROR Labs — 보험금 점검 보험사 공시 숫자. Generated by tools/build-insurers.js from ' + from + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORInsurerData=data;}})(typeof self!=="undefined"?self:this,' +
    JSON.stringify(summary) + ');\n';
}

function latestRawFile() {
  if (!fs.existsSync(RAW_DIR)) return null;
  const files = fs.readdirSync(RAW_DIR).filter(n => /^insurers-.+\.json$/.test(n)).sort();
  return files.length ? path.join(RAW_DIR, files[files.length - 1]) : null;
}

if (require.main === module) {
  const file = latestRawFile();
  if (!file) { console.error('no tools/data/insurers/insurers-*.json'); process.exit(1); }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const problems = validate(raw);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  fs.writeFileSync(OUT, render(summarize(raw), path.basename(file)));
  console.log('wrote site/assets/insurers-data.js from ' + path.basename(file) + ' (' + raw.firms.length + ' insurers)');
}

module.exports = { validate, summarize, render, latestRawFile };
