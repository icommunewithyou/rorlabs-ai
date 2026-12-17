/* Copies the live web front-end (배포/site) into www/ and applies the few app-only changes:
   - loads /native/native.js + native.css before anything else
   - '/' and '/ko/' become explicit file paths (the in-app web server has no directory index)
   - viewport-fit=cover so the page can pad for the notch / status bar
   Nothing in 배포/site is modified; run again whenever the web changes. */
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(root, '..', '배포', 'site');
const OUT = join(root, 'www');
if (!existsSync(SRC)) { console.error('web source not found: ' + SRC); process.exit(1); }

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
/* operator pages and their scripts (any file named *-admin*, and the operator-key page) never go into the app */
const SKIP = /[\\/](sw\.js|robots\.txt|sitemap\.xml|[^\\/]*-admin[^\\/]*\.(html|js)|operator-key\.(html|js))$/;
cpSync(SRC, OUT, { recursive: true, filter: (p) => !SKIP.test(p) });
cpSync(join(root, 'native'), join(OUT, 'native'), { recursive: true });

const HEAD = '<meta charset="UTF-8">';
const INJECT = HEAD + '\n<script src="/native/native.js"></script>\n<link rel="stylesheet" href="/native/native.css">';

function patch(file, lang) {
  let h = readFileSync(file, 'utf8');
  if (!h.includes(HEAD)) throw new Error('no charset meta in ' + file);
  h = h.replace(HEAD, INJECT);
  h = h.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  h = h.replace(/location\.replace\('\/ko\/'\)/g, "location.replace('/ko/index.html')");
  h = h.replace(/location\.replace\('\/'\)/g, "location.replace('/index.html')");
  h = h.replace('href="/ko/" onclick=', 'href="/ko/index.html" onclick=');
  h = h.replace('href="/" onclick=', 'href="/index.html" onclick=');
  h = h.replace(/<link rel="manifest"[^>]*>\n?/, '');
  h = h.replace(/if\('serviceWorker' in navigator\)\{navigator\.serviceWorker\.register\('\/sw\.js'\);\}/, '');
  writeFileSync(file, h);
  console.log('patched ' + lang + ': ' + file);
}
patch(join(OUT, 'index.html'), 'en');
patch(join(OUT, 'ko', 'index.html'), 'ko');

/* the business enquiry page has no bridge script: it posts to the site directly (the operator pages are left out of the app) */
{
  const f = join(OUT, 'business.html'); const h = readFileSync(f, 'utf8'); const local = "fetch('/api/inquiry'";
  if (!h.includes(local)) throw new Error('business.html: enquiry call not found');
  writeFileSync(f, h.replace(local, "fetch('https://rorlabs.ai/api/inquiry'"));
}

/* app version stamp for the bridge */
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
writeFileSync(join(OUT, 'native', 'version.json'), JSON.stringify({ app: pkg.version, synced: new Date().toISOString() }));

/* folders copied from 배포/site can carry Windows' read-only flag; cap sync then cannot delete them on the next run */
let n = 0; (function walk(d) { chmodSync(d, 0o755); for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else { chmodSync(p, 0o644); n++; } } })(OUT);
console.log('www ready: ' + n + ' files');
