/* Build the broker disclosure table of 하락장 점검 (site/downturn.html).
   Usage: node tools/build-brokers.js
   Reads the latest tools/data/kofia/brokers-*.json, checks it and writes site/assets/brokers-data.js
   (window.RORBrokerData). Stops with the list of problems, and writes nothing, if a check fails.

   The figures are copied by hand from the Korea Financial Investment Association (KOFIA), each quarter:
   - complaints: 투자자지원센터 "금융투자회사 민원건수" (kofia.or.kr/complian/m_80): total, per 100,000 active accounts,
     system-outage complaints, four quarters.
   - credit: 전자공시 "신용거래융자 이자율", the representative rate for each period and 체차/소급.
   - ratings: 전자공시 "증권사별 리포트 투자등급 비율", buy/hold/sell shares.
   A figure that is not published is null with a note saying why, never 0. Nothing here ranks the firms. */
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('../site/assets/ror-brokers.js');

const RAW_DIR = path.join(__dirname, 'data', 'kofia');
const OUT = path.join(__dirname, '..', 'site', 'assets', 'brokers-data.js');
const SOURCE_KEYS = ['complaints', 'credit', 'ratings'];
const HOSTS = ['kofia.or.kr', 'dis.kofia.or.kr'];
const MAX_RATE = 30;
const RATING_SLACK = 0.5;
const LOAN = 1e7;             /* 1,000만 원 */
const LOAN_DAYS = 60;
const COLUMNS = ['outage4', 'per100k', 'rate61', 'int60', 'buy', 'hold', 'sell'];

const isDate = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};
const isCount = n => Number.isInteger(n) && n >= 0;
const isNum = n => typeof n === 'number' && isFinite(n) && n >= 0;
const hostOk = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.hostname); } catch (e) { return false; } };
const noted = (f, key) => !!(f.notes && typeof f.notes[key] === 'string' && f.notes[key].trim());

function checkSources(raw, out) {
  if (!isDate(raw.copied)) out.push('copied: not a date');
  SOURCE_KEYS.forEach(k => {
    const s = raw.sources && raw.sources[k];
    if (!s) { out.push(k + ': source missing'); return; }
    if (!s.name) out.push(k + ': source name missing');
    if (!hostOk(s.url)) out.push(k + ': source must be https on ' + HOSTS.join(' or '));
    if (!isDate(s.asOf)) out.push(k + ': asOf is not a date');
  });
  const q = raw.sources && raw.sources.complaints && raw.sources.complaints.quarters;
  if (!Array.isArray(q) || q.length !== 4) out.push('complaints: four quarters expected');
}

function checkRates(f, out) {
  const c = f.credit;
  if (c.method === '기타') { if (!noted(f, 'credit')) out.push(f.name + ': credit method 기타 needs a note on how the firm charges'); }
  else if (c.method !== '체차' && c.method !== '소급') out.push(f.name + ': credit method must be 체차, 소급 or 기타');
  const r = c.rates;
  if (!Array.isArray(r) || !r.length || r[0][0] !== 1) { out.push(f.name + ': rate periods must start on day 1'); return; }
  r.forEach((p, i) => {
    if (!isNum(p[2]) || p[2] > MAX_RATE) out.push(f.name + ': rate ' + p[2] + ' outside 0–' + MAX_RATE + '%');
    if (p[1] === null && i !== r.length - 1) out.push(f.name + ': only the last period may be open-ended');
    if (p[1] !== null && p[1] < p[0]) out.push(f.name + ': period ' + p[0] + '–' + p[1] + ' runs backwards');
    if (i && r[i - 1][1] !== null && p[0] !== r[i - 1][1] + 1) out.push(f.name + ': gap or overlap before day ' + p[0]);
  });
}

function checkFirm(f, quarters, out) {
  if (!f.name) { out.push('a firm without a name'); return; }
  quarters.forEach(q => {
    const v = f.complaints && f.complaints[q];
    if (v === null || v === undefined) { if (!noted(f, 'complaints')) out.push(f.name + ': ' + q + ' complaints missing without a note'); return; }
    if (!isCount(v.total) || !isNum(v.per100k) || !isCount(v.outage)) out.push(f.name + ': ' + q + ' complaints need total, per100k and outage');
  });
  if (f.credit === null) { if (!noted(f, 'credit')) out.push(f.name + ': credit missing without a note'); } else checkRates(f, out);
  if (f.ratings === null) { if (!noted(f, 'ratings')) out.push(f.name + ': ratings missing without a note'); return; }
  const g = f.ratings;
  if (![g.buy, g.hold, g.sell].every(isNum) || Math.abs(g.buy + g.hold + g.sell - 100) > RATING_SLACK) out.push(f.name + ': ratings must add up to 100');
}

/** @returns {string[]} the problems found; empty when the figures can be published */
function validate(raw) {
  const out = [];
  checkSources(raw, out);
  const quarters = (raw.sources && raw.sources.complaints && raw.sources.complaints.quarters) || [];
  const names = new Set();
  (raw.firms || []).forEach(f => {
    if (names.has(f.name)) out.push(f.name + ': listed twice');
    names.add(f.name);
    checkFirm(f, quarters, out);
  });
  if (!names.size) out.push('no firms');
  return out;
}

const round1 = n => Math.round(n * 10) / 10;

function row(f, quarters) {
  const qs = quarters.map(q => f.complaints[q]);
  const have = qs.filter(Boolean);
  const c = f.credit, g = f.ratings;
  return {
    name: f.name,
    outage4: have.length === qs.length ? have.reduce((a, v) => a + v.outage, 0) : null,
    per100k: have.length ? round1(have.reduce((a, v) => a + v.per100k, 0) / have.length) : null,
    rate61: c ? C.rateOn(c.rates, 61) : null,
    int60: c ? C.interest(c.rates, c.method, LOAN, LOAN_DAYS) : null,
    method: c ? c.method : null,
    buy: g ? g.buy : null, hold: g ? g.hold : null, sell: g ? g.sell : null,
    quarters: f.complaints, rates: c ? c.rates : null, notes: f.notes || {}
  };
}

function summarize(raw) {
  const quarters = raw.sources.complaints.quarters;
  const firms = raw.firms.map(f => row(f, quarters));
  const medians = {};
  COLUMNS.forEach(k => { medians[k] = C.median(firms.map(f => f[k])); });
  return { copied: raw.copied, sources: raw.sources, loan: { won: LOAN, days: LOAN_DAYS }, firms: firms, medians: medians };
}

function render(summary, from) {
  return '/* ROR Labs — 하락장 점검 증권사 공시 숫자. Generated by tools/build-brokers.js from ' + from + '. Do not edit by hand. */\n' +
    '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORBrokerData=data;}})(typeof self!=="undefined"?self:this,' +
    JSON.stringify(summary) + ');\n';
}

function latestRawFile() {
  if (!fs.existsSync(RAW_DIR)) return null;
  const files = fs.readdirSync(RAW_DIR).filter(n => /^brokers-.+\.json$/.test(n)).sort();
  return files.length ? path.join(RAW_DIR, files[files.length - 1]) : null;
}

if (require.main === module) {
  const file = latestRawFile();
  if (!file) { console.error('no tools/data/kofia/brokers-*.json'); process.exit(1); }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const problems = validate(raw);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  fs.writeFileSync(OUT, render(summarize(raw), path.basename(file)));
  console.log('wrote site/assets/brokers-data.js from ' + path.basename(file) + ' (' + raw.firms.length + ' firms)');
}

module.exports = { validate, summarize, render, latestRawFile };
