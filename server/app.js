import crypto from 'node:crypto';
// The game page (public/index.html) was made as a claude.ai artifact: it reads and writes through window.claude
// (db, user, room, sample). public/claude-shim.js gives the page the same window.claude outside claude.ai and
// sends everything here. One Express app for local runs (server/index.js) and Vercel (api/index.js).
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { aiOn, ask, cleanMessages, AI_DAILY } from './ai.js';
import { dbHealth } from './health.js';
import { rosterState, saveRoster, floorId, seatNum } from './roster.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const COLLS = ['players', 'saves', 'claims'];   // the only collections the game uses
export const LISTABLE = ['players'];                   // claims hold password hashes: read one by one, never listed
export const MAX_DOC = 256 * 1024;                      // bytes of JSON per document
const normName = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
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

  app.get('/api/config', (req, res) => res.json({ ai: aiOn(), adminNames: ADMIN_NAMES }));
  app.get('/api/health', async (req, res) => res.set('Cache-Control', 'no-store').json(await dbHealth()));

  // admin = whoever knows ADMIN_KEY (the page keeps it after opening the game once with ?admin=KEY)
  app.get('/api/me', async (req, res) => res.json({ admin: await isAdminP(req) }));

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
    const rows = await db.all('SELECT peer, data FROM presence WHERE updated_at>=? ORDER BY updated_at DESC', [now - ROOM_TTL]);
    /* one character per person (owner, 12/2026: "ở đâu ra mấy ông này vậy", three of the same person on the map): the same person
       with several tabs / devices open shows once, the device heard from last; the asking page never sees its own person's other
       devices. A person = the seat name they sign in with (presence.s); guests (no seat) are not merged. */
    const who = d => d && typeof d.s === 'string' && d.s ? normName(d.s) : '';
    const all = rows.map(r => ({ peer: r.peer, presence: JSON.parse(r.data) }));
    const me = who((all.find(p => p.peer === peer) || {}).presence), seen = new Set();
    const out = { peers: all.filter(p => { const k = who(p.presence); if (!k || p.peer === peer) return true; if (k === me || seen.has(k)) return false; seen.add(k); return true; }) };
    // real-time documents ride on this same request (no extra call): watch = { players: <since ms> }
    const watch = req.body && req.body.watch;
    if (watch && typeof watch === 'object') {
      out.changes = {};
      for (const coll of Object.keys(watch)) if (LISTABLE.includes(coll)) out.changes[coll] = await changesSince(db, coll, Math.max(0, +watch[coll] || 0));
    }
    res.json(out);
  });

  /* ---------- 🔎 Seat finder (tim-cho.html): who sits where is made and changed in the app by the admin ----------
     No file: the admin signs in on the page, edits seats on the map and saves (owner, 12/2026: "tôi ko muốn dựa vào file nào cả,
     tôi trực tiếp tạo ra bản đồ và admin thay đổi dễ dàng và lưu, có thể in ra một sơ đồ dễ hiểu"). */
  /* admins: whoever knows ADMIN_KEY, and the people named in ADMIN_NAMES (owner, 12/2026: "add Pham Xuan Va là Admin luôn"),
     when they sign in with their own character password. The server checks that password against the account
     (claims/<key>, same PBKDF2 as the page) and gives back a token signed with ADMIN_KEY: "u.<name>.<signature>". */
  const ADMIN_NAMES = ['Pham Xuan Va', ...String(process.env.ADMIN_NAMES || '').split(',')].map(x => x.trim()).filter(Boolean);
  const nrm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
  const claimKey = n => 'k_' + nrm(n).replace(/[^a-z0-9]+/g, '_').slice(0, 60);
  const isAdminName = n => ADMIN_NAMES.some(a => nrm(a) === nrm(n));
  const sign = n => crypto.createHmac('sha256', process.env.ADMIN_KEY).update('admin:' + nrm(n)).digest('base64url');
  const userToken = n => 'u.' + Buffer.from(n).toString('base64url') + '.' + sign(n);
  const tokenOk = t => {
    const m = /^u\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(t || '')); if (!m) return false;
    const n = Buffer.from(m[1], 'base64url').toString();
    const a = Buffer.from(sign(n)), b = Buffer.from(m[2]);
    return isAdminName(n) && a.length === b.length && crypto.timingSafeEqual(a, b);
  };
  /* the admin password is set in the app (owner, 12/2026: "để mật khẩu admin là … ko ở trong game ấy, hiện tại ai cũng có thể mở"):
     settings.admin_pw = { h, s, v } (PBKDF2, never the password itself). Once it is set, ADMIN_KEY no longer opens the admin (it
     only signs tokens); signing in gives "p.<v>.<signature>", and a new password (v + 1) ends every such sign-in. Before it is set,
     ADMIN_KEY is the password, as before. 5 wrong passwords → that page waits a minute. */
  let pwCache = null, pwAt = 0;
  const adminPw = async () => { if (Date.now() - pwAt > 5000) { const r = await db.get('SELECT v FROM settings WHERE k=?', ['admin_pw']); pwCache = r ? JSON.parse(r.v) : null; pwAt = Date.now(); } return pwCache; };
  const pwToken = v => 'p.' + v + '.' + crypto.createHmac('sha256', process.env.ADMIN_KEY).update('pw:' + v).digest('base64url');
  const pwTokenOk = (t, pw) => { if (!pw || !/^p\.\d+\./.test(String(t || ''))) return false; const a = Buffer.from(pwToken(pw.v)), b = Buffer.from(String(t)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
  const fails = new Map();   // who → { n, until }
  const isAdminP = async req => {
    if (!process.env.ADMIN_KEY) return false;
    const k = req.get('x-admin-key'); if (!k) return false;
    if (tokenOk(k)) return true;
    const pw = await adminPw();
    return pw ? pwTokenOk(k, pw) : k === process.env.ADMIN_KEY;
  };
  const adminOnly = (req, res, next) => isAdminP(req).then(ok => ok ? next() : res.status(403).json({ code: 'permission_denied', error: 'admin only' }), next);
  const pub = st => st.roster ? { v: st.roster.v, at: st.roster.changedAt || st.roster.at, rows: st.roster.rows, news: st.news } : null;

  // loaded by the page before the game script (a normal <script src>): window.ROSTER = { v, rows, news } | null (null = the map's own seating)
  app.get('/api/roster.js', async (req, res) => {
    res.type('application/javascript').set('Cache-Control', 'no-store')
      .send('window.ROSTER=' + JSON.stringify(pub(await rosterState(db))).replace(/</g, '\\u003c') + ';');
  });
  // pages ask every 30 s: same version → { v } only
  app.get('/api/roster', async (req, res) => {
    const p = pub(await rosterState(db));
    res.set('Cache-Control', 'no-store').json(!p ? { v: null } : p.v === req.query.v ? { v: p.v } : p);
  });

  // admin sign-in on the page: the password is ADMIN_KEY (set on the server, never in the repo)
  app.post('/api/admin/login', async (req, res) => {
    const key = process.env.ADMIN_KEY, b = req.body || {};
    if (!key) return res.status(503).json({ error: 'ADMIN_KEY chưa được đặt trên server' });
    if (b.name != null) {          // an admin by name: their own account password
      const name = String(b.name).slice(0, 80), pw = String(b.password || '');
      if (isAdminName(name) && pw) {
        const row = await db.get('SELECT data FROM docs WHERE coll=? AND id=?', ['claims', claimKey(name)]);
        const c = row && row.data !== GONE ? JSON.parse(row.data) : null;
        if (c && c.h && c.s != null) {
          const h = crypto.pbkdf2Sync(pw, String(c.s), 120000, 32, 'sha256').toString('hex');
          if (h === c.h) return res.json({ ok: true, token: userToken(name) });
        }
      }
      await new Promise(r => setTimeout(r, 400));
      return res.status(401).json({ error: 'Không phải tài khoản admin' });
    }
    const who = req.ip || 'x', f = fails.get(who);
    if (f && f.until > Date.now()) return res.status(429).json({ error: 'Sai quá nhiều lần, thử lại sau ' + Math.ceil((f.until - Date.now()) / 1000) + ' giây' });
    const pw = await adminPw(), typed = String(b.key || '');
    if (pw ? crypto.pbkdf2Sync(typed, pw.s, 120000, 32, 'sha256').toString('hex') === pw.h : typed === key) {
      fails.delete(who); return res.json(pw ? { ok: true, token: pwToken(pw.v) } : { ok: true });
    }
    const n = (f ? f.n : 0) + 1; fails.set(who, { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 60000 : 0 });
    await new Promise(r => setTimeout(r, 400));
    res.status(401).json({ error: 'Sai mật khẩu admin' });
  });
  // 🔑 change the admin password from the app (an admin only); everyone signed in with the old password is signed out
  app.post('/api/admin/password', adminOnly, async (req, res) => {
    const p = String((req.body || {}).password || '');
    if (p.length < 6 || p.length > 100) return res.status(400).json({ error: 'Mật khẩu từ 6 đến 100 ký tự' });
    const old = await adminPw(), s = crypto.randomBytes(16).toString('hex');
    const nw = { h: crypto.pbkdf2Sync(p, s, 120000, 32, 'sha256').toString('hex'), s, v: (old ? old.v : 0) + 1, at: Date.now() };
    await db.run('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', ['admin_pw', JSON.stringify(nw)]);
    pwCache = nw; pwAt = Date.now();
    res.json({ ok: true, token: pwToken(nw.v) });
  });

  app.get('/api/admin/roster', adminOnly, async (req, res) => {
    const st = await rosterState(db), r = st.roster;
    res.json({ v: r && r.v, changedAt: r && r.changedAt, count: r ? r.rows.filter(x => x.name).length : 0, news: st.news.slice(-5) });
  });
  // the whole seating, as the admin's page has it after an edit. base = the version the page started from: someone else saved
  // in between → 409 and the page reloads it, nothing is lost silently
  const TAGS = new Set(['l', 'n', 'm', 's', 'a', 'i', 'r', 'p']);
  const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  app.put('/api/admin/roster/rows', adminOnly, async (req, res) => {
    const b = req.body || {};
    if (!Array.isArray(b.rows) || b.rows.length > 3000) return res.status(400).json({ error: 'rows: tối đa 3000 dòng' });
    const rows = [], seen = new Set();
    for (const r of b.rows) {
      if (!r || typeof r !== 'object') return res.status(400).json({ error: 'dòng không hợp lệ' });
      const floor = floorId(r.floor), num = seatNum(r.num);
      if (!floor || !num || floor.length > 6 || num.length > 10) return res.status(400).json({ error: 'thiếu tầng / số ghế' });
      const k = floor + '/' + num;
      if (seen.has(k)) return res.status(400).json({ error: 'ghế ' + num + ' tầng ' + floor + ' bị trùng' });
      seen.add(k);
      rows.push({ floor, num, name: txt(r.name, 80), proj: txt(r.proj, 60), team: txt(r.team, 40), tags: [...new Set((Array.isArray(r.tags) ? r.tags : []).filter(t => TAGS.has(t)))], note: txt(r.note, 200) });
    }
    const st = await rosterState(db);
    if ((st.roster ? st.roster.v : null) !== (b.base || null)) return res.status(409).json({ error: 'Người khác vừa lưu sơ đồ, trang đã tải lại bản mới. Hãy sửa lại.', roster: pub(st) });
    const r = await saveRoster(db, { rows, warnings: [] }, 'app');
    res.json({ ...r, roster: pub(await rosterState(db)) });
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
