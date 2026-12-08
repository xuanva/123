// The game page (public/index.html) was made as a claude.ai artifact: it reads and writes through window.claude
// (db, user, room, sample). public/claude-shim.js gives the page the same window.claude outside claude.ai and
// sends everything here. One Express app for local runs (server/index.js) and Vercel (api/index.js).
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { aiOn, ask, cleanMessages, AI_DAILY } from './ai.js';
import { rosterState, refreshRoster, saveRoster, readRoster, checkLink, setS, MAX_XLSX } from './roster.js';
import { writeXlsx } from './xlsx.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const COLLS = ['players', 'saves', 'claims'];   // the only collections the game uses
export const LISTABLE = ['players'];                   // claims hold password hashes: read one by one, never listed
export const MAX_DOC = 256 * 1024;                      // bytes of JSON per document
export const ROOM_TTL = 20_000;                         // a peer that has not been heard from for 20 s has left
export const SYNC_OVERLAP = 5_000;                     // a client asks again for the last 5 s of changes (clock skew between servers)
const ID_RE = /^[A-Za-z0-9_.:-]{1,120}$/;
const GONE = 'null';                                    // a deleted document stays as a tombstone so other games learn it is gone

/** documents of a listable collection changed since `since` (ms), tombstones included: the real-time feed */
async function changesSince(db, coll, since) {
  const rows = await db.all('SELECT id, data, updated_at FROM docs WHERE coll=? AND updated_at>=? ORDER BY updated_at LIMIT 400', [coll, since]);
  return { now: Date.now(), docs: rows.map(r => r.data === GONE ? { id: r.id, t: Number(r.updated_at), deleted: true }
    : { id: r.id, t: Number(r.updated_at), data: JSON.parse(r.data) }) };
}

