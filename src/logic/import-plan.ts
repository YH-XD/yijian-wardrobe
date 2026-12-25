import { exactFile, mappedType, validate, type RecordRow } from './external-record.ts';
import { INBOX, ORIGINALS } from './drive-names.ts';

export interface Plan { fresh: { row: RecordRow; type: string }[]; known: number; stuck: { name: string; why: string }[] }
export const rowName = (r: RecordRow) => r['Item Name (CN)'] || r['Item Name (EN)'] || '没有名字的衣服';
const low = (r: RecordRow, k: 'Unique ID' | 'Item ID') => r[k].toLowerCase();

/** Gemini 有时把同一件记两行：编号、图片、状态都一样就是同一件，只留第一行 */
const sameItem = (r: RecordRow) => (['Item ID', 'Processed Image File Name', 'Original Image File Name', 'Item Status', 'Approval Status'] as const).map(k => r[k].trim().toLowerCase()).join('\n');

/** 把资料表分成三堆：新的、已经有的、有问题的。一件有问题只影响它自己。 */
export function plan(all: RecordRow[], files: { name: string; md5Checksum?: string }[], owned: { uniqueId: string; itemId: string }[], types: Record<string, { cat: string }>, from: 'drive' | 'files' = 'drive'): Plan {
  const out: Plan = { fresh: [], known: 0, stuck: [] };
  const met = new Set<string>(), rows = all.filter(r => { const k = sameItem(r); if (r['Item ID'] && met.has(k)) return false; met.add(k); return true; });
  const uid = new Set(owned.map(o => o.uniqueId.toLowerCase())), iid = new Set(owned.map(o => o.itemId.toLowerCase()));
  const count = (k: 'Unique ID' | 'Item ID') => { const m = new Map<string, number>(); for (const r of rows) m.set(low(r, k), (m.get(low(r, k)) ?? 0) + 1); return m; };
  const nu = count('Unique ID'), ni = count('Item ID');
  const missing = (what: string, name: string, where: string) => from === 'drive'
    ? `找不到${what}。请到 Google Drive 的“${where}”看看有没有 ${name}；没有的话，请让 Gemini 再存一次。`
    : `找不到${what}。请把 ${name} 也一起选进来。`;
  for (const row of rows) {
    if (uid.has(low(row, 'Unique ID')) || iid.has(low(row, 'Item ID'))) { out.known++; continue; }
    let why = validate(row);
    if (!why && (nu.get(low(row, 'Unique ID'))! > 1 || ni.get(low(row, 'Item ID'))! > 1)) why = '资料表里有两行用了同一个编号，不知道该用哪一行。请打开 Wardrobe Database，删掉重复的那一行，再回来读取。';
    if (!why) try {
      const png = row['Processed Image File Name'], org = row['Original Image File Name'];
      if (!exactFile(files, png)) why = missing('修好的图', png, INBOX);
      else if (org && !exactFile(files, org)) why = missing('原来的照片', org, ORIGINALS);
    } catch (e) { why = (e as Error).message; }
    if (why) out.stuck.push({ name: rowName(row), why }); else out.fresh.push({ row, type: mappedType(row, types) });
  }
  return out;
}
