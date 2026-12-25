import { useEffect, useState } from 'preact/hooks';
import { GEMINI_GEM_URL } from '../logic/ai-provider';
import { TYPES, CATS } from '../logic/taxonomy';
import { S, useStore } from '../logic/store';
import { exactFile, mappedType, records, validate, type RecordRow } from '../logic/external-record';
import { importExternal, inspectPng } from '../logic/external-import';
import { authorize, loadGoogle, scanDrive, type RemoteFile } from '../logic/drive-import';
import { Btn, Head, go } from '../ui/kit';

type Source={name:string; read:()=>Promise<Blob>};
type Entry={row:RecordRow;type:string;error:string;selected:boolean;result?:string};
const msg=(e:unknown)=>e instanceof Error?e.message:'操作失败，请重试';
const makeEntries=(rows:RecordRow[], files:Source[], profile:string):Entry[]=>rows.map(r=>{
  let error=validate(r);const type=mappedType(r,TYPES);
  if(!error)try {
    if(rows.filter(x=>x['Unique ID'].toLowerCase()===r['Unique ID'].toLowerCase()||x['Item ID'].toLowerCase()===r['Item ID'].toLowerCase()).length>1)throw new Error('数据库里有重复 ID');
    if(S.items.some(x=>x.profile===profile&&x.external&&(x.external.uniqueId.toLowerCase()===r['Unique ID'].toLowerCase()||x.external.itemId.toLowerCase()===r['Item ID'].toLowerCase())))throw new Error('已在衣橱中');
    if(!exactFile(files,r['Processed Image File Name']))throw new Error('找不到修整 PNG');
    if(r['Original Image File Name']&&!exactFile(files,r['Original Image File Name']))throw new Error('找不到原始照片');
  }catch(e){error=msg(e);}
  return {row:r,type,error,selected:!error&&!!type};
});
function Preview({source}:{source?:Source}) {
  const [u,setU]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>()=>{if(u)URL.revokeObjectURL(u)},[u]);
  return u?<><img src={u} alt="修整衣物" style={{width:'110px',height:'110px',objectFit:'contain',background:'#c9cbc9',borderRadius:'8px'}}/><p class="hint">{error}</p></>:<><Btn busy={busy} disabled={!source} onClick={async()=>{setBusy(true);try{const b=await source!.read(), {stats,canvas}=await inspectPng(b); const pct=(100*stats.zero/(canvas.width*canvas.height)).toFixed(1);setU(URL.createObjectURL(b));setError('真实透明像素 '+pct+'%'); }catch(e){setError(msg(e));}finally{setBusy(false);}}}>检查修整图</Btn>{error&&<p class="warn">{error}</p>}</>;
}
export function External() {
  useStore();
  const [profile]=useState(S.set.profile),[raw,setRaw]=useState<RecordRow[]>([]),[files,setFiles]=useState<Source[]>([]),[entries,setEntries]=useState<Entry[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[client,setClient]=useState(''),[folder,setFolder]=useState(''),[gisReady,setGisReady]=useState(false),[mode,setMode]=useState<'local'|'drive'>('local'),[consent,setConsent]=useState(false),[dbName,setDbName]=useState('');
  const reset=()=>{setEntries([]);setRaw([]);setFiles([]);setDbName('');setStatus('');};
  function prepare(rows:RecordRow[], images:Source[]){setRaw(rows);setFiles(images);setEntries(makeEntries(rows,images,profile));}
  const setLocalFiles=(list:File[])=>{const x=list.map(f=>({name:f.name,read:async()=>f}));prepare(raw,x);};
  const scan=async()=>{setBusy(true);setStatus('正在读取指定文件夹…');try{
      const token=await authorize(client.trim()), result=await scanDrive(token,folder);
      const images=result.files.map((f:RemoteFile)=>({name:f.name,read:()=>result.download(f)}));
      prepare(records(result.csv),images);setDbName(result.name);setStatus('读取完成，请核对后入库。');
    }catch(e){setStatus(msg(e));}finally{setBusy(false);}
  };
  const patch=(index:number,p:Partial<Entry>)=>setEntries(v=>v.map((e,i)=>i===index?{...e,...p}:e));
  const selected=entries.filter(e=>e.selected&&!e.error&&e.type&&!e.result);
  const commit=async()=>{setBusy(true);let saved=0,failed=0,skipped=0;
    try{for(let i=0;i<entries.length;i++){const e=entries[i];if(!selected.includes(e))continue;
      try {const p=exactFile(files,e.row['Processed Image File Name'])!,o=exactFile(files,e.row['Original Image File Name']);const ok=await importExternal(e.row,await p.read(),o?await o.read():undefined,profile,e.type);if(ok)saved++;else skipped++;patch(i,{result:ok?'已入库':'已存在，跳过',selected:false});}
      catch(err){failed++;patch(i,{result:msg(err),selected:false});}
    }}finally{setBusy(false);setStatus('完成：新增 '+saved+' 件，重复 '+skipped+' 件，失败 '+failed+' 件。失败记录可重新选择文件再试。');}
  };
  return <section class="page"><Head title="AI 修整图导入" back="add" sub="保留修整后的真实 PNG，不再重新修衣。" />
    <div class="panels"><section class="panel"><h2>还没有修整衣服？</h2><p class="hint">先打开衣见专属助手，确认满意并保存至自己的 Google Drive，再回到这里导入。</p><a class="btn main gem-link" href={GEMINI_GEM_URL} target="_blank" rel="noopener noreferrer">前往 Gemini 智能修整</a></section><section class="panel"><h2>选择导入方式</h2><div class="row"><Btn kind={mode==='local'?'main':'plain'} disabled={busy} onClick={()=>{reset();setMode('local');}}>从文件导入</Btn><Btn kind={mode==='drive'?'main':'plain'} disabled={busy} onClick={()=>{reset();setMode('drive');}}>Google Drive（测试）</Btn></div>
    <p class="hint">导入只写入本机衣橱「{S.profiles.find(p=>p.id===profile)?.name??profile}」，不会移动或修改 Google Drive 文件。请选择已确认满意的商品图。</p>
    {mode==='local'?<><p>在 Google Sheet 下载 Wardrobe Database 为 CSV，再选中对应的修整 PNG 和原始照片。</p><label class="field">1. 选择 CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={async e=>{const f=e.currentTarget.files?.[0];if(!f)return;try{if(f.size>5e6)throw new Error('CSV 太大');prepare(records(await f.text()),files);setDbName(f.name);setStatus('');}catch(e){setStatus(msg(e));}}}/></label><label class="field">2. 选择照片（可多选）<input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>setLocalFiles(Array.from(e.currentTarget.files??[]))}/></label><p class="hint">已选 {files.length} 张图片。</p></>:<>
      <p class="warn">仅供自己账号测试。需自有 Google Cloud Web OAuth Client ID（开启 Drive API、授权本网站 origin、添加测试用户）。Google 的只读权限覆盖整个 Drive，但衣见仅查询指定目录；不储存令牌，不写入云端。公开使用须先完成 Google 审核。</p>
      <label class="field">OAuth Client ID<input disabled={busy} value={client} onInput={e=>setClient(e.currentTarget.value)} placeholder="…apps.googleusercontent.com"/></label>
      <label class="field">衣见主文件夹链接<input disabled={busy} value={folder} onInput={e=>setFolder(e.currentTarget.value)} placeholder="https://drive.google.com/drive/folders/…"/></label>
      <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.currentTarget.checked)}/> 我了解上述权限，仅授权本次读取。</label>
      <div class="row">{!gisReady?<Btn disabled={!consent} busy={busy} onClick={async()=>{setBusy(true);try{await loadGoogle();setGisReady(true);setStatus('登录组件已准备，请点击连接。');}catch(e){setStatus(msg(e));}finally{setBusy(false);}}}>准备 Google 登录</Btn>:<Btn kind="main" disabled={!client||!folder||!consent} busy={busy} onClick={scan}>授权并读取衣见</Btn>}<Btn disabled={busy} onClick={reset}>断开并清除本次读取</Btn></div>
    </>}
    {status&&<p role="status">{status}</p>}</section>
    {entries.length>0&&<section class="panel"><h2>核对导入 · {entries.length} 条</h2><p class="hint">{dbName}。只导入选中的合格记录；无法映射的分类请手动选择。照片检查时验证真实 Alpha，不会重新生成。</p>
    <div class="row"><Btn disabled={busy} onClick={()=>setEntries(v=>v.map(e=>({...e,selected:!e.error&&!!e.type&&!e.result})))}>选中合格项</Btn><Btn disabled={busy} onClick={()=>setEntries(v=>v.map(e=>({...e,selected:false})))}>取消全选</Btn></div>
    {entries.map((e,i)=><article key={i} style={{borderTop:'1px solid var(--line, #ddd)',padding:'14px 0'}}><label><input type="checkbox" checked={e.selected} disabled={busy||!!e.error||!e.type||!!e.result} onChange={v=>patch(i,{selected:v.currentTarget.checked})}/> <b>{e.row['Item Name (CN)']||e.row['Item Name (EN)']||'未命名'}</b></label><p class="hint" style={{overflowWrap:'anywhere'}}>{e.row['Item ID']} · {e.row.Category} / {e.row.Subcategory} · {e.row['Primary Color']} · {e.row['Sleeve Length']} · {e.row['Garment Length']} · {e.row['Item Status']}</p>
    {e.error?<p class="warn">{e.error}</p>:<><label class="field">衣橱分类<select value={e.type} disabled={busy||!!e.result} onChange={v=>patch(i,{type:v.currentTarget.value,selected:!!v.currentTarget.value})}><option value="">请选择类型</option>{Object.entries(TYPES).map(([k,t])=><option key={k} value={k}>{CATS[t.cat]} / {t.name}</option>)}</select></label><Preview key={dbName+e.row['Item ID']} source={files.find(f=>f.name===e.row['Processed Image File Name'])}/></>}
    {e.result&&<p role="status">{e.result}</p>}</article>)}
    <div class="row"><Btn kind="main" busy={busy} disabled={!selected.length||S.set.profile!==profile} onClick={commit}>确认入库（{selected.length}）</Btn><Btn disabled={busy} onClick={()=>go('closet')}>去我的衣橱</Btn></div></section>}
    </div></section>;
}
