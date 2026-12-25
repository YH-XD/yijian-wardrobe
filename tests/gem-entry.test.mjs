import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GEMINI_GEM_URL } from '../src/logic/ai-provider.ts';
test('shared Gem is the owner-supplied HTTPS link', () => {
  const u = new URL(GEMINI_GEM_URL);
  assert.equal(u.origin, 'https://gemini.google.com');
  assert.equal(u.pathname, '/customize/skills/d/1PBGXBT-lQRplaZyvxPUJ3oj_KddXIYtl');
  assert.equal(u.searchParams.get('usp'), 'sharing');
});
test('both routes link externally, no automatic photo upload; ordinary photo entry follows Gem', () => {
  const add = readFileSync(new URL('../src/pages/add.tsx', import.meta.url), 'utf8');
  const imp = readFileSync(new URL('../src/pages/external.tsx', import.meta.url), 'utf8');
  for (const s of [add, imp]) assert.match(s, /href=\{GEMINI_GEM_URL\} target="_blank" rel="noopener noreferrer"/);
  assert.ok(add.indexOf('前往 Gemini 智能修整') < add.indexOf('导入 / 读取 Google Drive'));
  assert.ok(add.indexOf('导入 / 读取 Google Drive') < add.indexOf('普通拍照上传'));
  assert.match(add, /\(showBasic \|\| Q.length > 0\) &&/);
});
