import * as THREE from 'three';
import { top4, type BodyData, type Shape, type V3 } from './body';

export type Neck = 'crew' | 'v' | 'scoop' | 'turtle' | 'collar' | 'hood' | 'strap';
export type Kind = 'top' | 'dress' | 'skirt' | 'pants';
/** Everything the 3D pattern needs. Lengths are relative to the body so one garment fits every mannequin. */
export interface Cut {
  kind: Kind; neck: Neck;
  sleeve: number;      // 0 none … 1 wrist
  length: number;      // top/dress/skirt: 0 waist, 1 crotch, 2 knee, 3 ankle. pants: 0 crotch … 1 ankle
  ease: number;        // 0 skin tight … 1 oversized
  flare: number;       // -0.3 … 1.2 widening towards the hem
  sleeveEase: number;  // 0 … 1
  open?: boolean;      // worn open at the front
}
export interface PhotoMap { // how to read the photo, all in photo pixels
  w: number; h: number; top: number; bottom: number;
  left: Float32Array; right: Float32Array;            // torso (or whole) edges per row
  inL?: Float32Array; inR?: Float32Array;             // trousers inner edges per row
  crotch?: number; armpit?: number; shoulder?: number;
  sleeves?: { cx: Float32Array; cy: Float32Array; nx: Float32Array; ny: Float32Array; hw: Float32Array }[]; // [viewer-left, viewer-right]
}
export interface GarmentInput { cut: Cut; front?: { data: ImageData; map: PhotoMap }; back?: { data: ImageData; map: PhotoMap }; color: string; layer: number; tuck?: boolean; squeeze?: number; under?: Ring[] }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export interface Frame {
  armpitY: number; shoulderY: number; shoulderX: number; neckY: number; waistY: number; crotchY: number; kneeY: number; ankleY: number; hipY: number;
  arm: Record<'L' | 'R', V3[]>; armLen: number; leg: Record<'L' | 'R', V3[]>; armW: Float32Array;
  ring: Ring; neckR: number; neckZ: number;
}
const NT = 96;
const hyp = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
export class Ring { // convex silhouette of torso + legs, sampled by height and angle
  y0: number; y1: number; ny = 150; r: Float32Array; cz: Float32Array;
  constructor(y0: number, y1: number) { this.y0 = y0; this.y1 = y1; this.r = new Float32Array(this.ny * NT); this.cz = new Float32Array(this.ny); }
  yi(y: number) { return clamp((y - this.y0) / (this.y1 - this.y0) * (this.ny - 1), 0, this.ny - 1.001); }
  y(i: number) { return this.y0 + (this.y1 - this.y0) * i / (this.ny - 1); }
  get(th: number, y: number) { const f = this.yi(y), i = Math.floor(f), t = f - i; let a = (th / (2 * Math.PI) + 1) % 1 * NT; const k = Math.floor(a) % NT, u = a - Math.floor(a), k2 = (k + 1) % NT; const R = this.r; return lerp(lerp(R[i * NT + k], R[i * NT + k2], u), lerp(R[(i + 1) * NT + k], R[(i + 1) * NT + k2], u), t); }
  z(y: number) { const f = this.yi(y), i = Math.floor(f); return lerp(this.cz[i], this.cz[i + 1], f - i); }
  clone() { const q = new Ring(this.y0, this.y1); q.r.set(this.r); q.cz.set(this.cz); return q; }
  smoothY(n: number, from = 0) { const t = new Float32Array(this.r.length); for (; n > 0; n--) { for (let i = 0; i < this.ny; i++) { const a = Math.max(0, i - 1), b = Math.min(this.ny - 1, i + 1); for (let k = 0; k < NT; k++) t[i * NT + k] = i < from ? this.r[i * NT + k] : (this.r[a * NT + k] + 2 * this.r[i * NT + k] + this.r[b * NT + k]) / 4; } this.r.set(t); } }
  half(y: number) { let s = 0, px = 0, pz = 0; for (let k = 0; k <= NT / 2; k++) { const th = k / NT * 2 * Math.PI, r = this.get(th, y), x = Math.sin(th) * r, z = Math.cos(th) * r; if (k) s += hyp(x - px, z - pz); px = x; pz = z; } return s; } // half girth = flat width
}

