import * as THREE from 'three';

export type Gender = 'female' | 'male';
export interface BodyParams { gender: Gender; height: number; weight: number; muscle: number; hip: number; bust: number; waist?: number; shoulder?: number; skin: string; hair: string; hairColor: string; face?: string }
export const defaultBody = (g: Gender = 'female'): BodyParams => ({ gender: g, height: g === 'female' ? 163 : 175, weight: g === 'female' ? 0.15 : 0.1, muscle: 0.1, hip: g === 'female' ? -0.1 : 0, bust: 0, waist: g === 'female' ? 0.12 : 0.1, shoulder: g === 'female' ? 0.45 : 0, skin: '#e3c3ab', hair: g === 'female' ? 'bob' : 'short', hairColor: '#2b2320' });

interface Seg { vStart: number; vCount: number }
export interface BodyData {
  n: number; scale: number; bones: string[]; parents: number[]; extra: string[]; seg: Record<string, Seg>;
  arr: Record<string, Int16Array | Uint16Array | Uint8Array>; bi: Record<string, number>;
  sub: { faces: Uint32Array; nv: number; src: Int32Array; w: Float32Array; start: Uint32Array; weights: Float32Array };
}
let dataP: Promise<BodyData> | null = null;
export function loadBody(): Promise<BodyData> {
  return (dataP ??= (async () => {
    const base = import.meta.env.BASE_URL;
    const [meta, buf] = await Promise.all([fetch(base + 'body/body.json').then(r => r.json()), fetch(base + 'body/body.bin').then(r => r.arrayBuffer())]);
    const T: any = { Int16Array, Uint16Array, Uint8Array };
    const arr: BodyData['arr'] = {};
    for (const k in meta.arrays) { const a = meta.arrays[k]; arr[k] = new T[a.type](buf, a.off, a.len); }
    const bi: Record<string, number> = {}; meta.bones.forEach((b: string, i: number) => (bi[b] = i));
    const d: any = { ...meta, arr, bi };
    d.sub = subdivide(arr.f_tights as Uint16Array, meta.seg.tights, arr.si as Uint8Array, arr.sw as Uint8Array, meta.bones.length);
    return d;
  })().catch(e => { dataP = null; throw e; }));
}

// One Catmull-Clark level, stored as sparse linear combinations so it can be re-applied to any body shape.
function subdivide(f: Uint16Array, seg: Seg, si: Uint8Array, sw: Uint8Array, nb: number) {
  const nf = f.length / 4, off = seg.vStart, n = seg.vCount;
  const edge = new Map<number, { a: number; b: number; f: number[]; id: number }>();
  const vf: number[][] = Array.from({ length: n }, () => []), ve: number[][] = Array.from({ length: n }, () => []);
  const key = (a: number, b: number) => (a < b ? a * 65536 + b : b * 65536 + a);
  let id = n + nf;
  for (let i = 0; i < nf; i++) for (let k = 0; k < 4; k++) {
    const a = f[i * 4 + k] - off, b = f[i * 4 + ((k + 1) % 4)] - off; vf[a].push(i);
    let e = edge.get(key(a, b)); if (!e) { e = { a, b, f: [], id: id++ }; edge.set(key(a, b), e); ve[a].push(key(a, b)); ve[b].push(key(a, b)); } e.f.push(i);
  }
  const combos: Map<number, number>[] = new Array(id);
  const add = (m: Map<number, number>, v: number, w: number) => m.set(v, (m.get(v) || 0) + w);
  const facePt = (m: Map<number, number>, i: number, w: number) => { for (let k = 0; k < 4; k++) add(m, f[i * 4 + k] - off, w / 4); };
  for (let i = 0; i < nf; i++) { const m = new Map(); facePt(m, i, 1); combos[n + i] = m; }
  for (const e of edge.values()) { const m = new Map(); if (e.f.length === 2) { add(m, e.a, .25); add(m, e.b, .25); facePt(m, e.f[0], .25); facePt(m, e.f[1], .25); } else { add(m, e.a, .5); add(m, e.b, .5); } combos[e.id] = m; }
  for (let v = 0; v < n; v++) {
    const m = new Map<number, number>(), es = ve[v].map(k => edge.get(k)!), bd = es.filter(e => e.f.length !== 2);
    if (bd.length) { add(m, v, .75); for (const e of bd.slice(0, 2)) add(m, e.a === v ? e.b : e.a, .125); if (bd.length < 2) add(m, v, .125); }
    else if (es.length) { const N = es.length; add(m, v, (N - 3) / N); for (const i of vf[v]) facePt(m, i, 1 / N / N); for (const e of es) { add(m, e.a, 1 / N / N); add(m, e.b, 1 / N / N); } }
    else add(m, v, 1);
    combos[v] = m;
  }
  const faces = new Uint32Array(nf * 16); let o = 0;
  for (let i = 0; i < nf; i++) for (let k = 0; k < 4; k++) {
    const a = f[i * 4 + k] - off, b = f[i * 4 + ((k + 1) % 4)] - off, p = f[i * 4 + ((k + 3) % 4)] - off;
    faces[o++] = a; faces[o++] = edge.get(key(a, b))!.id; faces[o++] = n + i; faces[o++] = edge.get(key(p, a))!.id;
  }
  let tot = 0; for (const m of combos) tot += m.size;
  const src = new Int32Array(tot), w = new Float32Array(tot), start = new Uint32Array(id + 1), weights = new Float32Array(id * nb); let q = 0;
  combos.forEach((m, v) => { start[v] = q; for (const [s, x] of m) { src[q] = s + off; w[q++] = x; for (let k = 0; k < 4; k++) weights[v * nb + si[(s + off) * 4 + k]] += x * sw[(s + off) * 4 + k] / 255; } });
  start[id] = q;
  return { faces, nv: id, src, w, start, weights };
}

