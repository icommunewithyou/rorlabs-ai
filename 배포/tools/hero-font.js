/* The small font for the first screen (2026-12-21).
   Phones first draw the Korean text in their own font, which is wider than Pretendard, and redraw it when Pretendard
   arrives from the CDN: the heading lost a line, everything under it moved up (layout shift 0.06-0.12 on phones).
   site/assets/fonts/ror-hero-kr.woff2 holds only the characters the first screen shows (about 30 KB, preloaded by the
   page), so the first screen is drawn in Pretendard's shapes from the start. The rest of the page still uses the CDN.

   Pretendard is under the SIL Open Font License 1.1 with "Pretendard" as a Reserved Font Name: a cut-down copy may not
   carry that name, so this one is called "ROR Hero KR". The license goes next to it (site/assets/fonts/OFL.txt).

   node tools/hero-font.js <PretendardVariable.woff2>
     rebuilds the font from Pretendard v1.3.9 (packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2)
     and writes its unicode-range into ror-site.css. Needs Python with fonttools and brotli (pip install fonttools brotli).
   Run it again whenever the first-screen text changes: tools/test/hero-font.test.js fails when a character is missing. */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const SITE = path.join(__dirname, '..', 'site');
const PAGE = path.join(SITE, 'ko', 'index.html');
const CSS = path.join(SITE, 'assets', 'ror-site.css');
const FONT = path.join(SITE, 'assets', 'fonts', 'ror-hero-kr.woff2');
const FAMILY = 'ROR Hero KR';
const WEIGHTS = '400:800';              /* lead 400, buttons and score label 700, heading 800 */
const ASCII = [0x20, 0x7e];             /* digits and signs in the lead and the score */
const FACE = /(@font-face\{font-family:"ROR Hero KR";[^}]*unicode-range:)([^;}]*)/;

/* the first-screen parts drawn in this font, as they are in the page */
const PARTS = {
  chips: /<ul class="chips"[^>]*>([\s\S]*?)<\/ul>/,
  h1: /<header class="hero">[\s\S]*?<h1>([\s\S]*?)<\/h1>/,
  score: /<div class="score">([\s\S]*?)<\/div><\/div><\/div>/,
  lead: /<p class="lead">([\s\S]*?)<\/p>/,
  cta: /<div class="cta">([\s\S]*?)<\/div>/
};

function textOf(html) { return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'); }

/** @param {string} html @returns {number[]} sorted code points the first screen shows, past ASCII */
function heroCodePoints(html) {
  const found = new Set();
  Object.keys(PARTS).forEach(k => {
    const m = html.match(PARTS[k]);
    if (!m) throw new Error('first screen: ' + k + ' not found in the page');
    for (const c of textOf(m[1])) { const cp = c.codePointAt(0); if (cp > ASCII[1]) found.add(cp); }
  });
  return Array.from(found).sort((a, b) => a - b);
}

/** @param {number[]} cps sorted @returns {string} a CSS unicode-range, runs joined */
function unicodeRange(cps) {
  const all = Array.from(new Set(cps.concat(range(ASCII[0], ASCII[1])))).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < all.length; i++) {
    let j = i;
    while (j + 1 < all.length && all[j + 1] === all[j] + 1) j++;
    const hex = n => n.toString(16).toUpperCase();
    out.push(j > i ? 'U+' + hex(all[i]) + '-' + hex(all[j]) : 'U+' + hex(all[i]));
    i = j;
  }
  return out.join(',');
}
function range(a, b) { const r = []; for (let n = a; n <= b; n++) r.push(n); return r; }

