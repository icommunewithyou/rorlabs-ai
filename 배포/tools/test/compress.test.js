/* rorlabs.ai compresses the text it sends (2026-12-21): nginx.conf sends everything as it is, and since the fonts moved
   here from jsDelivr their stylesheets came uncompressed too. Traefik's compress middleware does it for the site only;
   /api is left out so an answer holding an account's values is never compressed next to what the request sent (BREACH). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const compose = fs.readFileSync(path.join(__dirname, '..', '..', 'docker-compose.yml'), 'utf8').replace(/\r\n/g, '\n');
const label = (key) => (compose.match(new RegExp('"traefik\\.http\\.' + key.replace(/\./g, '\\.') + '=([^"]*)"')) || [])[1];

test('the site routers compress before anything else', () => {
  ['rorlabs-ai', 'rorlabs-ai-pages'].forEach((r) => {
    const list = (label('routers.' + r + '.middlewares') || '').split(',');
    assert.strictEqual(list[0], 'rorlabs-zip', r + ' middlewares: ' + list.join(','));
  });
});

test('only text is compressed: pages, styles, scripts, data and SVG, not fonts or images', () => {
  const types = (label('middlewares.rorlabs-zip.compress.includedContentTypes') || '').split(',');
  ['text/html', 'text/css', 'application/javascript', 'application/json', 'image/svg+xml'].forEach((t) => assert.ok(types.includes(t), t));
  assert.ok(!types.some((t) => /font|woff|png|jpe?g|webp/.test(t)), types.join(','));
});

test('/api answers are never compressed', () => {
  const list = (label('routers.rorlabs-api.middlewares') || '').split(',');
  assert.ok(list.length && !list.includes('rorlabs-zip'), list.join(','));
});
