// Database through libSQL: a Turso cloud database in production (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN),
// or a local SQLite file for development and tests (DB_FILE, default data/local.db). Same SQL either way.
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';

const SCHEMA = [
  // the game's document store (what claude.use('db') gave the page on claude.ai): players/, saves/, claims/
  `CREATE TABLE IF NOT EXISTS docs(
     coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL,
     PRIMARY KEY(coll, id))`,
  `CREATE INDEX IF NOT EXISTS docs_coll_time ON docs(coll, updated_at)`,
  // live room presence (what claude.use('room') gave the page): one row per open game, fresh for ROOM_TTL
  `CREATE TABLE IF NOT EXISTS presence(peer TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS presence_time ON presence(updated_at)`,
  // "Ask the boss" (Claude): daily count per player, so one player cannot run up the bill
  // small key → value settings (seating sheet link, current seating, seating news)
  `CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS ai_usage(uid TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(uid, day))`,
];

/** Turso answers 429 when too many requests arrive at once: try again a few times (0.25 → 0.5 → 1 s) */
export async function withBusyRetry(fn) {
  let wait = 250;
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const busy = /429|SQLITE_BUSY|database is locked/i.test(String(e && (e.code || e.message)));
      if (!busy || i >= 3) throw e;
      await new Promise(r => setTimeout(r, wait)); wait *= 2;
    }
  }
}

export async function openDb(url = process.env.TURSO_DATABASE_URL) {
  let client;
  if (url) client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  else {
    const file = process.env.DB_FILE || path.join(process.cwd(), 'data', 'local.db');
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    client = createClient({ url: file === ':memory:' ? ':memory:' : 'file:' + file });
  }
  for (const s of SCHEMA) await client.execute(s);
  return {
    client,
    all: (sql, args = []) => withBusyRetry(() => client.execute({ sql, args })).then(r => r.rows),
    get: (sql, args = []) => withBusyRetry(() => client.execute({ sql, args })).then(r => r.rows[0] || null),
    run: (sql, args = []) => withBusyRetry(() => client.execute({ sql, args })),
  };
}
