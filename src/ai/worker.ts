import * as ort from 'onnxruntime-web/wasm';

ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
const sess = new Map<string, Promise<ort.InferenceSession>>();
async function bytes(url: string, id: string) {
  let cache: Cache | null = null; try { cache = await caches.open('yijian-models-v1'); } catch { /* private mode */ }
  let r = await cache?.match(url); const cached = !!r; if (!r) { r = await fetch(url); if (!r.ok) throw new Error('AI 模型下载失败（' + r.status + '）'); }
  const total = +(r.headers.get('content-length') || r.headers.get('x-linked-size') || 0), rd = r.body!.getReader(), parts: Uint8Array[] = []; let got = 0, last = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (!cached && performance.now() - last > 120) { last = performance.now(); postMessage({ progress: { id, got, total } }); } }
  const b = new Uint8Array(got); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } if (!cached) { try { await cache?.put(url, new Response(b, { headers: { 'content-length': String(got) } })); } catch { /* storage full: still usable */ } } postMessage({ progress: { id, got: 1, total: 1, done: true } }); return b;
}
const open = (id: string, url: string) => { let s = sess.get(id); if (!s) { s = bytes(url, id).then(b => ort.InferenceSession.create(b, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })); s.catch(() => sess.delete(id)); sess.set(id, s); } return s; };
let queue: Promise<unknown> = Promise.resolve();
onmessage = e => { const { n, task, url, base, data, size } = e.data; if (base) { ort.env.wasm.wasmPaths = base; } queue = queue.then(async () => { try { const s = await open(task, url); if (task !== 'warm' && !data) { postMessage({ n, out: null }); return; } const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, size, size]) }); const o = r[task === 'mask' ? s.outputNames[0] : s.outputNames[s.outputNames.length - 1]].data as Float32Array, c = o.slice(); (postMessage as any)({ n, out: c }, [c.buffer]); } catch (x: any) { postMessage({ n, err: String(x?.message ?? x) }); } }); };
