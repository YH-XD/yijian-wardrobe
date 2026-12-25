// Optional BYO Google OAuth client, pilot only. No server, secrets or saved tokens.
// Read-only Drive is a restricted scope; do not publish for general users without Google's review.
const BASE='https://www.googleapis.com/drive/v3';
const scope='https://www.googleapis.com/auth/drive.readonly';
type TokenReply={access_token?:string;error?:string;scope?:string};
type GIS={accounts:{oauth2:{initTokenClient(config:{client_id:string;scope:string;include_granted_scopes:boolean;callback:(r:TokenReply)=>void;error_callback:()=>void}):{requestAccessToken(opts:{prompt:string}):void}}}};
const gis=()=> (window as unknown as {google?:GIS}).google;
let loaded:Promise<void>|undefined;
export function loadGoogle() {
  if(gis())return Promise.resolve();
  return loaded??=new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
    script.onload=()=>resolve();script.onerror=()=>{loaded=undefined;script.remove();reject(new Error('Google 登录组件无法加载'));};document.head.append(script);
  });
}
export function authorize(clientId:string):Promise<string> {
  if(!/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))return Promise.reject(new Error('请输入 Google Web OAuth Client ID'));
  if(!gis())return Promise.reject(new Error('请先准备 Google 登录组件'));
  return new Promise((resolve,reject)=>{
    const c=gis()!.accounts.oauth2.initTokenClient({client_id:clientId,scope,include_granted_scopes:false,callback:r=>r.access_token&&r.scope?.split(' ').includes(scope)?resolve(r.access_token):reject(new Error('Google 未授予只读权限')),error_callback:()=>reject(new Error('Google 登录未完成'))});
    c.requestAccessToken({prompt:'consent'});
  });
}
export function parseFolder(input:string) {
  const v=input.trim();if(/^[\w-]{10,}$/.test(v))return v;
  const u=new URL(v);if(u.origin!=='https://drive.google.com')throw new Error('请使用 Google Drive 文件夹链接');
  const id=u.pathname.match(/\/folders\/([\w-]{10,})(?:\/|$)/)?.[1];if(!id)throw new Error('找不到文件夹 ID');return id;
}
export type RemoteFile={id:string;name:string;mimeType:string;size?:string};
const folder='application/vnd.google-apps.folder', sheet='application/vnd.google-apps.spreadsheet';
const allowed=/^(00 — Inbox|0[1-9] — (Tops|Bottoms|Dresses|Outerwear|Shoes|Bags|Hats|Eyewear|Accessories)|10 — Socks|11 — Wishlist|12 — Original Photos)$/;
export async function scanDrive(token:string, root:string) {
  const id=parseFolder(root);
  const get=async(path:string, q:Record<string,string>={})=>{
    const r=await fetch(BASE+path+'?'+new URLSearchParams(q),{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});
    if(!r.ok)throw new Error(r.status===401?'Google 授权已过期，请重新连接':r.status===403?'没有读取权限，请检查 OAuth 和 Drive API':r.status===429?'Google 免费配额暂时用完，请稍后重试':'Google Drive 读取失败（'+r.status+'）');
    return r;
  };
  const list=async(parent:string)=>{
    if(!/^[\w-]+$/.test(parent))throw new Error('文件夹 ID 不正确');
    let next='', result:RemoteFile[]=[];
    do {const r=await (await get('/files',{q:"'"+parent+"' in parents and trashed = false",fields:'nextPageToken,files(id,name,mimeType,size)',pageSize:'1000',...(next?{pageToken:next}:{})})).json() as {files?:RemoteFile[];nextPageToken?:string};result.push(...(r.files??[]));next=r.nextPageToken??'';if(result.length>10000)throw new Error('文件过多，请分批处理');}while(next);
    return result;
  };
  const rootInfo=await (await get('/files/'+id,{fields:'id,name,mimeType'})).json() as RemoteFile;
  if(rootInfo.mimeType!==folder)throw new Error('请选择衣见主文件夹');
  const children=await list(id), sheets=children.filter(f=>f.name==='Wardrobe Database'&&f.mimeType===sheet);
  if(sheets.length!==1)throw new Error('主文件夹内应有且只有一份 Wardrobe Database Google Sheet');
  const inboxes=children.filter(f=>f.mimeType===folder&&f.name==='00 — Inbox');if(inboxes.length!==1)throw new Error('请确认主文件夹包含唯一的 00 — Inbox');
  const dirs=children.filter(f=>f.mimeType===folder&&allowed.test(f.name));
  const files:RemoteFile[]=[];
  for(const d of dirs){ if(dirs.filter(x=>x.name===d.name).length!==1)throw new Error('存在重名文件夹：'+d.name); const direct=await list(d.id);files.push(...direct.filter(f=>f.mimeType.startsWith('image/'))); if(d.name!=='00 — Inbox'&&d.name!=='12 — Original Photos')for(const sub of direct.filter(x=>x.mimeType===folder))files.push(...(await list(sub.id)).filter(f=>f.mimeType.startsWith('image/'))); }
  const csv=await (await get('/files/'+sheets[0].id+'/export',{mimeType:'text/csv'})).text();
  const download=async(f:RemoteFile)=>{if(!files.some(x=>x.id===f.id))throw new Error('文件不在指定衣橱目录'); if(Number(f.size)>25*1024*1024)throw new Error('图片超过 25 MB');return (await get('/files/'+f.id,{alt:'media'})).blob();};
  return {csv,files,download,name:rootInfo.name};
}