/* ---- reading a woff2 file: enough to list its characters and its names ---- */
function base128(buf, at) {
  let v = 0;
  for (let i = 0; i < 5; i++) { const b = buf[at.i++]; v = v * 128 + (b & 0x7f); if (!(b & 0x80)) return v; }
  throw new Error('woff2: bad number');
}
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
/** @param {Buffer} buf a woff2 file @returns {Object<string, Buffer>} its tables that are stored as they are (cmap, name...) */
function woff2Tables(buf) {
  if (buf.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a woff2 file');
  const count = buf.readUInt16BE(12), packed = buf.readUInt32BE(20);
  const at = { i: 48 }, dir = [];
  for (let n = 0; n < count; n++) {
    const flags = buf[at.i++];
    const tag = (flags & 0x3f) === 0x3f ? buf.toString('latin1', at.i, (at.i += 4)) : KNOWN[flags & 0x3f];
    const length = base128(buf, at);
    const plain = (tag === 'glyf' || tag === 'loca') ? (flags >> 6) === 3 : (flags >> 6) === 0;
    dir.push({ tag, length: plain ? length : base128(buf, at), plain });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(at.i, at.i + packed));
  const tables = {};
  let off = 0;
  dir.forEach(t => { if (t.plain) tables[t.tag] = data.subarray(off, off + t.length); off += t.length; });
  return tables;
}
/** @param {Buffer} buf a woff2 file @returns {Set<number>} the code points it can draw */
function woff2CodePoints(buf) {
  const cmap = woff2Tables(buf).cmap, out = new Set();
  const subs = cmap.readUInt16BE(2);
  for (let s = 0; s < subs; s++) {
    const at = cmap.readUInt32BE(4 + s * 8 + 4), format = cmap.readUInt16BE(at);
    if (format === 4) {
      const segs = cmap.readUInt16BE(at + 6) / 2, ends = at + 14, starts = ends + segs * 2 + 2;
      for (let i = 0; i < segs; i++) { const a = cmap.readUInt16BE(starts + i * 2), b = cmap.readUInt16BE(ends + i * 2); if (a !== 0xffff) range(a, b).forEach(c => out.add(c)); }
    } else if (format === 12) {
      const groups = cmap.readUInt32BE(at + 12);
      for (let i = 0; i < groups; i++) { const g = at + 16 + i * 12; range(cmap.readUInt32BE(g), cmap.readUInt32BE(g + 4)).forEach(c => out.add(c)); }
    }
  }
  return out;
}
/** @param {Buffer} buf a woff2 file @returns {Object<number, string>} its Windows English names by name id */
function woff2Names(buf) {
  const name = woff2Tables(buf).name, out = {};
  const count = name.readUInt16BE(2), store = name.readUInt16BE(4);
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    if (name.readUInt16BE(r) !== 3 || name.readUInt16BE(r + 4) !== 0x409) continue;
    const len = name.readUInt16BE(r + 8), off = store + name.readUInt16BE(r + 10);
    const be = name.subarray(off, off + len), le = Buffer.alloc(len);
    for (let k = 0; k + 1 < len; k += 2) { le[k] = be[k + 1]; le[k + 1] = be[k]; }
    out[name.readUInt16BE(r + 6)] = le.toString('utf16le');
  }
  return out;
}

/* ---- building ---- */
const RENAME = `
import sys
from fontTools.ttLib import TTFont
f = TTFont(sys.argv[1])
fam = sys.argv[2]
ps = fam.replace(' ', '')
for rec in list(f['name'].names):
    if rec.nameID in (1, 3, 4, 6, 16, 17, 21, 22, 25):
        f['name'].removeNames(nameID=rec.nameID)
for rec in f['name'].names:
    if rec.nameID >= 256:
        rec.string = rec.toUnicode().replace('PretendardVariable', ps).replace('Pretendard', fam)
for nid, val in ((1, fam), (2, 'Regular'), (3, ps + '-Subset'), (4, fam), (6, ps)):
    f['name'].setName(val, nid, 3, 1, 0x409)
note = 'Made from Pretendard v1.3.9 by keeping only the characters of the rorlabs.ai first screen. Same license (SIL OFL 1.1).'
f['name'].setName(note, 10, 3, 1, 0x409)
if 'STAT' in f:
    f['STAT'].table.ElidedFallbackNameID = 2
f.save(sys.argv[1])
`;
function python(args) { execFileSync(process.env.PYTHON || 'python', ['-P'].concat(args), { stdio: 'inherit' }); }

function build(source) {
  if (!source || !fs.existsSync(source)) throw new Error('give the path of PretendardVariable.woff2 (v1.3.9)');
  const html = fs.readFileSync(PAGE, 'utf8').replace(/\r\n/g, '\n');
  const cps = heroCodePoints(html);
  const text = String.fromCodePoint.apply(null, cps);
  const tmp = FONT + '.tmp.woff2', textFile = FONT + '.txt';
  fs.mkdirSync(path.dirname(FONT), { recursive: true });
  fs.writeFileSync(textFile, text, 'utf8');
  try {
    python(['-m', 'fontTools.subset', path.resolve(source), '--text-file=' + textFile, '--unicodes=U+' + ASCII[0].toString(16) + '-' + ASCII[1].toString(16),
      '--flavor=woff2', '--no-hinting', '--output-file=' + tmp]);
    python(['-m', 'fontTools.varLib.instancer', tmp, 'wght=' + WEIGHTS, '-o', FONT]);
    python(['-c', RENAME, FONT, FAMILY]);
  } finally {
    [tmp, textFile].forEach(f => { if (fs.existsSync(f)) fs.unlinkSync(f); });
  }
  const css = fs.readFileSync(CSS, 'utf8');
  if (!FACE.test(css)) throw new Error('ror-site.css has no @font-face for ' + FAMILY);
  fs.writeFileSync(CSS, css.replace(FACE, (m, head) => head + unicodeRange(cps)));
  const missing = cps.filter(c => !woff2CodePoints(fs.readFileSync(FONT)).has(c));
  if (missing.length) throw new Error('Pretendard has no ' + String.fromCodePoint.apply(null, missing));
  console.log(FAMILY + ': ' + cps.length + ' characters past ASCII, ' + fs.statSync(FONT).size + ' bytes');
}

if (require.main === module) {
  try { build(process.argv[2]); } catch (e) { console.error(e.message); process.exit(1); }
}

module.exports = { heroCodePoints, unicodeRange, woff2CodePoints, woff2Names, FAMILY };
