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
test('photo and Gemini are two equal choices; no automatic upload', () => {
  const add = readFileSync(new URL('../src/pages/add.tsx', import.meta.url), 'utf8');
  const imp = readFileSync(new URL('../src/pages/external.tsx', import.meta.url), 'utf8');
  for (const s of [add, imp]) assert.match(s, /href=\{GEMINI_GEM_URL\} target="_blank" rel="noopener noreferrer"/);
  const at = ['<h2>直接拍照</h2>', '<h2>Gemini 修图</h2>', '1. 打开 Gemini 修图', '2. 从 Google Drive 读取'].map(s => add.indexOf(s));
  assert.ok(at.every(i => i > 0)); assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.ok(add.indexOf('先点输入框旁边的“任务”，再上传衣服') > at[1] && add.indexOf('用“对话”会存两份') < at[2], 'the Task-mode reminder comes before the Gemini button');
  assert.doesNotMatch(add, /showBasic|普通拍照上传/);
});