export function frameOf(d: BodyData, s: Shape): Frame {
  const J = s.joint, T = s.tights, sub = d.sub, nb = d.bones.length, n = sub.nv;
  const armW = new Float32Array(n); const armB: number[] = []; d.bones.forEach((b, i) => { if (/^(upperarm|lowerarm|wrist|finger)/.test(b)) armB.push(i); });
  for (let v = 0; v < n; v++) for (const b of armB) armW[v] += sub.weights[v * nb + b];
  const arm = { L: [J['upperarm01.L'], J['lowerarm01.L'], J['wrist.L']], R: [J['upperarm01.R'], J['lowerarm01.R'], J['wrist.R']] } as Frame['arm'];
  const leg = { L: [J['upperleg01.L'], J['lowerleg01.L'], J['foot.L']], R: [J['upperleg01.R'], J['lowerleg01.R'], J['foot.R']] } as Frame['leg'];
  const seg = (a: V3, b: V3) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // crotch: lowest torso point on the centre line; armpit: lowest vertex where arm and torso meet
  let crotchY = 9, armpitY = 9; for (let v = 0; v < n; v++) { const x = T[v * 3], y = T[v * 3 + 1]; if (Math.abs(x) < .06) crotchY = Math.min(crotchY, y); if (armW[v] > .3 && armW[v] < .7) armpitY = Math.min(armpitY, y); }
  const ankleY = J['foot.L'][1], kneeY = J['lowerleg01.L'][1], hipY = J['upperleg01.L'][1];
  const ring = new Ring(ankleY - .6, armpitY + .5);
  const seen = sub.faces, pts: number[][][] = Array.from({ length: ring.ny }, () => []);
  for (let f = 0; f < seen.length; f += 4) for (let k = 0; k < 4; k++) { // slice every edge once
    const a = seen[f + k], b = seen[f + ((k + 1) & 3)]; if (a > b && k % 2) continue; if (armW[a] > .5 || armW[b] > .5) continue;
    const ya = T[a * 3 + 1], yb = T[b * 3 + 1], lo = Math.min(ya, yb), hi = Math.max(ya, yb); if (hi === lo) continue;
    for (let i = Math.max(0, Math.ceil(ring.yi(lo))); i < ring.ny && ring.y(i) <= hi; i++) { const y = ring.y(i); if (y < lo) continue; const t = (y - ya) / (yb - ya); pts[i].push([lerp(T[a * 3], T[b * 3], t), lerp(T[a * 3 + 2], T[b * 3 + 2], t)]); }
  }
  for (let i = 0; i < ring.ny; i++) { let mn = 9, mx = -9; for (const p of pts[i]) { mn = Math.min(mn, p[1]); mx = Math.max(mx, p[1]); } ring.cz[i] = pts[i].length ? (mn + mx) / 2 : ring.cz[i - 1] || 0; }
  for (let q = 0; q < 12; q++) for (let i = 1; i < ring.ny - 1; i++) ring.cz[i] = (ring.cz[i - 1] + 2 * ring.cz[i] + ring.cz[i + 1]) / 4;
  for (let i = 0; i < ring.ny; i++) {
    const h = hull(pts[i].map(p => [p[0], p[1] - ring.cz[i]]));
    for (let k = 0; k < NT; k++) { const th = k / NT * 2 * Math.PI, dx = Math.sin(th), dz = Math.cos(th); let r = i ? ring.r[(i - 1) * NT + k] : 1; for (let e = 0; e < h.length; e++) { const a = h[e], b = h[(e + 1) % h.length], ex = b[0] - a[0], ez = b[1] - a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = (a[0] * ez - a[1] * ex) / den, u = (a[0] * dz - a[1] * dx) / den; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) { r = t; break; } } ring.r[i * NT + k] = r; }
  }
  ring.smoothY(3);
  let waistY = 0, best = 99; for (let y = hipY + .6; y < J['spine01'][1] - .6; y += .05) { const c = ring.half(y); if (c < best) { best = c; waistY = y; } }
  waistY = clamp(waistY, hipY + 1.2, hipY + 2.2);
  const sh = J['upperarm01.L'];
  let nr = 0, nc = 0, nz = 0; const ny = J['neck01'][1] + .25; for (let v = 0; v < n; v++) if (Math.abs(T[v * 3 + 1] - ny) < .12 && armW[v] < .1) { nr += Math.abs(T[v * 3]); nz += T[v * 3 + 2]; nc++; }
  return { armpitY, shoulderY: sh[1] + .45, shoulderX: sh[0] + .25, neckY: J['neck01'][1], waistY, crotchY, kneeY, ankleY, hipY, arm, leg, armLen: seg(arm.L[0], arm.L[1]) + seg(arm.L[1], arm.L[2]), armW, ring, neckR: nc ? nr / nc * 1.5 : .6, neckZ: nc ? nz / nc : 0 };
}
function hull(p: number[][]) { p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo: number[][] = [], up: number[][] = []; for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); } for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); } lo.pop(); up.pop(); return lo.concat(up); }

/** position along a bent limb: t(0..1), axis point and direction, continuous through the elbow or knee */
function limb(P: V3[], x: number, y: number, z: number) {
  const [a, e, b] = P, u0 = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], u1 = [b[0] - e[0], b[1] - e[1], b[2] - e[2]], L0 = hyp(u0[0], u0[1], u0[2]), L1 = hyp(u1[0], u1[1], u1[2]), L = L0 + L1; for (let i = 0; i < 3; i++) { u0[i] /= L0; u1[i] /= L1; }
  const m = [u0[0] + u1[0], u0[1] + u1[1], u0[2] + u1[2]], ml = hyp(m[0], m[1], m[2]), cos = ml / 2; let s = ((x - e[0]) * m[0] + (y - e[1]) * m[1] + (z - e[2]) * m[2]) / ml / cos; s = Math.max(-L0, s);
  const k = smooth(-.7, .7, s), c = s < 0 ? [e[0] + u0[0] * s, e[1] + u0[1] * s, e[2] + u0[2] * s] : [e[0] + u1[0] * s, e[1] + u1[1] * s, e[2] + u1[2] * s], d = [lerp(u0[0], u1[0], k), lerp(u0[1], u1[1], k), lerp(u0[2], u1[2], k)], dl = hyp(d[0], d[1], d[2]); return { q: hyp(x - c[0], y - c[1], z - c[2]), t: (L0 + s) / L, c, d: d.map(v => v / dl) };
}

const ATL = { w: 2048, h: 1536 };
// panels: x0,y0,w,h in atlas; coordinate X∈[-XP,XP] across, V∈[0,1] top→bottom
const XP = 1.16;
const PANEL = { tf: [0, 0, 1024, 1024], tb: [1024, 0, 1024, 1024], lf: [0, 1024, 512, 512], lb: [512, 1024, 512, 512], rf: [1024, 1024, 512, 512], rb: [1536, 1024, 512, 512] } as const;
type PK = keyof typeof PANEL;

