import test from 'node:test';
import assert from 'node:assert/strict';
import { dbHealth } from '../server/health.js';

test('/api/health: says what is wrong with the database, never shows the token', async () => {
  const bad = msg => () => ({ execute: async () => { throw new Error(msg); }, close() {} });
  const env = { TURSO_DATABASE_URL: 'libsql://x-org.turso.io', TURSO_AUTH_TOKEN: 'secret-token-abc', ADMIN_KEY: 'k' };
  const h = await dbHealth(env, bad('SERVER_ERROR: Server returned HTTP status 404'));
  assert.equal(h.ok, false); assert.match(h.status, /404/); assert.ok(!JSON.stringify(h).includes('secret-token-abc'));
  assert.match((await dbHealth(env, bad('SERVER_ERROR: Server returned HTTP status 401'))).status, /Token/);
  const ok = await dbHealth(env, () => ({ execute: async q => ({ rows: /sqlite_master/.test(q) ? [{ name: 'docs' }] : [] }), close() {} }));
  assert.equal(ok.ok, true); assert.deepEqual(ok.tables, ['docs']);
  assert.match((await dbHealth({})).status, /Chưa có/);
});
