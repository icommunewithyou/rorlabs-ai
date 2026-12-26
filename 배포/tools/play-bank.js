/* 오늘의 촉: the question bank. One subject of a statistics table (for example "밤에 혼자 걸을 때 불안하다") becomes one
   share question per group of people the table has a row for (여자, 20대, 20대 여자, 1인 가구 ...). The tables are the
   ones tools/fetch-play-tables.js wrote down as the public page shows them (tools/data/play/tables-<year>/), and the
   subjects are listed by hand in tools/data/play/bank-<year>.json: which table, which answer columns to add up, and
   the short question. Nothing here is typed in as a number: every value is read from a captured cell.
   A value made of two answer columns is the sum of the two numbers as the page shows them (one decimal each). */
'use strict';

const AGE_BANDS = { '20-29': ['a20', '20대'], '30-39': ['a30', '30대'], '40-49': ['a40', '40대'], '50-59': ['a50', '50대'], '60-69': ['a60', '60대'], '70-79': ['a70', '70대'] };
const AGE_FROM = { 60: ['a60p', '60세 이상'], 65: ['a65p', '65세 이상'], 80: ['a80p', '80세 이상'] };
const SEX = new Map([['남자', ['m', '남자']], ['여자', ['f', '여자']]]);
/* groups that only read well of the whole population ("읍·면 지역에 사는 사람 가운데"), not of a part of it (가구주, 취업자) */
const PLAIN_ONLY = {
  '동·읍면부|동부': ['city', '동 지역(도시)에 사는 사람'],
  '동·읍면부|읍면부': ['rural', '읍·면 지역에 사는 사람'],
  '세대구분|1인가구': ['solo', '1인 가구로 사는 사람'],
  '혼인상태|미혼': ['single', '미혼인 사람'],
  '혼인상태|배우자있음': ['married', '배우자가 있는 사람'],
  '경제활동|취업': ['work', '일하는 사람(취업자)'],
  '경제활동상태|취업': ['work', '일하는 사람(취업자)']
};
const YOUNG_UP_TO = 34;   /* the odd bands of the young (13∼18세, 19∼24세, 30∼34세) are asked as they are written */

/* a label as the page shows it, without its footnote mark ("2) 계") and with single spaces */
function clean(label) { return String(label === undefined || label === null ? '' : label).replace(/^\d+\)\s*/, '').replace(/\s+/g, ' ').trim(); }
function tight(label) { return clean(label).replace(/\s+/g, ''); }

/* an age row: "20∼29세", "13~19세", "60세이상". null for the bands the bank leaves out (60∼64세, 70세이상 ...) */
function ageOf(label) {
  const t = tight(label).replace(/[~∼〜]/g, '-');
  const band = t.match(/^(\d+)-(\d+)세$/), from = t.match(/^(\d+)세이상$/);
  if (band) {
    if (AGE_BANDS[band[1] + '-' + band[2]]) return AGE_BANDS[band[1] + '-' + band[2]];
    return Number(band[2]) <= YOUNG_UP_TO ? ['a' + band[1] + 't' + band[2], band[1] + '~' + band[2] + '세'] : null;
  }
  return from && AGE_FROM[from[1]] ? AGE_FROM[from[1]] : null;
}

/* the group a row stands for: { slug, who, plain }. null for the rows the bank does not ask about */
function groupOf(kind, label) {
  const k = tight(kind), l = tight(label);
  let age, parts;
  if ((k === '전체' || k === '') && (l === '계' || l === '전체')) return { slug: 'all', who: null, plain: false };
  if (k === '성별' && SEX.has(l)) return { slug: SEX.get(l)[0], who: SEX.get(l)[1], plain: false };
  if (k === '연령') { age = ageOf(l); return age ? { slug: age[0], who: age[1], plain: false } : null; }
  if (k === '연령*성별') {
    parts = clean(label).split('*');
    age = parts.length === 2 ? ageOf(parts[0]) : null;
    const sex = age ? SEX.get(tight(parts[1])) : null;
    return age && sex ? { slug: age[0] + sex[0], who: age[1] + ' ' + sex[1], plain: false } : null;
  }
  return PLAIN_ONLY[k + '|' + l] ? { slug: PLAIN_ONLY[k + '|' + l][0], who: PLAIN_ONLY[k + '|' + l][1], plain: true } : null;
}

