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

test('room: one character per person, however many tabs / devices they have open', async () => {
  const post = (peer, s) => j('/api/room', { method: 'POST', body: JSON.stringify({ peer, presence: { f: '8', x: 1, s } }) });
  await post('va1', 'Pham Xuan Va'); await post('va2', 'Phạm Xuân Va');
  const other = (await post('an1', 'Nguyen Van An')).b.peers.map(p => p.peer);
  assert.ok(other.includes('an1') && other.filter(p => /^va/.test(p)).length === 1);   // someone else sees Va once
  const mine = (await post('va3', 'Pham Xuan Va')).b.peers.map(p => p.peer);
  assert.ok(mine.includes('va3') && !mine.includes('va1') && !mine.includes('va2'));     // Va's own other devices are not shown to Va
  for (const p of ['va1', 'va2', 'va3', 'an1']) await j('/api/room', { method: 'POST', body: JSON.stringify({ peer: p, presence: null }) });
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
  assert.match(html, /<title>WHVN Smap \(English\)<\/title>/);
  assert.doesNotMatch(html, /claude\.ai\/artifact/);
  new Function(fs.readFileSync(new URL('../public/claude-shim.js', import.meta.url), 'utf8'));
});

test('real time: changes since a time, deletions as tombstones, fed through the room request', async () => {
  const put = (id, data) => j('/api/doc/players/' + id, { method: 'PUT', body: JSON.stringify({ data }) });
  await put('rt1', { seatName: 'A' });
  const all = (await j('/api/docs/players')).b;
  assert.ok(all.now > 0 && all.docs.find(d => d.id === 'rt1').t > 0);
  const since = Date.now();
  await new Promise(r => setTimeout(r, 5));
  await put('rt2', { seatName: 'B' });
  await j('/api/doc/players/rt1', { method: 'DELETE' });
  const ch = (await j('/api/docs/players?since=' + since)).b;
  assert.deepEqual(ch.docs.map(d => [d.id, !!d.deleted]).sort(), [['rt1', true], ['rt2', false]]);
  assert.equal((await j('/api/doc/players/rt1')).b.exists, false);
  assert.ok(!(await j('/api/docs/players')).b.docs.some(d => d.id === 'rt1'));   // the full list has no tombstones
  const room = (await j('/api/room', { method: 'POST', body: JSON.stringify({ peer: 'rt', watch: { players: since, claims: 0 } }) })).b;
  assert.ok(room.changes.players.docs.some(d => d.id === 'rt2'));
  assert.equal(room.changes.claims, undefined);   // claims are never listed, not even as changes
  await put('rt1', { seatName: 'A2' });           // a deleted document can come back
  assert.equal((await j('/api/doc/players/rt1')).b.data.seatName, 'A2');
});
