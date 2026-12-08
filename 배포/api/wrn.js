/* ROR Labs — 기상특보(경보) 자동 알림.
   Every 10 minutes: 기상청 WthrWrnInfoService/getPwnStatus → warnings in effect (t6 text) → keep 경보 only (no 주의보,
   no sea areas) → match the areas against each subscriber's registered places (시·도 / 시·군·구, topic 'risk') → push.
   Limits: the same warning is sent to a person once; at most 2 alerts per person per KST day.
   Key: DATA_GO_KR_KEY (공공데이터포털 일반 인증키). Without it the module stays off.
   State (api_data/wrn-state.json): per subscription id → {day, n, sent:{eventKey: ts}}; nothing else. */
'use strict';
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { dataSido, sameSido, KR_MERGED } = require('./engine.js');

const MAX_PER_DAY = 2, FAMILY_MAX_PER_DAY = 3, EVERY_MS = 10 * 60 * 1000;
const SIDO = { 서울: '서울특별시', 서울특별시: '서울특별시', 부산: '부산광역시', 부산광역시: '부산광역시', 대구: '대구광역시', 대구광역시: '대구광역시', 인천: '인천광역시', 인천광역시: '인천광역시',
  광주: '광주광역시', 광주광역시: '광주광역시', 대전: '대전광역시', 대전광역시: '대전광역시', 울산: '울산광역시', 울산광역시: '울산광역시', 세종: '세종특별자치시', 세종특별자치시: '세종특별자치시',
  경기: '경기도', 경기도: '경기도', 강원: '강원특별자치도', 강원도: '강원특별자치도', 강원특별자치도: '강원특별자치도', 충북: '충청북도', 충청북도: '충청북도', 충남: '충청남도', 충청남도: '충청남도',
  전북: '전북특별자치도', 전라북도: '전북특별자치도', 전북특별자치도: '전북특별자치도', 전남: '전라남도', 전라남도: '전라남도', 경북: '경상북도', 경상북도: '경상북도', 경남: '경상남도', 경상남도: '경상남도',
  제주: '제주특별자치도', 제주도: '제주특별자치도', 제주특별자치도: '제주특별자치도', 전북자치도: '전북특별자치도', 강원자치도: '강원특별자치도',
  /* 2026-07-01 광주광역시 + 전라남도 → 전남광주통합특별시 (기상청 t6: "전남광주통합시"). Places are still saved under the two old names. */
  전남광주통합시: ['광주광역시', '전라남도'], 전남광주통합특별시: ['광주광역시', '전라남도'], 광주특별시: ['광주광역시', '전라남도'] };
/* 기상청 특보구역 that are not plain 시·군 names → 시·군·구 (sido fixed by the surrounding token).
   An array lists the 시·군·구 the zone covers whole; {g, part} adds ones it covers only in part (an island, a split 시·군, or the old
   인천 중구, which the 2026-07-01 reorganisation split between 영종구 and 제물포구). 광역시 sub-zones: 특보구역 세분화 안내 2026-06-01.
   A 시·군 split by direction or height ("파주서북부", "울진평지", "제주시중산간") needs no entry: see splitOf. */
