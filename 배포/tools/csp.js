/* The Content-Security-Policy header for rorlabs.ai: the list of places the browser may load things from.
   Anything not on the list is refused by the browser, so a script slipped into a page cannot run or phone home.

   node tools/csp.js           prints the policy
   node tools/csp.js --write   puts it into nginx.conf and kvm4/nginx.conf

   The policy is built from site/ (site/ko/ included): every inline <script> block gets its sha256 on the list (change
   one character of such a block and its hash changes: run --write again, tools/test/csp.test.js says so). The outside
   addresses are written out below; the test checks them against what the pages and scripts really load.
   nginx sends the header for the whole server. A location with an add_header of its own does not pass it on, which is
   fine for /assets/, /icons/ and /sw.js: no page is served from there. tools/dev-server.js sends the same header. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const HEADER = 'Content-Security-Policy';
const TARGETS = ['nginx.conf', 'kvm4/nginx.conf'];
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;
const HELD = new RegExp('add_header ' + HEADER + ' "([^"\\n]*)" always;');
const ANCHOR = /\n([ \t]*)index index\.html;\n/;   /* the header line goes right under this one */

/* every page under site/, as paths with forward slashes: the copied reader tools hold no pages */
function pages(site, pre) {
  pre = pre || '';
  return fs.readdirSync(path.join(site, pre), { withFileTypes: true }).reduce((all, e) => {
    if (e.isDirectory()) return pre === '' && (e.name === 'assets' || e.name === 'icons') ? all : all.concat(pages(site, pre + e.name + '/'));
    return e.name.endsWith('.html') ? all.concat([pre + e.name]) : all;
  }, []).sort();
}
/* a page as git stores it, with LF line endings */
function pageText(site, f) { return fs.readFileSync(path.join(site, f), 'utf8').split('\r\n').join('\n'); }
function sha256(text) { return crypto.createHash('sha256').update(text, 'utf8').digest('base64'); }
/* A block that spans several lines is listed twice: as stored (LF) and as a Windows copy of the file holds it (CRLF).
   The hash covers every character, so without the second one a site uploaded from a Windows folder would have its own scripts refused. */
function blockHashes(block) { const lf = block.split('\r\n').join('\n'), crlf = lf.split('\n').join('\r\n'); return crlf === lf ? [sha256(lf)] : [sha256(lf), sha256(crlf)]; }
function inlineHashes(site) {
  const found = new Set();
  pages(site).forEach(f => { const html = pageText(site, f); let m; INLINE_SCRIPT.lastIndex = 0; while ((m = INLINE_SCRIPT.exec(html))) blockHashes(m[1]).forEach(h => found.add(h)); });
  return Array.from(found).sort();
}

function policy(site) {
  site = site || SITE;
  const rules = [
    ['default-src', ["'self'"]],
    /* 'wasm-unsafe-eval' lets the screenshot reader start its WebAssembly engine; it does not allow eval() */
    ['script-src', ["'self'", "'wasm-unsafe-eval'"].concat(inlineHashes(site).map(h => "'sha256-" + h + "'"))],
    ['style-src', ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdn.jsdelivr.net']],
    ['font-src', ["'self'", 'https://fonts.gstatic.com', 'https://cdn.jsdelivr.net']],
    ['img-src', ["'self'", 'data:', 'blob:']],
    ['connect-src', ["'self'", 'https://nominatim.openstreetmap.org']],
    ['worker-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'self'"]]
  ];
  return rules.map(r => r[0] + ' ' + r[1].join(' ')).join('; ');
}

/* the policy a config file holds now, or null */
function held(text) { const m = String(text).match(HELD); return m ? m[1] : null; }
function withPolicy(text, value) {
  const crlf = text.includes('\r\n'), lf = text.split('\r\n').join('\n');
  const line = 'add_header ' + HEADER + ' "' + value + '" always;';
  let out;
  if (held(lf) != null) out = lf.replace(HELD, () => line);
  else {
    if (!ANCHOR.test(lf)) throw new Error('no "index index.html;" line to put the header under');
    out = lf.replace(ANCHOR, (all, indent) => all + indent + line + '\n');
  }
  return crlf ? out.split('\n').join('\r\n') : out;
}

module.exports = { policy, held, withPolicy, inlineHashes, pages, pageText, HEADER, TARGETS };

if (require.main === module) {
  const value = policy();
  if (process.argv[2] === '--write') {
    TARGETS.forEach(t => { const p = path.join(ROOT, t), before = fs.readFileSync(p, 'utf8'), after = withPolicy(before, value); if (after !== before) fs.writeFileSync(p, after); process.stdout.write((after !== before ? 'updated   ' : 'unchanged ') + t + '\n'); });
  } else process.stdout.write(value + '\n');
}
