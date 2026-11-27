/* Public build: what the site serves is built from sources that stay private.
     web-src/ror-core.js + api/engine.js (inlined at @ENGINE@)  →  site/assets/ror-core.js  (obfuscated)
   The engine's calibration tables are not published at all — the server hands them out (api/model.js) and the core
   keeps them in a closure. The obfuscation (string encryption, control-flow flattening, self-defending code, debugger
   traps, domain lock) raises the cost of reading the core; it cannot make code that runs on a device unreadable.
   Run after changing the engine or the core:  cd 배포/tools && npm run build:public
   SEED=20261127 npm run build:public  → reproduces the deployed 2026-11-27 build (sha256 7e8ab9cf…)
   TEST=1 npm run build:public  → readable build without obfuscation, for local debugging only (never deploy it). */
'use strict';
const fs = require('fs');
const path = require('path');
const JO = require('javascript-obfuscator');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const core = read('web-src/ror-core.js');
const engine = read('api/engine.js');
if (!core.includes('/*@ENGINE@*/')) throw new Error('ror-core.js has no @ENGINE@ mark');
const src = core.replace('/*@ENGINE@*/', () => engine);

const OPTIONS = {
  target: 'browser', compact: true, simplify: true,
  identifierNamesGenerator: 'hexadecimal', renameGlobals: false,
  stringArray: true, stringArrayThreshold: 1, stringArrayEncoding: ['rc4'], stringArrayRotate: true, stringArrayShuffle: true,
  stringArrayIndexShift: true, stringArrayWrappersCount: 1, stringArrayWrappersType: 'function', stringArrayCallsTransform: true,
  splitStrings: true, splitStringsChunkLength: 10,
  controlFlowFlattening: true, controlFlowFlatteningThreshold: 0.4,
  deadCodeInjection: true, deadCodeInjectionThreshold: 0.1,
  numbersToExpressions: true, transformObjectKeys: true,
  selfDefending: true,
  debugProtection: true, debugProtectionInterval: 2000,
  disableConsoleOutput: false,
  domainLock: ['rorlabs.ai', '.rorlabs.ai', 'staywith.tech', '.staywith.tech', 'localhost', '127.0.0.1'],
  sourceMap: false,
  // SEED=<number> makes the obfuscation deterministic (same source + same seed = identical file), so a build can be
  // reproduced and checked by sha256 on another machine. Unset = a different random obfuscation every run.
  ...(process.env.SEED ? { seed: Number(process.env.SEED) } : {}),
};

const out = process.env.TEST ? src : JO.obfuscate(src, OPTIONS).getObfuscatedCode();
fs.writeFileSync(path.join(ROOT, 'site/assets/ror-core.js'), out + '\n');
console.log('web-src/ror-core.js + api/engine.js →', 'site/assets/ror-core.js', src.length, '→', out.length, 'bytes', process.env.TEST ? '(TEST: not obfuscated)' : '(obfuscated)');