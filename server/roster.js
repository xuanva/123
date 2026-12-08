// Who sits where: made and changed in the app by the admin (PUT /api/admin/roster/rows), kept in the settings table.
// Seat positions stay in the map (index.html); a row only says who sits at floor F, seat N. No file is read.
import crypto from 'node:crypto';

const NEWS_KEEP = 30;

export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/\s+/g, ' ').trim();

export function floorId(v) {
  let s = norm(v).toUpperCase().replace(/^(TANG|FLOOR|LAU|LEVEL|T|F|L)\s*/, '').replace(/\s+/g, '');
  if (/^0\d/.test(s)) s = s.replace(/^0+/, '');
  if (s === 'TRET' || s === 'G' || s === 'GF') s = '1';
  if (s === 'HAM1' || s === 'HAM' || s === 'B') s = 'B1';
  return s;
}
export const seatNum = v => { const s = String(v == null ? '' : v).trim().replace(/\.0+$/, ''); return /^\d+$/.test(s) ? String(+s) : s; };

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
  const [cur, news] = await Promise.all(['roster', 'roster_news'].map(k => getS(db, k)));
  return { roster: cur ? JSON.parse(cur) : null, news: news ? JSON.parse(news) : [] };
}

/** store a new version of the seating; returns { changed, items } */
export async function saveRoster(db, parsed, source) {
  const st = await rosterState(db);
  const rows = parsed.rows;
  const v = crypto.createHash('sha1').update(JSON.stringify(rows)).digest('hex').slice(0, 12);
  if (st.roster && st.roster.v === v) {
    await setS(db, 'roster', JSON.stringify({ ...st.roster, at: Date.now(), source }));
    return { changed: false, items: [] };
  }
  const now = Date.now();
  const items = st.roster ? diffRoster(st.roster.rows, rows) : [];   // the first import is not "news"
  if (items.length) {
    const news = [...st.news, { v: new Date(now).toISOString(), date: vnDate(now), items }].slice(-NEWS_KEEP);
    await setS(db, 'roster_news', JSON.stringify(news));
  }
  await setS(db, 'roster', JSON.stringify({ v, rows, at: now, changedAt: now, source }));
  return { changed: true, items };
}

export { getS, setS };