const INCHEON_CITY = ['제물포구', '영종구', '미추홀구', '연수구', '남동구', '부평구', '계양구', '서해구', '검단구', '중구', '동구', '서구'];
const ZONES = {
  서울특별시: { 서울동남권: ['강남구', '서초구', '송파구', '강동구'], 서울동북권: ['성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구', '노원구'],
    서울서남권: ['양천구', '강서구', '구로구', '금천구', '영등포구', '동작구', '관악구'], 서울서북권: ['종로구', '중구', '용산구', '은평구', '서대문구', '마포구'] },
  부산광역시: { 부산중부: ['금정구', '북구', '동래구', '연제구', '부산진구', '사상구'], 부산서부: ['강서구', '사하구', '서구', '중구', '동구', '영도구'],
    부산동부: ['기장군', '해운대구', '수영구', '남구'] },
  대구광역시: { 대구중부: ['중구', '동구', '서구', '남구', '북구', '수성구', '달서구'], 달성북부: { part: ['달성군'] }, 달성남부: { part: ['달성군'] }, '대구(군위)': ['군위군'] },
  광주광역시: { 광주서부: ['광산구'], 광주동부: ['동구', '서구', '남구', '북구'], 광주: ['동구', '서구', '남구', '북구', '광산구'] },
  울산광역시: { 울산동부: ['북구', '중구', '남구', '동구'], 울산서부: ['울주군'] },
  강원특별자치도: { 강원북부산지: { part: ['고성군', '속초시', '양양군', '인제군'] }, 강원중부산지: { part: ['강릉시', '평창군', '홍천군'] }, 강원남부산지: { part: ['동해시', '삼척시', '정선군', '태백시'] },
    강원북부동해안: ['고성군', '속초시', '양양군'], 강원중부동해안: ['강릉시'], 강원남부동해안: ['동해시', '삼척시'] },
  경상북도: { 경북북동산지: { part: ['봉화군', '영양군', '울진군'] }, 경북북부동해안: ['울진군', '영덕군'], 경북남부동해안: ['포항시', '경주시'], '울릉도.독도': ['울릉군'] },
  제주특별자치도: { 제주도북부: ['제주시'], 제주도남부: ['서귀포시'], 제주도동부: ['제주시', '서귀포시'], 제주도서부: ['제주시', '서귀포시'], 제주도산지: { part: ['제주시', '서귀포시'] }, 추자도: { part: ['제주시'] } },
  인천광역시: { 인천영종: { g: ['영종구'], part: ['중구'] }, /* the guide writes 인천북부 as "서구, 북구, 계양구": 북구 is 부평구's name before 1995 (no other zone lists 부평구) */
    인천북부: ['서해구', '검단구', '서구', '부평구', '계양구'],
    인천남부: { g: ['제물포구', '동구', '미추홀구', '연수구', '남동구'], part: ['중구'] }, 인천: INCHEON_CITY,
    서해5도: { part: ['옹진군', '강화군'] }, '백령도.대청도': { part: ['옹진군'] }, '연평도.우도': { part: ['옹진군', '강화군'] }, 강화: ['강화군'], 옹진: { part: ['옹진군'] } },
  전라남도: { '흑산도.홍도': { part: ['신안군'] }, '거문도.초도': { part: ['여수시'] } }
};
/* top-level tokens that carry their own province */
const ZONE_SIDO = { 서울동남권: '서울특별시', 서울동북권: '서울특별시', 서울서남권: '서울특별시', 서울서북권: '서울특별시', '울릉도.독도': '경상북도', 서해5도: '인천광역시', '흑산도.홍도': '전라남도', '거문도.초도': '전라남도' };
/* every zone in the table can also stand alone ("백령도.대청도", "인천북부"), unless its name is a province */
Object.keys(ZONES).forEach(sido => Object.keys(ZONES[sido]).forEach(z => { if (!SIDO[z] && !ZONE_SIDO[z]) ZONE_SIDO[z] = sido; }));
const SEA = /바다|해상|앞바다|먼바다/;
const TIPS = {
  호우: ['하천·계곡·지하차도에 가까이 가지 마세요. 침수 우려가 있는 곳의 차량은 옮겨 두세요.', 'Keep away from rivers, valleys and underpasses; move cars out of low ground.'],
  대설: ['차량 운행을 줄이고, 비닐하우스·약한 지붕의 눈을 미리 치우세요.', 'Drive less and clear snow off weak roofs and greenhouses.'],
  강풍: ['간판·공사장 근처를 피하고, 창문과 베란다 물건을 고정하세요.', 'Avoid signs and building sites; secure windows and balcony items.'],
  태풍: ['외출을 삼가고, 창문을 고정하고, 저지대·해안가에서 떨어지세요.', 'Stay in, secure windows and keep away from low ground and the coast.'],
  폭염: ['낮 12~5시 야외 활동을 피하고, 물을 자주 드세요. 어르신께 안부를 전해 주세요.', 'Avoid outdoor work 12–5pm, drink water often and check on older people.'],
  한파: ['외출할 땐 보온에 신경 쓰고, 수도관 동파를 막아 두세요.', 'Dress warmly and protect water pipes from freezing.'],
  건조: ['산·논밭 근처에서 불씨를 조심하세요.', 'Be careful with any flame near hills and fields.'],
  황사: ['외출을 줄이고, 나갈 땐 보건용 마스크를 쓰세요.', 'Go out less and wear a KF mask outside.'],
  폭풍해일: ['해안가·방파제에서 멀리 떨어지세요.', 'Keep well away from the shore and sea walls.'],
  지진해일: ['해안가에서 즉시 높은 곳으로 대피하세요.', 'Move to high ground away from the coast now.']
};
const SHORT = { 서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천', 광주광역시: '광주', 전남광주통합특별시: '광주특별시', 대전광역시: '대전', 울산광역시: '울산', 세종특별자치시: '세종',
  경기도: '경기', 강원특별자치도: '강원', 충청북도: '충북', 충청남도: '충남', 전북특별자치도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주특별자치도: '제주' };

