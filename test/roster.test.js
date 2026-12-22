import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { openDb } from '../server/db.js';
import { makeApp } from '../server/app.js';
import { diffRoster, floorId, seatNum } from '../server/roster.js';
import { buildFinder, PAGES } from '../scripts/build-finder.mjs';

test('floors and seat numbers normalised', () => {
  assert.equal(floorId('B1'), 'B1'); assert.equal(floorId('Floor 08'), '8'); assert.equal(floorId('Tầng 3a'), '3A');
  assert.equal(seatNum('031'), '31'); assert.equal(seatNum(' 7 '), '7');
});

test('changes: new, moved, left', () => {
  const items = diffRoster([{ floor: '8', num: '1', name: 'A' }, { floor: '8', num: '2', name: 'B' }],
    [{ floor: '8', num: '3', name: 'A' }, { floor: '3A', num: '1', name: 'C' }]);
  assert.deepEqual(items.map(i => i.t + ':' + i.name), ['move:A', 'new:C', 'left:B']);
});

test('seat finder: admin signs in, saves seats in the app, no file read by itself', async () => {
  process.env.ADMIN_KEY = 'adm'; process.env.DB_FILE = ':memory:';
  const db = await openDb(), srv = makeApp(db).listen(0), base = `http://127.0.0.1:${srv.address().port}`;
  // an old OneDrive link left in the settings is never read again: the app is the only source
  await db.run("INSERT INTO settings(k,v) VALUES('roster_link','https://1drv.ms/x/s!a')");
  const realFetch = globalThis.fetch; let outside = 0;
  globalThis.fetch = (url, o) => String(url).startsWith(base) ? realFetch(url, o) : (outside++, Promise.reject(new Error('no')));
  const J = { 'Content-Type': 'application/json' }, A = { ...J, 'x-admin-key': 'adm' };
  const put = (body, h = A) => realFetch(base + '/api/admin/roster/rows', { method: 'PUT', headers: h, body: JSON.stringify(body) });
  try {
    // sign-in
    assert.equal((await realFetch(base + '/api/admin/login', { method: 'POST', headers: J, body: JSON.stringify({ key: 'x' }) })).status, 401);
    assert.equal((await realFetch(base + '/api/admin/login', { method: 'POST', headers: J, body: JSON.stringify({ key: 'adm' }) })).status, 200);
    assert.equal((await realFetch(base + '/api/admin/roster')).status, 403);
    assert.equal((await put({ rows: [] }, J)).status, 403);
    // nothing saved yet: the map's own seating
    assert.equal(await (await realFetch(base + '/api/roster.js')).text(), 'window.ROSTER=null;');
    // first save from the page
    const r1 = await (await put({ base: null, rows: [{ floor: 'Tầng 8', num: '01', name: 'Anh A', proj: 'P1', team: 'M&E', tags: ['n', 'zz'] }, { floor: '8', num: '2', name: 'Binh B' }] })).json();
    assert.equal(r1.changed, true); assert.deepEqual(r1.items, []);
    assert.deepEqual(r1.roster.rows[0], { floor: '8', num: '1', name: 'Anh A', proj: 'P1', team: 'M&E', tags: ['n'], note: '' });   // team: one colour per team on the plan
    assert.match(await (await realFetch(base + '/api/roster.js')).text(), /^window\.ROSTER=\{.*"Anh A".*\};$/);
    const v = r1.roster.v;
    assert.deepEqual(await (await realFetch(base + '/api/roster?v=' + v)).json(), { v });
    // swap A and B: news for everyone
    const r2 = await (await put({ base: v, rows: [{ floor: '8', num: '1', name: 'Binh B' }, { floor: '8', num: '2', name: 'Anh A', proj: 'P1' }] })).json();
    assert.deepEqual(r2.items.map(i => i.t + ':' + i.name).sort(), ['move:Anh A', 'move:Binh B']);
    assert.equal((await (await realFetch(base + '/api/roster?v=' + v)).json()).news.length, 1);
    // a page that started from the old version: 409 with the new seating, nothing overwritten
    const c = await put({ base: v, rows: [] });
    assert.equal(c.status, 409); assert.equal((await c.json()).roster.v, r2.roster.v);
    // bad rows
    assert.equal((await put({ base: r2.roster.v, rows: [{ floor: '8', num: '1' }, { floor: '08', num: '01' }] })).status, 400);
    assert.equal((await put({ base: r2.roster.v, rows: [{ floor: '', num: '1' }] })).status, 400);
    assert.equal((await put({ base: r2.roster.v, rows: 'x' })).status, 400);
    // the Excel / OneDrive routes are gone
    assert.equal((await realFetch(base + '/api/admin/roster/upload', { method: 'POST', headers: A })).status, 404);
    assert.equal(outside, 0);
  } finally { globalThis.fetch = realFetch; srv.close(); }
});

