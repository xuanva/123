// Builds the seat finder pages from the game pages: public/finder.html (English, from index.html) and
// public/tim-cho.html (Vietnamese, from vi.html). Run after build-vi: npm run build
// The game stays as designed; the finder page only adds the seating sheet (/api/roster.js) and finder.js,
// and two hooks: the sheet fills the seats before the people list is made, and its change log replaces SEAT_NEWS.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = [['index.html', 'finder.html', 'WHVN Smap · Seat finder'], ['vi.html', 'tim-cho.html', 'WHVN Smap · Tìm chỗ ngồi']];

export function buildFinder(s, title) {
  const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error('hook not found once: ' + a.slice(0, 50)); s = s.replace(a, b); };
  swap('const PEOPLE=SEATS.filter(s=>s.name);', 'if(window.FINDER)FINDER.apply(SEATS);const PEOPLE=SEATS.filter(s=>s.name);');
  swap('const SEAT_NEWS=[', 'const SEAT_NEWS=(window.ROSTER&&ROSTER.news&&ROSTER.news.length)?ROSTER.news.slice():[');
  s = s.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  const body = s.indexOf('<body'), first = s.indexOf('<script>', body);
  s = s.slice(0, first) + '<script src="/api/roster.js"></script>\n<script src="finder-teams.js"></script>\n<script src="finder.js"></script>\n<script src="finder-search.js"></script>\n<script src="finder-look.js"></script>\n' + s.slice(first);
  const re = /<script>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(s))) acorn.parse(m[1], { ecmaVersion: 'latest' });
  return s;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  for (const [src, out, title] of PAGES) {
    fs.writeFileSync(path.join(root, 'public', out), buildFinder(fs.readFileSync(path.join(root, 'public', src), 'utf8'), title));
    console.log('public/' + out);
  }
}
export { PAGES };