export function makeApp(db, { serveStatic = true } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '600kb' }));

  const docArgs = (req, res) => {
    const { coll, id } = req.params;
    if (!COLLS.includes(coll) || !ID_RE.test(id)) { res.status(400).json({ code: 'invalid_argument', error: 'bad path' }); return null; }
    return [coll, id];
  };

  app.get('/api/config', (req, res) => res.json({ ai: aiOn() }));

  // admin = whoever knows ADMIN_KEY (the page keeps it after opening the game once with ?admin=KEY)
  app.get('/api/me', (req, res) => {
    const key = process.env.ADMIN_KEY;
    res.json({ admin: !!key && req.get('x-admin-key') === key });
  });

  app.get('/api/doc/:coll/:id', async (req, res) => {
    const a = docArgs(req, res); if (!a) return;
    const row = await db.get('SELECT data FROM docs WHERE coll=? AND id=?', a);
    res.json(row && row.data !== GONE ? { exists: true, data: JSON.parse(row.data) } : { exists: false, data: null });
  });

  app.put('/api/doc/:coll/:id', async (req, res) => {
    const a = docArgs(req, res); if (!a) return;
    const data = req.body && req.body.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ code: 'invalid_argument', error: 'data must be an object' });
    const json = JSON.stringify(data);
    if (Buffer.byteLength(json) > MAX_DOC) return res.status(413).json({ code: 'invalid_argument', error: 'document too large' });
    await db.run('INSERT INTO docs(coll,id,data,updated_at) VALUES(?,?,?,?) ON CONFLICT(coll,id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at',
      [...a, json, Date.now()]);
    res.json({ ok: true });
  });

  app.delete('/api/doc/:coll/:id', async (req, res) => {
    const a = docArgs(req, res); if (!a) return;
    await db.run('UPDATE docs SET data=?, updated_at=? WHERE coll=? AND id=?', [GONE, Date.now(), ...a]);
    res.json({ ok: true });
  });

  app.get('/api/docs/:coll', async (req, res) => {
    const { coll } = req.params;
    if (!LISTABLE.includes(coll)) return res.status(403).json({ code: 'permission_denied', error: 'not listable' });
    if (req.query.since != null) return res.json(await changesSince(db, coll, Math.max(0, +req.query.since || 0)));
    const limit = Math.max(1, Math.min(400, +req.query.limit || 400));
    const now = Date.now();
    const rows = await db.all('SELECT id, data, updated_at FROM docs WHERE coll=? AND data<>? ORDER BY updated_at DESC LIMIT ?', [coll, GONE, limit]);
    res.json({ now, docs: rows.map(r => ({ id: r.id, t: Number(r.updated_at), data: JSON.parse(r.data) })) });
  });

  // live room: each open game posts its presence (or null when it leaves) and gets everyone fresh back
  app.post('/api/room', async (req, res) => {
    const { peer, presence } = req.body || {};
    if (typeof peer !== 'string' || !ID_RE.test(peer)) return res.status(400).json({ error: 'bad peer' });
    const now = Date.now();
    if (presence === null) await db.run('DELETE FROM presence WHERE peer=?', [peer]);
    else if (presence && typeof presence === 'object') {
      const json = JSON.stringify(presence);
      if (json.length > 8000) return res.status(413).json({ error: 'presence too large' });
      await db.run('INSERT INTO presence(peer,data,updated_at) VALUES(?,?,?) ON CONFLICT(peer) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at', [peer, json, now]);
    } else await db.run('UPDATE presence SET updated_at=? WHERE peer=?', [now, peer]);
    if (Math.random() < 0.05) await db.run('DELETE FROM presence WHERE updated_at<?', [now - ROOM_TTL * 3]);
    const rows = await db.all('SELECT peer, data FROM presence WHERE updated_at>=?', [now - ROOM_TTL]);
    const out = { peers: rows.map(r => ({ peer: r.peer, presence: JSON.parse(r.data) })) };
    // real-time documents ride on this same request (no extra call): watch = { players: <since ms> }
    const watch = req.body && req.body.watch;
    if (watch && typeof watch === 'object') {
      out.changes = {};
      for (const coll of Object.keys(watch)) if (LISTABLE.includes(coll)) out.changes[coll] = await changesSince(db, coll, Math.max(0, +watch[coll] || 0));
    }
    res.json(out);
  });

  /* ---------- 🔎 Seat finder (tim-cho.html): who sits where comes from the admin's Excel file ---------- */
  const isAdmin = req => !!process.env.ADMIN_KEY && req.get('x-admin-key') === process.env.ADMIN_KEY;
  const adminOnly = (req, res, next) => isAdmin(req) ? next() : res.status(403).json({ code: 'permission_denied', error: 'admin only' });
  // a page load must not wait long for OneDrive: at most 6 s, else the last known seating
  const freshRoster = () => Promise.race([refreshRoster(db).catch(() => null), new Promise(r => setTimeout(r, 6000))]);
  const pub = st => st.roster ? { v: st.roster.v, at: st.roster.changedAt || st.roster.at, rows: st.roster.rows, news: st.news } : null;

  // loaded by the page before the game script (a normal <script src>): window.ROSTER = { v, rows, news } | null
  app.get('/api/roster.js', async (req, res) => {
    await freshRoster();
    res.type('application/javascript').set('Cache-Control', 'no-store')
      .send('window.ROSTER=' + JSON.stringify(pub(await rosterState(db))).replace(/</g, '\\u003c') + ';');
  });
  // pages ask every minute: same version → { v } only
  app.get('/api/roster', async (req, res) => {
    await freshRoster();
    const p = pub(await rosterState(db));
    res.set('Cache-Control', 'no-store').json(!p ? { v: null } : p.v === req.query.v ? { v: p.v } : p);
  });

  app.get('/api/admin/roster', adminOnly, async (req, res) => {
    const st = await rosterState(db), r = st.roster;
    res.json({ link: st.link, error: st.error, checkedAt: st.checkedAt, v: r && r.v, at: r && r.at, changedAt: r && r.changedAt,
      source: r && r.source, count: r ? r.rows.filter(x => x.name).length : 0, seats: r ? r.rows.length : 0, warnings: (r && r.warnings) || [], news: st.news.slice(-5) });
  });
  app.put('/api/admin/roster', adminOnly, async (req, res) => {
    const link = String((req.body && req.body.link) || '').trim();
    if (link) { try { checkLink(link); } catch (e) { return res.status(400).json({ error: e.message }); } }
    await setS(db, 'roster_link', link);
    res.json(link ? await refreshRoster(db, { force: true }) : { ok: true });
  });
  app.post('/api/admin/roster/refresh', adminOnly, async (req, res) => res.json(await refreshRoster(db, { force: true })));
  app.post('/api/admin/roster/upload', adminOnly, express.raw({ type: () => true, limit: MAX_XLSX }), async (req, res) => {
    let parsed; try { parsed = readRoster(req.body); } catch (e) { return res.status(400).json({ error: e.message }); }
    res.json({ ...(await saveRoster(db, parsed, 'upload')), rows: parsed.rows.length, warnings: parsed.warnings });
  });
  // a ready-to-fill Excel file: every seat of the map (sent by the page) with who sits there now
  app.post('/api/admin/roster/template', adminOnly, (req, res) => {
    const seats = Array.isArray(req.body && req.body.seats) ? req.body.seats.slice(0, 2000) : [];
    const T = { n: 'Mới', m: 'MEP', s: 'Chỗ mới', a: 'Trống', i: 'TTS', r: 'ARCHI', p: 'Prefab' };
    const rows = [['Tầng', 'Số ghế', 'Họ tên', 'Dự án', 'Nhãn', 'Ghi chú'],
      ...seats.map(s => [s.floor, s.num, s.name, s.proj, (s.tags || []).map(t => T[t] || t).join(', '), s.note].map(v => String(v == null ? '' : v)))];
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .set('Content-Disposition', 'attachment; filename="so-do-cho-ngoi.xlsx"')
      .send(writeXlsx(rows, { sheet: 'Chỗ ngồi', widths: [8, 9, 30, 16, 14, 24] }));
  });

  // 🎓 Ask the boss: streamed plain text
  app.post('/api/sample', async (req, res) => {
    if (!aiOn()) return res.status(503).json({ code: 'not_granted', error: 'ANTHROPIC_API_KEY is not set' });
    const { uid } = req.body || {};
    const messages = cleanMessages(req.body && req.body.messages);
    if (typeof uid !== 'string' || !ID_RE.test(uid) || !messages) return res.status(400).json({ code: 'invalid_argument' });
    const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);   // Vietnam day
    const row = await db.get('SELECT n FROM ai_usage WHERE uid=? AND day=?', [uid, day]);
    if (row && row.n >= AI_DAILY) return res.status(429).json({ code: 'rate_limited' });
    await db.run('INSERT INTO ai_usage(uid,day,n) VALUES(?,?,1) ON CONFLICT(uid,day) DO UPDATE SET n=n+1', [uid, day]);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    try { await ask(messages, t => res.write(t)); res.end(); }
    catch (e) {
      console.error('ask:', e.message);
      if (!res.headersSent) res.status(502).json({ code: 'unavailable' });
      else res.end('\n\u0000ERR');   // tells the page the answer broke off
    }
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));
  app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'server error' }); });

  // the home page is the seat finder (owner, 12/2026: "bỏ task và mọi thứ"); the game itself stays at /game
  if (serveStatic) {
    app.get('/', (req, res) => res.redirect(302, '/finder'));
    app.get('/game', (req, res) => res.sendFile(path.join(here, '..', 'public', 'index.html')));
  }
  if (serveStatic) app.use(express.static(path.join(here, '..', 'public'), { extensions: ['html'] }));
  return app;
}

let appPromise = null;
/** one app per server (Vercel reuses it between requests) */
export function getApp() {
  return (appPromise ||= openDb().then(db => makeApp(db, { serveStatic: false })));
}
