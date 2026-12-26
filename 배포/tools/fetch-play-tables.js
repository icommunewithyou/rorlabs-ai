/* Read KOSIS tables as the public page shows them, for the question bank of 오늘의 촉 (tools/play-bank.js reads them, tools/build-play.js builds the page data).
   Headless Chrome opens each table's own page (kosis.kr/statHtml/statHtml.do) and the cells on the screen are written to
   tools/data/play/tables-<year>/<orgId>_<tblId>.json, so every value in the bank can be traced to what a reader sees there.
   No key and no download: only the page anyone can open. One page at a time, with a pause between pages.

   node tools/fetch-play-tables.js tables <list.json> [--again]   list: [{ "orgId": "101", "tblId": "DT_1SSHE010R" }, ...]
   node tools/fetch-play-tables.js menu <orgId> <tblId> <out.json>  the other tables of that table's category (to choose from)

   CHROME (path of chrome.exe) and PLAY_FETCH_PROFILE (a folder for the browser's own files) can be set in the environment. */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const YEAR = 2026;
const OUT = path.join(__dirname, 'data/play/tables-' + YEAR);
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = process.env.PLAY_FETCH_PROFILE || path.join(require('os').tmpdir(), 'play-fetch-profile');
const PORT = 9347, PAUSE_MS = 1500, PAGE_WAIT_MS = 45000;
const ID = /^[A-Za-z0-9_]+$/;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const pageUrl = (orgId, tblId) => 'https://kosis.kr/statHtml/statHtml.do?orgId=' + orgId + '&tblId=' + tblId;

/* ---------------- runs inside the page: the table on the screen as a grid of texts (merged cells repeated) */
function readTable() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clean = s => String(s).split(/\s+/).join(' ').trim();
  const find = () => {
    try {
      const d = document.getElementById('iframe_rightMenu').contentDocument.getElementById('iframe_centerMenu1').contentDocument;
      const t = d.getElementById('mainTable');
      return t && t.rows.length > 2 ? d : null;
    } catch (e) { return null; }
  };
  const gridOf = table => {
    const grid = [];
    Array.from(table.rows).forEach((tr, r) => {
      grid[r] = grid[r] || [];
      let col = 0;
      Array.from(tr.cells).forEach(td => {
        while (grid[r][col] !== undefined) col += 1;
        const text = clean(td.innerText);
        for (let i = 0; i < td.rowSpan; i += 1) {
          grid[r + i] = grid[r + i] || [];
          for (let j = 0; j < td.colSpan; j += 1) grid[r + i][col + j] = text;
        }
        col += td.colSpan;
      });
    });
    return grid;
  };
  return (async () => {
    let doc = null;
    for (let i = 0; i < 100 && !doc; i += 1) { doc = find(); if (!doc) await wait(400); }
    if (!doc) return { error: 'no table on the page', title: document.title };
    await wait(600);
    const body = clean(doc.body.innerText);
    const at = body.indexOf('수록기간');
    const end = at < 0 ? -1 : body.indexOf('/', body.indexOf('자료갱신일', at));
    const unitAt = body.indexOf('(단위');
    return {
      title: document.title,
      info: at < 0 || end < 0 ? '' : body.slice(at, end).trim(),
      unit: unitAt < 0 ? '' : body.slice(unitAt, body.indexOf(')', unitAt) + 1),
      grid: gridOf(doc.getElementById('mainTable'))
    };
  })();
}

/* ---------------- runs inside the page: the tables listed beside this one (the same category) */
function readMenu() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  return (async () => {
    let links = [];
    for (let i = 0; i < 60 && !links.length; i += 1) {
      try {
        const menu = document.getElementById('iframe_leftMenu').contentDocument;
        links = Array.from(menu.querySelectorAll('a')).filter(a => (a.getAttribute('href') || '').indexOf('showStats') >= 0);
      } catch (e) { links = []; }
      if (!links.length) await wait(500);
    }
    return links.map(a => {
      const m = /showStats\("([^"]*)","([^"]*)"/.exec(a.getAttribute('href'));
      return m ? { orgId: m[1], tblId: m[2], name: a.innerText.split(/\s+/).join(' ').trim() } : null;
    }).filter(Boolean);
  })();
}

/* ---------------- the browser, over its debugging port (loopback only) */
async function startChrome() {
  /* something already answering on the port is not the browser started here: its pages are not read */
  const taken = await fetch('http://127.0.0.1:' + PORT + '/json/version').then(() => true, () => false);
  if (taken) throw new Error('port ' + PORT + ' is in use: close what listens there (an earlier run?) and start again');
  fs.mkdirSync(PROFILE, { recursive: true });
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE,
    '--no-first-run', '--disable-extensions', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) {
    try { const res = await fetch('http://127.0.0.1:' + PORT + '/json/version'); if (res.ok) return child; } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  child.kill();
  throw new Error('the browser did not start: ' + CHROME);
}

