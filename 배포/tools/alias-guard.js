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

module.exports = { assertAliasRows };
