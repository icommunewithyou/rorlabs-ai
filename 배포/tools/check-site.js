/* Static checks for the 2026-11 homepage redesign (spec: docs/superpowers/specs/2026-11-13-homepage-redesign-design.md).
   Prints every failed rule and exits 1. No dependencies. Run: npm run check:site */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SITE = path.join(ROOT, '배포', 'site');
const PAGES = { ko: path.join(SITE, 'ko', 'index.html'), en: path.join(SITE, 'index.html') };
const VERSION = '20261225h';
const CACHE = 'rorlabs-ko-v95';

const read = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
const rel = f => path.relative(ROOT, f).split(path.sep).join('/');
const list = (dir, re) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => re.test(n)).map(n => path.join(dir, n)) : []);
const visible = html => html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ');
const scripts = list(path.join(SITE, 'assets'), /^ror-.*\.js$/).filter(f => !/ror-core\.js$/.test(f));

const fails = [];
function fail(rule, msg) { fails.push(rule + ': ' + msg); }
function hits(text, re) { const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); return text.match(g) || []; }

/* LAVENDER: the retired palette, anywhere on screen or in the brand assets */
const LAV = /#(8A76F7|D2C4FF|352C6B|EDE8FF|F3F0FE|E6E1F7|FBFAFF|241C4F|ECE7FC|A996FF|1B1734|D9D2F2|120E26|4A4463|C9A8FF|5B48C7|DDD6F5|B3A2FF|C9B8FF|3DDCA5|251F4A|2C2554|252045|352E5C|110E22)\b|rgba?\(\s*(138,\s*118,\s*247|74,\s*58,\s*140)/i;
[PAGES.ko, PAGES.en, path.join(SITE, 'manifest.json'),
  ...list(path.join(SITE, 'assets'), /\.css$/), ...scripts, ...list(path.join(SITE, 'assets'), /\.svg$/),
  path.join(ROOT, 'app', 'scripts', 'make-assets.mjs'), path.join(ROOT, 'app', 'capacitor.config.json'),
  path.join(ROOT, 'app', 'package.json'), ...list(path.join(ROOT, 'app', 'native'), /\.css$/),
  path.join(ROOT, '배포', 'api', 'push-native.js')]
  .forEach(f => { const h = hits(read(f), LAV); if (h.length) fail('LAVENDER', rel(f) + ' ' + h.length + 'x (' + [...new Set(h)].slice(0, 4).join(', ') + ')'); });

