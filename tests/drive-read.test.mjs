import test from 'node:test';
import assert from 'node:assert/strict';
import { columns, records } from '../src/logic/external-record.ts';
import { authorize, DriveError, EXPLAIN, findRoots, parseFolder, scanDrive } from '../src/logic/drive-import.ts';
import { plan } from '../src/logic/import-plan.ts';
import { TYPES } from '../src/logic/taxonomy.ts';
const DIR = 'application/vnd.google-apps.folder', SHEET = 'application/vnd.google-apps.spreadsheet';
const item = (n, p = {}) => { const id = `YJ-TOP-TSHIRT-BLUE-20260101-00${n}`; return Object.assign(Object.fromEntries(columns.map(k => [k, ''])), { 'Unique ID': `12345678-1234-4321-9234-12345678900${n}`, 'Item ID': id, 'Item Name (CN)': '衣服' + n, Category: 'Tops', Subcategory: 'T-Shirt', 'Item Status': 'Owned', 'Approval Status': 'Approved', 'Processed Image File Name': id + '.png', 'Original Image File Name': id + '-ORIGINAL.jpg' }, p); };
const csv = rows => [columns.join(','), ...rows.map(r => columns.map(k => '"' + r[k].replaceAll('"', '""') + '"').join(','))].join('\r\n');
const pics = r => [{ name: r['Processed Image File Name'] }, { name: r['Original Image File Name'] }];
/** a tiny pretend Drive: {id: {name, type, in, body}} */
async function withDrive(tree, run, fail) {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, o) => {
    const u = new URL(url), q = u.searchParams.get('q'); calls.push([o?.method ?? 'GET', u.pathname, q]); const f = fail?.(u, calls.length); if (f) return f instanceof Error ? Promise.reject(f) : f;
    const j = x => new Response(JSON.stringify(x)), out = ([id, x]) => ({ id, name: x.name, mimeType: x.type, createdTime: x.at, trashed: !!x.trashed });
    if (u.pathname.endsWith('/files')) { const p = q.match(/^'([\w-]+)' in parents/)?.[1]; if (p) return j({ files: Object.entries(tree).filter(([, x]) => x.in === p && !x.trashed).map(out) }); assert.match(q, /'me' in owners/); assert.match(q, /trashed = false/); const names = [...q.matchAll(/name = '([^']+)'/g)].map(m => m[1]); return j({ files: Object.entries(tree).filter(([, x]) => names.includes(x.name) && !x.trashed).map(out) }); }
    const m = u.pathname.match(/\/files\/([\w-]+)(\/export)?$/), x = tree[m[1]]; if (!x) return new Response('', { status: 404 }); return m[2] || u.searchParams.get('alt') ? new Response(x.body) : j(out([m[1], x]));
  };
  try { const r = await run(calls); assert.ok(calls.every(c => c[0] === 'GET'), 'only reads'); return r; } finally { globalThis.fetch = real; }
}
const R = 'root0000001', a = item(1);
const tree = (dash = '-') => ({ [R]: { name: `YIJIAN ${dash} Digital Wardrobe`, type: DIR, at: '2026-12-25T01:00:00Z' }, s: { name: 'Wardrobe Database', type: SHEET, in: R, body: csv([a]) }, i: { name: `00 ${dash} Inbox`, type: DIR, in: R }, o: { name: `12 ${dash} Original Photos`, type: DIR, in: R }, me: { name: `14 ${dash} My Avatar`, type: DIR, in: R }, face: { name: 'face.jpg', type: 'image/jpeg', in: 'me' }, p1: { name: pics(a)[0].name, type: 'image/png', in: 'i', body: 'png' }, p2: { name: pics(a)[1].name, type: 'image/jpeg', in: 'o', body: 'jpg' } });
const code = c => e => e instanceof DriveError && e.code === c && e.message.includes(EXPLAIN[c][1]);
for (const dash of ['-', '—']) test(`finds the folder and reads it (${dash}), never opens personal photo folders`, () => withDrive(tree(dash), async calls => {
  const f = await findRoots('t'); assert.equal(f.length, 1); const d = await scanDrive('t', f[0].id); assert.deepEqual(d.files.map(x => x.id).sort(), ['p1', 'p2']); assert.equal(records(d.csv).length, 1); assert.ok(!calls.some(c => c[2]?.includes("'me' in parents")));
}));
test('no folder, folder in the bin, or a similar name → nothing found', () => withDrive({ x: { name: 'YIJIAN - Digital Wardrobe', type: DIR, trashed: true }, y: { name: 'YIJIAN-TEST-GEMINI', type: DIR } }, async () => assert.deepEqual(await findRoots('t'), [])));
test('two folders with the same name are both returned, newest first, with their dates', () => withDrive({ old0000001: { name: 'YIJIAN - Digital Wardrobe', type: DIR, at: '2026-12-01T00:00:00Z' }, new0000001: { name: 'YIJIAN - Digital Wardrobe', type: DIR, at: '2026-12-20T00:00:00Z' } }, async () => assert.deepEqual((await findRoots('t')).map(r => [r.id, r.createdTime]), [['new0000001', '2026-12-20T00:00:00Z'], ['old0000001', '2026-12-01T00:00:00Z']])));
test('duplicate inner folders are read together', () => withDrive({ ...tree(), i2: { name: '00 - Inbox', type: DIR, in: R }, p3: { name: 'more.png', type: 'image/png', in: 'i2' } }, async () => assert.equal((await scanDrive('t', R)).files.length, 3)));
test('missing or doubled database, deleted folder', async () => {
  const t = tree(); delete t.s; await withDrive(t, () => assert.rejects(scanDrive('t', R), code('nosheet')));
  await withDrive({ ...tree(), s2: { name: 'Wardrobe Database', type: SHEET, in: R } }, () => assert.rejects(scanDrive('t', R), code('manysheets')));
  await withDrive({}, () => assert.rejects(scanDrive('t', R), code('gone')));
  const b = tree(); b[R].trashed = true; await withDrive(b, () => assert.rejects(scanDrive('t', R), code('gone')));
});
test('expired login, lost network, no access, quota, API not enabled', async () => {
  for (const [res, c] of [[() => new Response('', { status: 401 }), 'expired'], [() => new TypeError('Failed to fetch'), 'offline'], [() => new Response('{}', { status: 403 }), 'forbidden'], [() => new Response('{"reason":"rateLimitExceeded"}', { status: 403 }), 'busy'], [() => new Response('', { status: 429 }), 'busy'], [() => new Response('{"reason":"accessNotConfigured"}', { status: 403 }), 'setup'], [() => new Response('', { status: 500 }), 'other']]) await withDrive(tree(), () => assert.rejects(scanDrive('t', R), code(c)), res);
});
test('login expiring halfway through the pictures fails that picture only', () => withDrive(tree(), async () => { const d = await scanDrive('t', R); await assert.rejects(d.download(d.files.find(f => f.id === 'p1')), code('expired')); assert.equal(await (await d.download(d.files.find(f => f.id === 'p2'))).text(), 'jpg'); }, u => u.pathname.endsWith('/p1') && new Response('', { status: 401 })));
test('refusing, closing the window, or leaving the box unticked', async () => {
  const id = 'x.apps.googleusercontent.com', scope = 'https://www.googleapis.com/auth/drive.readonly', had = globalThis.window;
  const go = act => { globalThis.window = { google: { accounts: { oauth2: { initTokenClient: c => ({ requestAccessToken: () => act(c) }) } } } }; return authorize(id); };
  try {
    await assert.rejects(go(c => c.callback({ error: 'access_denied' })), code('denied')); await assert.rejects(go(c => c.callback({ access_token: 'k', scope: 'openid' })), code('denied')); await assert.rejects(go(c => c.error_callback({ type: 'popup_closed' })), code('popup'));
    assert.equal(await go(c => c.callback({ access_token: 'k', scope })), 'k'); await assert.rejects(authorize(''), code('setup'));
  } finally { globalThis.window = had; }
});
test('a wrong link says so in plain words', () => { for (const l of ['hello', 'https://evil.test/drive/folders/FAKEfolder123', 'https://drive.google.com/file/d/abc']) assert.throws(() => parseFolder(l), code('link')); });
test('every message is plain Chinese with a next step', () => { for (const [t, n] of Object.values(EXPLAIN)) { assert.match(t, /[\u4e00-\u9fff]/); assert.match(n, /请|可以/); assert.doesNotMatch(t + n, /OAuth|API|token|origin|ID/i); } });

