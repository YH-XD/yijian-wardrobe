// measures the mannequin like a tape would, and finds the body that matches a person's numbers
import { loadBody, makeShape, type BodyData, type BodyParams, type Shape } from '../three/body';
export interface Size { shoulder?: number; bust?: number; waist?: number; hip?: number }
const TORSO = /^(root|spine|clavicle|upperleg01|shoulder01)/;
let own: { d: BodyData; idx: Int32Array } | null = null;
function torso(d: BodyData) { if (own?.d === d) return own.idx; const si = d.arr.si, sw = d.arr.sw, b = d.seg.body, out: number[] = [], ok = d.bones.map(n => TORSO.test(n)); for (let v = b.vStart; v < b.vStart + b.vCount; v++) { let t = 0, all = 0; for (let k = 0; k < 4; k++) { const w = sw[v * 4 + k]; all += w; if (ok[si[v * 4 + k]]) t += w; } if (t > all * .6) out.push(v); } own = { d, idx: Int32Array.from(out) }; return own.idx; }
/** length of a tape pulled tight around the points */
function hull(p: [number, number][]) { if (p.length < 3) return 0; p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const half = (q: [number, number][]) => { const h: [number, number][] = []; for (const x of q) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], x) <= 0) h.pop(); h.push(x); } h.pop(); return h; }; const h = [...half(p), ...half([...p].reverse())]; return h.reduce((s, a, i) => { const b = h[(i + 1) % h.length]; return s + Math.hypot(a[0] - b[0], a[1] - b[1]); }, 0); }
export function tape(d: BodyData, s: Shape, height: number): Required<Size> {
  const P = s.pos, ix = torso(d), cm = height / (s.extra.headTop[1] - s.groundY), hipY = (s.joint['upperleg01.L'][1] + s.joint['upperleg01.R'][1]) / 2, neck = s.joint['neck01'][1], T = neck - hipY;
  const at = (f: number) => { const y = hipY + T * f, e = T * .022, q: [number, number][] = []; for (const v of ix) if (Math.abs(P[v * 3 + 1] - y) < e) q.push([P[v * 3], P[v * 3 + 2]]); return hull(q) * cm; };
  const scan = (a: number, b: number, pick: (...n: number[]) => number) => { let r = at(a); for (let f = a + .03; f <= b; f += .03) { const q = at(f); if (q > 0) r = pick(r, q); } return r; };
  return { shoulder: Math.abs(s.joint['upperarm01.L'][0] - s.joint['upperarm01.R'][0]) * cm * 1.13, bust: scan(.56, .7, Math.max), waist: scan(.24, .46, Math.min), hip: scan(-.16, .08, Math.max) };
}
export async function sizeOf(p: BodyParams) { const d = await loadBody(); return tape(d, makeShape(d, p), p.height); }
const lim = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** search the sliders until the tape reads the wanted numbers */
export async function fitBody(p: BodyParams, want: Size): Promise<{ body: BodyParams; got: Required<Size> }> {
  const d = await loadBody(), read = (q: BodyParams) => tape(d, makeShape(d, q), q.height), male = p.gender === 'male'; let q: BodyParams = { ...p, waist: 0, shoulder: 0, hip: 0, bust: 0 };
  // overall build first: the average of the girths
  const keys = (['bust', 'waist', 'hip'] as const).filter(k => want[k]); if (keys.length) { const off = (r: Size) => keys.reduce((s, k) => s + r[k]! - want[k]!, 0); let a = -1, b = 1.4; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (off(read({ ...q, weight: m })) > 0) b = m; else a = m; } q.weight = (a + b) / 2; }
  const solve = (k: 'bust' | 'waist' | 'hip' | 'shoulder', par: 'bust' | 'waist' | 'hip' | 'shoulder' | 'muscle', lo: number, hi: number, n = 6) => { if (!want[k]) return; let a = lo, b = hi; for (let i = 0; i < n; i++) { const m = (a + b) / 2; if (read({ ...q, [par]: m })[k] > want[k]!) b = m; else a = m; } q = { ...q, [par]: (a + b) / 2 }; };
  for (let r = 0; r < 2; r++) { solve('hip', 'hip', -1, 1); solve("waist", "waist", -1, 2); solve('bust', male ? 'muscle' : 'bust', male ? 0 : -1, male ? 1 : .45); solve('shoulder', 'shoulder', -1, 1); await new Promise(z => setTimeout(z)); }
  for (const k of ['weight', 'hip', 'waist', 'bust', 'shoulder', 'muscle'] as const) q[k] = Math.round(lim(q[k] ?? 0, -1, 2) * 100) / 100; return { body: q, got: read(q) };
}
