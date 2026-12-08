/* Build the district-boundary file the browser uses to turn a position into 시·도 / 시·군·구 on the device.
   Usage: node tools/build-districts.js
   Downloads the 행정동 boundaries once into tools/.cache/ (pinned commit, checked by SHA-256), merges the 행정동 up
   to the KR_REGIONS unit (api/engine.js), simplifies the shared borders once so neighbours still meet, rounds to
   4 decimals and writes site/assets/kr-districts.js: RORDistricts = {version, source, find(lat, lon), pairs()}.
   Nothing here or in the output sends anyone's position anywhere; the download is the public dataset only. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { KR_REGIONS, regionList } = require('../api/engine.js');

/* Source: vuski/admdongkor, 행정동 경계 ver20260401 (SGIS 2026-04 기준), pinned to a commit, with 인천's
   2026-07-01 구 rebuilt from its 행정동 (INCHEON_2026 below).
   Why this vintage: it already has 대구 군위군 (moved from 경북 in 2023). The newer ver20260701 and ver20261001
   do have 인천's new 구, but they also merge 광주광역시 and 전라남도 into one 시·도 (전남광주통합특별시), which
   KR_REGIONS does not have; taking them would change 광주·전남 too. Their 인천 행정동 are the same 48 names as
   here with the same shapes (checked 2026-12-08: 45 identical, 3 differ only by a vertex or two), so the 동
   split below gives the same 인천 borders. */
const VINTAGE = '20260401';
const COMMIT = '7360288277dfd12d74e54b959c59bdd66f852e3a';
const FILE = 'HangJeongDong_ver' + VINTAGE + '.geojson';
const URL = 'https://raw.githubusercontent.com/vuski/admdongkor/' + COMMIT + '/ver' + VINTAGE + '/' + FILE;
const SHA256 = '90da81444f68b9a5b0bd5762f84bc6a8a9a702750c20223d52b1c5114cf7b0b1';
const CACHE = path.join(__dirname, '.cache', FILE);
const OUT = path.join(__dirname, '..', 'site', 'assets', 'kr-districts.js');
const SOURCE = '통계청 통계지리정보서비스(SGIS, https://sgis.kostat.go.kr) 행정동 경계, 공공누리 제1유형(출처표시). ' +
  '가공: vuski/admdongkor (https://github.com/vuski/admdongkor) ver' + VINTAGE + ', commit ' + COMMIT.slice(0, 7) + ', CC BY 4.0. ' +
  '인천 중구·동구·서구의 행정동을 2026-07-01 새 구(제물포구·영종구·서해구·검단구)로 나눔(인천시 행정체제 개편 안내 기준). ' +
  '시·군·구로 합치고 약 100 m로 단순화: ROR Labs.';

/* 인천 2026-07-01 (https://www.incheon.go.kr/IC010701): 중구 육지 + 동구 → 제물포구, 중구 섬 → 영종구,
   서구 남쪽(경인아라뱃길 남쪽) → 서해구, 서구 북쪽 → 검단구. Old 구 → its 행정동 (as the source spells them)
   → new 구. A 행정동 of these old 구 that is not listed, or a listed one that is missing, stops the build. */
const INCHEON_SIDO = '인천광역시';
const INCHEON_2026 = {
  '중구': {
    '제물포구': ['신포동', '연안동', '신흥동', '도원동', '율목동', '동인천동', '개항동'],
    '영종구': ['영종동', '영종1동', '영종2동', '운서1동', '운서2동', '용유동']
  },
  '동구': {
    '제물포구': ['만석동', '화수1·화평동', '화수2동', '송현1·2동', '송현3동', '송림1동', '송림2동', '송림3·5동',
      '송림4동', '송림6동', '금창동']
  },
  '서구': {
    '서해구': ['검암경서동', '연희동', '청라1동', '청라2동', '청라3동', '가정1동', '가정2동', '가정3동', '신현원창동',
      '석남1동', '석남2동', '석남3동', '가좌1동', '가좌2동', '가좌3동', '가좌4동'],
    '검단구': ['검단동', '불로대곡동', '원당동', '당하동', '오류왕길동', '마전동', '아라1동', '아라2동']
  }
};
/* "구|동" → new 구 */
const INCHEON_DONG = new Map();
Object.keys(INCHEON_2026).forEach(old => Object.keys(INCHEON_2026[old]).forEach(neu =>
  INCHEON_2026[old][neu].forEach(dong => INCHEON_DONG.set(old + '|' + dong, neu))));

const TOLERANCE_M = 100;      /* Douglas–Peucker tolerance */
const SCALE = 1e4;            /* 4 decimals */
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON_EQ = 111320;