/* English names for the kinds parse() keeps (풍랑 is sea only, kept for completeness); another kind keeps its Korean name */
const KIND_EN = { 호우: 'Heavy rain', 대설: 'Heavy snow', 강풍: 'Strong wind', 풍랑: 'High seas', 태풍: 'Typhoon', 폭염: 'Heat wave', 한파: 'Cold wave',
  건조: 'Dry air', 황사: 'Yellow dust', 폭풍해일: 'Storm surge', 지진해일: 'Tsunami' };

const tipOf = (kind, en) => (TIPS[kind] || ['', ''])[en ? 1 : 0];
const kindEn = kind => KIND_EN[kind] || kind;
/* the notification tag: a later push with the same tag replaces the earlier one on the device, so a family push carries
   its sender (a short hash, not the account key) and never replaces an own-place push or another member's */
const ownTag = p => 'wrn-' + p.w.kind;
const familyTag = p => 'wrn-fam-' + p.w.kind + '-' + (p.src || '');
const shortHash = text => crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 8);
const placeName = pl => pl.sgg ? SHORT[pl.sido] + ' ' + pl.sgg : SHORT[pl.sido];

/* split "a, b(c, d), e" at top-level commas */
function splitTop(s) { const out = []; let depth = 0, cur = ''; for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }
const stem = n => String(n).replace(/(특별자치시|특별자치도|특별시|광역시)$/, '').replace(/(시|군|구)$/, '');

/* "o 호우경보 : 서울, 경기도(가평, 양평)\no 강풍주의보 : ..." → [{kind:'호우', name:'호우경보', areas:[{sido, parts|null, zone}]}] (경보 only) */
function parse(text) {
  const lines = []; String(text || '').replace(/\r/g, '').split('\n').forEach(l => { l = l.trim(); if (!l) return; if (/^o\s/.test(l) || !lines.length) lines.push(l.replace(/^o\s*/, '')); else lines[lines.length - 1] += ' ' + l; });
  const out = [];
  lines.forEach(l => {
    const m = l.match(/^(\S+?)(경보|주의보)\s*:\s*(.+)$/); if (!m || m[2] !== '경보') return;
    const kind = m[1], areas = [];
    if (kind === '풍랑') return;                                   /* sea only */
    splitTop(m[3]).forEach(tok => {
      tok = tok.replace(/\s+/g, '').replace(/·/g, '.'); if (!tok || SEA.test(tok)) return;
      const p = tok.match(/^([^()]+)\((.*)\)$/);                  /* a part may carry its own bracket: "대구(대구(군위), 달성북부)" */
      const head = p ? p[1] : tok, parts = p ? splitTop(p[2]).filter(Boolean).filter(s => !SEA.test(s)) : null;
      const sido = SIDO[head], some = parts && parts.length ? parts : null;
      if (Array.isArray(sido)) areas.push({ sido: sido[0], sidos: sido, parts: some });
      else if (sido) areas.push({ sido: sido, parts: some });
      else if (ZONE_SIDO[head]) areas.push({ sido: ZONE_SIDO[head], parts: some || [head] });
      else areas.push({ sido: null, parts: [head] });              /* unknown top-level token: matched by name below */
    });
    if (areas.length) out.push({ kind: kind, name: kind + '경보', areas: areas });
  });
  return out;
}