for (const [lang, f] of Object.entries(PAGES)) {
  const html = read(f), vis = visible(html), name = rel(f);
  /* DASH: no em/en dashes in visible text */
  const d = hits(vis, /[—–]/); if (d.length) fail('DASH', name + ' ' + d.length + 'x');
  /* EMOJI */
  const e = hits(vis, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u); if (e.length) fail('EMOJI', name + ' ' + [...new Set(e)].join(''));
  /* NO_3D */
  ['ror-3d', 'three@', 'id="ror3d'].forEach(s => { if (html.includes(s)) fail('NO_3D', name + ' contains ' + s); });
  /* PLANET */
  if (/행성|태양/.test(vis)) fail('PLANET', name + ' mentions 행성/태양');
  if (lang === 'en' && /planet/i.test(vis)) fail('PLANET', name + ' mentions planet');
  /* LABELS */
  const labels = hits(html, /class="sec-label"/).length; if (labels > 2) fail('LABELS', name + ' has ' + labels + ' .sec-label');
  if (/>\s*0[1-9]\s*·/.test(html)) fail('LABELS', name + ' has a numbered label (0N ·)');   /* label at the start of an element, not a date like 2026.09 · 542 */
  /* VERSION */
  const vs = [...new Set(hits(html, /\?v=([0-9a-z]+)/).map(s => s.slice(3)))];
  if (vs.length !== 1 || vs[0] !== VERSION) fail('VERSION', name + ' ?v= values: ' + (vs.join(', ') || 'none'));
  /* WIRING */
  const need = ['/assets/ror-site.css?v=' + VERSION, '/assets/fonts/phosphor/phosphor.css', '<meta name="theme-color" content="#3F39FC">',
    'data-stage2', 'class="chap"', 'class="hero"'];
  need.forEach(s => { if (!html.includes(s)) fail('WIRING', name + ' missing ' + s); });
  /* FONTS (2026-12-21): the Korean page serves its fonts and icons itself, no visitor address goes to a font CDN */
  if (lang === 'ko' && /fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr/.test(html)) fail('FONTS', name + ' still loads a font CDN');
  const load = (html.match(/data-load="([^"]*)"/) || [])[1] || '';
  if (!load.includes('/assets/ror-hero.js?v=' + VERSION)) fail('WIRING', name + ' data-load lacks ror-hero.js');
  /* MIND (2026-12-21): the 마음·관계 SNS scripts and the ZIP reader load in order right after ror-files.js */
  const mind = ['ror-files.js', 'ror-mind-words.js', 'ror-mind-parse.js', 'ror-mind-parse2.js', 'ror-mind.js', 'ror-zip.js', 'ror-mind-remind.js', 'ror-mind-week.js', 'ror-mind-cap.js', 'ror-mind-ui.js'].map(f => '/assets/' + f + '?v=' + VERSION).join('|');
  if (!load.includes(mind)) fail('WIRING', name + ' data-load lacks the mind scripts after ror-files.js');
  /* SYNC (2026-12-21): the SNS numbers kept in step across devices load right after safekeeping, whose client they share */
  if (!load.includes(['ror-keep.js', 'ror-mind-sync.js'].map(f => '/assets/' + f + '?v=' + VERSION).join('|'))) fail('WIRING', name + ' data-load lacks ror-mind-sync.js after ror-keep.js');
  /* LAW (2026-12-24): the questions about homes, cars and year-end tax load just before the form that shows them, on the Korean page only */
  const law = ['ror-law.js', 'ror-onboard.js'].map(f => '/assets/' + f + '?v=' + VERSION).join('|');
  if (lang === 'ko' ? !load.includes(law) : load.includes('ror-law.js')) fail('WIRING', name + (lang === 'ko' ? ' data-load lacks ror-law.js before ror-onboard.js' : ' data-load has ror-law.js'));
  'today feed share future app pricing privacy shareCard amtToggle yrs leverToggle feedApp feedList themeBtn'.split(' ')
    .forEach(id => { if (!html.includes('id="' + id + '"')) fail('WIRING', name + ' missing #' + id); });
  /* FEED (2026-12-05): the live feed replaced the sample poll and vote */
  if (!html.includes('/assets/ror-feed.js?v=' + VERSION)) fail('WIRING', name + ' does not load ror-feed.js');
  ['id="poll"', 'id="voteBtn"', 'id="pollMsg"', "getElementById('poll')"].forEach(s => { if (html.includes(s)) fail('WIRING', name + ' still has ' + s); });
  /* ONE_HEAD (2026-11-14 polish): every section carries one heading, no chapter intro repeating it, no fake live ticker */
  ['chap-intro', 'class="ticker"', 'class="avatars"'].forEach(s => { if (html.includes(s)) fail('ONE_HEAD', name + ' still has ' + s); });
  'today feed share future app privacy'.split(' ').forEach(id => {
    const m = html.match(new RegExp('<section[^>]*id="' + id + '"[\\s\\S]*?</section>'));
    const n = m ? hits(m[0], /<h2\b/).length : 0;
    if (n !== 1) fail('ONE_HEAD', name + ' #' + id + ' has ' + n + ' h2');
  });
  /* SLOP: tells found in the 2026-11-14 copy audit */
  const arrows = hits(html, /→\s*</); if (arrows.length) fail('SLOP', name + ' ' + arrows.length + ' link labels end in an arrow');
  ['찐위험', '아는 척', 'being honest', '200개예요', '200 risks so far', 'Personal Risk &amp; Return Platform', '곁에 있어요', 'right next to you',
    '어디에 닿을까요', 'Where does this path lead', '일상의 위험을 근거로', 'checked against the evidence', '좋은 말 몇 줄이 아니라', 'not a wellbeing tip']
    .forEach(s => { if (html.includes(s)) fail('SLOP', name + ' contains "' + s + '"'); });
}

/* EMOJI in page scripts (any string a script can put on screen) */
scripts.forEach(f => { const e = hits(read(f), /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u); if (e.length) fail('EMOJI', rel(f) + ' ' + [...new Set(e)].join('')); });

/* PLANET in the detail screen */
const risk = read(path.join(SITE, 'assets', 'ror-risk.js'));
if (/행성|태양/.test(risk) || /planet/i.test(risk)) fail('PLANET', '배포/site/assets/ror-risk.js mentions planets');

/* NO_3D files and service worker */
['ror-3d.js', 'ror-3d.css'].forEach(n => { if (fs.existsSync(path.join(SITE, 'assets', n))) fail('NO_3D', 'assets/' + n + ' still exists'); });
const sw = read(path.join(SITE, 'sw.js'));
if (/ror-3d|three@/.test(sw)) fail('NO_3D', 'sw.js references ror-3d/three');
if (!sw.includes(CACHE)) fail('VERSION', 'sw.js cache is not ' + CACHE);

if (fails.length) { console.log(fails.join('\n')); console.log('\ncheck-site: ' + fails.length + ' failed'); process.exit(1); }
console.log('check-site: ok');