test('one bad item never blocks the others', () => {
  const rows = [item(1), item(2, { 'Approval Status': 'Pending' }), item(3), item(4), item(5), item(6, { 'Unique ID': item(5)['Unique ID'] }), item(7, { Category: 'Accessories', Subcategory: 'Ring' }), item(8)];
  const files = [1, 5, 6, 7, 8].flatMap(n => pics(rows[n - 1])).concat(pics(rows[2])[1], pics(rows[3])[0], pics(rows[1]));
  const p = plan(rows, files, [{ uniqueId: rows[7]['Unique ID'].toUpperCase(), itemId: 'x' }], TYPES);
  assert.deepEqual(p.fresh.map(f => [f.row['Item Name (CN)'], f.type]), [['衣服1', 'tee'], ['衣服7', '']]); assert.equal(p.known, 1);
  assert.deepEqual(p.stuck.map(s => s.name), ['衣服2', '衣服3', '衣服4', '衣服5', '衣服6']);
  const why = Object.fromEntries(p.stuck.map(s => [s.name, s.why])); assert.match(why['衣服2'], /还没确认满意/); assert.match(why['衣服3'], /找不到修好的图.*00 - Inbox/); assert.match(why['衣服4'], /找不到原来的照片.*12 - Original Photos/); assert.match(why['衣服5'], /同一个编号/);
});
test('reading again after import finds nothing new', () => { const p = plan([a], pics(a), [{ uniqueId: a['Unique ID'], itemId: a['Item ID'] }], TYPES); assert.deepEqual([p.fresh.length, p.known, p.stuck.length], [0, 1, 0]); });
test('the same picture saved twice is used once, and the same item recorded twice is offered once', () => {
  const b = item(2), twice = [...pics(a), ...pics(a)].map((f, i) => ({ ...f, md5Checksum: 'm' + i % 2 })), again = { ...a, 'Unique ID': b['Unique ID'], 'Last Updated': '2026-12-26' };
  const p = plan([a, again, b], [...twice, ...pics(b)], [], TYPES); assert.deepEqual(p.fresh.map(f => f.row['Unique ID']), [a['Unique ID'], b['Unique ID']]); assert.equal(p.stuck.length, 0);
  assert.equal(plan([a, again], twice, [{ uniqueId: a['Unique ID'], itemId: a['Item ID'] }], TYPES).known, 1);
});
test('same name but different content, or a changed status, still asks the user', () => {
  const f = pics(a), p = plan([a], [{ ...f[0], md5Checksum: 'x' }, { ...f[0], md5Checksum: 'y' }, f[1]], [], TYPES); assert.match(p.stuck[0].why, /内容不一样/);
  assert.equal(plan([a, { ...a, 'Item Status': 'Wishlist' }], f, [], TYPES).fresh.length, 0);
});
test('two pictures with one name are reported for that item only', () => { const b = item(2), p = plan([a, b], [...pics(a), pics(a)[0], ...pics(b)], [], TYPES); assert.equal(p.fresh.length, 1); assert.match(p.stuck[0].why, /同名/); });