/* the part of a split 시·군 zone after the 시·군 name: "파주|서북부", "울진|평지", "제주시|중산간", "군산|어청도" */
const SPLIT_TAIL = '서북부|북서부|동북부|북동부|서남부|남서부|동남부|남동부|중북부|중부|북부|남부|동부|서부|평지|산지|산간|중산간|도서|어청도|옥도면|위도면|낙월면|여서도';
const SPLIT = new RegExp('^(' + SPLIT_TAIL + ')$'), SPLIT_ANY = new RegExp('^([가-힣]{2,4}?)(' + SPLIT_TAIL + ')$');
const PROVINCES = Object.values(SHORT).concat(['제주도', '강원']);
/* is z a split of 시·군·구 sgg ("경주동부" of 경주시)? */
const splitOf = (z, sgg) => [sgg, stem(sgg)].some(pre => pre.length >= 2 && z.startsWith(pre) && SPLIT.test(z.slice(pre.length)));
/* a split of some 시·군 rather than a regional zone ("경기북부", "강원북부산지"), whose 시·군 can be told from its name */
const namesTown = z => { const m = z.match(SPLIT_ANY); return !!m && !PROVINCES.some(p => m[1].startsWith(p) && !/^[시군구]/.test(m[1].slice(p.length))); };
/* the zone table entry for z in this province, with or without the province prefix ("인천남부" or "남부") */
const zoneIn = (sido, z) => { const t = ZONES[sido] || {}; return t[z] || t[(SHORT[sido] || '') + z] || null; };

/* does area {sido, sidos?, parts} cover place {sido, sgg}? → null | {exact:bool} */
function covers(area, place) {
  /* a place saved under 전남광주통합특별시 is matched as its former 광주광역시 or 전라남도, like the zone tables (merged 2026-07-01) */
  if (place && place.sido && dataSido(place.sido, place.sgg) !== place.sido) place = Object.assign({}, place, { sido: dataSido(place.sido, place.sgg) });
  if (place && place.sido && !place.sgg && Object.prototype.hasOwnProperty.call(KR_MERGED, place.sido)) {    /* the merged 시·도 alone: a warning for a whole former province reaches, one for a part of it does not */
    const all = area.sidos || (area.sido ? [area.sido] : []);
    return !area.parts && all.some(s => sameSido(s, place.sido)) ? { exact: true } : null;
  }
  const sidos = area.sidos || (area.sido ? [area.sido] : null);
  if (sidos && !sidos.includes(place.sido)) return null;
  if (!sidos) {                                                    /* bare name like "울릉도.독도" not in tables: try as 시·군 name anywhere */
    return area.parts.some(z => place.sgg && stem(z.replace(/(평지|산지)$/, '')) === stem(place.sgg)) ? { exact: true } : null;
  }
  if (!area.parts) return { exact: true };                         /* whole province */
  const sgg = place.sgg;
  let part = false, unknown = false;
  for (const raw of area.parts) {
    const z = raw.replace(/·/g, '.');
    const zone = zoneIn(place.sido, z);
    if (zone) {
      const whole = Array.isArray(zone) ? zone : zone.g || [];
      if (sgg && whole.includes(sgg)) return { exact: true };
      if (sgg && !Array.isArray(zone) && (zone.part || []).includes(sgg)) part = true;
      continue;
    }
    if (sidos.some(s => s !== place.sido && zoneIn(s, z))) continue;   /* a zone of the other old province of a merged one */
    const base = z.replace(/\(.*\)$/, '');                        /* "보령(보령도서제외)" → 보령 */
    if (sgg && (base === sgg || stem(base) === stem(sgg))) return { exact: true };
    if (sgg && splitOf(base, sgg)) { part = true; continue; }
    const isPlaceName = namesTown(base) || (/^[가-힣]{1,4}$/.test(base) && !/권|북부|남부|동부|서부|중부|동해안/.test(base));
    if (!isPlaceName) unknown = true;                              /* a regional zone we cannot map → whole province, marked "일부" */
  }
  return part || unknown ? { exact: false } : null;
}

