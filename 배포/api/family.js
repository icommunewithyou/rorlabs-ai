'use strict';
/* Families (2026-12-08): up to 6 accounts share a group. One account is in one family only. A member makes an invite
   code (8 characters, 72 hours, once); the server keeps only the code's sha256. The one who made the family removes
   members; when they leave, the one who joined first takes over; the last one out ends the family.
   Each member record already has room for what later parts keep: shared items, devices, and the last values. */
const crypto = require('crypto');
const path = require('path');
const { mapStore } = require('./store.js');

const MAX_MEMBERS = 6, MAX_INVITES = 3, INVITE_MS = 72 * 3600000, CODE_LEN = 8;
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const HOUR_MS = 3600000, DAY_MS = 24 * HOUR_MS;
const MISS_PER_ADDRESS = 10, MISS_PER_ACCOUNT = 20, ADDRESS_MAX = 64, MISS_KEYS_MAX = 20000;

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const normCode = (code) => String(code || '').toUpperCase().replace(/[\s-]/g, '');
function newCode() { let s = ''; for (let i = 0; i < CODE_LEN; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]; return s; }

function init(dataDir, opts) {
  opts = opts || {};
  const clock = opts.now || Date.now;
  const file = mapStore(path.join(dataDir, 'family.json'), 'family'), data = file.data;
  if (!data.families || typeof data.families !== 'object') data.families = {};
  const families = data.families;
  const familyOf = new Map();                                                     /* account key → family id */
  for (const [fid, fam] of Object.entries(families)) for (const m of fam.members) familyOf.set(m.key, fid);

  const newMember = (me) => ({ key: me.key, name: me.name, joined: clock(), items: { alerts: false, score: false, top: false }, devices: [], snap: { score: null, top: null } });
  const mine = (key) => { const fid = familyOf.get(key); return fid ? { fid, fam: families[fid] } : null; };
  const liveInvites = (fam) => { const t = clock(); fam.invites = fam.invites.filter(i => i.exp > t); return fam.invites; };

  /* ---- wrong codes: memory only; by address within the hour, by account within the day ---- */
  const addressMisses = new Map(), accountMisses = new Map();
  const addressKey = (ip) => String(ip || '').slice(0, ADDRESS_MAX);
  const recent = (map, key, span) => { const t = clock(); return (map.get(key) || []).filter(x => t - x < span); };
  function trim(map) {
    if (map.size <= MISS_KEYS_MAX) return;
    let over = map.size - MISS_KEYS_MAX;
    for (const key of map.keys()) { if (over-- <= 0) break; map.delete(key); }
  }
  function miss(map, key, span) { const times = recent(map, key, span).concat(clock()); map.delete(key); map.set(key, times); trim(map); }
  const limited = (me, ip) => recent(addressMisses, addressKey(ip), HOUR_MS).length >= MISS_PER_ADDRESS || recent(accountMisses, me.key, DAY_MS).length >= MISS_PER_ACCOUNT;
  function wrong(me, ip) { miss(addressMisses, addressKey(ip), HOUR_MS); miss(accountMisses, me.key, DAY_MS); return { error: 'code' }; }

  function create(me) {
    if (familyOf.has(me.key)) return { error: 'already' };
    const fid = crypto.randomBytes(12).toString('hex');
    families[fid] = { at: clock(), by: me.key, members: [newMember(me)], invites: [] };
    familyOf.set(me.key, fid); file.save();
    return { ok: true };
  }

  function invite(me) {
    const f = mine(me.key); if (!f) return { error: 'none' };
    if (f.fam.members.length >= MAX_MEMBERS) return { error: 'full' };
    if (liveInvites(f.fam).length >= MAX_INVITES) return { error: 'invites' };
    const code = newCode(), exp = clock() + INVITE_MS;
    f.fam.invites.push({ hash: sha256(code), by: me.key, exp });
    file.save();
    return { ok: true, code, exp };
  }

  /* the family and invite a typed code belongs to, or a count against the caller */
  function look(me, code, ip) {
    if (limited(me, ip)) return { error: 'rate' };
    const hash = sha256(normCode(code));
    for (const [fid, fam] of Object.entries(families)) {
      const inv = liveInvites(fam).find(i => i.hash === hash);
      if (inv) {
        if (familyOf.has(me.key)) return { error: 'already' };
        if (fam.members.length >= MAX_MEMBERS) return { error: 'full' };
        return { fid, fam, inv };
      }
    }
    return wrong(me, ip);
  }

  function peek(me, code, ip) {
    const r = look(me, code, ip); if (r.error) return r;
    const maker = r.fam.members.find(m => m.key === r.inv.by);
    return { ok: true, by: maker ? maker.name : '', size: r.fam.members.length };
  }

  function join(me, code, ip) {
    const r = look(me, code, ip); if (r.error) return r;
    r.fam.invites = r.fam.invites.filter(i => i !== r.inv);
    r.fam.members.push(newMember(me));
    familyOf.set(me.key, r.fid); file.save();
    return { ok: true, size: r.fam.members.length };
  }

  /* takes a member out; the family goes when empty, and the earliest-joined member leads when its creator went */
  function drop(fid, key) {
    const fam = families[fid];
    fam.members = fam.members.filter(m => m.key !== key);
    familyOf.delete(key);
    if (!fam.members.length) delete families[fid];
    else if (fam.by === key) fam.by = fam.members.reduce((a, b) => (b.joined < a.joined ? b : a)).key;
    file.save();
  }

  function leave(me) { const f = mine(me.key); if (!f) return { error: 'none' }; drop(f.fid, me.key); return { ok: true }; }

  function remove(me, otherName) {
    const f = mine(me.key); if (!f) return { error: 'none' };
    if (f.fam.by !== me.key) return { error: 'creator' };
    const other = f.fam.members.find(m => m.name === otherName && m.key !== me.key);
    if (!other) return { error: 'member' };
    drop(f.fid, other.key);
    return { ok: true };
  }

  function forget(key) { const f = mine(key); if (f) drop(f.fid, key); }

  return { create, invite, peek, join, leave, remove, forget, flush: () => file.flush() };
}

module.exports = { init, MAX_MEMBERS, MAX_INVITES, INVITE_MS, CODE_LEN, CODE_CHARS };