async function loadSource() {
  if (!fs.existsSync(CACHE)) {
    fs.mkdirSync(path.dirname(CACHE), { recursive: true });
    console.error('downloading ' + URL);
    const res = await fetch(URL);
    if (!res.ok) throw new Error('download failed: HTTP ' + res.status);
    fs.writeFileSync(CACHE, Buffer.from(await res.arrayBuffer()));
  }
  const buf = fs.readFileSync(CACHE);
  const sum = crypto.createHash('sha256').update(buf).digest('hex');
  if (sum !== SHA256) throw new Error('checksum mismatch for ' + CACHE + ' (' + sum + '); delete it and re-run');
  return JSON.parse(buf.toString('utf8'));
}

/* 시·도 → [시·군·구] in KR_REGIONS order, and the map from a source 시군구 name to the KR_REGIONS name. */
function targetDistricts() {
  const list = [];
  Object.keys(KR_REGIONS).forEach(sido => regionList(sido).forEach(r => list.push([sido, r.name])));
  return list;
}
/* The source names 구 of a 시 as one word ("수원시장안구", "부천시원미구", "화성시동탄구"); KR_REGIONS lists
   those cities whole, so every "<시><구>" whose 시 is in KR_REGIONS for that 시·도 merges into the 시.
   인천 중구·동구·서구 go to their 2026 구 by 행정동; `seen` collects the "구|동" keys used. */
function districtName(props, known, seen) {
  const sido = props.sidonm;
  let sgg = props.sggnm;
  if (sido === INCHEON_SIDO && INCHEON_2026[sgg]) {
    const dong = props.adm_nm.split(' ').pop(), key = sgg + '|' + dong, neu = INCHEON_DONG.get(key);
    if (!neu) throw new Error('인천 ' + sgg + ' ' + dong + ' is not in INCHEON_2026; add it to the right 2026 구');
    seen.add(key);
    sgg = neu;
  }
  if (known.has(sido + '|' + sgg)) return sgg;
  const m = /^(.+?시)(.+구)$/.exec(sgg);
  if (m && known.has(sido + '|' + m[1])) return m[1];
  throw new Error('no KR_REGIONS district for ' + sido + ' ' + sgg);
}

/* Vertices are shared by exact coordinates in the source (neighbouring 동 reuse the same points), so each
   coordinate pair gets one id and edges are compared by id. */
function indexRings(geo, targets) {
  const known = new Set(targets.map(t => t[0] + '|' + t[1]));
  const ids = new Map(), xy = [];
  const vid = c => { const k = c[0] + ',' + c[1]; let i = ids.get(k); if (i === undefined) { i = xy.length; ids.set(k, i); xy.push(c); } return i; };
  const rings = new Map();   /* "시도|시군구" → [[id…]] */
  const seen = new Set();    /* 인천 "구|동" keys of INCHEON_2026 found in the source */
  geo.features.forEach(f => {
    const p = f.properties, key = p.sidonm + '|' + districtName(p, known, seen);
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const own = rings.get(key) || [];
    polys.forEach(poly => poly.forEach(r => own.push(r.map(vid))));
    rings.set(key, own);
  });
  const missing = [...INCHEON_DONG.keys()].filter(k => !seen.has(k));
  if (missing.length) throw new Error('INCHEON_2026 lists 행정동 the source does not have: ' + missing.join(', '));
  targets.forEach(t => { if (!rings.has(t[0] + '|' + t[1])) throw new Error('no boundary for ' + t.join(' ')); });
  return { xy, rings };
}

const edgeKey = (a, b) => (a < b ? a + ':' + b : b + ':' + a);

/* Merge the 동 of one district: an edge used twice inside the district is internal; what is left is its border. */
function borderEdges(rings) {
  const count = new Map();
  rings.forEach(r => { for (let i = 0; i < r.length - 1; i++) { if (r[i] === r[i + 1]) continue; const k = edgeKey(r[i], r[i + 1]); count.set(k, (count.get(k) || 0) + 1); } });
  return [...count].filter(([, n]) => n % 2 === 1).map(([k]) => k.split(':').map(Number));
}

/* Walk the border edges into closed rings. Every vertex has an even number of border edges, so a walk can only
   get stuck where it started. */
function chainRings(edges) {
  const adj = new Map();
  edges.forEach((e, i) => e.forEach(v => { if (!adj.has(v)) adj.set(v, []); adj.get(v).push(i); }));
  const used = new Uint8Array(edges.length), out = [];
  for (let s = 0; s < edges.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const start = edges[s][0], ring = [start];
    let cur = edges[s][1];
    while (cur !== start) {
      ring.push(cur);
      const next = adj.get(cur).find(i => !used[i]);
      if (next === undefined) throw new Error('open border at vertex ' + cur);
      used[next] = 1;
      cur = edges[next][0] === cur ? edges[next][1] : edges[next][0];
    }
    ring.push(start);
    out.push(ring);
  }
  return out;
}