export type V3 = [number, number, number];
export interface Shape { pos: Float32Array; tights: Float32Array; joint: Record<string, V3>; tail: Record<string, V3>; extra: Record<string, V3>; params: BodyParams; groundY: number }

export function makeShape(d: BodyData, p: BodyParams): Shape {
  const g = p.gender, A = (k: string) => d.arr[g + '_' + k] as Int16Array, base = A('base'), len = base.length;
  const f = new Float32Array(len); for (let i = 0; i < len; i++) f[i] = base[i];
  const mix = (k: string, w: number) => { if (Math.abs(w) < 1e-3) return; const a = A(k); if (a) for (let i = 0; i < len; i++) f[i] += a[i] * w; };
  p.weight < 0 ? mix('thin', -p.weight) : mix('heavy', p.weight);
  p.muscle < 0 ? mix('slack', -p.muscle) : mix('muscle', p.muscle);
  mix('hip', p.hip * 1.2);
  if (g === 'female') p.bust < 0 ? mix('bustDown', -p.bust) : mix('bustUp', p.bust);
  for (let i = 0; i < len; i++) f[i] *= d.scale;
  reshape(d, f, p);
  soften(d, f);
  const J = (i: number): V3 => [f[(d.n + i) * 3], f[(d.n + i) * 3 + 1], f[(d.n + i) * 3 + 2]];
  const nb = d.bones.length, joint: any = {}, tail: any = {}, extra: any = {};
  d.bones.forEach((b, i) => { joint[b] = J(i); tail[b] = J(nb + i); }); d.extra.forEach((b, i) => (extra[b] = J(nb * 2 + i)));
  const s = d.sub, t = new Float32Array(s.nv * 3);
  for (let v = 0; v < s.nv; v++) for (let q = s.start[v]; q < s.start[v + 1]; q++) { const a = s.src[q] * 3, w = s.w[q]; t[v * 3] += f[a] * w; t[v * 3 + 1] += f[a + 1] * w; t[v * 3 + 2] += f[a + 2] * w; }
  let gy = 1e9; const b = d.seg.body; for (let i = b.vStart; i < b.vStart + b.vCount; i++) gy = Math.min(gy, f[i * 3 + 1]);
  return { pos: f, tights: t, joint, tail, extra, params: p, groundY: gy };
}

export function makeSkeleton(d: BodyData, s: Shape) {
  const bones = d.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b; const h = s.joint[b], p = d.parents[i]; const q = p < 0 ? [0, 0, 0] : s.joint[d.bones[p]]; o.position.set(h[0] - q[0], h[1] - q[1], h[2] - q[2]); o.userData.rest = o.position.clone(); return o; });
  bones.forEach((b, i) => { const p = d.parents[i]; if (p >= 0) bones[p].add(b); });
  bones[0].updateMatrixWorld(true);
  return new THREE.Skeleton(bones);
}

