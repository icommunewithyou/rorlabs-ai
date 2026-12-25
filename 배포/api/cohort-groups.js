/* The groups of the 그룹 동향 card: life stage × 시·도 × job group, with "all" allowed in each place.
   A group is given only when it has MIN_GROUP records or more: how many, and the nine deciles of the index. A smaller
   group is left out entirely. The number of people is rounded down to ten, so a small group that is left out cannot be
   worked out by taking the groups that are given from the group that holds them all.
   One answer holds every open group of a country, so the server never learns which group a visitor is looking at.
   The life stages are 청소년기 15-19, 청년기 20-39, 중년기 40-49, 장년기 50-59 and 노년기 60+. They are built from the ten-year
   age label that is kept, so their edges fall on whole tens (노년기 starts at 60, not at the 65 of public statistics). */
'use strict';
const { MIN_GROUP, cachedBy } = require('./cohort-ages.js');

const STAGES = { '10-19': 'teen', '20-29': 'young', '30-39': 'young', '40-49': 'middle', '50-59': 'mature', '60-69': 'old', '70+': 'old' };
const OCCS = ['office', 'professional', 'it', 'sales', 'education', 'care', 'field', 'driving', 'self', 'public', 'creative', 'student', 'home', 'jobless', 'retired'];
const COUNTRY = /^[A-Z]{2}$/;
const ROUND_TO = 10;

/* the values that cut a group into ten equal parts, in whole numbers; read between two records where a cut falls between them */
function deciles(values) {
  const v = values.slice().sort((a, b) => a - b);
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => {
    const at = (v.length - 1) * d / 10, lo = Math.floor(at), hi = Math.ceil(at);
    return Math.round(v[lo] + (v[hi] - v[lo]) * (at - lo));
  });
}
/* regionNow(name): the 시·도 as it is named today, or '' when it is none */
function groupStats(records, country, regionNow) {
  const groups = {};
  if (typeof country !== 'string' || !COUNTRY.test(country)) return { groups };
  const lists = new Map();
  for (const r of records || []) {
    if (!r || typeof r.ck !== 'string' || typeof r.index_total !== 'number' || !isFinite(r.index_total)) continue;
    const [land, band, place, job] = r.ck.split('|');
    if (land !== country || !Object.prototype.hasOwnProperty.call(STAGES, band)) continue;
    const region = regionNow(place || ''), occ = OCCS.includes(job) ? job : '';
    for (const s of ['', STAGES[band]]) for (const g of new Set(['', region])) for (const o of new Set(['', occ])) {
      const key = [s, g, o].join('|');
      if (!lists.has(key)) lists.set(key, []);
      lists.get(key).push(r.index_total);
    }
  }
  for (const [key, list] of lists) if (list.length >= MIN_GROUP) groups[key] = { n: Math.floor(list.length / ROUND_TO) * ROUND_TO, q: deciles(list) };
  return { groups };
}
function cachedGroups(readRecords, regionNow, now) {
  return cachedBy((records, country) => groupStats(records, country, regionNow), 'groups', readRecords, now);
}

module.exports = { groupStats, cachedGroups, STAGES, OCCS };
