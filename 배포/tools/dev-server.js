/* Local preview: serves 배포/site like nginx does, and answers GET /api/model from api/model.js so the page gets its
   calibration exactly as in production. Other /api routes are not served here (run api/server.js for those).
   node tools/dev-server.js [port]   (default 8765)
   node tools/dev-server.js [port] api   also starts api/server.js on a throwaway data folder (port + 1) and passes
                                         every other /api request to it, so sign-up, offers and tips work in the preview.
                                         Its operator key is the fixed preview-only value below; it protects nothing. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const MODEL = require('../api/model.js');
const CSP = require('./csp.js');   /* the same Content-Security-Policy header nginx sends, so a blocked load shows up here first */

const ROOT = path.join(__dirname, '..', 'site');
const PORT = +process.argv[2] || 8765;
const WITH_API = process.argv[3] === 'api', API_PORT = PORT + 1;
const PREVIEW_OPERATOR_KEY = 'preview-only-key';
if (WITH_API) {
  const dataDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ror-preview-'));
  const child = require('child_process').spawn(process.execPath, [path.join(__dirname, '..', 'api', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(API_PORT), DATA_DIR: dataDir, PUSH_ADMIN_KEY: PREVIEW_OPERATOR_KEY }), stdio: 'inherit' });
  process.on('exit', () => child.kill());
  console.log('preview api on ' + API_PORT + ', data in ' + dataDir);
}
function passToApi(req, res) {
  const out = http.request({ host: '127.0.0.1', port: API_PORT, path: req.url, method: req.method, headers: req.headers }, (back) => { res.writeHead(back.statusCode, back.headers); back.pipe(res); });
  out.on('error', (e) => { res.writeHead(502); res.end(JSON.stringify({ error: 'preview api: ' + e.message })); });
  req.pipe(out);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.xml': 'application/xml' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/model') {
    if (!MODEL.allowed(req)) { res.writeHead(403); return res.end('{"error":"origin"}'); }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(MODEL.payload()));
  }
  if (url.pathname.startsWith('/api/')) { if (WITH_API) return passToApi(req, res); res.writeHead(404); return res.end('{"error":"not in preview"}'); }
  let p = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  fs.readFile(p, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache', [CSP.HEADER]: CSP.held(fs.readFileSync(path.join(__dirname, '..', 'nginx.conf'), 'utf8')) || '' });
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', () => console.log('preview on http://localhost:' + PORT));