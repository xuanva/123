import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../server/db.js';
import { makeApp } from '../server/app.js';
import { writeXlsx, readXlsx } from '../server/xlsx.js';
import { parseRoster, readRoster, downloadUrls, checkLink, diffRoster, floorId, refreshRoster, fetchXlsx } from '../server/roster.js';
import { buildFinder, PAGES } from '../scripts/build-finder.mjs';

const sheet = rows => writeXlsx([['Tầng', 'Số ghế', 'Họ và tên', 'Dự án', 'Nhãn', 'Ghi chú'], ...rows]);

test('xlsx: write then read back (Vietnamese, symbols)', () => {
  const s = readXlsx(writeXlsx([['a', 'b'], ['Nguyễn & <Ánh>', '']]));
  assert.deepEqual(s[0].rows, [['a', 'b'], ['Nguyễn & <Ánh>']]);
});

test('sheet: header found by name, floors and seat numbers normalised, tags, interns, bad rows reported', () => {
  const r = readRoster(writeXlsx([['Sơ đồ chỗ ngồi 12/2026'], [], ['STT', 'Tầng', 'Số ghế', 'Họ tên', 'Dự án', 'Nhãn'],
    ['1', 'Tầng 8', '031', 'Le Van A', 'MVR', 'Mới, MEP'], ['2', '3a', '5', 'TTS. Tran B', '', ''], ['3', '8', '31', 'Dup', '', ''], ['4', '', '7', 'No floor', '', '']]));
  assert.deepEqual(r.rows, [{ floor: '8', num: '31', name: 'Le Van A', proj: 'MVR', tags: ['n', 'm'], note: '' },
    { floor: '3A', num: '5', name: 'Tran B', proj: '', tags: ['i'], note: '' }]);
  assert.equal(r.warnings.length, 2);
  assert.equal(floorId('B1'), 'B1'); assert.equal(floorId('Floor 08'), '8');
  assert.throws(() => parseRoster([{ name: 'x', rows: [['a', 'b']] }]), /Tầng/);
  assert.throws(() => readRoster(Buffer.from('<html>')), /không phải file Excel/);
});

test('OneDrive / SharePoint links only, turned into download addresses', () => {
  assert.throws(() => checkLink('https://evil.example.com/x.xlsx'));
  assert.throws(() => checkLink('http://contoso.sharepoint.com/x'));
  const u = downloadUrls('https://contoso.sharepoint.com/:x:/g/personal/a/EaBc?e=xyz');
  assert.match(u[0], /e=xyz&download=1$/);
  assert.match(u[1], /^https:\/\/api\.onedrive\.com\/v1\.0\/shares\/u!aHR0cHM6/);
});

test('changes: new, moved, left', () => {
  const items = diffRoster([{ floor: '8', num: '1', name: 'A' }, { floor: '8', num: '2', name: 'B' }],
    [{ floor: '8', num: '3', name: 'A' }, { floor: '3A', num: '1', name: 'C' }]);
  assert.deepEqual(items.map(i => i.t + ':' + i.name), ['move:A', 'new:C', 'left:B']);
});

test('link that opens a web page instead of the file: clear error', async () => {
  const fake = async () => new Response('<html>sign in</html>', { status: 200 });
  await assert.rejects(fetchXlsx('https://1drv.ms/x/s!abc', fake), /Bất kỳ ai có link|Anyone/);
});

