// The game page (public/index.html) was made as a claude.ai artifact: it reads and writes through window.claude
// (db, user, room, sample). public/claude-shim.js gives the page the same window.claude outside claude.ai and
// sends everything here. One Express app for local runs (server/index.js) and Vercel (api/index.js).
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { aiOn, ask, cleanMessages, AI_DAILY } from './ai.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const COLLS = ['players', 'saves', 'claims'];   // the only collections the game uses
export const LISTABLE = ['players'];                   // claims hold password hashes: read one by one, never listed
export const MAX_DOC = 256 * 1024;                      // bytes of JSON per document
export const ROOM_TTL = 20_000;                         // a peer that has not been heard from for 20 s has left
const ID_RE = /^[A-Za-z0-9_.:-]{1,120}$/;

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
    res.json(row ? { exists: true, data: JSON.parse(row.data) } : { exists: false, data: null });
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
    await db.run('DELETE FROM docs WHERE coll=? AND id=?', a);
    res.json({ ok: true });
  });

  app.get('/api/docs/:coll', async (req, res) => {
    const { coll } = req.params;
    if (!LISTABLE.includes(coll)) return res.status(403).json({ code: 'permission_denied', error: 'not listable' });
    const limit = Math.max(1, Math.min(400, +req.query.limit || 400));
    const rows = await db.all('SELECT id, data FROM docs WHERE coll=? ORDER BY updated_at DESC LIMIT ?', [coll, limit]);
    res.json({ docs: rows.map(r => ({ id: r.id, data: JSON.parse(r.data) })) });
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
    res.json({ peers: rows.map(r => ({ peer: r.peer, presence: JSON.parse(r.data) })) });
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

  if (serveStatic) app.use(express.static(path.join(here, '..', 'public'), { extensions: ['html'] }));
  return app;
}

let appPromise = null;
/** one app per server (Vercel reuses it between requests) */
export function getApp() {
  return (appPromise ||= openDb().then(db => makeApp(db, { serveStatic: false })));
}