/* A vertex is fixed (never dropped) where borders meet: more than two border edges, or the districts on the
   two sides change. Between fixed vertices each stretch of border belongs to the same districts, so it is
   simplified once and both neighbours get the same line. */
function fixedVertices(allEdges) {
  const owners = new Map(), deg = new Map();
  allEdges.forEach(([key, a, b]) => {
    const k = edgeKey(a, b);
    if (!owners.has(k)) { owners.set(k, []); deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
    owners.get(k).push(key);
  });
  const sides = new Map(), fixed = new Set();
  owners.forEach((who, k) => {
    const sig = who.slice().sort().join(';');
    k.split(':').map(Number).forEach(v => {
      if (deg.get(v) !== 2) { fixed.add(v); return; }
      if (!sides.has(v)) sides.set(v, sig); else if (sides.get(v) !== sig) fixed.add(v);
    });
  });
  return fixed;
}

function douglasPeucker(pts, xy) {
  const lat = xy[pts[0]][1] * Math.PI / 180, kx = M_PER_DEG_LON_EQ * Math.cos(lat);
  const P = pts.map(i => [xy[i][0] * kx, xy[i][1] * M_PER_DEG_LAT]);
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const stack = [[0, P.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1], len2 = dx * dx + dy * dy;
    let best = -1, bestD = 0;
    for (let i = a + 1; i < b; i++) {
      let t = len2 ? ((P[i][0] - P[a][0]) * dx + (P[i][1] - P[a][1]) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = P[a][0] + t * dx - P[i][0], ey = P[a][1] + t * dy - P[i][1], d = ex * ex + ey * ey;
      if (d > bestD) { bestD = d; best = i; }
    }
    if (best > 0 && bestD > TOLERANCE_M * TOLERANCE_M) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/* Simplify one stretch in a canonical direction (cached), so the same stretch seen from either side gives the
   same points. */
function simplifyArc(arc, xy, cache) {
  const n = arc.length;
  const flip = arc[0] > arc[n - 1] || (arc[0] === arc[n - 1] && n > 2 && arc[1] > arc[n - 2]);
  const canon = flip ? arc.slice().reverse() : arc;
  const k = canon.join(',');
  let s = cache.get(k);
  if (!s) { s = douglasPeucker(canon, xy); cache.set(k, s); }
  return flip ? s.slice().reverse() : s;
}

/* A closed ring (first id === last id). */
function simplifyRing(ring, xy, fixed, cache) {
  const body = ring.slice(0, -1);
  let at = body.map((v, i) => (fixed.has(v) ? i : -1)).filter(i => i >= 0);
  let r = body;
  if (!at.length) {
    /* no meeting point (an island, or a district inside one other): start at the smallest id, which both sides
       share, and also fix the vertex farthest from it */
    const m = body.reduce((b, v, i) => (v < body[b] ? i : b), 0);
    r = body.slice(m).concat(body.slice(0, m));
    if (r.length > 2 && r[1] > r[r.length - 1]) r = [r[0]].concat(r.slice(1).reverse());
    const o = xy[r[0]];
    let far = 1, farD = -1;
    r.forEach((v, i) => { const d = (xy[v][0] - o[0]) ** 2 + (xy[v][1] - o[1]) ** 2; if (d > farD) { farD = d; far = i; } });
    at = [0, far];
  } else {
    r = body.slice(at[0]).concat(body.slice(0, at[0]));
    at = at.map(i => i - at[0]);
  }
  const loop = r.concat([r[0]]), stops = at.concat([r.length]), out = [];
  for (let j = 0; j < stops.length - 1; j++) {
    const s = simplifyArc(loop.slice(stops[j], stops[j + 1] + 1), xy, cache);
    out.push(...s.slice(0, -1));
  }
  out.push(out[0]);
  return out;
}

/* Round to the 1e-4 grid, drop repeats; a ring that shrinks below a triangle is dropped (islets under ~100 m). */
function roundRing(ids, xy) {
  const pts = [];
  ids.forEach(v => {
    const p = [Math.round(xy[v][0] * SCALE), Math.round(xy[v][1] * SCALE)], q = pts[pts.length - 1];
    if (!q || q[0] !== p[0] || q[1] !== p[1]) pts.push(p);
  });
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  return pts.length >= 3 ? pts : null;
}

/* [x0, y0, dx1, dy1, …] in 1e-4 degrees (lon, lat); the ring closes back to its first point. */
function encodeRing(pts) {
  const flat = [pts[0][0], pts[0][1]];
  for (let i = 1; i < pts.length; i++) flat.push(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return flat;
}

function bbox(rings) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  rings.forEach(r => r.forEach(([x, y]) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }));
  return b;
}

/* The runtime, written into the asset as ES5. D rows: [시·도, 시·군·구, [minX, minY, maxX, maxY], [ring…]]. */
const RUNTIME = `
  var SCALE=${SCALE};
  function decode(r){var o=new Array(r.length),x=0,y=0;for(var i=0;i<r.length;i+=2){x+=r[i];y+=r[i+1];o[i]=x;o[i+1]=y;}return o;}
  for(var d=0;d<D.length;d++){for(var k=0;k<D[d][3].length;k++)D[d][3][k]=decode(D[d][3][k]);}
  /* even-odd ray casting over every ring of the district, so holes count as outside */
  function inside(rings,x,y){var c=false;for(var k=0;k<rings.length;k++){var r=rings[k],n=r.length,j=n-2;
    for(var i=0;i<n;i+=2){var yi=r[i+1],yj=r[j+1];if((yi>y)!==(yj>y)&&x<(r[j]-r[i])*(y-yi)/(yj-yi)+r[i])c=!c;j=i;}}return c;}
  function find(lat,lon){
    if(typeof lat!=='number'||typeof lon!=='number'||!isFinite(lat)||!isFinite(lon))return null;
    var x=lon*SCALE,y=lat*SCALE;
    for(var d=0;d<D.length;d++){var b=D[d][2];
      if(x<b[0]||x>b[2]||y<b[1]||y>b[3])continue;
      if(inside(D[d][3],x,y))return {sido:D[d][0],sgg:D[d][1]};}
    return null;
  }
  function pairs(){var o=[];for(var d=0;d<D.length;d++)o.push([D[d][0],D[d][1]]);return o;}
  return {version:VERSION,source:SOURCE,find:find,pairs:pairs};`;

function writeAsset(rows) {
  const head = '/* ROR Labs — district boundaries (시·도 / 시·군·구) for finding where a position is, on this device.\n' +
    '   GENERATED by tools/build-districts.js — do not edit by hand. find(lat, lon) runs here; nothing in this file sends anything anywhere.\n' +
    '   Source: ' + SOURCE.replace(/\*\//g, '* /') + '\n' +
    '   Download: ' + URL + ' (sha256 ' + SHA256 + ')\n' +
    '   License: data CC BY 4.0 (admdongkor) over KOGL Type 1 / 공공누리 제1유형 (SGIS); attribution above must be kept. */\n';
  const data = rows.map(r => JSON.stringify(r)).join(',\n');
  const js = head +
    "(function(root,factory){if(typeof module==='object'&&module.exports){module.exports=factory();}else{root.RORDistricts=factory();}})(typeof self!=='undefined'?self:this,function(){\n" +
    '  var VERSION=' + JSON.stringify('admdongkor-ver' + VINTAGE + '+incheon2026') + ',SOURCE=' + JSON.stringify(SOURCE) + ';\n' +
    '  var D=[\n' + data + '\n  ];' + RUNTIME + '\n});\n';
  fs.writeFileSync(OUT, js);
  return Buffer.byteLength(js);
}

async function main() {
  const geo = await loadSource();
  const targets = targetDistricts();
  const { xy, rings } = indexRings(geo, targets);
  const borders = new Map(), allEdges = [];
  targets.forEach(([sido, sgg]) => {
    const key = sido + '|' + sgg, e = borderEdges(rings.get(key));
    borders.set(key, e);
    e.forEach(([a, b]) => allEdges.push([key, a, b]));
  });
  const fixed = fixedVertices(allEdges), cache = new Map();
  let ringCount = 0, pointCount = 0;
  const rows = targets.map(([sido, sgg]) => {
    const key = sido + '|' + sgg;
    const pts = chainRings(borders.get(key)).map(r => roundRing(simplifyRing(r, xy, fixed, cache), xy)).filter(Boolean);
    if (!pts.length) throw new Error('nothing left of ' + key + ' after simplifying');
    ringCount += pts.length; pts.forEach(p => { pointCount += p.length; });
    return [sido, sgg, bbox(pts), pts.map(encodeRing)];
  });
  const size = writeAsset(rows);
  console.error('wrote ' + path.relative(process.cwd(), OUT) + ': ' + rows.length + ' districts, ' + ringCount + ' rings, ' + pointCount + ' points, ' + size + ' bytes');
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
