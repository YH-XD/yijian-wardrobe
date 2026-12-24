import { bump, putImg, S, saveItem, delItem, type Item } from './store';
import { oops, toast } from '../ui/kit';
/** sample clothes so people can look around before adding their own */
export async function loadDemo(quiet = false) { try { const r = await fetch('./demo/demo.json'); if (!r.ok) throw new Error('示范衣服没有加载成功，请检查网络'); const list = await r.json() as Item[]; const now = Date.now(); await Promise.all(list.map(async (d, k) => { const id = 'demo-' + S.set.profile + '-' + d.id; const b = await (await fetch(`./demo/${d.id}.webp`)).blob(); await putImg('cut:' + id, b); await putImg('thumb:' + id, b); await saveItem({ ...d, id, profile: S.set.profile, demo: true, createdAt: now - k * 1000 }); })); S.items.sort((a, b) => b.createdAt - a.createdAt); bump(); if (!quiet) toast('放好了示范衣服，随便试'); } catch (e) { oops(e); throw e; } }
export const hasDemo = () => S.items.some(i => i.demo && i.profile === S.set.profile);
export async function clearDemo() { for (const i of S.items.filter(i => i.demo && i.profile === S.set.profile)) await delItem(i.id); toast('示范衣服已清走'); }
