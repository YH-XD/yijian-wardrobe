import { box, components, ctx, newCanvas } from './photo';
/** Presses a laid-out garment like a steam iron would.
 *  The cloth's own colours are found first. Whatever is lighter, darker or tinted only because the cloth is creased or lit
 *  unevenly goes back to the cloth's colour. Prints, stripes, seams, pockets, buttons and weave are left as photographed.
 *  No picture is generated: every pixel is still the photo's pixel times a smooth correction. */
type C3 = [number, number, number];
export interface IronOptions { k: number; fine: number; folds: boolean; px: number }
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lab = (r: number, g: number, b: number): C3 => { const R = Math.cbrt(r), G = Math.cbrt(g), B = Math.cbrt(b); return [116 * (R * .22 + G * .7 + B * .08), 320 * (R - G), 130 * (G - B)]; };
const d2 = (a: C3, b: C3) => (a[0] - b[0]) ** 2 * .6 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
/** tint without brightness: a shadow on red cloth has the same tint as the lit part */
const tint = (c: C3): [number, number] => { const L = Math.max(14, c[0]); return [c[1] / L * 60, c[2] / L * 60]; };

interface Group { m: C3[]; n: number }
/** cloth colours, with light and dark sides of the same crease counted as one colour */
function groups(P: C3[]): Group[] {
  const K = 9, C: C3[] = [[...P[P.length >> 1]]]; while (C.length < K) { let far = -1, f = P[0]; for (let i = 0; i < P.length; i += 3) { let m = 1e9; for (const q of C) m = Math.min(m, d2(P[i], q)); if (m > far) { far = m; f = P[i]; } } C.push([...f]); }
  const own = new Uint8Array(P.length); let N: number[] = [];
  for (let it = 0; it < 8; it++) { const S = C.map(() => [0, 0, 0, 0]); P.forEach((p, i) => { let m = 1e9, b = 0; for (let j = 0; j < K; j++) { const d = d2(p, C[j]); if (d < m) { m = d; b = j; } } own[i] = b; const s = S[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }); S.forEach((s, j) => { if (s[3]) C[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; }); N = S.map(s => s[3] / P.length); }
  // creases give a run of in-between tones; stripes and prints jump from one tone to the next and leave a gap
  const gap = (a: number, b: number) => { const lo = Math.min(C[a][0], C[b][0]), hi = Math.max(C[a][0], C[b][0]), w = Math.max(1.2, (hi - lo) / 9), n = 24, H = new Float64Array(n), z = lo - w * 6; P.forEach((p, i) => { if (own[i] === a || own[i] === b) H[clamp((p[0] - z) / w | 0, 0, n - 1)]++; }); const s = H.map((_, i) => (H[Math.max(0, i - 1)] + H[i] * 2 + H[Math.min(n - 1, i + 1)]) / 4), A = clamp((lo - z) / w | 0, 0, n - 1), B = clamp((hi - z) / w | 0, 0, n - 1); let v = 1e9; for (let i = A; i <= B; i++) v = Math.min(v, s[i]); const pk = (i: number) => Math.max(s[Math.max(0, i - 1)], s[i], s[Math.min(n - 1, i + 1)]); return v / Math.max(1, Math.min(pk(A), pk(B))); };
  const ord = C.map((_, i) => i).filter(i => N[i] > .003).sort((a, b) => N[b] - N[a]), G: (Group & { id: number[] })[] = [];
  for (const i of ord) { const t = tint(C[i]); const g = G.find(q => q.id.some(j => { const u = tint(C[j]), dark = Math.max(0, 78 - Math.min(C[i][0], C[j][0])), r = C[i][0] / Math.max(1, C[q.id[0]][0]); return Math.hypot(t[0] - u[0], t[1] - u[1]) < 3.6 + Math.hypot(...u) * .1 + dark * .3 && Math.abs(C[i][0] - C[j][0]) < 9 + dark * .25 && gap(i, j) > .4; })); if (g) { g.id.push(i); g.m.push(C[i]); g.n += N[i]; } else G.push({ id: [i], m: [C[i]], n: N[i] }); }
  return G.sort((a, b) => b.n - a.n).slice(0, 6);
}

export function iron(c: HTMLCanvasElement, o: IronOptions): HTMLCanvasElement {
  const w = c.width, h = c.height, n = w * h, S = Math.max(w, h), im = ctx(c).getImageData(0, 0, w, h), D = im.data; if (o.k <= 0) return c;
  const I = new Float32Array(n); for (let i = 0; i < n; i++) I[i] = +(D[i * 4 + 3] > 250); { const e = box(I, w, h, 3); for (let i = 0; i < n; i++) I[i] = +(e[i] > .999); }
  const V = [0, 1, 2].map(q => { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = D[i * 4 + q] / 255; return f; }), [R, G, B] = V;
  const hold = o.folds ? pleats(V, I, w, h, S) : null;
  const rows = bands(V, I, w, h); if (rows) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let q = 0; q < 3; q++) V[q][y * w + x] /= rows[q][y];
  const was = V.map(f => f.slice());
  for (const [rad, ds, fine] of [[S * .034, 6, false], [Math.max(5, o.px * 2.3), 2, true]] as const) { const k = fine ? o.k * o.fine : o.k; if (k > .02) pass(rad, ds, fine, k); }
  // prints and drawn lines get the same correction as the cloth right around them, so they never fade into it
  { const M = motif(was, I, w, h, S, o.px), keep = new Float32Array(n); for (let i = 0; i < n; i++) keep[i] = I[i] * (1 - M[i]) ** 2; const r = Math.max(5, o.px * 4), ks = box(keep, w, h, r); for (let q = 0; q < 3; q++) { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = V[q][i] / Math.max(.004, was[q][i]) * keep[i]; const b = box(g, w, h, r); for (let i = 0; i < n; i++) if (M[i] > .01 && ks[i] > .04) V[q][i] = Math.min(.99, lerp(V[q][i], was[q][i] * b[i] / ks[i], M[i])); } }
  if (rows) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let q = 0; q < 3; q++) V[q][y * w + x] *= rows[q][y];
  for (let i = 0; i < n; i++) if (D[i * 4 + 3]) for (let q = 0; q < 3; q++) D[i * 4 + q] = V[q][i] * 255;
  const out = newCanvas(w, h); ctx(out).putImageData(im, 0, 0); return out;

  /** a crease or a shaded side can look like another colour. Shade fades in softly; a print, stripe, collar or trim has a crisp edge */
  function shades(W: Float32Array[], sm: Float32Array[]) {
    if (W.length < 2) return; const Y = new Float32Array(n); for (let i = 0; i < n; i++) Y[i] = sm[0][i] * .299 + sm[1][i] * .587 + sm[2][i] * .114; let t = 0, area = 0; const mc = [0, 0, 0]; for (let i = 0; i < n; i += 3) if (I[i]) { area += 3; const v = W[0][i]; t += v; for (let q = 0; q < 3; q++) mc[q] += sm[q][i] * v; } if (t * 3 < area * .22) return; for (let q = 0; q < 3; q++) mc[q] /= t; const y0 = mc[0] * .299 + mc[1] * .587 + mc[2] * .114, T0 = tint(lab(mc[0], mc[1], mc[2])), dark = Math.max(0, 80 - lab(mc[0], mc[1], mc[2])[0]);
    const own = new Uint8Array(n); for (let i = 0; i < n; i++) if (I[i]) { let b = 0; for (let q = 1; q < W.length; q++) if (W[q][i] > W[b][i]) b = q; own[i] = b; } const f = new Float32Array(n);
    for (let q = 1; q < W.length; q++) { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = +(own[i] === q); const { lab: L, sizes } = components(m, w, h), N = sizes.length, su = [0, 1, 2].map(() => new Float64Array(N)), g: number[][] = sizes.map(() => []);
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, l = L[i]; if (!l) continue; for (let j = 0; j < 3; j++) su[j][l] += sm[j][i]; if ((m[i - 1] && m[i + 1] && m[i - w] && m[i + w]) || sizes[l] < 26 || !I[i - 2] || !I[i + 2] || !I[i - 2 * w] || !I[i + 2 * w]) continue; g[l].push(Math.hypot(Y[i + 2] - Y[i - 2], Y[i + 2 * w] - Y[i - 2 * w]) / 4); }
      const soft = sizes.map((v, l) => { if (!l || v < 26 || g[l].length < 6) return 0; const c = su.map(u => u[l] / v), yc = c[0] * .299 + c[1] * .587 + c[2] * .114, u = tint(lab(c[0], c[1], c[2])), dy = Math.abs(yc - y0); if (dy < y0 * .05 || Math.hypot(u[0] - T0[0], u[1] - T0[1]) > 5 + Math.hypot(...T0) * .16 + dark * .35) return 0; const e = g[l].sort((a, b) => a - b), top = e[Math.floor(e.length * .72)]; return +(dy / Math.max(1e-5, top) > o.px * 2.9 + 3); });
      for (let i = 0; i < n; i++) if (soft[L[i]] && L[i]) f[i] = 1; }
    const near = box(f, w, h, Math.max(2, o.px)); for (let i = 0; i < n; i++) { const a = clamp(near[i] * 2.5); if (a > .01) for (let q = 0; q < W.length; q++) W[q][i] = lerp(W[q][i], q ? 0 : 1, a); }
  }
  function pass(rad: number, ds: number, fine: boolean, k: number) {
    const sm = V.map(f => box(f, w, h, 1)), px = (i: number) => lab(sm[0][i], sm[1][i], sm[2][i]), P: C3[] = [], st = Math.max(1, Math.round(n / 34000)); for (let i = 0; i < n; i += st) if (I[i]) P.push(px(i)); if (P.length < 300) return;
    const Gs = groups(P), N = Gs.length, W = Gs.map(() => new Float32Array(n)); { const d = new Float64Array(N); for (let i = 0; i < n; i++) if (D[i * 4 + 3]) { const p = px(i); let t = 0; for (let q = 0; q < N; q++) { let m = 1e9; for (const v of Gs[q].m) m = Math.min(m, d2(p, v)); d[q] = Math.exp(-m / 55) + 1e-9; t += d[q]; } for (let q = 0; q < N; q++) W[q][i] = (d[q] / t) ** 2; } }
    shades(W, sm);
    const W2 = Math.ceil(w / ds), H2 = Math.ceil(h / ds), n2 = W2 * H2, r = rad / ds; const down = (f: Float32Array, g?: Float32Array) => { const o2 = new Float32Array(n2); for (let y = 0; y < h; y++) { const a = (y / ds | 0) * W2, b = y * w; for (let x = 0; x < w; x++) if (I[b + x]) o2[a + (x / ds | 0)] += g ? f[b + x] * g[b + x] : f[b + x]; } return box(box(o2, W2, H2, r), W2, H2, r * .5); };
    let F0: Float32Array[] | null = null; const all = down(I), gain = V.map(() => new Float32Array(n)), sum = new Float32Array(n);
    for (let q = 0; q < N; q++) { const wq = W[q]; let tot = 0; const H = new Float64Array(512); for (let i = 0; i < n; i += 5) if (I[i]) { const y = R[i] * .299 + G[i] * .587 + B[i] * .114; H[Math.min(511, y * 512 | 0)] += wq[i]; tot += wq[i]; } if (tot * 5 < S * .8) continue;
      let acc = 0, a = 0, b = 1; for (let v = 0; v < 512; v++) { const p = acc; acc += H[v]; if (p < tot * .46 && acc >= tot * .46) a = v / 512; if (p < tot * .64 && acc >= tot * .64) { b = (v + 1) / 512; break; } } const ref = [0, 0, 0]; let rn = 0; for (let i = 0; i < n; i += 3) if (I[i] && wq[i] > .5) { const y = R[i] * .299 + G[i] * .587 + B[i] * .114; if (y >= a && y <= b) { ref[0] += R[i]; ref[1] += G[i]; ref[2] += B[i]; rn++; } } if (rn < 20) continue; for (let j = 0; j < 3; j++) ref[j] /= rn;
      const lead = !q ? (F0 = [0, 1, 2, 3].map(() => new Float32Array(n))) : null, ww = down(wq), lo = V.map(f => down(f, wq)), lim = fine ? [.6, 1.7] : [.42, 2.4];
      for (let y = 0; y < h; y++) { const fy = clamp((y + .5) / ds - .5, 0, H2 - 1.001), Y = fy | 0, v = fy - Y; for (let x = 0; x < w; x++) { const i = y * w + x; if (!D[i * 4 + 3] || (q && wq[i] < 1e-4)) continue; const fx = clamp((x + .5) / ds - .5, 0, W2 - 1.001), X = fx | 0, u = fx - X, p = Y * W2 + X; const bl = (f: Float32Array) => (f[p] * (1 - u) + f[p + 1] * u) * (1 - v) + (f[p + W2] * (1 - u) + f[p + W2 + 1] * u) * v; const s = bl(ww), t = bl(all); sum[i] += wq[i]; const sure = s < 1e-3 ? 0 : fine ? clamp((s / Math.max(1e-3, t) - .5) / .3) : clamp(s / Math.max(1e-3, t) / .3); const m0 = q && F0 ? F0[3][i] : 0; if (!sure) { for (let j = 0; j < 3; j++) { gain[j][i] += wq[i] * (m0 ? lerp(1, F0![j][i], m0) : 1); if (lead) lead[j][i] = 1; } continue; }
        // a tint that drifts slowly over the cloth is the room's light; a small change of tint is a print, so close up only brightness moves
        const a0 = bl(lo[0]) / s, a1 = bl(lo[1]) / s, a2 = bl(lo[2]) / s, gy = (ref[0] * .299 + ref[1] * .587 + ref[2] * .114 + .014) / (a0 * .299 + a1 * .587 + a2 * .114 + .014); [a0, a1, a2].forEach((v, j) => { const e = Gs[q].n < .25 ? 0 : fine ? .07 : .15, own = clamp((ref[j] + .014) / (v + .014), gy * (1 - e), gy * (1 + e)); let g = lerp(1, clamp(own, lim[0], lim[1]), sure); if (lead) lead[j][i] = g; else if (m0) g = lerp(g, F0![j][i], m0); gain[j][i] += wq[i] * g; }); if (lead) lead[3][i] = clamp((s / Math.max(1e-3, t) - .04) / .22); } } }
    for (let i = 0; i < n; i++) if (sum[i] > 0) { const kk = k * (hold ? 1 - hold[i] * (fine ? 1 : .55) : 1), g = [0, 1, 2].map(j => Math.pow(gain[j][i] / sum[i], kk)), top = Math.max(R[i] * g[0], G[i] * g[1], B[i] * g[2]), z = top > .985 ? .985 / top : 1; for (let j = 0; j < 3; j++) V[j][i] *= g[j] * z; }
  }
}
/** brightness that thin light strokes add on top of the cloth around them */
function strokes(Y: Float32Array, w: number, h: number, r: number) {
  const run = (src: Float32Array, lo: boolean) => { const t = new Float32Array(src.length), o = new Float32Array(src.length), f = lo ? Math.min : Math.max; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = src[y * w + x]; for (let k = -r; k <= r; k++) { const a = x + k; if (a >= 0 && a < w) v = f(v, src[y * w + a]); } t[y * w + x] = v; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = t[y * w + x]; for (let k = -r; k <= r; k++) { const a = y + k; if (a >= 0 && a < h) v = f(v, t[a * w + x]); } o[y * w + x] = v; } return o; };
  const base = run(run(Y, true), false), o = new Float32Array(Y.length); for (let i = 0; i < o.length; i++) o[i] = (Y[i] - base[i]) / (base[i] + .04); return o;
}
const luma = (V: Float32Array[]) => { const Y = new Float32Array(V[0].length); for (let i = 0; i < Y.length; i++) Y[i] = V[0][i] * .299 + V[1][i] * .587 + V[2][i] * .114; return Y; };
/** where a print sits: thin light strokes, or a tint that differs from the cloth around it (0..1) */
function motif(V: Float32Array[], I: Float32Array, w: number, h: number, S: number, px: number) {
  const n = w * h, sm = V.map(f => box(f, w, h, 1)), T = strokes(box(luma(V), w, h, 1), w, h, Math.max(3, Math.round(px * 1.8))), a = new Float32Array(n), b = new Float32Array(n), dk = new Float32Array(n); for (let i = 0; i < n; i++) if (I[i]) { const c = lab(sm[0][i], sm[1][i], sm[2][i]), t = tint(c); a[i] = t[0]; b[i] = t[1]; dk[i] = Math.max(0, 76 - c[0]); }
  const r = S * .04, m = box(I, w, h, r), A = box(a, w, h, r), B = box(b, w, h, r), o = new Float32Array(n); for (let i = 0; i < n; i++) if (I[i]) o[i] = Math.max(clamp((T[i] - .16) / .16), clamp((Math.hypot(a[i] - A[i] / m[i], b[i] - B[i] / m[i]) - 5 - dk[i] * .22) / 5)); return box(o, w, h, Math.max(1, px * .5));
}
/** soft tone-on-tone stripes: a band that reaches from side to side at the same height is woven in, a crease never does that */
function bands(V: Float32Array[], I: Float32Array, w: number, h: number): Float32Array[] | null {
  const side = (a: number, b: number) => V.map(f => { const o = new Float32Array(h); for (let y = 0; y < h; y++) { const v: number[] = []; for (let x = a; x < b; x += 4) if (I[y * w + x]) v.push(f[y * w + x]); if (v.length < 12) { o[y] = -1; continue; } v.sort((p, q) => p - q); o[y] = v[v.length >> 1]; } return o; });
  let x0 = w, x1 = 0; const mid = Math.round(h * .62); for (let x = 0; x < w; x++) if (I[mid * w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } const W = x1 - x0; if (W < w * .2) return null; const c = (x0 + x1) / 2 | 0, l = side(x0 + W * .08 | 0, c - W * .04 | 0), r = side(c + W * .04 | 0, x1 - W * .08 | 0);
  const ys: number[] = []; for (let y = 0; y < h; y++) if (l[1][y] > 0 && r[1][y] > 0) ys.push(y); if (ys.length < h * .25) return null; const a = ys[0], b = ys[ys.length - 1];
  // compare left and right halves after taking out the slow fall-off of light
  const hp = (p: Float32Array[]) => { const L = ys.map(y => p[0][y] * .299 + p[1][y] * .587 + p[2][y] * .114), R2 = Math.round(L.length * .16); return L.map((v, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - R2); j <= Math.min(L.length - 1, i + R2); j += 3) { s += L[j]; k++; } return v / (s / k) - 1; }); };
  const A = hp(l), B = hp(r), k0 = Math.round(A.length * .12); let ab = 0, aa = 0, bb = 0, k = 0; for (let i = k0; i < A.length - k0 * .4; i++) { ab += A[i] * B[i]; aa += A[i] * A[i]; bb += B[i] * B[i]; k++; } const cor = ab / Math.sqrt(aa * bb + 1e-9), amp = Math.sqrt(Math.min(aa, bb) / k); bandInfo.last = [+cor.toFixed(2), +amp.toFixed(3)]; if (cor < .72 || amp < .03) return null;
  return V.map((_, q) => { const p = new Float32Array(h); let m = 0; for (const y of ys) { p[y] = (l[q][y] + r[q][y]) / 2; m += p[y]; } m /= ys.length; let last = p[a]; for (let y = 0; y < h; y++) { if (y >= a && y <= b && p[y] > 0) last = p[y]; p[y] = Math.max(.08, last) / m; } const o = p.slice(); for (let y = 2; y < h - 2; y++) o[y] = (p[y - 2] + p[y - 1] + p[y] + p[y + 1] + p[y + 2]) / 5; return o; });
}
export const bandInfo: { last: number[] } = { last: [] };
/** gathers and pleats run down the skirt side by side and belong to the design; stray creases go every way */
function pleats(V: Float32Array[], I: Float32Array, w: number, h: number, S: number) {
  const s = 4, W = Math.floor(w / s), H = Math.floor(h / s), Y = new Float32Array(W * H), xx = new Float32Array(W * H), yy = new Float32Array(W * H), m = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * s * w + x * s; Y[y * W + x] = V[0][i] * .299 + V[1][i] * .587 + V[2][i] * .114; m[y * W + x] = I[i]; }
  const Z = box(Y, W, H, 2); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; if (!m[i] || !m[i - 2] || !m[i + 2] || !m[i - 2 * W] || !m[i + 2 * W]) continue; const l = Z[i] + .05; xx[i] = ((Z[i + 2] - Z[i - 2]) / l) ** 2; yy[i] = ((Z[i + 2 * W] - Z[i - 2 * W]) / l) ** 2; }
  const a = box(xx, W, H, S * .035 / s), b = box(yy, W, H, S * .035 / s), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = Math.min(H - 1, y / s | 0) * W + Math.min(W - 1, x / s | 0), t = a[i] + b[i]; o[y * w + x] = t < 1e-5 ? 0 : clamp(((a[i] - b[i]) / t - .3) / .35) * clamp(t / 6e-4) * .7; } return box(o, w, h, 10);
}