/* a cell as a number. null when it is not one, or when the page marks it as too uncertain to quote (" *") */
function cell(text) {
  const t = String(text === undefined || text === null ? '' : text).trim();
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/* the table as rows of a nation-wide group: { year, heads: [label of each value column], rows: [{ kind, label, cells }] } */
function read(table) {
  const grid = table.grid;
  /* the first row of values: percentages are shown with a decimal, the years above them are not */
  const first = grid.findIndex(r => r.some(c => /^\d+\.\d+( \*+)?$/.test(String(c).trim())));
  if (first < 1) throw new Error(table.tblId + ': no row of numbers');
  const at = grid[first].findIndex(c => /^\d+(\.\d+)?( \*+)?$|^-$/.test(String(c).trim()));
  const heads = grid.slice(0, first).filter(r => r.some(c => clean(c)));
  if (heads.length < 2 || at < 2) throw new Error(table.tblId + ': not the layout the bank reads');
  const years = Array.from(new Set(heads[0].slice(at).map(clean)));
  if (years.length !== 1 || !/^\d{4}$/.test(years[0])) throw new Error(table.tblId + ': more than one year, or none');
  let region = '', kind = '';
  const rows = [];
  grid.slice(first).forEach(r => {
    if (at >= 3 && clean(r[at - 3])) region = clean(r[at - 3]);
    if (clean(r[at - 2])) kind = clean(r[at - 2]);
    if (!clean(r[at - 1]) || (at >= 3 && region !== '전국')) return;
    rows.push({ kind, label: clean(r[at - 1]), cells: r.slice(at) });
  });
  return { year: Number(years[0]), heads: heads[heads.length - 1].slice(at).map(clean), rows };
}

function round1(n) { return Math.round(n * 10) / 10; }

/* topic: { key, area, table, cols, ask, text, pop, pre?, of?, same?, groups? } and the captured table it names.
   pre and of go before and after the name of a group when the table counts only a part of the people
   ("60세 이상" 남자, 여자 "가구주"). The sentence under the answer says whom the survey asked.
   Gives the questions of that subject. The whole-population row is left out when a statistic written by hand already
   asks it (same). A group is left out when one of its cells is missing or marked uncertain, and when the subject
   names the only groups it is asked of (groups). */
function topicStats(topic, table, org) {
  const t = read(table);
  const cols = topic.cols.map(name => {
    const found = t.heads.reduce((list, h, i) => (h === clean(name) ? list.concat(i) : list), []);
    if (found.length !== 1) throw new Error(topic.key + ': column "' + name + '" is in the table ' + found.length + ' times');
    return found[0];
  });
  const seen = {};
  return t.rows.reduce((out, row) => {
    const g = groupOf(row.kind, row.label);
    if (!g || seen[g.slug] || (g.slug === 'all' && topic.same) || (g.plain && topic.of)) return out;
    if (topic.groups && !topic.groups.includes(g.slug)) return out;
    const cells = cols.map(i => cell(row.cells[i]));
    if (cells.some(v => v === null)) return out;
    const value = round1(cells.reduce((a, b) => a + b, 0));
    if (value > 100) throw new Error(topic.key + ' ' + g.slug + ': the columns add up to more than 100');
    seen[g.slug] = true;
    const who = g.slug === 'all' ? topic.pop : (topic.pre ? topic.pre + ' ' : '') + g.who + (topic.of ? ' ' + topic.of : '');
    return out.concat({
      id: 's-b-' + topic.key + '-' + g.slug, topic: topic.key, group: g.slug, label: g.who, area: topic.area,
      text: who + ' 가운데 ' + topic.text + (g.slug === 'all' ? '' : ' (' + topic.pop + ' 조사)'),
      value, unit: '%', year: t.year, org, measure: 'share', dim: null, who, ask: topic.ask
    });
  }, []);
}

module.exports = { clean, ageOf, groupOf, cell, read, topicStats };