test('admin sign-in without ADMIN_KEY on the server: 503', async () => {
  const k = process.env.ADMIN_KEY; delete process.env.ADMIN_KEY;
  const db = await openDb(), srv = makeApp(db).listen(0), base = `http://127.0.0.1:${srv.address().port}`;
  try { assert.equal((await fetch(base + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"key":""}' })).status, 503); }
  finally { srv.close(); process.env.ADMIN_KEY = k; }
});

test('finder pages are up to date (npm run build) and keep the game hooks', () => {
  for (const [src, out, title] of PAGES) {
    const page = fs.readFileSync(new URL('../public/' + out, import.meta.url), 'utf8');
    assert.equal(buildFinder(fs.readFileSync(new URL('../public/' + src, import.meta.url), 'utf8'), title), page, out);
    assert.ok(page.includes('<script src="/api/roster.js"></script>\n<script src="finder-teams.js"></script>\n<script src="finder.js"></script>\n<script src="finder-search.js"></script>\n<script src="finder-look.js"></script>'));
  }
  const fj = fs.readFileSync(new URL('../public/finder.js', import.meta.url), 'utf8');
  new Function(fj);
  // no "Original plan" button / P key in the finder; the top buttons are laid out in even rows (tidyTop)
  assert.match(fj, /#bPlan,#searchWrap\{display:none!important\}/); assert.match(fj, /window\.togglePlan = function \(\) \{\}/);
  assert.match(fj, /window\.drawNight = function/);                     // office lights on at night
  assert.match(fj, /F.openEditor = openAdmin/); assert.match(fj, /id="efDel"/); assert.match(fj, /function edMove/);   // ⚙️ opens the seating editor: fill, remove, drag to move
  assert.match(fj, /var TEAM_LIST = /); assert.match(fj, /function teamKey/); assert.match(fj, /tên có dấu/);   // team colours + key, full names with accents
  global.window = {}; new Function('window', fs.readFileSync(new URL('../public/finder-teams.js', import.meta.url), 'utf8'))(global.window);
  assert.ok(global.window.FINDER_TEAMS.length > 100 && global.window.FINDER_TEAMS.every(x => x.length === 2));   // name + team only
  assert.match(fj, /\.wallet{display:none/);   // no coins / stones / charms in any panel header
  assert.match(fj, /function exportXlsx/); assert.match(fj, /function floorPng/); assert.match(fj, /xl\/drawings\/drawing/);   // 📊 Excel has the floor maps as pictures
  assert.match(fj, /function zipStore/);   // 📊 export to Excel
  assert.match(fj, /function tourStart/);
  assert.match(fj, /function tetInfo/);   // 🧧 Tết countdown in the lobby
  { const lk = fs.readFileSync(new URL('../public/finder-look.js', import.meta.url), 'utf8'); assert.match(lk, /function uniform\(L\)/); assert.doesNotMatch(lk, /'Top style'/); }   // uniform: no top / accessory choice assert.match(fj, /\['l', t\('Trưởng nhóm'/);   // 🧭 first tour with chị Giang, team leader tag
  assert.match(fj, /xv_remember/);
  assert.match(fj, /id="edPj"/); assert.match(fj, /Theo dự án/);   // 🏷 projects on the seats + in the export
 assert.match(fj, /id="lgRem"/);   // remember me on this device
  assert.match(fj, /🔐 Admin/); assert.match(fj, /name: me, password: inp.value/);   // already signed in: 🔐 Admin in the top bar asks the own password
  assert.ok(!/bản vẽ gốc|original plan/i.test(fj.replace(/\/\*[\s\S]*?\*\//g, '')));
  new Function(fs.readFileSync(new URL('../public/finder-search.js', import.meta.url), 'utf8'));
  new Function(fs.readFileSync(new URL('../public/finder-look.js', import.meta.url), 'utf8'));
});

test('home page is the seat finder, the game stays at /game', async () => {
  const db = await openDb(), srv = makeApp(db, { serveStatic: true }).listen(0), base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(base + '/', { redirect: 'manual' });
    assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/finder');
    assert.match(await (await fetch(base + '/finder')).text(), /finder-search\.js/);
    const g = await (await fetch(base + '/game')).text();
    assert.ok(g.includes('lang.js') && !g.includes('finder.js'));
    const v = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
    assert.deepEqual(v.redirects[0], { source: '/', destination: '/finder', permanent: false });
    assert.ok(v.rewrites.some(x => x.source === '/game' && x.destination === '/index.html'));
  } finally { srv.close(); }
});

test('admin by name: Pham Xuan Va signs in with their own account password and gets an admin token', async () => {
  process.env.ADMIN_KEY = 'adm'; process.env.DB_FILE = ':memory:';
  const db = await openDb(), srv = makeApp(db).listen(0), base = `http://127.0.0.1:${srv.address().port}`;
  const salt = 'abcd', h = crypto.pbkdf2Sync('mypw', salt, 120000, 32, 'sha256').toString('hex');
  await db.run('INSERT INTO docs(coll,id,data,updated_at) VALUES(?,?,?,?)', ['claims', 'k_pham_xuan_va', JSON.stringify({ h, s: salt, n: 'Pham Xuan Va' }), Date.now()]);
  await db.run('INSERT INTO docs(coll,id,data,updated_at) VALUES(?,?,?,?)', ['claims', 'k_le_van_b', JSON.stringify({ h, s: salt, n: 'Le Van B' }), Date.now()]);
  const J = { 'Content-Type': 'application/json' };
  const login = body => fetch(base + '/api/admin/login', { method: 'POST', headers: J, body: JSON.stringify(body) });
  try {
    assert.ok((await (await fetch(base + '/api/config')).json()).adminNames.includes('Pham Xuan Va'));
    assert.equal((await login({ name: 'Pham Xuan Va', password: 'wrong' })).status, 401);
    assert.equal((await login({ name: 'Le Van B', password: 'mypw' })).status, 401);           // right password, not an admin
    const r = await (await login({ name: 'Phạm Xuân Va', password: 'mypw' })).json();
    assert.match(r.token, /^u\./); assert.ok(!r.token.includes('adm'));
    assert.equal((await (await fetch(base + '/api/me', { headers: { 'x-admin-key': r.token } })).json()).admin, true);
    const put = await fetch(base + '/api/admin/roster/rows', { method: 'PUT', headers: { ...J, 'x-admin-key': r.token }, body: JSON.stringify({ base: null, rows: [{ floor: '8', num: '1', name: 'A' }] }) });
    assert.equal(put.status, 200);
    const forged = 'u.' + Buffer.from('Le Van B').toString('base64url') + '.' + r.token.split('.')[2];
    assert.equal((await (await fetch(base + '/api/me', { headers: { 'x-admin-key': forged } })).json()).admin, false);
  } finally { srv.close(); }
});

test('admin password set in the app: ADMIN_KEY stops opening the admin, a new password ends old sign-ins, 5 wrong = wait', async () => {
  process.env.ADMIN_KEY = 'adm'; process.env.DB_FILE = ':memory:';
  const db = await openDb(), srv = makeApp(db).listen(0), base = `http://127.0.0.1:${srv.address().port}`;
  const J = { 'Content-Type': 'application/json' };
  const login = key => fetch(base + '/api/admin/login', { method: 'POST', headers: J, body: JSON.stringify({ key }) });
  const me = async k => (await (await fetch(base + '/api/me', { headers: { 'x-admin-key': k } })).json()).admin;
  const setPw = (k, password) => fetch(base + '/api/admin/password', { method: 'POST', headers: { ...J, 'x-admin-key': k }, body: JSON.stringify({ password }) });
  try {
    assert.equal(await me('adm'), true);                                   // before: ADMIN_KEY is the password
    assert.equal((await setPw('nope', 'test-pass-123')).status, 403);
    assert.equal((await setPw('adm', '123')).status, 400);                 // too short
    const t1 = (await (await setPw('adm', 'test-pass-123')).json()).token;
    assert.equal(await me('adm'), false);                                  // ADMIN_KEY no longer opens the admin
    assert.equal((await login('adm')).status, 401);
    assert.equal(await me(t1), true);
    const t2 = (await (await login('test-pass-123')).json()).token;
    assert.equal(await me(t2), true);
    const row = await db.get("SELECT v FROM settings WHERE k='admin_pw'");
    assert.ok(!row.v.includes('test-pass'));                                    // only a hash is kept
    await setPw(t2, 'another pw');
    assert.equal(await me(t2), false);                                     // the old sign-in is over
    for (let i = 0; i < 5; i++) await login('wrong');
    assert.equal((await login('another pw')).status, 429);                 // 5 wrong: wait a minute
  } finally { srv.close(); }
});
