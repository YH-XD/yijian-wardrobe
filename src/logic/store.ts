import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { Cut, PhotoMap } from '../three/garment';
import { defaultBody, type BodyParams } from '../three/body';
import type { Fabric, Wear } from '../three/viewer';
import type { Color } from '../ai/pipeline';
import { measure, toCanvas } from '../ai/photo';
import { TYPES, type Cat } from './taxonomy';

export type Status = 'ok' | 'wash' | 'lent' | 'idle' | 'sell' | 'donate' | 'gone';
export const STATUS: Record<Status, string> = { ok: '可以穿', wash: '清洗中', lent: '借出去了', idle: '先收起来', sell: '想卖掉', donate: '想捐掉', gone: '已处理' };
export interface ExternalSource { uniqueId: string; itemId: string; fields: Record<string, string>; }
export interface Item { external?: ExternalSource; id: string; profile: string; closet: 'mine' | 'wish'; type: string; name: string; colors: Color[]; pattern: string; fabric: Fabric; seasons: string[]; styles: string[]; occasions: string[]; brand: string; price: number; boughtAt: string; status: Status; who?: string; fav: boolean; note: string; link: string; cut?: Cut; height?: number; vec?: number[]; createdAt: number; rev: number; hasBack?: boolean; demo?: boolean; sellPrice?: number }
export type Pickable = Pick<Item, 'type'>;
export interface Outfit { id: string; profile: string; name: string; items: string[]; tuck?: boolean; createdAt: number; fav?: boolean }
export interface Day { id: string; date: string; profile: string; items: string[]; event: string; note: string; worn: boolean }
export interface Profile { id: string; name: string; body: BodyParams; tone?: { season: string; warm: number; light: number }; figure?: string; faceRect?: number[]; size?: { shoulder?: number; bust?: number; waist?: number; hip?: number } }
export interface Idea { id: string; title: string; from: string; createdAt: number; code?: string; img?: boolean }
export interface Trip { id: string; place: string; from: string; to: string; items: string[]; done: string[]; plan: { date: string; items: string[]; lo: number; hi: number; rain: number }[]; extra: string[] }
export interface Settings { level: 1 | 2; profile: string; city: string; lat?: number; lon?: number; currency: string; tour: boolean; repeatDays: number; idleDays: number; agreed?: string[]; drive?: Record<string, { id: string; name: string }> }
interface State { ready: boolean; error: string; items: Item[]; outfits: Outfit[]; days: Day[]; profiles: Profile[]; ideas: Idea[]; trips: Trip[]; set: Settings; look: string[]; tuck: boolean }
export const S: State = { ready: false, error: '', items: [], outfits: [], days: [], profiles: [], ideas: [], trips: [], look: [], tuck: false, set: { level: 1, profile: 'me', city: '', currency: 'RM', tour: false, repeatDays: 7, idleDays: 60 } };
const subs = new Set<() => void>(); let ver = 0; export const bump = () => { ver++; Object.assign(S, { items: [...S.items], days: [...S.days], outfits: [...S.outfits], profiles: [...S.profiles], ideas: [...S.ideas], trips: [...S.trips] }); /* new lists, so anything computed from them is worked out again */ subs.forEach(f => f()); };
export function useStore() { const [, f] = useState(0), seen = ver; useLayoutEffect(() => { const g = () => f(ver); subs.add(g); if (ver !== seen) g(); return () => { subs.delete(g); }; }, []); return S; }

const NAME = 'yijian', TABLES = ['items', 'outfits', 'days', 'profiles', 'ideas', 'trips', 'kv', 'img'] as const; type Table = typeof TABLES[number];
let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= new Promise((r, j) => { const q = indexedDB.open(NAME, 1); q.onupgradeneeded = () => { for (const t of TABLES) q.result.createObjectStore(t); }; q.onsuccess = () => r(q.result); q.onerror = () => j(new Error('浏览器不允许保存资料，请关闭无痕模式再试')); }));
const tx = async <T,>(t: Table, m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); return new Promise<T>((r, j) => { const x = d.transaction(t, m), q = f(x.objectStore(t)); if (m === 'readonly') q.onsuccess = () => r(q.result); else x.oncomplete = () => r(q.result); x.onerror = x.onabort = () => j(new Error(x.error?.name === 'QuotaExceededError' ? '手机或电脑空间不足，保存失败。请先清理空间或导出备份' : '保存失败，请再试一次')); }); };
export const all = <T,>(t: Table) => tx<T[]>(t, 'readonly', s => s.getAll()); const put = (t: Table, k: string, v: unknown) => tx(t, 'readwrite', s => s.put(v, k)); const del = (t: Table, k: string) => tx(t, 'readwrite', s => s.delete(k));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; export const today = () => iso(new Date()); export const addDays = (s: string, n: number) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };

