'use strict';
/* operator broadcast narrowing by 구: a place matches the same name or a name linked by KR_ALIAS (인천 2026-07-01). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

const SIDO = '인천광역시';

test('broadcast to a 구 reaches the old and the new names', async () => {
  const srv = http.createServer((q, r) => { q.resume(); r.writeHead(201); r.end(); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'push-alias-'));
  const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sub = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { endpoint: 'http://127.0.0.1:' + srv.address().port + '/p', keys: { p256dh: b64u(e.getPublicKey()), auth: b64u(crypto.randomBytes(16)) } }; };
  const rec = (sido, sgg) => ({ sub: sub(), places: [{ sido, sgg }], topics: { risk: true, news: false }, lang: 'ko', at: Date.now() });
  fs.writeFileSync(path.join(dir, 'push.json'), JSON.stringify({
    old: rec(SIDO, '서구'), seo: rec(SIDO, '서해구'), geom: rec(SIDO, '검단구'), other: rec(SIDO, '미추홀구'), moon: rec('서울특별시', '서구')
  }));
  const push = require('../../api/push.js').init(dir, { sendTimeoutMs: 2000 });
  try {
    const who = async (sgg, sido = SIDO) => {
      const r = await push.broadcast({ topic: 'risk', title: 't', body: 'b', sido, sgg });
      return r.matched;
    };
    assert.strictEqual(await who('서해구'), 2, '서해구 → 서해구 + saved 서구');
    assert.strictEqual(await who('서구'), 3, '서구 → 서구 + 서해구 + 검단구');
    assert.strictEqual(await who('검단구'), 2);
    assert.strictEqual(await who('미추홀구'), 1);
    assert.strictEqual(await who('서구', '서울특별시'), 1, 'sido stays exact');
    assert.strictEqual(await who(undefined), 4, 'no sgg: every place in the 시·도');
  } finally { srv.close(); push.flush && push.flush(); fs.rmSync(dir, { recursive: true, force: true }); }
});
