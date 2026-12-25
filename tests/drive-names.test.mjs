import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FOLDERS, INBOX, ORIGINALS, READABLE, ROOT_NAME, SHEET_NAME, plainDash } from '../src/logic/drive-names.ts';
import { columns } from '../src/logic/external-record.ts';
// 这份名单和 Gemini 助手约定好，不能改。测试失败代表有人改了名字，两边会对不上。
const agreed = ['00 - Inbox', '01 - Tops', '02 - Bottoms', '03 - Dresses', '04 - Outerwear', '05 - Shoes', '06 - Bags', '07 - Hats', '08 - Eyewear', '09 - Accessories', '10 - Socks', '11 - Wishlist', '12 - Original Photos', '13 - My Outfits', '14 - My Avatar', '15 - Virtual Try-On'];
test('fixed names match the agreed list character by character', () => {
  assert.equal(ROOT_NAME, 'YIJIAN - Digital Wardrobe'); assert.equal(SHEET_NAME, 'Wardrobe Database'); assert.deepEqual([...FOLDERS], agreed);
  assert.equal(INBOX, agreed[0]); assert.equal(ORIGINALS, agreed[12]); assert.deepEqual([...READABLE], agreed.slice(0, 13));
  assert.deepEqual([...columns], ['Unique ID', 'Item ID', 'Item Name (CN)', 'Item Name (EN)', 'Category', 'Subcategory', 'Sleeve Length', 'Garment Length', 'Primary Color', 'Secondary Color', 'Pattern', 'Style', 'Occasion', 'Season', 'Brand', 'Material', 'Size', 'Item Status', 'Approval Status', 'Processed Image File Name', 'Original Image File Name', 'Target Folder', 'Created Date', 'Last Updated']);
});
test('old long-dash names count as the same folder', () => { for (const n of [ROOT_NAME, ...agreed]) assert.equal(plainDash(n.replace('-', '—')), n); });
test('no other source file writes folder names by hand, and no test folder is shipped', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
  for (const f of walk('src').filter(f => /\.tsx?$/.test(f) && !f.endsWith('drive-names.ts'))) { const t = readFileSync(f, 'utf8'); assert.doesNotMatch(t, /\d\d [-—] (Inbox|Tops|Original Photos)|YIJIAN [-—] Digital|YIJIAN-TEST/, f); }
});
test('no client secret or key anywhere in the source', () => {
  const t = readFileSync('src/logic/site-config.ts', 'utf8'); assert.doesNotMatch(t, /GOCSPX|AIza/); assert.match(t, /GOOGLE_CLIENT_ID = '([\w-]+\.apps\.googleusercontent\.com)?'/);
});