export async function boot() {
  try {
    const [items, outfits, days, profiles, ideas, trips, set] = await Promise.all([all<Item>('items'), all<Outfit>('outfits'), all<Day>('days'), all<Profile>('profiles'), all<Idea>('ideas'), all<Trip>('trips'), tx<any>('kv', 'readonly', s => s.get('set'))]);
    Object.assign(S, { items: items.sort((a, b) => b.createdAt - a.createdAt), outfits: outfits.sort((a, b) => b.createdAt - a.createdAt), days, profiles, ideas: ideas.sort((a, b) => b.createdAt - a.createdAt), trips }); if (set) S.set = { ...S.set, ...set };
    if (!profiles.length) await saveProfile({ id: 'me', name: '我', body: defaultBody('female') }); const l = await tx<any>('kv', 'readonly', s => s.get('look')); if (l) { S.look = l.items.filter((i: string) => S.items.some(x => x.id === i)); S.tuck = l.tuck; } navigator.storage?.persist?.().catch(() => { });
  } catch (e: any) { S.error = e.message; if (!S.profiles.length) S.profiles = [{ id: 'me', name: '我', body: defaultBody('female') }]; } S.ready = true; bump();
}
const upsert = <T extends { id: string }>(a: T[], v: T, front = true) => { const i = a.findIndex(x => x.id === v.id); if (i >= 0) a[i] = v; else front ? a.unshift(v) : a.push(v); };
export const saveSet = (p: Partial<Settings>) => { S.set = { ...S.set, ...p }; bump(); return put('kv', 'set', S.set); };
export const saveItem = async (i: Item) => { await put('items', i.id, i); upsert(S.items, { ...i }); bump(); };
/** Import images and metadata atomically, without modifying existing items. */
export async function saveExternalItem(i: Item, cut: Blob, thumb: Blob, original?: Blob): Promise<boolean> {
  const d = await db();
  const inserted = await new Promise<boolean>((resolve, reject) => {
    const t = d.transaction(['items', 'img'], 'readwrite'), items = t.objectStore('items'), images = t.objectStore('img');
    let added = false;
    const q = items.getAll();
    q.onsuccess = () => {
      const duplicate = (q.result as Item[]).some(x => x.id === i.id || (x.profile === i.profile && x.external && (x.external.uniqueId.toLowerCase() === i.external!.uniqueId.toLowerCase() || x.external.itemId.toLowerCase() === i.external!.itemId.toLowerCase())));
      if (duplicate) return;
      items.add(i, i.id); images.put(cut, 'cut:' + i.id); images.put(thumb, 'thumb:' + i.id);
      if (original) images.put(original, 'photo:' + i.id);
      added = true;
    };
    t.oncomplete = () => resolve(added);
    t.onerror = t.onabort = () => reject(new Error('入库失败，请检查浏览器储存空间后重试'));
  });
  if (inserted) { upsert(S.items, i); bump(); }
  return inserted;
}
export const saveOutfit = async (o: Outfit) => { await put('outfits', o.id, o); upsert(S.outfits, o); bump(); }; export const delOutfit = async (id: string) => { await del('outfits', id); S.outfits = S.outfits.filter(o => o.id !== id); bump(); };
export const saveDay = async (d: Day) => { if (!d.items.length && !d.event && !d.note) { await del('days', d.id); S.days = S.days.filter(x => x.id !== d.id); } else { await put('days', d.id, d); upsert(S.days, d); } bump(); };
export const saveProfile = async (p: Profile) => { upsert(S.profiles, p, false); bump(); await put('profiles', p.id, p); };
export const delProfile = async (id: string) => { for (const i of S.items.filter(i => i.profile === id)) await delItem(i.id); for (const o of S.outfits.filter(o => o.profile === id)) await delOutfit(o.id); for (const d of S.days.filter(d => d.profile === id)) { await del('days', d.id); } S.days = S.days.filter(d => d.profile !== id); await del('profiles', id); await delImg('face:' + id); await delImg('me:' + id); S.profiles = S.profiles.filter(p => p.id !== id); if (S.set.profile === id) await saveSet({ profile: S.profiles[0].id }); bump(); };
export const saveIdea = async (i: Idea) => { await put('ideas', i.id, i); upsert(S.ideas, i); bump(); }; export const delIdea = async (id: string) => { await del('ideas', id); await delImg('idea:' + id); S.ideas = S.ideas.filter(x => x.id !== id); bump(); };
export const saveTrip = async (t: Trip) => { await put('trips', t.id, t); upsert(S.trips, t); bump(); }; export const delTrip = async (id: string) => { await del('trips', id); S.trips = S.trips.filter(x => x.id !== id); bump(); };
export const setLook = (items: string[], tuck = S.tuck) => { S.look = items; S.tuck = tuck; bump(); put('kv', 'look', { items, tuck }).catch(() => { }); };
export async function delItem(id: string) { await del('items', id); for (const k of ['photo', 'cut', 'thumb', 'back']) await delImg(k + ':' + id); S.items = S.items.filter(i => i.id !== id); if (S.look.includes(id)) setLook(S.look.filter(x => x !== id)); wearCache.delete(id); for (const o of S.outfits.filter(o => o.items.includes(id))) { const n = o.items.filter(x => x !== id); if (n.length > 1) await saveOutfit({ ...o, items: n }); else await delOutfit(o.id); } bump(); }

