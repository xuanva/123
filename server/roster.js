// Seating sheet (Excel) → who sits where. The admin keeps an Excel file on OneDrive / SharePoint and pastes its share link
// once; the server reads the file again at most every REFRESH_MS when pages ask, and tells pages what changed.
// Seat positions stay in the map (index.html); the sheet only says who sits at floor F, seat N.
import crypto from 'node:crypto';
import { readXlsx } from './xlsx.js';

export const REFRESH_MS = 60_000;          // read the Excel file again at most once a minute
export const MAX_XLSX = 8 * 1024 * 1024;
const NEWS_KEEP = 30;

export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/\s+/g, ' ').trim();

/* ---------- reading the sheet ---------- */
const HEAD = {
  floor: ['tang', 'floor', 'lau', 'level'],
  num: ['so ghe', 'ghe', 'seat', 'seat no', 'seat number', 'so cho', 'cho ngoi', 'so', 'no', 'stt ghe', 'ma ghe'],
  name: ['ho ten', 'ho va ten', 'ten', 'name', 'full name', 'nhan vien', 'ten nhan vien', 'nguoi ngoi'],
  proj: ['du an', 'project', 'role', 'bo phan', 'phong ban', 'du an / vai tro', 'project / role', 'team'],
  note: ['ghi chu', 'note', 'notes'],
  tags: ['nhan', 'tag', 'tags', 'loai', 'label'],
};
const TAG_WORDS = [[/^n$|moi|new staff|new employee|^new$/, 'n'], [/^m$|mep|m&e|co dien/, 'm'], [/^s$|cho moi|new seat/, 's'],
  [/^a$|trong|available|empty/, 'a'], [/^i$|tts|thuc tap|intern/, 'i'], [/^r$|archi|kien truc/, 'r'], [/^p$|prefab/, 'p']];

export function floorId(v) {
  let s = norm(v).toUpperCase().replace(/^(TANG|FLOOR|LAU|LEVEL|T|F|L)\s*/, '').replace(/\s+/g, '');
  if (/^0\d/.test(s)) s = s.replace(/^0+/, '');
  if (s === 'TRET' || s === 'G' || s === 'GF') s = '1';
  if (s === 'HAM1' || s === 'HAM' || s === 'B') s = 'B1';
  return s;
}
export const seatNum = v => { const s = String(v == null ? '' : v).trim().replace(/\.0+$/, ''); return /^\d+$/.test(s) ? String(+s) : s; };

function tagsOf(v) {
  const out = new Set();
  for (const part of String(v || '').split(/[,;/|+]+/)) {
    const w = norm(part); if (!w) continue;
    for (const [re, t] of TAG_WORDS) if (re.test(w)) { out.add(t); break; }
  }
  return [...out];
}

/** sheets → { rows: [{ floor, num, name, proj, tags, note }], warnings: [...] } */
export function parseRoster(sheets) {
  const warnings = [];
  for (const sh of sheets) {
    for (let h = 0; h < Math.min(sh.rows.length, 30); h++) {
      const head = (sh.rows[h] || []).map(norm), col = {};
      for (const k in HEAD) { const i = head.findIndex(x => HEAD[k].includes(x)); if (i >= 0) col[k] = i; }
      if (col.floor == null || col.num == null || col.name == null) continue;
      const rows = [], seen = new Map();
      for (let r = h + 1; r < sh.rows.length; r++) {
        const row = sh.rows[r] || [], cell = k => (col[k] == null ? '' : String(row[col[k]] || '').trim());
        const floor = floorId(cell('floor')), num = seatNum(cell('num'));
        let name = cell('name').replace(/\s+/g, ' '), note = cell('note');
        const tags = tagsOf(cell('tags'));
        if (/^tts\.?\s*/i.test(name)) { name = name.replace(/^tts\.?\s*/i, ''); if (!tags.includes('i')) tags.push('i'); }
        if (!floor && !num && !name) continue;
        if (!floor || !num) { warnings.push(`Dòng ${r + 1}: thiếu tầng hoặc số ghế`); continue; }
        const key = floor + '/' + num;
        if (seen.has(key)) { warnings.push(`Dòng ${r + 1}: ghế ${num} tầng ${floor} trùng với dòng ${seen.get(key)}`); continue; }
        seen.set(key, r + 1);
        rows.push({ floor, num, name, proj: cell('proj'), tags, note });
      }
      return { rows, warnings, sheet: sh.name };
    }
  }
  throw new Error('Không tìm thấy dòng tiêu đề có các cột "Tầng", "Số ghế", "Họ tên"');
}

export function readRoster(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error('File tải về không phải file Excel (.xlsx). Link có đúng là "Bất kỳ ai có link đều xem được" không?');
  return parseRoster(readXlsx(buf));
}

