/* The law table as the expected numbers of the law tests were written: the real one, with the long-term care rate of 2027
   still waiting to be confirmed. The owner will confirm it (series and item step "final"), and the tests stay.
   Not a test file. Tests that look at the real table do not use it. */
'use strict';
const Module = require('module');
const path = require('path');

const BUILT = path.join(__dirname, '../../api/law-data.js');
const RATE = { from: '2027-01', v: 0.009994, status: 'pending', ref: '보건복지부 2026-12-22 발표(국무회의 의결), 시행령 공포 확인 전' };
const STEP = { from: '2027-01', day: '2027-01-01', change: '0.9448 → 0.9994%', status: 'pending' };

const copy = x => JSON.parse(JSON.stringify(x));
const put = (list, entry) => list.map(e => (e.from === entry.from ? copy(entry) : e));
/* a pinned copy of the table; the one given is not changed */
function pinned(table) {
  const t = copy(table), ltc = t.items.find(i => i.id === 'ltc');
  t.series.ltcRate = put(t.series.ltcRate, RATE);
  ltc.steps = put(ltc.steps, STEP);
  return t;
}
/* every later require of api/law-data.js in this test file gets the pinned copy, also from api/model.js, which drops the
   module cache before it reads. Call it before the engine is required. Returns the copy */
function install() {
  const table = pinned(require(BUILT)), load = Module._load;
  Module._load = function (request, parent, isMain) {
    return Module._resolveFilename(request, parent, isMain) === BUILT ? table : load.apply(this, arguments);
  };
  return table;
}

module.exports = { pinned, install };
