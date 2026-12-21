'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { evaluate, parseTsv } = require('../eval-harsh.js');

const TOOL = path.join(__dirname, '..', 'eval-harsh.js');
const SAMPLE = path.join(__dirname, 'fixtures', 'mind', 'harsh-sample.tsv');

test('parseTsv skips a header, blank lines, BOM and CRLF', () => {
  const rows = parseTsv('\uFEFFtext\tlabel\r\n\r\n안녕\t0\r\n꺼져\t1\r\n');
  assert.deepStrictEqual(rows, [{ text: '안녕', label: 0 }, { text: '꺼져', label: 1 }]);
});

test('parseTsv keeps a first line whose label column is 0 or 1', () => {
  assert.strictEqual(parseTsv('안녕\t0\n').length, 1);
});

test('parseTsv names the line number of a malformed line', () => {
  assert.throws(() => parseTsv('a\t0\n\nbad line\n'), /line 3/);
  assert.throws(() => parseTsv('a\t0\nb\t2\n'), /line 2/);
});

test('evaluate counts the confusion matrix and handles zero denominators', () => {
  const r = evaluate([{ text: '아파트', label: 0 }]);
  assert.deepStrictEqual([r.tp, r.fp, r.fn, r.tn, r.n], [0, 0, 0, 1, 1]);
  assert.strictEqual(r.precision, 0);
  assert.strictEqual(r.recall, 0);
  assert.strictEqual(r.f1, 0);
});

test('sample fixture has pinned counts', () => {
  const r = evaluate(parseTsv(fs.readFileSync(SAMPLE, 'utf8')));
  assert.deepStrictEqual([r.tp, r.fp, r.fn, r.tn, r.n], [7, 1, 2, 10, 20]);
  assert.ok(r.precision < 1 && r.recall < 1);
});

test('CLI prints the summary line', () => {
  const p = spawnSync(process.execPath, [TOOL, SAMPLE], { encoding: 'utf8' });
  assert.strictEqual(p.status, 0);
  assert.strictEqual(p.stdout.trim(), 'precision=0.88 recall=0.78 f1=0.82 n=20');
});

test('CLI exits non-zero with usage when no path or a missing file', () => {
  const a = spawnSync(process.execPath, [TOOL], { encoding: 'utf8' });
  assert.notStrictEqual(a.status, 0);
  assert.match(a.stderr, /Usage/);
  const b = spawnSync(process.execPath, [TOOL, path.join(__dirname, 'nope.tsv')], { encoding: 'utf8' });
  assert.notStrictEqual(b.status, 0);
  assert.match(b.stderr, /Usage|not found|ENOENT/);
});