export interface BuiltGarment { geometry: THREE.BufferGeometry; atlas: HTMLCanvasElement; covers: (part: 'torso' | 'arm' | 'leg', y: number, t: number, x: number, z: number) => boolean; hemY: number; ring?: Ring; offset: number }

export function buildGarment(d: BodyData, s: Shape, F: Frame, g: GarmentInput, atlasScale = 1): BuiltGarment {
  const { cut } = g, sub = d.sub, nb = d.bones.length, T = s.tights, n = sub.nv, isPants = cut.kind === 'pants', isSkirt = cut.kind === 'skirt', upper = !isPants && !isSkirt;
  const base = .015 + g.layer * .04, ease = cut.ease * .85 * (g.squeeze ?? 1), sEase = cut.sleeveEase * .85 * (g.squeeze ?? 1);
  const lenY = (l: number) => l <= 1 ? lerp(F.waistY, F.crotchY, l) : l <= 2 ? lerp(F.crotchY, F.kneeY, l - 1) : lerp(F.kneeY, F.ankleY, l - 2);
  const hemY = isPants ? lerp(F.crotchY, F.ankleY - .12, cut.length) : g.tuck && cut.kind === 'top' ? F.waistY - .55 : lenY(cut.length);
  const topY = upper ? F.neckY + .9 : F.waistY + (isSkirt ? .02 : -.22);
  // ----- drape: silhouette ring for torso and skirt, falls from the widest point above
  const R = F.ring.clone(), dy = (R.y1 - R.y0) / (R.ny - 1);
  const fitted = upper ? lerp(.5, .03, clamp(ease * 2.2)) : lerp(.35, .02, clamp(ease * 1.4 + Math.max(0, cut.flare)));
  const iTop = Math.min(R.ny - 1, Math.floor(R.yi(upper ? F.armpitY + .1 : topY)));
  for (let k = 0; k < NT; k++) for (let i = iTop; i >= 0; i--) {
    const y = R.y(i), body = F.ring.r[i * NT + k], th = k / NT * 2 * Math.PI;
    const flareStart = upper ? F.waistY + .3 : F.waistY - .5, below = Math.max(0, flareStart - y), side = .55 + .45 * Math.abs(Math.sin(th));
    let add = base + ease * (upper ? .4 : .28) * (upper ? 1 : smooth(topY, topY - 1.2, y)) + Math.max(0, cut.flare) * below * .34 * side;
    if (cut.flare < 0) add += cut.flare * below * .06;
    if (g.tuck && cut.kind === 'top') add = lerp(base * .5, add, smooth(F.waistY - .1, F.waistY + .9, y));
    let r = body + Math.max(.03, add);
    if (i < iTop) { const prev = R.r[(i + 1) * NT + k]; const drop = g.tuck && y < F.waistY + .8 ? .9 : y > F.hipY ? fitted : Math.min(fitted, cut.flare < 0 ? .06 : .02); r = Math.max(r, prev - drop * dy); }
    R.r[i * NT + k] = r;
  }
  R.smoothY(4);
  if (upper && !(g.tuck && cut.kind === 'top')) for (const U of g.under ?? []) for (let i = 0; i <= iTop; i++) { const y = R.y(i); if (y < hemY - .6 || y > F.waistY + .1) continue; for (let k = 0; k < NT; k++) R.r[i * NT + k] = Math.max(R.r[i * NT + k], U.r[i * NT + k] + .07); }
  if ((upper || isSkirt) && !g.tuck) { // soft folds grow towards the hem
    const amp = clamp(.03 + ease * .05 + Math.max(0, cut.flare) * .16, 0, .24), nF = isSkirt || cut.kind === 'dress' ? 7 + Math.round(cut.flare * 5) : 5;
    for (let i = 0; i <= iTop; i++) { const y = R.y(i), w = amp * smooth(F.waistY + .2, Math.min(hemY, F.crotchY - .4), y); if (w > 0) for (let k = 0; k < NT; k++) { const th = k / NT * 2 * Math.PI; R.r[i * NT + k] += w * (Math.sin(nF * th + 1.1) * .6 + Math.sin((nF + 3) * th + 2.7 + y * .12) * .4 + .35); } }
  }
  const armpitX = F.ring.get(Math.PI / 2, F.armpitY) + base;
  // ----- deform the tights shell
  const P = new Float32Array(T), N = normals(T, sub.faces);
  const pinned = new Float32Array(n);
  const ringTop = F.armpitY - .35;
  for (let v = 0; v < n; v++) {
    const x = T[v * 3], y = T[v * 3 + 1], z = T[v * 3 + 2], aw = F.armW[v]; let q: V3 = [x, y, z];
    const up = upper ? lerp(base + ease * .1, base + ease * .36, smooth(F.shoulderY + .3, F.armpitY, y)) : base;
    q = [x + N[v * 3] * up, y + N[v * 3 + 1] * up, z + N[v * 3 + 2] * up];
    if (upper) {
      if (y < F.armpitY + .1 && aw < .5) { const cz = R.z(y), th = Math.atan2(x, z - cz), r = R.get(th, y), w = smooth(F.armpitY + .1, ringTop, y) * (1 - smooth(.05, .5, aw)); q = [lerp(q[0], Math.sin(th) * r, w), lerp(q[1], y, w), lerp(q[2], cz + Math.cos(th) * r, w)]; pinned[v] = w; }
      if (aw > .02) { const S = x > 0 ? 'L' : 'R', l = limb(F.arm[S], x, y, z), rx = x - l.c[0], ry = y - l.c[1], rz = z - l.c[2], rr = hyp(rx, ry, rz) || 1; const cuff = cut.sleeve > .6 ? 1 - .72 * smooth(cut.sleeve - .3, cut.sleeve, l.t) : 1; const e = base * .7 - .05 + sEase * lerp(.08, .27, smooth(0, .3, l.t)) * cuff + (cut.sleeve < .5 ? sEase * .06 : 0); const droop = sEase * .16 * smooth(.05, .5, l.t) * cuff; const sag = 1 + (ry < 0 ? sEase * .2 * cuff * smooth(.1, .4, l.t) : 0); const w = smooth(.1, .75, aw); q = [lerp(q[0], l.c[0] + rx / rr * (rr * sag + e), w), lerp(q[1], l.c[1] + ry / rr * (rr * sag + e) - droop * .4, w), lerp(q[2], l.c[2] + rz / rr * (rr + e), w)]; }
    } else if (isPants) {
      const cz = R.z(y);
      const wT = smooth(F.crotchY - .1, F.crotchY + .9, y);
      let tq: V3 = q; { const th = Math.atan2(x, z - cz), body = F.ring.get(th, y), r = body + base + ease * .22 * smooth(F.waistY, F.waistY - 1.3, y); const inn = hyp(x, z - cz) / (body || 1); tq = [Math.sin(th) * r * Math.min(1, inn + .25), y, cz + Math.cos(th) * r * Math.min(1, inn + .25)]; }
      const S = x > 0 ? 'L' : 'R', l = limb(F.leg[S], x, y, z), rx = x - l.c[0], rz = z - l.c[2], rr = hyp(rx, rz) || 1; const lt = clamp((F.crotchY - y) / (F.crotchY - F.ankleY));
      const thigh = .62, calfT = .42; const target = lerp(thigh, calfT, lt) + base + ease * .42 + Math.max(0, cut.flare) * lt * .75; const own = rr + base + ease * .16;
      const loose = clamp(ease * 1.7 + Math.max(0, cut.flare) * lt); let r = Math.max(own, lerp(own, target, loose)); if (cut.flare < 0) r = lerp(r, own, smooth(.3, 1, lt) * -cut.flare * 3);
      let lx = l.c[0] + rx / rr * r; const sg = x > 0 ? 1 : -1; if (lx * sg < .03) lx = .03 * sg; const lz = l.c[2] + rz / rr * r;
      q = [lerp(Math.abs(x) < .02 ? 0 : lx, tq[0], wT), y, lerp(lz, tq[2], wT)]; pinned[v] = Math.abs(x) < .02 ? 1 : 0;
    }
    P[v * 3] = q[0]; P[v * 3 + 1] = q[1]; P[v * 3 + 2] = q[2];
  }
  relax(P, sub.faces, n, pinned, isPants ? 3 : 2 + Math.round(ease * 5));
  if (isPants || upper) wrinkle(P, T, F, isPants, ease + sEase * .5, n);
  // ----- faces → panels
  const J0 = upper ? Math.min(F.hipY + .9, ringTop - .8) : topY; // below this the drape ring is used directly
  const useTube = !isPants && hemY < J0;
  const pos: number[] = [], uv: number[] = [], si: number[] = [], sw: number[] = [], nor: number[] = [], inner: number[] = [];
  const Nn = normals(P, sub.faces); const cache: number[][] = [];
  const skin = (v: number) => { let c = cache[v]; if (!c) { const a: number[] = [], b: number[] = []; top4(sub.weights, v * nb, nb, a, b); cache[v] = c = [...a, ...b]; } return c; };
  const L = d.bi, rootI = L['root'], hipL = L['upperleg01.L'], hipR = L['upperleg01.R'];
  const vTop = upper ? F.neckY + (cut.neck === 'turtle' ? .6 : .12) : topY;
  const uvOf = (p: PK, X: number, V: number) => { const [x0, y0, w, h] = PANEL[p]; uv.push((x0 + clamp((X / XP + 1) / 2, .004, .996) * w) / ATL.w, 1 - (y0 + clamp(V, .003, .997) * h) / ATL.h); };
  const arcC = new Map<number, Float32Array>();
  const arc = (th: number, y: number) => { // angle → −1..1 on the front panel (±2 at back centre), by girth
    const i = Math.round(R.yi(y)); let c = arcC.get(i); if (!c) { c = new Float32Array(NT / 2 + 1); let sm = 0, px = 0, pz = 0; for (let k = 0; k <= NT / 2; k++) { const t = k / NT * 2 * Math.PI, r = R.get(t, R.y(i)), x = Math.sin(t) * r, z = Math.cos(t) * r; if (k) sm += hyp(x - px, z - pz); c[k] = sm; px = x; pz = z; } const f = c[NT / 4], bk = sm - f; for (let k = 0; k <= NT / 2; k++) c[k] = k <= NT / 4 ? c[k] / f : 1 + (c[k] - f) / bk; arcC.set(i, c); }
    const a = Math.abs(th) / Math.PI * (NT / 2), k = Math.min(NT / 2 - 1, Math.floor(a)); return Math.sign(th) * lerp(c[k], c[k + 1], a - k);
  };
  const hwAt = (y: number) => lerp(armpitX, F.shoulderX, clamp((y - F.armpitY) / (F.shoulderY - F.armpitY)));
  const torsoX = (v: number, back: boolean) => {
    const x = T[v * 3], y = T[v * 3 + 1], z = T[v * 3 + 2]; const th = Math.atan2(x, z - R.z(y)); let A = arc(th, y); if (back) { A = Math.abs(A) < 1e-4 ? 0 : A; A = Math.sign(A || 1) * (2 - Math.abs(A)); if (Math.abs(x) < 1e-3) A = 0; } else if (Math.abs(A) > 1.5) A = Math.sign(x) * 1.15;
    if (!upper) return A; const w = smooth(F.armpitY - .5, F.armpitY + .2, y); return lerp(A, clamp(x / hwAt(y), -1.15, 1.15), w);
  };
  const V = (y: number) => (vTop - y) / (vTop - hemY);
  const faces = sub.faces;
  for (let f = 0; f < faces.length; f += 4) {
    if (isSkirt) break;
    const q = [faces[f], faces[f + 1], faces[f + 2], faces[f + 3]];
    let cy = 0, cx = 0, cz = 0, aw = 0, nz = 0; for (const v of q) { cx += T[v * 3] / 4; cy += T[v * 3 + 1] / 4; cz += T[v * 3 + 2] / 4; aw += F.armW[v] / 4; nz += N[v * 3 + 2]; }
    if (isPants && aw > .1) continue; // the shell also has arms
    let panel: PK, U: number[] = [], W: number[] = []; let inn = 0;
    if (upper && aw > .5) {
      if (cut.sleeve <= .03) { if (aw > .8 || cy < F.armpitY + .3) continue; }
      const S = cx > 0 ? 'L' : 'R', lc = limb(F.arm[S], cx, cy, cz); const maxT = Math.max(cut.sleeve, .02); if (lc.t > maxT + .06) continue;
      const front = (cz - lc.c[2]) > 0; panel = ((S === 'L' ? 'l' : 'r') + (front ? 'f' : 'b')) as PK;
      for (const v of q) { const l = limb(F.arm[S], T[v * 3], T[v * 3 + 1], T[v * 3 + 2]), sg = S === 'L' ? 1 : -1; const ox = -l.d[1] * sg, oy = l.d[0] * sg, on = hyp(ox, oy) || 1; const rx = T[v * 3] - l.c[0], ry = T[v * 3 + 1] - l.c[1], rz = T[v * 3 + 2] - l.c[2]; let psi = Math.atan2(front ? rz : -rz, (rx * ox + ry * oy) / on); if (psi < -Math.PI / 2) psi += 2 * Math.PI; U.push(1 - 2 * psi / Math.PI); W.push(l.t / Math.max(cut.sleeve, .05)); }
    } else {
      if (cy > topY + .15) continue; if (upper && useTube && cy < J0) continue; if (!isPants && cy < hemY - .2) continue; if (isPants && cy < hemY - .25) continue;
      if (isPants && cy < F.crotchY - .02) {
        const S = cx > 0 ? 'L' : 'R', sg = cx > 0 ? 1 : -1, lc = limb(F.leg[S], cx, cy, cz), front = cz - lc.c[2] > 0; panel = front ? 'tf' : 'tb';
        for (const v of q) { const l = limb(F.leg[S], T[v * 3], T[v * 3 + 1], T[v * 3 + 2]); let psi = Math.atan2(front ? T[v * 3 + 2] - l.c[2] : l.c[2] - T[v * 3 + 2], (T[v * 3] - l.c[0]) * sg); if (psi < -Math.PI / 2) psi += 2 * Math.PI; U.push(sg * clamp((1 - 2 * psi / Math.PI + 1) / 2, -.04, 1.1)); W.push(V(T[v * 3 + 1])); }
      } else {
        const front = upper && cy > F.armpitY + .1 ? nz > 0 : Math.abs(Math.atan2(cx, cz - R.z(cy))) < Math.PI / 2; panel = front ? 'tf' : 'tb';
        for (const v of q) { let X = torsoX(v, !front); if (isPants) { const w = smooth(F.crotchY + 1, F.crotchY, T[v * 3 + 1]); if (w > 0) { const lx = clamp(T[v * 3] / (F.ring.get(Math.PI / 2, T[v * 3 + 1]) || 1), -1.1, 1.1); X = lerp(X, lx, w * .5); } } U.push(X); W.push(V(T[v * 3 + 1])); }
        if (!front) { const m = U.reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a, 0); if (Math.abs(m) > .5) for (let k = 0; k < 4; k++) if (U[k] * m < 0) U[k] = Math.sign(m) * 1.15; }
      }
    }
    const tri = [0, 1, 2, 0, 2, 3]; for (const k of tri) { const v = q[k]; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); nor.push(Nn[v * 3], Nn[v * 3 + 1], Nn[v * 3 + 2]); uvOf(panel, U[k], W[k]); const c = skin(v); si.push(c[0], c[1], c[2], c[3]); sw.push(c[4], c[5], c[6], c[7]); inner.push(inn); }
  }
  if (useTube) {
    const ny = Math.max(8, Math.round((J0 - hemY) / .14)), y0 = J0 + (upper ? .4 : 0), M = NT; const at = (k: number, y: number): V3 => { const th = k / M * 2 * Math.PI, r = R.get(th, Math.max(y, R.y0)); return [Math.sin(th) * r, y, R.z(y) + Math.cos(th) * r]; };
    const nrm = (k: number, y: number): V3 => { const a = at(k - 1, y), b = at(k + 1, y), c = at(k, y - .1), e = at(k, y + .1), u = [b[0] - a[0], 0, b[2] - a[2]], w = [e[0] - c[0], .2, e[2] - c[2]]; const r: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = hyp(r[0], r[1], r[2]); return [r[0] / l, r[1] / l, r[2] / l]; };
    const sk = (p: V3) => { // hips move the skirt; below the crotch each side follows its leg, blended across the middle
      const down = smooth(F.hipY + .9, F.crotchY - .8, p[1]), sd = smooth(-.75, .75, p[0]); const up = smooth(F.hipY + .2, F.waistY + 1, p[1]); const L1 = down * sd * .9, R1 = down * (1 - sd) * .9, rest = 1 - L1 - R1; return { i: [rootI, L['spine04'], hipL, hipR], w: [rest * (1 - up), rest * up, L1, R1] }; };
    const row = (j: number) => lerp(y0, hemY - .06, j / ny);
    for (let j = 0; j < ny; j++) for (let k = -M / 4; k < M * 3 / 4; k++) {
      const front = k < M / 4; const c: [number, number][] = [[k, row(j)], [k, row(j + 1)], [k + 1, row(j + 1)], [k + 1, row(j)]];
      for (const q of [0, 1, 2, 0, 2, 3]) { const [kk, y] = c[q], p = at(kk, y), nn = nrm(kk, y), th = kk / M * 2 * Math.PI; const A = kk <= M / 4 ? arc(th, y) : 2 - arc(th > Math.PI ? 2 * Math.PI - th : th, y) ; const X = front ? A : (kk <= M / 2 ? 2 - arc(th, y) : -(2 - arc(2 * Math.PI - th, y))); pos.push(...p); nor.push(...nn); uvOf(front ? 'tf' : 'tb', X, V(y)); const w = sk(p); si.push(...w.i); sw.push(...w.w); inner.push(0); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const neckline = neckShape(cut, F);
  const atlas = bakeAtlas(g, { hwNorm: (y: number) => y > F.armpitY - .3 ? hwAt(y) : armpitX, vTop, hemY, F, neckline, upper, isPants, quarter: (y: number) => R.half(y) / 2 }, atlasScale);
  const depth = neckline.front;
  return { geometry: geo, atlas, hemY, ring: R, offset: base, covers: (part, y, t, x, z) => {
    if (part === 'arm') return upper && t < cut.sleeve - .05 && cut.sleeve > .12;
    if (part === 'leg') return isPants ? y > hemY + .12 : isSkirt || upper ? y > hemY + .5 : false;
    if (isPants || isSkirt) return y < topY - .14 && y > hemY + .12;
    if (cut.open && z > 0) return false; return y > hemY + .15 && y < F.armpitY + .1 && y < depth(x) - .3; } };
}

function neckShape(c: Cut, F: Frame) {
  const nY = F.neckY, w = F.neckR; // necklines are heights as a function of x
  const curve = (depth: number, half: number, pow: number) => (x: number) => { const a = Math.abs(x) / half; return a >= 1 ? 99 : nY - .06 - depth * Math.pow(1 - Math.pow(a, pow), 1 / Math.max(1, pow * .6)); };
  switch (c.neck) {
    case 'v': return { front: curve(1.55, w * 1.32, 1), back: curve(.12, w * 1.3, 2.2), half: w * 1.3 };
    case 'scoop': return { front: curve(1.25, w * 1.75, 2.4), back: curve(.55, w * 1.7, 2.2), half: w * 1.7 };
    case 'strap': return { front: (x: number) => { const a = Math.abs(x); const hw = F.shoulderX; return a < hw * .56 ? F.armpitY + .55 - .12 * Math.cos(a) : a < hw * .72 ? 99 : F.armpitY + .1 + Math.max(0, (hw * .95 - a)) * .4; }, back: (x: number) => { const a = Math.abs(x), hw = F.shoulderX; return a < hw * .56 ? F.armpitY + .25 : a < hw * .72 ? 99 : F.armpitY; }, half: 0 };
    case 'turtle': return { front: () => nY + .5, back: () => nY + .55, half: 0 };
    case 'collar': return { front: curve(.62, w * 1.18, 1.25), back: curve(-.1, w * 1.15, 2), half: w * 1.16 };
    case 'hood': return { front: curve(.6, w * 1.3, 1.8), back: curve(.02, w * 1.25, 2), half: w * 1.28 };
    default: return { front: curve(.55, w * 1.36, 2.2), back: curve(.1, w * 1.34, 2.2), half: w * 1.35 };
  }
}

function normals(P: Float32Array, f: Uint32Array) {
  const N = new Float32Array(P.length);
  for (let i = 0; i < f.length; i += 4) { const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3, d = f[i + 3] * 3; const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c, d]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } }
  for (let i = 0; i < N.length; i += 3) { const l = hyp(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N;
}
function relax(P: Float32Array, f: Uint32Array, n: number, pin: Float32Array, it: number) {
  const S = new Float32Array(n * 3), C = new Float32Array(n);
  for (; it > 0; it--) { S.fill(0); C.fill(0); for (let i = 0; i < f.length; i += 4) for (let k = 0; k < 4; k++) { const a = f[i + k], b = f[i + ((k + 1) & 3)]; for (let q = 0; q < 3; q++) { S[a * 3 + q] += P[b * 3 + q]; S[b * 3 + q] += P[a * 3 + q]; } C[a]++; C[b]++; } for (let v = 0; v < n; v++) if (C[v] > 5) { const w = .5 * (1 - pin[v]); for (let q = 0; q < 3; q++) P[v * 3 + q] = lerp(P[v * 3 + q], S[v * 3 + q] / C[v], w); } }
}
function wrinkle(P: Float32Array, T: Float32Array, F: Frame, pants: boolean, ease: number, n: number) { // gentle gathers at elbow, knee and ankle
  const amp = .018 + ease * .03;
  for (let v = 0; v < n; v++) { const x = T[v * 3], y = T[v * 3 + 1], z = T[v * 3 + 2]; if (!pants && F.armW[v] < .5) continue; if (pants && y > F.crotchY - .3) continue; const S = x > 0 ? 'L' : 'R', l = limb(pants ? F.leg[S] : F.arm[S], x, y, z), rx = P[v * 3] - l.c[0], ry = P[v * 3 + 1] - l.c[1], rz = P[v * 3 + 2] - l.c[2], r = hyp(rx, ry, rz) || 1; const near = Math.exp(-(((l.t - (pants ? .52 : .54)) / .16) ** 2)) + .8 * smooth(.8, 1, l.t); const a = Math.atan2(rz, rx); const k = 1 + amp * near * Math.sin(l.t * (pants ? 75 : 60) + Math.sin(a) * 2.2 + (x > 0 ? 0 : 1.7)) / r; P[v * 3] = l.c[0] + rx * k; P[v * 3 + 1] = l.c[1] + ry * k; P[v * 3 + 2] = l.c[2] + rz * k; }
}

function bakeAtlas(g: GarmentInput, m: { hwNorm: (y: number) => number; vTop: number; hemY: number; F: Frame; neckline: ReturnType<typeof neckShape>; upper: boolean; isPants: boolean; quarter: (y: number) => number }, sc: number) {
  const cv = document.createElement('canvas'); cv.width = Math.round(ATL.w * sc); cv.height = Math.round(ATL.h * sc); const cx = cv.getContext('2d')!; const out = cx.createImageData(cv.width, cv.height), O = out.data;
  const col = new THREE.Color(g.color).getHex(THREE.SRGBColorSpace), CR = col >> 16, CG = (col >> 8) & 255, CB = col & 255; const { cut } = g; const F = m.F; const H = m.vTop - m.hemY;
  const px = [0, 0, 0];
  const samp = (im: ImageData, x: number, y: number) => { x = clamp(x, 0, im.width - 1.01); y = clamp(y, 0, im.height - 1.01); const i = x | 0, j = y | 0, u = x - i, v = y - j, W = im.width, D = im.data, a = (j * W + i) * 4, b = a + 4, c = a + W * 4, e = c + 4; const p = (1 - u) * (1 - v), q = u * (1 - v), r = (1 - u) * v, s = u * v; px[0] = D[a] * p + D[b] * q + D[c] * r + D[e] * s; px[1] = D[a + 1] * p + D[b + 1] * q + D[c + 1] * r + D[e + 1] * s; px[2] = D[a + 2] * p + D[b + 2] * q + D[c + 2] * r + D[e + 2] * s; };
  const at = (a: Float32Array, y: number) => { const f = clamp(y, 0, a.length - 1.01), i = f | 0; return lerp(a[i], a[i + 1], f - i); };
  for (const key in PANEL) {
    const [x0, y0, pw, ph] = PANEL[key as PK].map(v => Math.round(v * sc)); const torso = key[0] === 't', back = key[1] === 'b'; if (!torso && (!m.upper || cut.sleeve <= .03)) continue;
    const src = back ? g.back ?? g.front : g.front, mirrored = back && !g.back; const map = src?.map, im = src?.data; const flat = torso && map && !m.isPants ? flatten(map, y => m.quarter(Math.min(y, F.armpitY - .1)), m.vTop, m.hemY, m.upper ? (m.vTop - F.armpitY) / H : 0) : null; const neckF = back ? m.neckline.back : m.neckline.front;
    for (let j = 0; j < ph; j++) {
      const v = j / (ph - 1), y = m.vTop - v * H, hwRow = torso ? m.hwNorm(y) : 0;
      for (let i = 0; i < pw; i++) {
        const X = ((i / (pw - 1)) * 2 - 1) * XP; let r = CR, gg = CG, b = CB, al = v > .99 ? 0 : 255, shade = 1;
        // viewer sees the wearer's left on the right-hand side, same as the photo
        if (torso) {
          const dimX = X * hwRow;
          if (im && map) {
            const PX = mirrored ? X * .97 : back ? -X * .97 : X * .97; let yy = map.top + v * (map.bottom - map.top);
            if (m.upper && map.armpit != null) { const va = (m.vTop - F.armpitY) / H, y0s = F.neckY - .1, vs = cut.neck === 'turtle' && map.top < (map.shoulder ?? 0) - 6 ? 0 : (m.vTop - y0s) / H; yy = v < vs ? (map.shoulder ?? map.top) : v < va ? (vs === 0 && v < (m.vTop - y0s) / H ? lerp(map.top, map.shoulder!, v / ((m.vTop - y0s) / H)) : lerp(map.shoulder ?? map.top, map.armpit, Math.max(0, (v - (m.vTop - y0s) / H) / (va - (m.vTop - y0s) / H)))) : lerp(map.armpit, map.bottom, (v - va) / (1 - va)); }
            if (m.isPants && map.crotch != null) { const vc = (m.vTop - F.crotchY) / H; yy = v < vc ? lerp(map.top, map.crotch, v / vc) : lerp(map.crotch, map.bottom, (v - vc) / Math.max(.02, 1 - vc)); }
            yy = clamp(yy, map.top + 2, map.bottom - 2);
            let xx: number; if (m.isPants && map.inL && map.inR && yy > (map.crotch ?? 1e9)) { const a = Math.min(1, Math.abs(PX)); xx = PX < 0 ? lerp(at(map.inL, yy), at(map.left, yy), a) : lerp(at(map.inR, yy), at(map.right, yy), a); }
            else if (flat) { const c = at(flat.c, yy), hw = at(flat.hw, yy); xx = c + clamp(PX, -1, 1) * .985 * hw * flat.k(v); if (yy > flat.y0) yy = flat.y0 + (yy - flat.y0) * (at(flat.end, xx) - 3 - flat.y0) / Math.max(1, map.bottom - flat.y0); } else { const l = at(map.left, yy), rr = at(map.right, yy); xx = lerp(l, rr, (clamp(PX, -1, 1) * .985 + 1) / 2); }
            samp(im, xx, yy); r = px[0]; gg = px[1]; b = px[2];
          }
          if (m.upper) {
            const ny = neckF(dimX), dd = ny - y; if (dd < 0) al = 0; else if (dd < .13 && cut.neck !== 'strap' && ny < 90) shade = dd < .02 ? .8 : dd > .105 ? .8 : .97;
            if (cut.open && !back) { const gap = .1 + .55 * smooth(0, 1, v); const o = Math.abs(dimX) - gap; if (o < 0) al = 0; else if (o < .05) shade *= .85; }
            if (cut.sleeve <= .03 && y > F.armpitY - .1 && Math.abs(dimX) > F.shoulderX * .93) al = 0;
          }
          const hd = (1 - v) * H; if (hd < .012) al = 0; if (hd > .14 && hd < .165) shade *= .86;
          if (!m.upper && v * H > .3 && v * H < .325) shade *= .84;
        } else {
          if (im && map) {
            const left = key[0] === 'l', sv = map.sleeves; // wearer's left = viewer's right in a front photo
            const which = (left !== (back && !mirrored)) ? 1 : 0, S = sv?.[which];
            if (S) { const f = clamp(v, 0, 1) * (S.cx.length - 1.001), k = f | 0, t = f - k, c = (a: Float32Array) => lerp(a[k], a[k + 1], t), hw = c(S.hw) * .93 * clamp(X, -1, 1); samp(im, c(S.cx) + c(S.nx) * hw, c(S.cy) + c(S.ny) * hw); }
            else { const yy = lerp(map.top + (map.bottom - map.top) * .12, map.bottom - (map.bottom - map.top) * .08, v * .8), l = at(map.left, yy), rr = at(map.right, yy), u = lerp(.68, .95, (clamp(X, -1, 1) + 1) / 2); samp(im, which ? lerp(l, rr, u) : lerp(rr, l, u), yy); }
            r = px[0]; gg = px[1]; b = px[2];
          }
          const hd = (1 - v) * F.armLen * cut.sleeve; if (hd < .012) al = 0; if (hd > .12 && hd < .145) shade *= .86;
        }
        const o = ((y0 + j) * cv.width + x0 + i) * 4; O[o] = r * shade; O[o + 1] = gg * shade; O[o + 2] = b * shade; O[o + 3] = al;
      }
    }
  }
  cx.putImageData(out, 0, 0); return cv;
}

/** Lay the photo on the body at one constant scale, so prints and stripes keep their real shape.
 *  Where the body is narrower than the flat garment the extra cloth goes round the side, as it does when worn. */
function flatten(p: PhotoMap, quarter: (y: number) => number, vTop: number, hemY: number, va: number) {
  const n = p.left.length, a = Math.max(0, Math.round(p.top)), b = Math.min(n - 1, Math.round(p.bottom)), span = b - a, l = p.left.slice(), r = p.right.slice(), y0 = a + span * .6;
  for (let y = Math.round(a + span * .7); y <= b; y++) { l[y] = Math.min(l[y], l[y - 1]); r[y] = Math.max(r[y], r[y - 1]); } for (let y = b + 1; y < n; y++) { l[y] = l[b]; r[y] = r[b]; }
  const soft = (q: Float32Array) => { const w = Math.max(2, Math.round(span * .03)), o = new Float32Array(n); let sum = 0; const g = (i: number) => q[clamp(i, a, b)]; for (let i = -w; i <= w; i++) sum += g(a + i); for (let y = a; y <= b; y++) { o[y] = sum / (2 * w + 1); sum += g(y + w + 1) - g(y - w); } for (let y = 0; y < a; y++) o[y] = o[a]; for (let y = b + 1; y < n; y++) o[y] = o[b]; return o; };
  const c = soft(soft(l.map((v, i) => (v + r[i]) / 2))), hw = soft(l.map((v, i) => (r[i] - v) / 2)); const rows = 60, K = new Float32Array(rows + 1), yOf = (v: number) => p.armpit != null && va > 0 ? (v < va ? lerp(p.shoulder ?? p.top, p.armpit, v / va) : lerp(p.armpit, p.bottom, (v - va) / (1 - va))) : lerp(p.top, p.bottom, v);
  const w = (i: number) => hw[clamp(Math.round(yOf(i / rows)), a, b)] || 1, q = (i: number) => quarter(lerp(vTop, hemY, i / rows)); const ratio: number[] = []; for (let i = Math.ceil(va * rows); i <= rows; i++) ratio.push(w(i) / q(i)); ratio.sort((x, y) => x - y); const s = ratio[ratio.length >> 1]; for (let i = 0; i <= rows; i++) K[i] = i / rows < va ? 1 : clamp(q(i) * s / w(i), .68, 1); const f0 = Math.ceil(va * rows); for (let i = 0; i < f0; i++) K[i] = lerp(1, K[f0], i / f0);
  const end = new Float32Array(p.w).fill(b); for (let x = 0; x < p.w; x++) { let y = b; const m = Math.round(a + span * .75); while (y > m && !(p.left[y] <= x && x <= p.right[y])) y--; end[x] = y; }
  return { c, hw, y0, end: soften(end, Math.round(p.w * .02)), k: (v: number) => { const f = clamp(v) * (rows - .001), i = f | 0; return lerp(K[i], K[i + 1], f - i); } };
}
const soften = (q: Float32Array, w: number) => { const o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) { let m = q[i], t = 0; for (let d = -w; d <= w; d += 2) { m += q[clamp(i + d, 0, q.length - 1)]; t++; } o[i] = Math.min(q[i], (m - q[i]) / t); } return o; };
