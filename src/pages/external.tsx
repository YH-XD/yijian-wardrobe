import { useEffect, useRef, useState } from 'preact/hooks';
import { GEMINI_GEM_URL } from '../logic/ai-provider';
import { CATS, TYPES, type Cat } from '../logic/taxonomy';
import { S, saveSet, useStore } from '../logic/store';
import { exactFile, norm, records, type RecordRow } from '../logic/external-record';
import { importExternal, inspectPng } from '../logic/external-import';
import { plan, rowName, type Plan } from '../logic/import-plan';
import { authorize, DriveError, EXPLAIN, findRoots, loadGoogle, parseFolder, scanDrive, type Root } from '../logic/drive-import';
import { ROOT_NAME } from '../logic/drive-names';
import { GOOGLE_CLIENT_ID } from '../logic/site-config';
import { Btn, Chips, go, Head, Icon, Sheet, toast } from '../ui/kit';

type Source = { name: string; md5Checksum?: string; read: () => Promise<Blob> };
type Entry = { key: string; row: RecordRow; type: string; on: boolean; state: 'wait' | 'ok' | 'bad'; why?: string; png?: Blob; url?: string };
type Note = { title: string; next: string; gem?: boolean };
const PAGE = 20;
const zh = (s: string) => /[\u4e00-\u9fff]/.test(s);
const tell = (e: unknown): Note => { const [title, next] = EXPLAIN[e instanceof DriveError ? e.code : 'other']; return e instanceof Error && !(e instanceof DriveError) && zh(e.message) ? { title: '没有读取成功', next: e.message } : { title, next, gem: e instanceof DriveError && e.code === 'nosheet' }; };
const why = (e: unknown) => e instanceof DriveError ? EXPLAIN[e.code].join('。') : e instanceof Error && zh(e.message) ? e.message : '这件没有读取成功。请再试一次。';
const Gem = ({ children }: { children: string }) => <a class="btn main gem-link" href={GEMINI_GEM_URL} target="_blank" rel="noopener noreferrer"><Icon n="hanger" s={19} /><span>{children}</span></a>;

