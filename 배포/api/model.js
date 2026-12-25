/* ROR Labs — calibration model for the on-device engine.
   The calibration tables live only on the server (this folder). The browser and the app ask GET /api/model once per
   session, decrypt the answer in memory and run the engine on the device — no personal input is ever sent for this.
   What leaves the server is the minimum the engine and the risk-detail screen read: build notes, intermediate figures
   and how each value was derived (parts, notes, method, raw counts…) are stripped here and never published, and every
   citation is cut down to the agency name.
   The payload is AES-256-GCM encrypted with a per-response nonce. The key derivation is in the public loader, so this
   keeps the values out of plain view (no static file, nothing indexable, not readable in the network panel) — it is
   not secrecy against someone who runs the loader themselves; nothing computed on the user's device can be. */
'use strict';
const crypto = require('crypto');

/* the engine's data files, under the global names the engine looks up */
const SOURCES = { RORCalib: './calib-data.js', RORRegion: './region-data.js', RORFraud: './fraud-data.js', RORRoad: './road-data.js',
  RORHealth: './health-data.js', RORWork: './work-data.js', RORFire: './fire-data.js', RORAir: './air-data.js',
  RORLaw: './law-data.js' };
/* evidence and build detail nobody outside needs, by exact path ('*' = any key at that level) */
const DROP = {
  RORCalib: ['meta.built', 'meta.incomeSource', 'meta.adults', 'meta.pop', 'L.*.parts', 'hugMethod', 'medAdult', 'tenure.protect.lgd', 'tenure.protect.mix'],
  RORRegion: ['meta.built', 'meta.counts'],
  RORFraud: ['meta.built', 'meta.crimeLossEok', 'meta.crimeByType', 'meta.crimeMethod', 'meta.nat.impersonation', 'meta.nat.loan'],
  RORRoad: ['meta.built', 'meta.trend', 'meta.pages', 'meta.casualtyWon', 'meta.propertyWon', 'meta.agencyWon', 'meta.floodWon', 'meta.floodYears', 'meta.personalWon', 'meta.popSource'],
  RORHealth: ['meta.built', 'meta.rateByAge'],
  RORWork: ['meta.built', 'hours.dep', 'hours.anx', 'hours.depWork', 'hours.anxWork', 'hours.depAll', 'hours.anxAll'],
  RORFire: ['meta.built'],
  RORAir: ['meta.built', 'meta.quality', 'meta.year', 'meta.rr10', 'meta.cf', 'meta.ugInd', 'meta.ugWaste', 'meta.capUg', 'meta.dpmNat', 'd.*.ind', 'd.*.pmLevel'],
  RORLaw: ['series.*.*.ref', 'assume.*.basis', 'base'],
};
/* citations leave the server as agency names only (no table ids, figures, assumptions or reports) */
const AGENCIES = ['국가데이터처', '통계청', '근로복지공단', '질병관리청', '도로교통공단', '주택도시보증공사', '소방청', '검찰청', '행정안전부', '국민건강보험공단',
  '법원행정처', '한국거래소', '업비트', '금융감독원', '경찰청', '고용노동부', '한국산업안전보건공단', '국토교통부', '건강보험심사평가원', '기상청', '보험개발원', '중앙재난안전대책본부', '기후에너지환경부', 'WHO', '한국국토정보공사', '한국은행', '국제통화기금'];
function agencies(t) {
  const hit = AGENCIES.map(a => [String(t || '').indexOf(a), a === '통계청' ? '국가데이터처' : a]).filter(x => x[0] > -1).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return [...new Set(hit)].join(' · ');
}
const CITE = { RORCalib: ['L.*.source', 'invest.sources.*', 'macro.source'], RORRegion: ['meta.sources.*'], RORFraud: ['meta.sources.*'], RORRoad: ['meta.source'],
  RORHealth: ['meta.sources.*'], RORWork: ['meta.sources.*', 'meta.hoursSource'], RORFire: ['meta.source'], RORAir: ['meta.source'] };
const NOTES = { RORCalib: ['tenureNote', 'tenure.protect.note', 'invest.dep.note'] };
function cite(o, parts) {
  if (!o || typeof o !== 'object') return;
  const [k, ...rest] = parts, keys = k === '*' ? Object.keys(o) : [k];
  for (const key of keys) { if (!(key in o)) continue; if (rest.length) cite(o[key], rest); else if (typeof o[key] === 'string') o[key] = agencies(o[key]); }
}
const SALT = 'ror·model·v1';

function drop(o, parts) {
  if (!o || typeof o !== 'object') return;
  const [k, ...rest] = parts, keys = k === '*' ? Object.keys(o) : [k];
  for (const key of keys) { if (!(key in o)) continue; if (rest.length) drop(o[key], rest); else delete o[key]; }
}
function build() {
  const out = {};
  for (const g of Object.keys(SOURCES)) {
    delete require.cache[require.resolve(SOURCES[g])];
    const o = JSON.parse(JSON.stringify(require(SOURCES[g])));   /* a copy: the server's own engine keeps the full tables */
    (DROP[g] || []).concat(NOTES[g] || []).forEach(p => drop(o, p.split('.')));
    (CITE[g] || []).forEach(p => cite(o, p.split('.')));
    out[g] = o;
  }
  return out;
}
let bundle = build(), plain = Buffer.from(JSON.stringify(bundle), 'utf8');
const version = crypto.createHash('sha256').update(plain).digest('hex').slice(0, 12);

/* one response: {v, t, d}. key = SHA-256(SALT + t), d = base64(iv | ciphertext | tag) */
function payload() {
  const t = crypto.randomBytes(16).toString('base64');
  const key = crypto.createHash('sha256').update(SALT + t, 'utf8').digest();
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return { v: version, t, d: Buffer.concat([iv, ct, c.getAuthTag()]).toString('base64') };
}

/* who may ask: the site itself (same-origin fetch) and the app shells; plain scripts get 403 */
const SITES = [/^https:\/\/(www\.)?staywith\.tech(\/|$)/, /^https:\/\/(www\.)?rorlabs\.ai(\/|$)/, /^https?:\/\/localhost(:\d+)?(\/|$)/, /^capacitor:\/\/localhost(\/|$)/, /^https?:\/\/127\.0\.0\.1(:\d+)?(\/|$)/];
function allowed(req) {
  const o = req.headers.origin || '', r = req.headers.referer || '', sfs = req.headers['sec-fetch-site'] || '';
  if (o) return SITES.some(re => re.test(o));
  if (sfs && sfs !== 'same-origin') return false;
  return SITES.some(re => re.test(r));
}
/* a model is ~70 KB and needed once per visit; an office or a phone carrier puts many people behind one address,
   so the limit is per address for a crowd, not for one person */
const MODEL_PER_MINUTE = 90;
const seen = new Map();
function limited(ip) { const now = Date.now(); const h = (seen.get(ip) || []).filter(x => now - x < 60000); h.push(now); seen.set(ip, h); if (seen.size > 5000) seen.clear(); return h.length > MODEL_PER_MINUTE; }

module.exports = { payload, allowed, limited, version: () => version, SALT, _bundle: () => bundle };