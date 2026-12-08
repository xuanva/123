// Builds public/vi.html (Vietnamese) from the design page public/index.html (English) and the dictionary i18n/vi.json.
//   node scripts/build-vi.mjs            → write public/vi.html
//   node scripts/build-vi.mjs --list     → also write i18n/untranslated.txt (visible English text with no translation yet)
// Only user-visible text is replaced: JS string literals / template text, HTML text and placeholder/title attributes.
// A string that the code also compares or uses as a key elsewhere is left in English, so game logic never changes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'public/index.html'), OUT = path.join(root, 'public/vi.html');
const DICT = JSON.parse(fs.readFileSync(path.join(root, 'i18n/vi.json'), 'utf8'));

const NOT_TEXT_CALL = /^(getElementById|querySelector|querySelectorAll|addEventListener|add|remove|toggle|contains|getItem|setItem|removeItem|includes|indexOf|startsWith|endsWith|createElement|getContext|setAttribute|closest|split|join|replace|match|test|use|doc|collection|padStart|fill)$/;

/** every place in the page that holds visible text: {start, end, text, kind, quote} */
export function segments(s) {
  const segs = [], scripts = [];
  const re = /<script>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(s))) {
    const base = m.index + '<script>'.length, code = m[1];
    scripts.push([base, base + code.length]);
    const ast = acorn.parse(code, { ecmaVersion: 'latest' });
    walk.fullAncestor(ast, (node, anc) => {
      const p = anc[anc.length - 2];
      if (node.type === 'Literal' && typeof node.value === 'string' && p) {
        if (p.type === 'BinaryExpression' || p.type === 'SwitchCase' || (p.type === 'Property' && p.key === node) || (p.type === 'MemberExpression' && p.property === node)) return;
        if (p.type === 'CallExpression' && p.callee.type === 'MemberExpression' && NOT_TEXT_CALL.test(p.callee.property.name || '')) return;
        segs.push({ start: base + node.start + 1, end: base + node.end - 1, text: code.slice(node.start + 1, node.end - 1), kind: 'js', quote: code[node.start] });
      } else if (node.type === 'TemplateElement') {
        segs.push({ start: base + node.start, end: base + node.end, text: node.value.raw, kind: 'tpl' });
      }
    });
  }
  const bodyStart = s.indexOf('<body'), firstScript = s.indexOf('<script>', bodyStart);
  const html = s.slice(bodyStart, firstScript);
  const tre = />([^<>]*[A-Za-z]{2,}[^<>]*)</g;
  while ((m = tre.exec(html))) { const st = bodyStart + m.index + 1; segs.push({ start: st, end: st + m[1].length, text: m[1], kind: 'html' }); }
  const are = /\b(placeholder|title|aria-label)="([^"]*[A-Za-z]{2,}[^"]*)"/g;
  while ((m = are.exec(html))) { const st = bodyStart + m.index + m[0].indexOf('"') + 1; segs.push({ start: st, end: st + m[2].length, text: m[2], kind: 'attr' }); }
  const t0 = s.indexOf('<title>') + 7; segs.push({ start: t0, end: s.indexOf('</title>'), text: s.slice(t0, s.indexOf('</title>')), kind: 'html' });
  return { segs: segs.sort((a, b) => a.start - b.start), scripts };
}

const count = (s, sub) => { let n = 0, i = -1; while ((i = s.indexOf(sub, i + 1)) >= 0) n++; return n; };

export function build(s, dict = DICT) {
  const { segs } = segments(s);
  // literals the code uses in more places than we would translate (comparisons, keys…): keep them in English
  const perText = new Map();
  for (const g of segs) if (g.kind === 'js') perText.set(g.quote + g.text + g.quote, (perText.get(g.quote + g.text + g.quote) || 0) + 1);
  const unsafe = new Set([...perText].filter(([lit, n]) => count(s, lit) > n).map(([lit]) => lit.slice(1, -1)));
  let out = s, used = 0, kept = [];
  for (const g of [...segs].reverse()) {
    let v = dict[g.text];
    if (v == null || v === g.text) continue;
    if (g.kind === 'js') {
      if (unsafe.has(g.text)) { kept.push(g.text); continue; }
      v = v.replace(/\\/g, '\u0000').replace(/\u0000(?=[\\'"n])/g, '\\').replace(/\u0000/g, '\\\\')   // keep escapes we wrote
           .replace(new RegExp('(?<!\\\\)' + g.quote, 'g'), '\\' + g.quote).replace(/\n/g, '\\n');
    } else if (g.kind === 'tpl') {
      if (/`/.test(v) || (v.includes('${') && !g.text.includes('${'))) { kept.push(g.text); continue; }
    }
    out = out.slice(0, g.start) + v + out.slice(g.end); used++;
  }
  out = out.replace('<html lang="en">', '<html lang="vi">');
  // the result must still be valid JavaScript
  const re = /<script>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(out))) acorn.parse(m[1], { ecmaVersion: 'latest' });
  return { out, used, kept, segs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const s = fs.readFileSync(SRC, 'utf8');
  const { out, used, kept, segs } = build(s);
  fs.writeFileSync(OUT, out);
  console.log(`public/vi.html: ${used} texts translated, ${kept.length} kept in English (used by the code)`);
  if (process.argv.includes('--list')) {
    const miss = [...new Set(segs.map(g => g.text))].filter(t => !(t in DICT) && /[a-z]{3,} [a-z]{3,}/i.test(t.replace(/<[^>]*>/g, ' ')));
    fs.writeFileSync(path.join(root, 'i18n/untranslated.txt'), miss.join('\n') + '\n');
    console.log(`i18n/untranslated.txt: ${miss.length} texts`);
  }
}
