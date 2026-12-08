'use strict';
/* 인천 2026-07-01: the new 구 borrow the former 구's rows through KR_ALIAS. A rebuilt table that keys rows by the new names
   and drops the old ones would send everyone who never re-picked to the 시·도 average, so the builders call this before
   they write anything. */

/* table: the built {'시·도|구': row} object; alias: KR_ALIAS ({'시·도|new': 'old'}). Throws naming every missing key. */
function assertAliasRows(table, alias, label) {
  const keys = new Set(Object.keys(table || {}));
  const missing = [];
  Object.keys(alias || {}).forEach(k => {
    const old = k.slice(0, k.indexOf('|')) + '|' + alias[k];
    if (!keys.has(old) && missing.indexOf(old) < 0) missing.push(old);
  });
  if (missing.length) {
    throw new Error((label || 'table') + ' lacks rows that KR_ALIAS needs (' + missing.join(', ') +
      '). Keep the old 구 rows until the aliases are retired, or the new 구 fall back to the 시·도 average.');
  }
}

/* 광주광역시 + 전라남도 → 전남광주통합특별시 (2026-07-01): the tables stay keyed by the former 시·도 names, and
   engine.dataSido() reads them for the merged one. A table rebuilt from sources that switched to the new name would
   lose every former row at once, so the builders check them too. merged: KR_MERGED ({new: {former: '시·군·구 …'}});
   sidoTable (optional): the built {시·도: row} object. Throws naming every missing key. */
function assertMergedRows(table, merged, label, sidoTable) {
  const keys = new Set(Object.keys(table || {}));
  const missing = [];
  Object.keys(merged || {}).forEach(n => Object.keys(merged[n]).forEach(old => {
    merged[n][old].split(' ').forEach(g => { if (!keys.has(old + '|' + g)) missing.push(old + '|' + g); });
    if (sidoTable && !Object.prototype.hasOwnProperty.call(sidoTable, old)) missing.push(old);
  }));
  if (missing.length) {
    throw new Error((label || 'table') + ' lacks rows that KR_MERGED needs (' + missing.join(', ') +
      '). Keep the former 시·도 names until the merger aliases are retired, or 광주·전남 fall back to the national figures.');
  }
}

module.exports = { assertAliasRows, assertMergedRows };
