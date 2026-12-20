/* ROR Labs — the health area stays on the device (2026-12-20).
   The health area's index (M1) is worked out from a person's answers about their health, so it may count as health
   information (민감정보, 개인정보보호법 제23조). It is shown on the device and counts toward the overall index, but the
   server never keeps it on its own: not in a kept score, not in the visitor groups, not in the age statistics, not in
   what family members see. These helpers leave it out; they never change what they are given. */
'use strict';

const HEALTH_AREA = 'M1';

const isHealth = (area) => area === HEALTH_AREA;

/* { M1..M9: number } → the same without M1 */
function modsWithoutHealth(mods) {
  if (!mods || typeof mods !== 'object') return mods;
  return Object.fromEntries(Object.entries(mods).filter(([k]) => !isHealth(k)));
}

/* [{ aru, … }] → the same without the health area's factor */
function factorsWithoutHealth(factors) {
  return Array.isArray(factors) ? factors.filter(f => !(f && isHealth(f.aru))) : factors;
}

/* ['M1', 'M4', …] → the same without M1 */
function topWithoutHealth(list) {
  return Array.isArray(list) ? list.filter(k => !isHealth(k)) : list;
}

/* a kept score record (server.js) → a copy without the health area's index and factor */
function scoreWithoutHealth(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  return Object.assign({}, rec, { index_modules: modsWithoutHealth(rec.index_modules), factors: factorsWithoutHealth(rec.factors) });
}

function hasHealth(rec) {
  if (!rec || typeof rec !== 'object') return false;
  const mods = rec.index_modules, factors = rec.factors;
  return (!!mods && typeof mods === 'object' && Object.prototype.hasOwnProperty.call(mods, HEALTH_AREA)) ||
    (Array.isArray(factors) && factors.some(f => f && isHealth(f.aru)));
}

module.exports = { HEALTH_AREA, isHealth, modsWithoutHealth, factorsWithoutHealth, topWithoutHealth, scoreWithoutHealth, hasHealth };
