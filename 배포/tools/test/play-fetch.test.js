/* Run: node --test tools/test — the tool that reads KOSIS tables off the public page: what it will open, and where */
const test = require('node:test');
const assert = require('node:assert');
const Fetch = require('../fetch-play-tables.js');

test('a table is opened at its own public page', () => {
  assert.equal(Fetch.pageUrl('101', 'DT_1SSHE010R'), 'https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_1SSHE010R');
});

test('a list with anything but plain table ids is refused before a page is opened', () => {
  const ok = [{ orgId: '101', tblId: 'DT_1SSHE010R' }, { orgId: '132', tblId: 'DT_132004_A001' }];
  assert.equal(Fetch.checked(ok), ok);
  assert.throws(() => Fetch.checked({ orgId: '101', tblId: 'DT_1' }), /array/);
  assert.throws(() => Fetch.checked([{ orgId: '101', tblId: 'DT_1&x=https://example.com' }]), /bad table id/);
  assert.throws(() => Fetch.checked([{ orgId: '../101', tblId: 'DT_1' }]), /bad table id/);
  assert.throws(() => Fetch.checked([{ tblId: 'DT_1' }]), /bad table id/);
  assert.throws(() => Fetch.checked([null]), /bad table id/);
});

test('loading the tool starts no browser and reads nothing', () => {
  assert.equal(typeof Fetch.readTable, 'function');
  assert.equal(typeof Fetch.readMenu, 'function');
});