/* a 경보 at a family member's home → the other members' devices (family: alertSources/alertTargets from family.js) */
function planFamily(warnings, subs, family) {
  const out = [], byId = new Map(subs.map(s => [s.id, s]));
  family.alertSources().forEach(src => {
    const targets = family.alertTargets(src.key).map(id => byId.get(id)).filter(Boolean);
    if (!targets.length) return;
    const homes = [];
    src.pushIds.forEach(id => { const s = byId.get(id); if (s) (s.places || []).forEach(pl => { if (pl.role === 'home') homes.push(pl); }); });
    const srcTag = shortHash(src.key);
    warnings.forEach(w => w.areas.forEach(a => homes.forEach(pl => {
      const c = covers(a, pl); if (!c) return;
      const key = 'fam|' + w.name + '|' + (a.sido || '') + '|' + (a.parts || []).join(',') + '|' + src.key;
      targets.forEach(t => { if (!out.some(o => o.id === t.id && o.key === key)) out.push({ id: t.id, lang: t.lang, key: key, w: w, place: pl, exact: c.exact, from: src.name, src: srcTag, fam: true }); });
    })));
  });
  return out;
}
/* not exact: the warning is on a zone of the province that could not be mapped, so it may not reach the home itself */
function familyMessage(p) {
  const en = p.lang === 'en', tip = tipOf(p.w.kind, en), where = placeName(p.place), exact = p.exact !== false, area = SHORT[p.place.sido], at = p.place.sgg ? where : '';
  if (en) {
    const k = kindEn(p.w.kind), a = k.toLowerCase();
    return { t: k + ' warning · family ' + p.from, b: exact ? 'A ' + a + ' warning is in effect at your family member ' + p.from + "'s home (" + where + '). ' + tip
      : 'A ' + a + ' warning is in effect in parts of ' + area + ', where your family member ' + p.from + "'s home is" + (at ? ' (' + at + ')' : '') + '. ' + tip };
  }
  return { t: p.w.name + ' · 가족 ' + p.from, b: exact ? '가족 ' + p.from + '의 집(' + where + ')에 ' + p.w.name + '가 발효 중이에요. ' + tip
    : '가족 ' + p.from + '의 집' + (at ? '(' + at + ')' : '') + '이 있는 ' + area + ' 일부 지역에 ' + p.w.name + '가 발효 중이에요. ' + tip };
}
function message(p) {
  const en = p.lang === 'en', tip = tipOf(p.w.kind, en);
  const where = placeName(p.place) + (p.exact ? '' : (en ? ' (parts)' : ' 일부'));
  const role = { home: en ? 'home' : '집', work: en ? 'work' : '직장' }[p.place.role] || (en ? 'saved place' : '등록한 장소');
  return en ? { t: kindEn(p.w.kind) + ' warning · ' + where, b: 'A ' + kindEn(p.w.kind).toLowerCase() + ' warning is in effect where your ' + role + ' is. ' + tip }
    : { t: p.w.name + ' · ' + where, b: '등록한 ' + role + ' 지역에 ' + p.w.name + '가 발효 중이에요. ' + tip };
}