// ---- images
const urls = new Map<string, string>();
/** people already read from their photo; gone as soon as the photo is replaced or deleted */
export const scenes = new Map<string, any>();
export const putImg = async (k: string, b: Blob) => { await put('img', k, b); scenes.delete(k); if (k.startsWith('face:')) await dropShots(); const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } };
export const getImg = (k: string) => tx<Blob | undefined>('img', 'readonly', s => s.get(k)); export const delImg = async (k: string) => { await del('img', k); scenes.delete(k); if (k.startsWith('face:')) await dropShots(); const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } };
export async function imgUrl(k: string) { const h = urls.get(k); if (h) return h; const b = await getImg(k); if (!b) return ''; const u = URL.createObjectURL(b); urls.set(k, u); return u; }
export function useImg(k: string | undefined, rev?: number) { const [u, s] = useState(k ? urls.get(k) ?? '' : ''); useEffect(() => { let on = true; if (k) imgUrl(k).then(x => on && s(x)).catch(() => { }); else s(''); return () => { on = false; }; }, [k, rev]); return u; }

// ---- derived
export const me = () => S.profiles.find(p => p.id === S.set.profile) ?? S.profiles[0]; export const byId = (id: string) => S.items.find(i => i.id === id); export const catOf = (i: Item): Cat => TYPES[i.type]?.cat ?? 'acc';
export const mine = (closet: 'mine' | 'wish' = 'mine') => S.items.filter(i => i.profile === S.set.profile && i.closet === closet && i.status !== 'gone'); export const wearable = () => mine().filter(i => i.status === 'ok');
export const wornDays = (id: string) => S.days.filter(d => d.worn && d.items.includes(id)).map(d => d.date).sort(); export const lastWorn = (id: string) => wornDays(id).at(-1) ?? '';
export const daysSince = (d: string) => Math.round((new Date(today() + 'T12:00').getTime() - new Date(d + 'T12:00').getTime()) / 864e5);
export const money = (n: number) => `${S.set.currency}${n.toLocaleString('en', { maximumFractionDigits: n < 100 ? 2 : 0 })}`;
export const dayOf = (date: string, profile = S.set.profile): Day => S.days.find(d => d.date === date && d.profile === profile) ?? { id: profile + date, date, profile, items: [], event: '', note: '', worn: false };