test('seat finder API: admin sets the link, pages get the sheet and what changed', async () => {
  process.env.ADMIN_KEY = 'adm'; process.env.DB_FILE = ':memory:';
  const db = await openDb(), srv = makeApp(db).listen(0), base = `http://127.0.0.1:${srv.address().port}`;
  let file = sheet([['8', '1', 'Anh A', 'P1', '', ''], ['8', '2', 'Binh B', '', '', '']]), calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, o) => String(url).startsWith(base) ? realFetch(url, o)
    : (calls++, Promise.resolve(new Response(file, { status: 200 })));   // "OneDrive"
  try {
    const A = { 'x-admin-key': 'adm', 'Content-Type': 'application/json' };
    assert.equal((await realFetch(base + '/api/admin/roster')).status, 403);
    assert.equal((await realFetch(base + '/api/admin/roster', { method: 'PUT', headers: A, body: JSON.stringify({ link: 'https://x.com/a' }) })).status, 400);
    const put = await (await realFetch(base + '/api/admin/roster', { method: 'PUT', headers: A, body: JSON.stringify({ link: 'https://contoso.sharepoint.com/:x:/g/a?e=1' }) })).json();
    assert.equal(put.changed, true); assert.deepEqual(put.items, []);           // first import is not news
    const js = await (await realFetch(base + '/api/roster.js')).text();
    assert.match(js, /^window\.ROSTER=\{.*"Anh A".*\};$/);
    const v = (await (await realFetch(base + '/api/roster')).json()).v;
    assert.deepEqual(await (await realFetch(base + '/api/roster?v=' + v)).json(), { v });   // nothing new: tiny answer
    // the admin edits the file: B moves, C arrives
    file = sheet([['8', '1', 'Anh A', 'P1', '', ''], ['8', '5', 'Binh B', '', '', ''], ['3A', '2', 'Chi C', '', 'Mới', '']]);
    const before = calls;
    await realFetch(base + '/api/roster');                                         // read less than a minute ago: no new read
    assert.equal(calls, before);
    const r = await (await realFetch(base + '/api/admin/roster/refresh', { method: 'POST', headers: A })).json();
    assert.deepEqual(r.items.map(i => i.t + ':' + i.name), ['move:Binh B', 'new:Chi C']);
    const now = await (await realFetch(base + '/api/roster?v=' + v)).json();
    assert.equal(now.rows.length, 3); assert.equal(now.news.length, 1);
    // a broken file keeps the last good seating and shows the error to the admin
    file = Buffer.from('<html>login</html>');
    await realFetch(base + '/api/admin/roster/refresh', { method: 'POST', headers: A });
    const st = await (await realFetch(base + '/api/admin/roster', { headers: A })).json();
    assert.match(st.error, /web/); assert.equal(st.count, 3);
    // upload instead of a link, and the ready-to-fill template
    const up = await (await realFetch(base + '/api/admin/roster/upload', { method: 'POST', headers: { 'x-admin-key': 'adm' }, body: sheet([['8', '1', 'Anh A', '', '', '']]) })).json();
    assert.equal(up.changed, true);
    const tpl = await realFetch(base + '/api/admin/roster/template', { method: 'POST', headers: A, body: JSON.stringify({ seats: [{ floor: '8', num: '1', name: 'Anh A', tags: ['n'] }] }) });
    assert.deepEqual(readXlsx(Buffer.from(await tpl.arrayBuffer()))[0].rows[1], ['8', '1', 'Anh A', '', 'Mới']);
  } finally { globalThis.fetch = realFetch; srv.close(); }
});

test('refresh: one server reads the file at a time, at most once a minute', async () => {
  process.env.DB_FILE = ':memory:';
  const db = await openDb();
  await db.run("INSERT INTO settings(k,v) VALUES('roster_link','https://1drv.ms/x/s!a')");
  let n = 0; const f = async () => (n++, new Response(sheet([['8', '1', 'A', '', '', '']])));
  await Promise.all([refreshRoster(db, { fetchFn: f }), refreshRoster(db, { fetchFn: f }), refreshRoster(db, { fetchFn: f })]);
  assert.equal(n, 1);
});

test('finder pages are up to date (npm run build) and keep the game hooks', () => {
  for (const [src, out, title] of PAGES) {
    const page = fs.readFileSync(new URL('../public/' + out, import.meta.url), 'utf8');
    assert.equal(buildFinder(fs.readFileSync(new URL('../public/' + src, import.meta.url), 'utf8'), title), page, out);
    assert.ok(page.includes('<script src="/api/roster.js"></script>\n<script src="finder.js"></script>\n<script src="finder-search.js"></script>\n<script src="finder-look.js"></script>'));
  }
  new Function(fs.readFileSync(new URL('../public/finder.js', import.meta.url), 'utf8'));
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