function init(dataDir, push, key, log, family, week) {
  log = log || console.log;
  const SFILE = path.join(dataDir, 'wrn-state.json');
  let state = {}; try { state = JSON.parse(fs.readFileSync(SFILE, 'utf8')); } catch (e) { state = {}; }
  const status = { enabled: !!key, lastPoll: null, lastError: null, lastTmFc: null, active: [], sent: 0, skippedCap: 0 };
  function save() { fs.writeFile(SFILE + '.tmp', JSON.stringify(state), () => fs.rename(SFILE + '.tmp', SFILE, () => {})); }
  function kstDay(t) { return new Date((t || Date.now()) + 9 * 3600e3).toISOString().slice(0, 10); }

  /* who would get what, without sending */
  function plan(warnings) {
    const out = [];
    push.list().forEach(sub => {
      if (!sub.topics || !sub.topics.risk) return;
      warnings.forEach(w => w.areas.forEach(a => sub.places.forEach(pl => {
        const c = covers(a, pl); if (!c) return;
        const key = w.name + '|' + (a.sido || '') + '|' + (a.parts || []).join(',');
        if (!out.some(o => o.id === sub.id && o.key === key)) out.push({ id: sub.id, lang: sub.lang, key: key, w: w, place: pl, exact: c.exact });
      })));
    });
    return out;
  }
  /* shared by both: one state entry per device (prefix keeps own-place and family counts apart) */
  async function deliverWith(items, dry, prefix, cap, compose, tagOf) {
    const now = Date.now(), day = kstDay(now), res = { matched: items.length, sent: 0, dup: 0, cap: 0, failed: 0 };
    for (const p of items) {
      const sk = prefix + p.id;
      const st = state[sk] = state[sk] && state[sk].day === day ? state[sk] : { day: day, n: 0, sent: (state[sk] || {}).sent || {} };
      /* forget events older than 3 days */
      for (const k in st.sent) if (now - st.sent[k] > 3 * 864e5) delete st.sent[k];
      if (st.sent[p.key]) { res.dup++; continue; }
      if (st.n >= cap) { res.cap++; status.skippedCap++; continue; }
      if (dry) { res.sent++; continue; }
      const m = compose(p), r = await push.deliver(p.id, { t: m.t, b: m.b, u: p.lang === 'en' ? '/' : '/ko/', tag: tagOf(p), topic: 'risk' }, 6 * 3600);
      if (r === 'sent') {
        st.n++; st.sent[p.key] = now; res.sent++; status.sent++;
        if (week) week.record(p.id, { k: p.w.name, a: p.fam ? p.from : placeName(p.place), fam: !!p.fam, t: m.t });
      } else res.failed++;
    }
    if (!dry) save();
    return res;
  }
  const deliverPlan = (items, dry) => deliverWith(items, dry, '', MAX_PER_DAY, message, ownTag);
  const deliverFamily = (items, dry) => deliverWith(items, dry, 'fam:', FAMILY_MAX_PER_DAY, familyMessage, familyTag);
  async function poll() {
    if (!key) return;
    try {
      const url = 'https://apis.data.go.kr/1360000/WthrWrnInfoService/getPwnStatus?serviceKey=' + encodeURIComponent(key) + '&pageNo=1&numOfRows=10&dataType=JSON';
      const r = await fetch(url); const j = await r.json();
      const hd = j && j.response && j.response.header; if (!hd || (hd.resultCode !== '00' && hd.resultCode !== '03')) throw new Error('KMA ' + (hd ? hd.resultCode + ' ' + hd.resultMsg : r.status));
      const items = (((j.response.body || {}).items || {}).item) || [];
      const it = Array.isArray(items) ? items[0] : items;
      const warnings = it ? parse(it.t6) : [];
      status.lastPoll = new Date().toISOString(); status.lastTmFc = it ? String(it.tmFc) : null; status.lastError = null;
      status.active = warnings.map(w => ({ name: w.name, areas: w.areas.map(a => (a.sido ? SHORT[a.sido] : '') + (a.parts ? '(' + a.parts.join(',') + ')' : '')) }));
      if (warnings.length) {
        const res = await deliverPlan(plan(warnings), false); if (res.matched) log('wrn: ' + JSON.stringify(res));
        if (family) { const fr = await deliverFamily(planFamily(warnings, push.list(), family), false); if (fr.matched) log('wrn family: ' + JSON.stringify(fr)); }
      }
    } catch (e) { status.lastError = String(e.message || e); log('wrn poll failed: ' + status.lastError); }
  }
  if (key) { setTimeout(poll, 30 * 1000); setInterval(poll, EVERY_MS); }
  /* admin dry run: parse a sample text and report who would be alerted — nothing is sent, no state is written */
  async function dryRun(text) {
    const warnings = parse(text), items = plan(warnings);
    const res = await deliverPlan(items, true);
    return { warnings: warnings, wouldSend: res, sample: items.slice(0, 5).map(p => Object.assign({ place: p.place, exact: p.exact }, message(p))) };
  }
  return { status: () => status, poll: poll, dryRun: dryRun, deliverPlan: deliverPlan, deliverFamily: deliverFamily };
}

module.exports = { init: init, parse: parse, covers: covers, planFamily: planFamily, familyMessage: familyMessage, message: message, ownTag: ownTag, familyTag: familyTag };