/** compares the piece before and after pressing: main colours, second colours and the edges of prints must all still be there */
export function check(a: HTMLCanvasElement, b: HTMLCanvasElement, px = 1) {
  // drawn lines are too thin for the small copy below, so they are compared at full size
  let line = 1; { const W = a.width, H = a.height, r = Math.max(3, Math.round(px * 1.8)), G = [a, b].map(c => { const D = ctx(c).getImageData(0, 0, W, H).data, Y = new Float32Array(W * H); for (let i = 0; i < Y.length; i++) Y[i] = D[i * 4 + 3] > 250 ? (D[i * 4] * .299 + D[i * 4 + 1] * .587 + D[i * 4 + 2] * .114) / 255 : 0; return { D, T: strokes(box(Y, W, H, 1), W, H, r) }; }), e = new Float32Array(W * H); for (let i = 0; i < e.length; i++) e[i] = +(G[0].D[i * 4 + 3] > 250); const inn = box(e, W, H, r * 2 + 1); let p = 0, q = 0, k = 0, t = 0; for (let i = 0; i < e.length; i++) if (inn[i] > .999) { t++; const v = G[0].T[i]; if (v > .25) { p += v; q += Math.min(v, G[1].T[i]); k++; } } if (k > t * .006) line = q / p; }
  const w = 240, h = 300, get = (c: HTMLCanvasElement) => { const t = newCanvas(w, h), x = ctx(t); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; }, A = get(a), B = get(b), n = w * h, on = new Uint8Array(n); for (let i = 0; i < n; i++) on[i] = +(A[i * 4 + 3] > 250 && B[i * 4 + 3] > 250);
  const mid = (D: Uint8ClampedArray) => [0, 1, 2].map(q => { const H = new Uint32Array(256); let t = 0; for (let i = 0; i < n; i++) if (on[i]) { H[D[i * 4 + q]]++; t++; } let s = 0; for (let v = 0; v < 256; v++) { s += H[v]; if (s >= t / 2) return v; } return 0; }), p = mid(A), r = mid(B), colour = Math.hypot(...p.map((v, i) => v - r[i]));
  const L = (D: Uint8ClampedArray) => { const o = Array.from({ length: n }, (_, i) => lab(D[i * 4] / 255, D[i * 4 + 1] / 255, D[i * 4 + 2] / 255)); return o; }, LA = L(A), LB = L(B);
  // crisp steps in colour or strong steps in brightness are design; count how much of their contrast is left
  let was = 0, now = 0, cnt = 0, tot = 0; for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (!on[i] || !on[i + 2] || !on[i + 2 * w]) continue; tot++; for (const j of [i + 2, i + 2 * w]) { const da = Math.hypot(LA[i][1] - LA[j][1], LA[i][2] - LA[j][2]) + Math.abs(LA[i][0] - LA[j][0]) * .35, db = Math.hypot(LB[i][1] - LB[j][1], LB[i][2] - LB[j][2]) + Math.abs(LB[i][0] - LB[j][0]) * .35; if (da > 9 + Math.max(0, 76 - Math.min(LA[i][0], LA[j][0])) * .5) { was += da; now += Math.min(da, db); cnt++; } } }
  // a hanger or a bit of wall left in the neck: a neutral patch at the very top that looks nothing like the cloth
  const m = new Uint8Array(n), main = lab(p[0] / 255, p[1] / 255, p[2] / 255); let y0 = h, y1 = 0; for (let i = 0; i < n; i++) if (on[i]) { const y = i / w | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } for (let i = 0; i < n; i++) if (on[i] && (i / w | 0) < y0 + (y1 - y0) * .2) m[i] = +(d2(LA[i], main) > 320 && Math.hypot(LA[i][1], LA[i][2]) < 24 && Math.hypot(tint(LA[i])[0] - tint(main)[0], tint(LA[i])[1] - tint(main)[1]) > 10); const g = components(m, w, h), top = new Uint32Array(g.sizes.length); for (let i = w; i < n; i++) if (g.lab[i] && !on[i - w]) top[g.lab[i]]++; const hanger = g.sizes.some((v, l) => l > 0 && v > tot * .012 && v < tot * .16 && top[l] > 5 && (() => { const c: C3 = [0, 0, 0]; for (let i = 0; i < n; i++) if (g.lab[i] === l) for (let q = 0; q < 3; q++) c[q] += LA[i][q] / v; let same = 0; for (let i = 0; i < n; i++) if (on[i] && g.lab[i] !== l && d2(LA[i], c) < 160) same++; return same < tot * .03; })());
  return { hanger, colour: Math.round(colour), print: +Math.min(line, cnt < tot * .004 ? 1 : now / was).toFixed(2) };
}
