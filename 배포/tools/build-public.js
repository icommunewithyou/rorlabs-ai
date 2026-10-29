/* Public build: what the site serves is built from sources that stay private.
     api/engine.js (commented source, also run by the server)  →  site/assets/engine.js   (minified, no comments)
     web-src/ror-model.js (model loader source)                →  site/assets/ror-model.js (minified)
   The engine's calibration tables are not published at all — the server hands them out (api/model.js).
   Run after changing the engine or the loader:  cd 배포/tools && npm run build:public */
'use strict';
const fs = require('fs');
const path = require('path');
const { minify } = require('terser');

const ROOT = path.join(__dirname, '..');
const JOBS = [
  ['api/engine.js', 'site/assets/engine.js'],
  ['web-src/ror-model.js', 'site/assets/ror-model.js'],
];

(async () => {
  for (const [from, to] of JOBS) {
    const src = fs.readFileSync(path.join(ROOT, from), 'utf8');
    const out = await minify(src, { ecma: 2017, compress: { passes: 2 }, mangle: { toplevel: false }, format: { comments: false } });
    fs.writeFileSync(path.join(ROOT, to), out.code + '\n');
    console.log(from, '→', to, src.length, '→', out.code.length, 'bytes');
  }
})().catch(e => { console.error(e); process.exit(1); });