/** top-4 skin weights from a dense row */
export function top4(w: ArrayLike<number>, o: number, nb: number, si: number[], sw: number[]) {
  const a: [number, number][] = []; for (let j = 0; j < nb; j++) { const x = w[o + j]; if (x > 0.004) a.push([x, j]); }
  a.sort((x, y) => y[0] - x[0]); a.length = Math.min(a.length, 4); const s = a.reduce((q, x) => q + x[0], 0) || 1;
  for (let k = 0; k < 4; k++) { si.push(a[k]?.[1] ?? 0); sw.push(a[k] ? a[k][0] / s : k === 0 && !a.length ? 1 : 0); }
}

/** smooth the chest like a shop mannequin */
function soften(d: BodyData, f: Float32Array) {
  const F = d.arr.f_body as Uint16Array, n = d.seg.body.vCount, w = new Float32Array(n); const j = (b: string) => (d.n + d.bi[b]) * 3; const top = f[j('spine01') + 1] + .55, low = f[j('spine02') + 1] - .1, nx = f[j('upperarm01.L')];
  for (let i = 0; i < n; i++) { const y = f[i * 3 + 1], x = Math.abs(f[i * 3]), z = f[i * 3 + 2]; if (y < top && y > low && x < nx * .95 && x > .15 && z > .4) w[i] = Math.min(1, (top - y) * 2, (y - low) * 2, (nx * .95 - x) * 4, (z - .4) * 3); }
  void F; const id: number[] = []; for (let i = 0; i < n; i++) if (f[i * 3 + 1] < top + .5 && f[i * 3 + 1] > low - .5 && f[i * 3 + 2] > .2 && Math.abs(f[i * 3]) < nx) id.push(i);
  // replace the surface with a wide local average: keeps the bust shape, drops anatomical detail. Weighted by spacing so dense areas do not dominate.
  const cell = new Map<number, number[]>(); for (const i of id) { const k = Math.round(f[i * 3] / .12) * 1000 + Math.round(f[i * 3 + 1] / .12), c = cell.get(k) ?? [0, 0, 0, 0]; c[0] += f[i * 3]; c[1] += f[i * 3 + 1]; c[2] += f[i * 3 + 2]; c[3]++; cell.set(k, c); } const P = [...cell.values()].map(c => [c[0] / c[3], c[1] / c[3], c[2] / c[3]]);
  const out = new Map<number, number>(); for (const i of id) { if (!w[i]) continue; let s = 0, q = 0; for (const p of P) { const d = (p[0] - f[i * 3]) ** 2 + (p[1] - f[i * 3 + 1]) ** 2; if (d < .36) { const g = Math.exp(-d / .07); s += g * p[2]; q += g; } } if (q) out.set(i, s / q); } for (const [i, z] of out) f[i * 3 + 2] += (z - f[i * 3 + 2]) * w[i];
}

/** waist and shoulder width: moves the torso sides and the whole arm chain together, so clothes built on the shape follow */
function reshape(d: BodyData, f: Float32Array, p: BodyParams) {
  const wa = (p.waist ?? 0) * .2, sh = p.shoulder ?? 0; if (Math.abs(wa) < 1e-3 && Math.abs(sh) < 1e-3) return; const nb = d.bones.length, si = d.arr.si, sw = d.arr.sw, jy = (b: string) => f[(d.n + d.bi[b]) * 3 + 1], hip = jy('upperleg01.L'), T = jy('neck01') - hip, half = Math.abs(f[(d.n + d.bi['upperarm01.L']) * 3]), cz = f[(d.n + d.bi['spine03']) * 3 + 2];
  const arm = d.bones.map(b => /^(shoulder01|upperarm|lowerarm|wrist|finger)/.test(b) ? 1 : /^clavicle/.test(b) ? .45 : 0); const bump = (y: number) => { const t = (y - hip) / T, u = t < .34 ? (t - .04) / .3 : (.68 - t) / .34, c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
  const go = (o: number, a: number) => { const x = f[o], w = wa * bump(f[o + 1]) * (1 - a); f[o] = x * (1 + w) + Math.sign(x) * sh * half * .2 * a; f[o + 2] = cz + (f[o + 2] - cz) * (1 + w); };
  for (let v = 0; v < d.n; v++) { let a = 0, t = 0; for (let k = 0; k < 4; k++) { const w = sw[v * 4 + k]; t += w; a += w * arm[si[v * 4 + k]]; } go(v * 3, t ? a / t : 0); } for (let i = 0; i < nb; i++) { go((d.n + i) * 3, arm[i]); go((d.n + nb + i) * 3, d.bones[i].startsWith('clavicle') ? 1 : arm[i]); }
}