export function External() {
  useStore();
  const [profile] = useState(S.set.profile), [busy, setBusy] = useState(''), [ready, setReady] = useState(false), [note, setNote] = useState<Note | null>(GOOGLE_CLIENT_ID ? null : { title: EXPLAIN.setup[0], next: EXPLAIN.setup[1] });
  const [roots, setRoots] = useState<Root[]>([]), [from, setFrom] = useState(''), [got, setGot] = useState<Plan | null>(null), [list, setList] = useState<Entry[]>([]), [show, setShow] = useState(PAGE), [open, setOpen] = useState<string | null>(null), [link, setLink] = useState(''), [saving, setSaving] = useState(false);
  const [csv, setCsv] = useState<{ name: string; rows: RecordRow[] } | null>(null), [pics, setPics] = useState<File[]>([]);
  const token = useRef(''), src = useRef<Source[]>([]), turn = useRef(0), urls = useRef<string[]>([]);
  const patch = (key: string, p: Partial<Entry>) => setList(l => l.map(e => e.key === key ? { ...e, ...p } : e));
  const clear = () => { turn.current++; urls.current.forEach(u => URL.revokeObjectURL(u)); urls.current = []; setGot(null); setList([]); setRoots([]); setFrom(''); setShow(PAGE); };
  const prepare = () => { if (!GOOGLE_CLIENT_ID) return; setNote(null); loadGoogle().then(() => setReady(true), e => setNote(tell(e))); };
  useEffect(() => { prepare(); return () => { turn.current++; token.current = ''; urls.current.forEach(u => URL.revokeObjectURL(u)); }; }, []);

  const load = async (e: Entry, t: number) => {
    try { const f = exactFile(src.current, e.row['Processed Image File Name'])!, png = await f.read(); await inspectPng(png); if (t !== turn.current) return; const url = URL.createObjectURL(png); urls.current.push(url); patch(e.key, { state: 'ok', png, url, why: undefined }); }
    catch (err) { if (t !== turn.current) return; if (err instanceof DriveError && err.code === 'expired') { token.current = ''; setNote(tell(err)); } patch(e.key, { state: 'bad', why: why(err) }); }
  };
  const loadAll = async (es: Entry[]) => { const t = turn.current, q = [...es]; await Promise.all([0, 1, 2].map(async () => { for (let e = q.shift(); e && t === turn.current; e = q.shift()) await load(e, t); })); };
  const present = (rows: RecordRow[], files: Source[], kind: 'drive' | 'files') => {
    src.current = files; const p = plan(rows, files, S.items.filter(i => i.profile === profile && i.external).map(i => i.external!), TYPES, kind);
    const es: Entry[] = p.fresh.map(x => ({ key: x.row['Unique ID'], row: x.row, type: x.type, on: !!x.type, state: 'wait' })); setGot(p); setList(es); setShow(PAGE); loadAll(es.slice(0, PAGE));
  };

  const remember = (r?: { id: string; name: string }) => { const d = { ...S.set.drive }; if (r) d[profile] = { id: r.id, name: r.name }; else delete d[profile]; return saveSet({ drive: d }); };
  // 登录窗口必须在按下按钮的当下打开，所以 authorize 前面不能有其他等待
  const read = async (o: { root?: Root; link?: string; search?: boolean; account?: boolean } = {}) => {
    clear(); setNote(null); setBusy(o.root ? '正在读取衣服' : '等你在 Google 的窗口登录');
    try {
      if (o.link !== undefined) parseFolder(o.link); if (o.account) token.current = '';
      if (!token.current) token.current = await authorize(GOOGLE_CLIENT_ID, o.account ? 'select_account' : '');
      setBusy('正在读取衣服'); let id = o.link ?? o.root?.id ?? '', res: Awaited<ReturnType<typeof scanDrive>> | undefined; const kept = S.set.drive?.[profile];
      if (!id && kept && !o.search && !o.account) try { res = await scanDrive(token.current, kept.id); } catch (e) { if (!(e instanceof DriveError && e.code === 'gone')) throw e; await remember(); }
      if (!res && !id) {
        const found = await findRoots(token.current);
        if (!found.length) { setNote({ title: '还没有衣见的文件夹', next: `在你的 Google Drive 里找不到“${ROOT_NAME}”。请先到 Gemini 修一件衣服并存起来，它会自动建立，然后再回来读取。`, gem: true }); return; }
        if (found.length > 1) { setRoots(found); return; }
        id = found[0].id;
      }
      res ??= await scanDrive(token.current, id); if (o.link === undefined) await remember(res);
      let rows: RecordRow[]; try { rows = records(res.csv); } catch { throw new DriveError('badsheet'); }
      const d = res; setFrom(d.name); present(rows, d.files.map(f => ({ name: f.name, md5Checksum: f.md5Checksum, read: () => d.download(f) })), 'drive');
    } catch (e) { if (e instanceof DriveError && e.code === 'expired') token.current = ''; setNote(tell(e)); } finally { setBusy(''); }
  };
  const fromFiles = (c: typeof csv, p: File[]) => { clear(); setNote(null); if (c && p.length) present(c.rows, p.map(f => ({ name: f.name, read: async () => f })), 'files'); };

  const seen = list.slice(0, show), chosen = seen.filter(e => e.on && e.type && e.state === 'ok'), cur = list.find(e => e.key === open);
  const commit = async () => {
    setSaving(true); let n = 0, bad = 0, wish = 0;
    for (const e of chosen) try { const o = exactFile(src.current, e.row['Original Image File Name']); await importExternal(e.row, e.png!, o ? await o.read() : undefined, profile, e.type); n++; if (norm(e.row['Item Status']) === 'wishlist') wish++; setList(l => l.filter(x => x.key !== e.key)); }
      catch (err) { bad++; if (err instanceof DriveError && err.code === 'expired') { token.current = ''; setNote(tell(err)); } patch(e.key, { state: 'bad', why: why(err) }); }
    setSaving(false); if (n) toast(`已放进衣橱 ${n} 件${bad ? `，还有 ${bad} 件没成功` : ''}`); else if (bad) toast(`${bad} 件没有成功，原因写在衣服下面`, undefined, true);
    if (n && !bad && list.length === n && !got?.stuck.length) go(wish === n ? 'wish' : 'closet');
  };
  const wishy = (e: Entry) => norm(e.row['Item Status']) === 'wishlist';
  const groups = cur ? (Object.keys(CATS) as Cat[]) : [];

  return <section class="page"><Head title="从 Google Drive 读取" back="add" /><div class="gets">
    {!got && !roots.length && GOOGLE_CLIENT_ID && <section class="panel"><h2>读取 Gemini 修好的衣服</h2><p>登录你存衣服的 Google 账号，衣见会自动找到“{ROOT_NAME}”。</p><div class="row"><Btn kind="main" icon="download" busy={!!busy || (!ready && !note)} disabled={!ready} onClick={() => read()}>{busy || '登录 Google 并读取'}</Btn></div><p class="hint">Google 会问你要不要让衣见查看 Drive 的文件。衣见只读取这个文件夹，不会改动、移动或删除任何东西。</p></section>}
    {note && <section class="panel" role="alert"><h2>{note.title}</h2><p>{note.next}</p>{GOOGLE_CLIENT_ID && <div class="row">{note.gem && <Gem>打开 Gemini 修图</Gem>}{!ready ? <Btn onClick={prepare}>再试一次</Btn> : <><Btn busy={!!busy} onClick={() => read()}>再读取一次</Btn><Btn kind="quiet" disabled={!!busy} onClick={() => read({ account: true })}>换一个 Google 账号</Btn></>}</div>}</section>}
    {roots.length > 0 && <section class="panel"><h2>找到 {roots.length} 个同名的文件夹</h2><p>请选有你衣服的那一个，衣见会记住。不确定的话，可以先到 Google Drive 打开看看。</p><div class="pickroot">{roots.map((r, k) => <Btn key={r.id} disabled={!!busy} onClick={() => read({ root: r })}>第 {k + 1} 个<small>建立时间：{r.createdTime ? new Date(r.createdTime).toLocaleString('zh-CN', { dateStyle: 'long', timeStyle: 'short' }) : '不清楚'}</small></Btn>)}</div></section>}
    {got && <section class="panel"><h2>{list.length ? `找到 ${list.length} 件新衣服` : got.fresh.length ? '新衣服都放好了' : got.stuck.length ? '没有可以放进来的新衣服' : '没有新衣服'}</h2>
      {got.known > 0 && <p class="hint">{list.length ? '另外 ' : ''}{got.known} 件已经在衣橱里，自动跳过。</p>}
      {!got.fresh.length && !got.stuck.length && <><p>{got.known ? '想加新的，请先到 Gemini 修图并存起来，再回来读取。' : '资料表还是空的。请先到 Gemini 修一件衣服并存起来，再回来读取。'}</p><div class="row"><Gem>打开 Gemini 修图</Gem></div></>}
      {seen.map(e => <div class="get" key={e.key}><span class="pic2">{e.url ? <img src={e.url} alt="" /> : e.state === 'wait' ? <i class="spin" /> : <Icon n="image" s={30} />}</span><div><b>{rowName(e.row)}</b>{e.state === 'bad' ? <><p class="warn">{e.why}</p><Btn kind="quiet" onClick={() => { patch(e.key, { state: 'wait', why: undefined }); load(e, turn.current); }}>再试一次</Btn></> : <><button type="button" class={`typebtn ${e.type ? '' : 'need'}`} disabled={saving} onClick={() => setOpen(e.key)}>{e.type ? `${CATS[TYPES[e.type].cat]}，${TYPES[e.type].name}` : '请选分类'}<Icon n="edit" s={16} /></button>{wishy(e) && <small> 会放进“想买的”</small>}</>}</div><input type="checkbox" aria-label={'放进衣橱：' + rowName(e.row)} checked={e.on && !!e.type && e.state !== 'bad'} disabled={saving || !e.type || e.state === 'bad'} onChange={v => patch(e.key, { on: v.currentTarget.checked })} /></div>)}
      {list.length > show && <div class="row"><Btn onClick={() => { loadAll(list.slice(show, show + PAGE).filter(e => e.state === 'wait')); setShow(show + PAGE); }}>再看 {Math.min(PAGE, list.length - show)} 件</Btn></div>}
      {!list.length && got.fresh.length > 0 && <div class="row"><Btn kind="main" onClick={() => go('closet')}>去我的衣橱</Btn></div>}</section>}
    {got && got.stuck.length > 0 && <section class="panel"><h2>{got.stuck.length} 件暂时放不进来</h2><p class="hint">不影响其他衣服。照着做完，再读取一次就可以。</p><ul class="stuck">{got.stuck.map((x, k) => <li key={k}><b>{x.name}</b><p>{x.why}</p></li>)}</ul></section>}
    {got && from && <p class="hint">读取自“{from}”。只读取，不会改动你 Drive 里的东西。 <Btn kind="quiet" disabled={!!busy || saving} onClick={() => read({ search: true })}>换一个文件夹</Btn></p>}
    <details class="panel fold other" open={!GOOGLE_CLIENT_ID}><summary>其他方式</summary>
      {GOOGLE_CLIENT_ID && <><label class="field"><span>贴上文件夹链接（自动找不到时用）</span><input type="url" value={link} disabled={!!busy} placeholder="https://drive.google.com/drive/folders/…" onInput={e => setLink(e.currentTarget.value)} /></label><Btn disabled={!link.trim() || !ready} busy={!!busy} onClick={() => read({ link })}>读取这个文件夹</Btn></>}
      <p style={{ marginTop: '18px' }}><b>从文件放进来</b></p><p class="hint">在电脑打开 Wardrobe Database，选“文件、下载、逗号分隔值（CSV）”，再把修好的图和原来的照片一起下载。</p>
      <label class="field"><span>1. 选资料表（CSV）</span><input type="file" accept=".csv,text/csv" onChange={async e => { const f = e.currentTarget.files?.[0]; if (!f) return; try { if (f.size > 5e6) throw new Error('这份资料表太大了，请分批下载。'); const c = { name: f.name, rows: records(await f.text()) }; setCsv(c); fromFiles(c, pics); } catch (x) { clear(); setCsv(null); setNote({ title: '资料表读不出来', next: x instanceof Error && zh(x.message) ? x.message + '。请重新从 Wardrobe Database 下载 CSV，再选一次。' : '请重新从 Wardrobe Database 下载 CSV，再选一次。' }); } }} /></label>
      <label class="field"><span>2. 选图片（修好的图和原来的照片，可以多选）</span><input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e => { const p = [...(e.currentTarget.files ?? [])]; setPics(p); fromFiles(csv, p); }} /></label>
      {(csv || pics.length > 0) && !(csv && pics.length) && <p class="hint">{csv ? '资料表选好了，还差图片。' : '图片选好了，还差资料表。'}</p>}</details>
    {seen.length > 0 && <div class="sticky"><span>{seen.some(e => e.state === 'wait') ? '正在检查图片' : seen.some(e => !e.type && e.state === 'ok') ? '有衣服还没选分类' : `选了 ${chosen.length} 件`}</span><Btn kind="main" busy={saving} disabled={!chosen.length || S.set.profile !== profile} onClick={commit}>放进衣橱（{chosen.length}）</Btn></div>}
    {cur && <Sheet title="选分类" close={() => setOpen(null)}><p class="hint">{rowName(cur.row)}。没有刚好一样的，就选最接近的。</p>{groups.map(c => <div class="field" key={c}><span>{CATS[c]}</span><Chips wrap all={Object.entries(TYPES).filter(([, t]) => t.cat === c).map(([k, t]) => [k, t.name])} on={cur.type} pick={k => { patch(cur.key, { type: k, on: true }); setOpen(null); }} /></div>)}</Sheet>}
  </div></section>;
}
