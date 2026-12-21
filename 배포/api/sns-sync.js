/* ROR Labs — SNS sync: each device of an account leaves its own daily SNS numbers here, locked in the browser with
   a key made from the passphrase (AES-256-GCM), and the other devices of the account take them and merge (spec 7-1).
   The server stores each slot as it comes and cannot open it. One file per account, named by the account's link key
   (never by the ID), holding one slot per device: { slots: { <dev>: { at, blob } } }. At most 5 devices an account;
   a slot not uploaded for 90 days is removed. Who may write or read is decided in account.js (syncKey). */
'use strict';
const fs = require('fs');
const path = require('path');
const KEEP = require('./keep.js');

const KEY_RE = /^[0-9a-f]{64}$/;
/* a device number the browser made for itself: random letters and digits, never a name */
const DEV_RE = /^[A-Za-z0-9]{16}$/;
/* base64 characters of one locked slot, the same as safekeeping's copy */
const CT_MAX = KEEP.CT_MAX;
const SLOTS_MAX = 5;
const STALE_MS = 90 * 24 * 3600000;

/* an fs message names the file, and the file is named by the account key: only the error's code is written down */
const reason = (e) => (e && e.code) || 'unreadable';
const validDev = (dev) => typeof dev === 'string' && DEV_RE.test(dev);

function init(dataDir, opts) {
  const clock = (opts && opts.now) || Date.now;
  const dir = path.join(dataDir, 'sns-sync');
  fs.mkdirSync(dir, { recursive: true });
  /* a stop in the middle of a write leaves a part-written file beside the slots: it is of no use to anyone */
  try { fs.readdirSync(dir).filter(name => /^[0-9a-f]{64}\.json\.tmp\d+$/.test(name)).forEach(name => fs.unlinkSync(path.join(dir, name))); }
  catch (e) { console.log('sns-sync: could not clear part-written files (' + reason(e) + ')'); }
  const fileOf = (key) => (typeof key === 'string' && KEY_RE.test(key) ? path.join(dir, key + '.json') : null);
  const fresh = (slot, now) => !!slot && now - slot.at < STALE_MS;
  let round = 0;

  /* the slots of one account that are still fresh and whole; a file that cannot be read counts as none */
  function read(file, now) {
    let saved;
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') console.log('sns-sync: a saved file could not be read (' + reason(e) + ')'); return {}; }
    const slots = saved && saved.slots && typeof saved.slots === 'object' ? saved.slots : {};
    return Object.keys(slots).reduce((out, dev) => {
      const s = slots[dev];
      const at = s && Number(s.at);
      return validDev(dev) && Number.isFinite(at) && KEEP.valid(s.blob) && fresh({ at }, now) ? Object.assign(out, { [dev]: { at, blob: copy(s.blob) } }) : out;
    }, {});
  }
  function copy(b) { return { v: 1, salt: b.salt, iv: b.iv, ct: b.ct }; }
  /* written beside the file and moved into place: a stop half way through leaves the older slots whole. No slot left, no file. */
  function write(file, slots) {
    if (!Object.keys(slots).length) return remove(file);
    const tmp = file + '.tmp' + (++round);
    try {
      fs.writeFileSync(tmp, JSON.stringify({ slots }), { mode: 0o600 });
      fs.renameSync(tmp, file);
      return true;
    } catch (e) {
      console.log('sns-sync: could not save (' + reason(e) + ')');
      try { fs.unlinkSync(tmp); } catch (e2) { /* nothing was written */ }
      return false;
    }
  }
  function remove(file) {
    try { fs.unlinkSync(file); } catch (e) { if (e.code !== 'ENOENT') { console.log('sns-sync: could not remove a file (' + reason(e) + ')'); return false; } }
    return true;
  }

  function put(key, dev, blob) {
    const file = fileOf(key);
    if (!file) return { error: 'key' };
    if (!validDev(dev)) return { error: 'dev' };
    if (blob && typeof blob === 'object' && typeof blob.ct === 'string' && blob.ct.length > CT_MAX) return { error: 'big' };
    if (!KEEP.valid(blob)) return { error: 'blob' };
    const at = clock();
    const slots = read(file, at);
    if (!slots[dev] && Object.keys(slots).length >= SLOTS_MAX) return { error: 'full' };
    if (!write(file, Object.assign({}, slots, { [dev]: { at, blob: copy(blob) } }))) return { error: 'save' };
    return { ok: true, at };
  }
  /* every other device's slot of this account, the newest first */
  function pull(key, dev) {
    const file = fileOf(key);
    if (!file) return [];
    const slots = read(file, clock());
    return Object.keys(slots).filter(d => d !== dev)
      .map(d => ({ dev: d, at: slots[d].at, blob: slots[d].blob }))
      .sort((a, b) => b.at - a.at);
  }
  /* with a device number, that device's slot; without one, every slot of the account */
  function drop(key, dev) {
    const file = fileOf(key);
    if (!file) return;
    if (dev === undefined || dev === null) { remove(file); return; }
    if (!validDev(dev)) return;
    const slots = read(file, clock());
    if (!slots[dev]) return;
    write(file, Object.keys(slots).filter(d => d !== dev).reduce((out, d) => Object.assign(out, { [d]: slots[d] }), {}));
  }
  /* slots not uploaded for 90 days go; a file left with none goes too. Untouched files are not rewritten. */
  function prune() {
    const now = clock();
    let names;
    try { names = fs.readdirSync(dir).filter(name => /^[0-9a-f]{64}\.json$/.test(name)); }
    catch (e) { console.log('sns-sync: could not list slots (' + reason(e) + ')'); return; }
    names.forEach((name) => {
      const file = path.join(dir, name);
      let raw;
      try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { raw = null; }
      const before = raw && raw.slots && typeof raw.slots === 'object' ? Object.keys(raw.slots).length : -1;
      const slots = read(file, now);
      if (Object.keys(slots).length !== before) write(file, slots);
    });
  }
  function count() { try { return fs.readdirSync(dir).filter(name => /^[0-9a-f]{64}\.json$/.test(name)).length; } catch (e) { return 0; } }

  prune();
  return { put, pull, drop, prune, count };
}
module.exports = { init, validDev, CT_MAX, SLOTS_MAX, STALE_MS };
