import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from '../scripts/build-vi.mjs';

const en = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const vi = fs.readFileSync(new URL('../public/vi.html', import.meta.url), 'utf8');

test('vi.html is up to date with index.html + i18n/vi.json (run: npm run build:vi)', () => {
  assert.equal(build(en).out, vi);
});

test('vi.html is Vietnamese, both pages load the EN/VI switch', () => {
  assert.match(vi, /<html lang="vi">/);
  for (const page of [en, vi]) {
    assert.ok(page.includes('<script src="claude-shim.js"></script>\n<script src="lang.js"></script>'));
  }
  for (const t of ['Vào văn phòng', 'Tham quan (khách)', 'Nhiệm vụ']) assert.ok(vi.includes(t), t);
});

test('game keys stay in English so the logic does not change', () => {
  // area names are compared in quest code: they must not be translated
  assert.ok(vi.includes("'Reception'"));
});
