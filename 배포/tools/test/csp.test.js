/* Run: node --test tools/test — the Content-Security-Policy header (tools/csp.js): the nginx configuration holds it,
   and it allows everything the pages and scripts under site/ really load, and nothing looser than that. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const CSP = require('../csp.js');

const ROOT = path.join(__dirname, '../..');
const SITE = path.join(ROOT, 'site');
const file = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const policy = CSP.held(file('nginx.conf')) || '';
const rules = {};
policy.split(';').map(s => s.trim()).filter(Boolean).forEach(s => { const parts = s.split(/\s+/); rules[parts[0]] = parts.slice(1); });
const allows = (rule, origin) => (rules[rule] || []).includes(origin);
const originOf = (u) => new URL(u).origin;
const scripts = fs.readdirSync(path.join(SITE, 'assets')).filter(f => /^ror-.*\.js$|^biz-admin-text\.js$/.test(f)).map(f => ['assets/' + f, file('site/assets/' + f).replace(/\/\*[\s\S]*?\*\//g, '')]).concat([['sw.js', file('site/sw.js')]]);
const HOW = ' — run: node tools/csp.js --write';

test('both nginx files hold the policy that tools/csp.js builds from the pages', () => {
  CSP.TARGETS.forEach(t => assert.equal(CSP.held(file(t)), CSP.policy(), t + HOW));
  assert.equal(file('nginx.conf'), file('kvm4/nginx.conf'), 'the two copies stay the same');
});
test('the header is sent with every page: once, for the whole server, and no rule that serves a page sets headers of its own', () => {
  const conf = file('nginx.conf').split('\r\n').join('\n');
  assert.equal(conf.split('Content-Security-Policy').length, 2, 'once');
  assert.match(conf, /\n    index index\.html;\n    add_header Content-Security-Policy "[^"\n]+" always;\n/);
  /* in nginx a location with an add_header of its own drops the server's headers: only folders without pages may have one */
  const own = (conf.match(/location [^{]+\{[^}]*add_header[^}]*\}/g) || []).map(b => b.match(/location ([^{]+)\{/)[1].trim());
  assert.deepEqual(own.sort(), ['/assets/', '/icons/', '= /sw.js']);
  CSP.pages(SITE).forEach(f => assert.ok(!/^(assets|icons)\//.test(f), f));
});
test('the pages checked are all the pages, the Korean one included', () => {
  const all = CSP.pages(SITE);
  ['index.html', 'ko/index.html', 'privacy.html', 'terms.html', 'business.html'].forEach(f => assert.ok(all.includes(f), f));
});
test('every inline script block on every page is on the list by its hash, and no page has an inline event handler', () => {
  let blocks = 0;
  CSP.pages(SITE).forEach(f => {
    const html = CSP.pageText(SITE, f), re = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g; let m;
    while ((m = re.exec(html))) {
      blocks++;
      /* as git stores the page (LF) and as a Windows copy of it would be uploaded (CRLF): either way the block must be allowed */
      [m[1], m[1].split('\n').join('\r\n')].forEach(body => { const h = "'sha256-" + crypto.createHash('sha256').update(body, 'utf8').digest('base64') + "'"; assert.ok(allows('script-src', h), f + ': inline script ' + h + HOW); });
    }
    assert.ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(html), f + ': an inline handler (onclick=…) would be blocked');
    assert.ok(!/(href|src)\s*=\s*["']?\s*javascript:/i.test(html), f + ': a javascript: link would be blocked');
    assert.ok(!/<meta[^>]+http-equiv=["']?Content-Security-Policy/i.test(html), f + ': the policy lives in the server header only');
  });
  assert.ok(blocks >= 9, 'the pages do hold inline blocks: ' + blocks);
  assert.equal((rules['script-src'] || []).filter(x => /^'sha256-/.test(x)).length, CSP.inlineHashes(SITE).length, 'no hash of a block that is gone');
});
test('every script, style sheet and picture a page links to comes from an allowed place', () => {
  CSP.pages(SITE).forEach(f => {
    const html = CSP.pageText(SITE, f);
    (html.match(/<script[^>]*\ssrc=["'][^"']+/g) || []).forEach(tag => { const u = tag.split(/src=["']/)[1]; if (/^https?:/.test(u)) assert.ok(allows('script-src', originOf(u)), f + ': script ' + u); });
    (html.match(/<link[^>]*rel=["']stylesheet["'][^>]*>/g) || []).forEach(tag => { const u = (tag.match(/href=["']([^"']+)/) || [])[1]; if (/^https?:/.test(u)) assert.ok(allows('style-src', originOf(u)), f + ': style sheet ' + u); });
    (html.match(/<img[^>]*\ssrc=["'][^"']+/g) || []).forEach(tag => { const u = tag.split(/src=["']/)[1]; assert.ok(!/^https?:/.test(u), f + ': picture from outside ' + u); });
    assert.equal((html.match(/<(iframe|object|embed)\b/g) || []).length, 0, f);
  });
  /* fonts and icons come from this site (20261221g): no font CDN may load a style sheet or a font file */
  ['https://fonts.googleapis.com', 'https://fonts.gstatic.com', 'https://cdn.jsdelivr.net'].forEach(o => { assert.ok(!allows('style-src', o), 'style-src ' + o); assert.ok(!allows('font-src', o), 'font-src ' + o); });
  ['style-src', 'script-src', 'connect-src', 'font-src', 'img-src', 'worker-src', 'manifest-src'].forEach(r => assert.ok(allows(r, "'self'"), r));
  assert.ok(allows('style-src', "'unsafe-inline'"), 'pages and scripts use style blocks and style attributes');
});
test('every outside address a script fetches is allowed; no script is loaded from outside and none builds code from text', () => {
  scripts.forEach(([name, code]) => {
    (code.match(/fetch\(\s*['"]https?:\/\/[^'"]+/g) || []).forEach(c => assert.ok(allows('connect-src', originOf(c.replace(/^fetch\(\s*['"]/, ''))), name + ': ' + c));
    assert.ok(!/loadScript\(\s*['"]https?:|importScripts\(\s*['"]https?:|\.src\s*=\s*['"]https?:/.test(code), name + ': a script from outside would be blocked');
    assert.ok(!/\beval\s*\(|new Function\s*\(|set(Timeout|Interval)\(\s*['"]/.test(code), name + ': code built from text would be blocked');
  });
  const vault = scripts.find(s => s[0] === 'assets/ror-files.js')[1];
  assert.ok(!/cdnjs|createObjectURL/.test(vault), 'the file readers come from this site and no blob: worker is made');
});
test('the policy is no looser than the site needs', () => {
  assert.deepEqual(rules['default-src'], ["'self'"]);
  assert.ok(allows('script-src', "'wasm-unsafe-eval'"), 'the screenshot reader runs WebAssembly');
  ["'unsafe-eval'", "'unsafe-inline'", 'data:', 'blob:', '*', 'https:', 'http:'].forEach(x => assert.ok(!allows('script-src', x), 'script-src ' + x));
  assert.deepEqual((rules['script-src'] || []).filter(x => /^https?:/.test(x)), [], 'scripts come from this site only');
  assert.deepEqual(rules['connect-src'], ["'self'"]);
  assert.deepEqual(rules['worker-src'], ["'self'"]);
  Object.keys(rules).forEach(r => rules[r].forEach(x => { assert.ok(!/^\*$|^https?:$|^http:\/\//.test(x), r + ' ' + x); }));
  assert.deepEqual(rules['object-src'], ["'none'"]); assert.deepEqual(rules['base-uri'], ["'self'"]);
  assert.deepEqual(rules['form-action'], ["'self'"]); assert.deepEqual(rules['frame-ancestors'], ["'self'"]);
  assert.ok(!/["\n{}`$\\]/.test(policy), 'nothing in it that would break the nginx line');
});
test('the preview server sends the same header, so a blocked load shows up before the site is deployed', () => {
  const dev = file('tools/dev-server.js');
  assert.match(dev, /require\('\.\/csp\.js'\)/); assert.match(dev, /\[CSP\.HEADER\]:\s*CSP\.held\(/);
});
test('adding the header to a configuration file, and replacing it later, changes that one line only', () => {
  const before = 'server {\n    listen 80;\n    index index.html;\n\n    location / {\n    }\n}\n';
  const once = CSP.withPolicy(before, "default-src 'self'");
  assert.equal(once, 'server {\n    listen 80;\n    index index.html;\n    add_header Content-Security-Policy "default-src \'self\'" always;\n\n    location / {\n    }\n}\n');
  assert.equal(CSP.withPolicy(once, "default-src 'none'"), once.replace("'self'", "'none'"));
  assert.equal(CSP.held(before), null);
  assert.throws(() => CSP.withPolicy('server {\n}\n', 'x'), /index index\.html/);
  assert.equal(CSP.withPolicy(before.split('\n').join('\r\n'), 'x'), CSP.withPolicy(before, 'x').split('\n').join('\r\n'), 'a file with Windows line endings keeps them');
});