/* ---------- OneDrive / SharePoint share link → file ---------- */
const HOSTS = /(^|\.)(sharepoint\.com|1drv\.ms|onedrive\.live\.com|onedrive\.com|sharepoint-df\.com)$/i;
export function checkLink(link) {
  let u; try { u = new URL(String(link || '').trim()); } catch { throw new Error('Link không hợp lệ'); }
  if (u.protocol !== 'https:' || !HOSTS.test(u.hostname)) throw new Error('Chỉ nhận link OneDrive / SharePoint (https://…sharepoint.com/… hoặc https://1drv.ms/…)');
  return u.toString();
}
/** the addresses to try, in order: the link with download=1, then the OneDrive "shares" API */
export function downloadUrls(link) {
  const u = new URL(checkLink(link)), out = [];
  const d = new URL(u); d.searchParams.set('download', '1'); out.push(d.toString());
  const b64 = Buffer.from(u.toString()).toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  out.push(`https://api.onedrive.com/v1.0/shares/u!${b64}/root/content`);
  return out;
}
export async function fetchXlsx(link, fetchFn = fetch) {
  let last = 'không tải được file';
  for (const url of downloadUrls(link)) {
    try {
      const r = await fetchFn(url, { redirect: 'follow', signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'seat-finder' } });
      if (!r.ok) { last = `máy chủ OneDrive trả lỗi ${r.status}`; continue; }
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX_XLSX) { last = 'file quá lớn (> 8 MB)'; continue; }
      if (buf[0] === 0x50 && buf[1] === 0x4b) return buf;
      last = 'link mở ra trang web, không phải file. Hãy chia sẻ "Bất kỳ ai có link" (Anyone with the link)';
    } catch (e) { last = e.name === 'TimeoutError' ? 'OneDrive không trả lời (quá 10 giây)' : 'lỗi mạng: ' + e.message; }
  }
  throw new Error(last);
}

/* ---------- what changed between two versions ---------- */
export function diffRoster(oldRows, newRows) {
  const by = rows => { const m = new Map(); for (const r of rows) if (r.name) m.set(norm(r.name), r); return m; };
  const a = by(oldRows), b = by(newRows), items = [];
  for (const [k, r] of b) {
    const o = a.get(k);
    if (!o) items.push({ t: 'new', name: r.name, floor: r.floor, num: r.num, proj: r.proj });
    else if (o.floor !== r.floor || o.num !== r.num) items.push({ t: 'move', name: r.name, floor: r.floor, num: r.num, from: o.floor, fromNum: o.num, proj: r.proj });
  }
  for (const [k, o] of a) if (!b.has(k)) items.push({ t: 'left', name: o.name, floor: o.floor, num: o.num, proj: o.proj });
  return items;
}

/* ---------- stored state (settings table) ---------- */
const getS = async (db, k) => { const r = await db.get('SELECT v FROM settings WHERE k=?', [k]); return r ? r.v : null; };
const setS = (db, k, v) => db.run('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', [k, v]);
const vnDate = t => { const d = new Date(t + 7 * 3600e3); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };

export async function rosterState(db) {
  const [link, cur, news, err, at] = await Promise.all(['roster_link', 'roster', 'roster_news', 'roster_error', 'roster_check'].map(k => getS(db, k)));
  return { link: link || process.env.SEATS_XLSX_URL || '', roster: cur ? JSON.parse(cur) : null, news: news ? JSON.parse(news) : [], error: err || '', checkedAt: +at || 0 };
}

/** store a newly read sheet; returns { changed, items } */
export async function saveRoster(db, parsed, source) {
  const st = await rosterState(db);
  const rows = parsed.rows;
  const v = crypto.createHash('sha1').update(JSON.stringify(rows)).digest('hex').slice(0, 12);
  if (st.roster && st.roster.v === v) {
    await setS(db, 'roster_error', '');
    await setS(db, 'roster', JSON.stringify({ ...st.roster, at: Date.now(), warnings: parsed.warnings, source }));
    return { changed: false, items: [] };
  }
  const now = Date.now();
  const items = st.roster ? diffRoster(st.roster.rows, rows) : [];   // the first import is not "news"
  if (items.length) {
    const news = [...st.news, { v: new Date(now).toISOString(), date: vnDate(now), items }].slice(-NEWS_KEEP);
    await setS(db, 'roster_news', JSON.stringify(news));
  }
  await setS(db, 'roster', JSON.stringify({ v, rows, at: now, changedAt: now, warnings: parsed.warnings, source }));
  await setS(db, 'roster_error', '');
  return { changed: true, items };
}

/** read the Excel link again if the last read is older than REFRESH_MS (one server at a time) */
export async function refreshRoster(db, { force = false, fetchFn = fetch } = {}) {
  const st = await rosterState(db);
  if (!st.link) return { skipped: 'no link' };
  const now = Date.now();
  if (!force) {
    await db.run("INSERT INTO settings(k,v) VALUES('roster_check','0') ON CONFLICT(k) DO NOTHING");
    const r = await db.run("UPDATE settings SET v=? WHERE k='roster_check' AND CAST(v AS INTEGER)<?", [String(now), now - REFRESH_MS]);
    if (!r.rowsAffected) return { skipped: 'fresh' };
  } else await setS(db, 'roster_check', String(now));
  try {
    const parsed = readRoster(await fetchXlsx(st.link, fetchFn));
    return await saveRoster(db, parsed, 'link');
  } catch (e) {
    await setS(db, 'roster_error', e.message);
    return { error: e.message };
  }
}

export { getS, setS };