/** wearing an item replaces whatever sits in the same place on the body */
export function slotOf(i: Item) { const c = catOf(i); return c === 'acc' ? 'acc:' + i.type : c; }
export function addToLook(look: string[], id: string) { const it = byId(id); if (!it) return look; if (look.includes(id)) return look.filter(x => x !== id); const c = slotOf(it); return [...look.filter(x => { const o = byId(x); if (!o) return false; const s = slotOf(o); if (s === c) return false; if (c === 'dress' && (s === 'top' || s === 'bottom')) return false; if ((c === 'top' || c === 'bottom') && s === 'dress') return false; return true; }), id]; }

const wearCache = new Map<string, { rev: number; w: Partial<Wear> }>();
export async function toWear(i: Item, tuck = false): Promise<Wear> {
  let c = wearCache.get(i.id); if (!c || c.rev !== i.rev) { const b = await getImg('cut:' + i.id), w: Partial<Wear> = {}; if (b) { w.cutout = await toCanvas(b); if (i.cut) w.map = measure(w.cutout, i.cut.kind) as PhotoMap; } if (i.hasBack) { const k = await getImg('back:' + i.id); if (k) { w.back = await toCanvas(k); if (i.cut) w.backMap = measure(w.back, i.cut.kind) as PhotoMap; } } c = { rev: i.rev, w }; wearCache.set(i.id, c); if (wearCache.size > 60) wearCache.delete(wearCache.keys().next().value!); }
  const t = TYPES[i.type], cat = catOf(i); return { ...c.w, id: i.id, rev: i.rev, role: cat === 'top' || cat === 'bottom' || cat === 'dress' || cat === 'outer' ? cat : 'acc', cut: i.cut, acc: t?.acc, height: i.height ?? t?.height, fabric: i.fabric, colors: i.colors.map(q => q.hex), tuck: cat === 'top' && tuck && i.cut!.length < 1.2 };
}
export const wears = (ids: string[], tuck = false) => Promise.all(ids.map(byId).filter((x): x is Item => !!x).map(i => toWear(i, tuck)));

// ---- backup
const b64 = (b: Blob) => new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b); });
export async function exportAll(): Promise<Blob> { const d = await db(); const imgs: Record<string, string> = {}; const keys = await new Promise<string[]>(r => { const q = d.transaction('img').objectStore('img').getAllKeys(); q.onsuccess = () => r(q.result as string[]); }); for (const k of keys) { const b = await getImg(k); if (b) imgs[k] = await b64(b); } return new Blob([JSON.stringify({ app: 'yijian', v: 1, at: new Date().toISOString(), items: S.items, outfits: S.outfits, days: S.days, profiles: S.profiles, ideas: S.ideas, trips: S.trips, set: S.set, imgs })], { type: 'application/json' }); }
export async function importAll(f: Blob) { let j: any; try { j = JSON.parse(await f.text()); } catch { throw new Error('这个文件读不出来，请选择由衣见导出的备份文件'); } if (j?.app !== 'yijian' || !Array.isArray(j.items)) throw new Error('这不是衣见的备份文件'); for (const k in j.imgs) { if (!/^data:image\//.test(j.imgs[k])) continue; await putImg(k, await (await fetch(j.imgs[k])).blob()); } for (const t of ['items', 'outfits', 'days', 'profiles', 'ideas', 'trips'] as const) for (const x of j[t] ?? []) if (x && typeof x.id === 'string') await put(t, x.id, x); if (j.set) await put('kv', 'set', { ...S.set, ...j.set }); wearCache.clear(); await boot(); }
export const dropShots = async () => { try { await caches.delete('yijian-shots-1'); } catch { /* nothing stored */ } };
export async function wipe() { await dropShots(); const d = await db(); for (const t of TABLES) await new Promise<void>((r, j) => { const x = d.transaction(t, 'readwrite'); x.objectStore(t).clear(); x.oncomplete = () => r(); x.onerror = () => j(x.error); }); location.hash = ''; location.reload(); }
