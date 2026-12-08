import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../server/db.js';
import { makeApp, ROOM_TTL } from '../server/app.js';
import { cleanMessages } from '../server/ai.js';

async function start() {
  delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_AUTH_TOKEN;
  process.env.ADMIN_KEY = 'secret';
  return openDb();
}

let srv, base;
test.before(async () => {
  process.env.DB_FILE = ':memory:';
  const db = await start();
  srv = makeApp(db).listen(0);
  base = `http://127.0.0.1:${srv.address().port}`;
});
test.after(() => srv.close());
const j = (p, o = {}) => fetch(base + p, { ...o, headers: { 'Content-Type': 'application/json', ...(o.headers || {}) } }).then(async r => ({ s: r.status, b: await r.json() }));

test('db: set, get, list, delete a document', async () => {
  assert.equal((await j('/api/doc/players/u1')).b.exists, false);
  assert.equal((await j('/api/doc/players/u1', { method: 'PUT', body: JSON.stringify({ data: { seatName: 'A', rank: 2 } }) })).s, 200);
  assert.deepEqual((await j('/api/doc/players/u1')).b, { exists: true, data: { seatName: 'A', rank: 2 } });
  assert.equal((await j('/api/docs/players?limit=10')).b.docs[0].id, 'u1');
  await j('/api/doc/players/u1', { method: 'DELETE' });
  assert.equal((await j('/api/doc/players/u1')).b.exists, false);
});

test('db: only the game collections; claims (password hashes) are never listed', async () => {
  assert.equal((await j('/api/doc/other/x')).s, 400);
  assert.equal((await j('/api/doc/players/a%20b')).s, 400);
  assert.equal((await j('/api/docs/claims')).s, 403);
  assert.equal((await j('/api/doc/saves/k1', { method: 'PUT', body: JSON.stringify({ data: [1] }) })).b.code, 'invalid_argument');
});

test('room: presence of every open game, leaving removes it', async () => {
  await j('/api/room', { method: 'POST', body: JSON.stringify({ peer: 'p1', presence: { f: 'L1', x: 1 } }) });
  const r = await j('/api/room', { method: 'POST', body: JSON.stringify({ peer: 'p2', presence: { f: 'L1', x: 2 } }) });
  assert.deepEqual(r.b.peers.map(p => p.peer).sort(), ['p1', 'p2']);
  const r2 = await j('/api/room', { method: 'POST', body: JSON.stringify({ peer: 'p1', presence: null }) });
  assert.deepEqual(r2.b.peers.map(p => p.peer), ['p2']);
  assert.ok(ROOM_TTL >= 10_000);
});

test('admin only with ADMIN_KEY; AI off without a key', async () => {
  assert.equal((await j('/api/me')).b.admin, false);
  assert.equal((await j('/api/me', { headers: { 'x-admin-key': 'secret' } })).b.admin, true);
  assert.equal((await j('/api/config')).b.ai, false);
  assert.equal((await j('/api/sample', { method: 'POST', body: JSON.stringify({ uid: 'u', messages: [{ role: 'user', content: 'hi' }] }) })).b.code, 'not_granted');
});

test('AI: messages cleaned (user first, user last, text only)', () => {
  assert.equal(cleanMessages([{ role: 'assistant', content: 'x' }]), null);
  assert.deepEqual(cleanMessages([{ role: 'assistant', content: 'x' }, { role: 'user', content: 'q' }, { role: 'system', content: 's' }]), [{ role: 'user', content: 'q' }]);
});

test('page: the design file is served as is, plus the shim', () => {
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="claude-shim\.js"><\/script>\n<script src="lang\.js"><\/script>\n<\/head>/);
  assert.match(html, /<title>4aLangHa Simulator \(English\)<\/title>/);
  assert.doesNotMatch(html, /claude\.ai\/artifact/);
  new Function(fs.readFileSync(new URL('../public/claude-shim.js', import.meta.url), 'utf8'));
});