async function openPage() {
  const res = await fetch('http://127.0.0.1:' + PORT + '/json/new?about:blank', { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('no connection to the page')); });
  let seq = 0;
  const waiting = new Map();
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (!msg.id || !waiting.has(msg.id)) return;
    const { ok, fail } = waiting.get(msg.id);
    waiting.delete(msg.id);
    if (msg.error) fail(new Error(msg.error.message)); else ok(msg.result);
  };
  const send = (method, params) => new Promise((ok, fail) => { seq += 1; waiting.set(seq, { ok, fail }); ws.send(JSON.stringify({ id: seq, method, params: params || {} })); });
  await send('Page.enable');
  return { send, close: () => ws.close() };
}

async function inPage(page, url, fn) {
  await page.send('Page.navigate', { url });
  const run = page.send('Runtime.evaluate', { expression: '(' + fn.toString() + ')()', awaitPromise: true, returnByValue: true });
  const timeout = sleep(PAGE_WAIT_MS).then(() => { throw new Error('the page took too long'); });
  /* the page moves once (a sign-on hop) before it settles: an evaluation cut off by that is simply run again */
  for (let tries = 0; tries < 4; tries += 1) {
    try {
      const out = await Promise.race([tries ? page.send('Runtime.evaluate', { expression: '(' + fn.toString() + ')()', awaitPromise: true, returnByValue: true }) : run, timeout]);
      if (out.exceptionDetails) throw new Error(out.exceptionDetails.text || 'the page script failed');
      return out.result.value;
    } catch (e) {
      if (!/context|navigat|destroyed|Cannot find/i.test(e.message) || tries === 3) throw e;
      await sleep(1200);
    }
  }
  return null;
}

function checked(list) {
  if (!Array.isArray(list)) throw new Error('the list must be an array');
  list.forEach(t => { if (!t || !ID.test(t.orgId || '') || !ID.test(t.tblId || '')) throw new Error('bad table id: ' + JSON.stringify(t)); });
  return list;
}

async function fetchTables(list, again) {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await openPage();
  const failed = [];
  for (const t of list) {
    const file = path.join(OUT, t.orgId + '_' + t.tblId + '.json');
    if (fs.existsSync(file) && !again) continue;
    try {
      const got = await inPage(page, pageUrl(t.orgId, t.tblId), readTable);
      if (!got || got.error || !got.grid || got.grid.length < 3) throw new Error(got && got.error ? got.error : 'nothing read');
      const data = { orgId: t.orgId, tblId: t.tblId, url: pageUrl(t.orgId, t.tblId), read: new Date().toISOString().slice(0, 10), title: got.title, info: got.info, unit: got.unit, grid: got.grid };
      fs.writeFileSync(file, JSON.stringify(data, null, 0) + '\n');
      process.stdout.write('ok   ' + t.tblId + '  ' + got.grid.length + ' rows  ' + got.title + '\n');
    } catch (e) {
      failed.push(t.tblId);
      process.stdout.write('FAIL ' + t.tblId + '  ' + e.message + '\n');
    }
    await sleep(PAUSE_MS);
  }
  page.close();
  return failed;
}

async function main() {
  const [mode, a, b, c] = process.argv.slice(2);
  if (mode !== 'tables' && mode !== 'menu') throw new Error('usage: tables <list.json> [--again] | menu <orgId> <tblId> <out.json>');
  const chrome = await startChrome();
  try {
    if (mode === 'tables') {
      const failed = await fetchTables(checked(JSON.parse(fs.readFileSync(a, 'utf8'))), process.argv.includes('--again'));
      process.stdout.write(failed.length ? 'not read: ' + failed.join(', ') + '\n' : 'all read\n');
      process.exitCode = failed.length ? 1 : 0;
    } else {
      checked([{ orgId: a, tblId: b }]);
      const page = await openPage();
      const list = await inPage(page, pageUrl(a, b), readMenu);
      fs.writeFileSync(c, JSON.stringify(list, null, 1) + '\n');
      process.stdout.write(list.length + ' tables listed\n');
      page.close();
    }
  } finally {
    chrome.kill();
  }
}

if (require.main === module) main().catch(e => { process.stderr.write(e.message + '\n'); process.exitCode = 1; });

module.exports = { readTable, readMenu, pageUrl, checked };
