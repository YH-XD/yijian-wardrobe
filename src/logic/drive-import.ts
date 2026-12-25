// Read-only Google Drive import. No server, secrets or saved tokens.
// Read-only Drive is a restricted scope; do not publish for general users without Google's review.
import { INBOX, OLD_ROOT_NAME, ORIGINALS, plainDash, READABLE, ROOT_NAME, SHEET_NAME } from './drive-names.ts';
const BASE='https://www.googleapis.com/drive/v3';
const scope='https://www.googleapis.com/auth/drive.readonly';
export type DriveCode='setup'|'popup'|'denied'|'expired'|'offline'|'forbidden'|'busy'|'gone'|'link'|'nosheet'|'manysheets'|'badsheet'|'other';
/** 发生什么事、下一步做什么，都用白话写 */
export const EXPLAIN:Record<DriveCode,[string,string]>={
  setup:['Google Drive 读取还没开通','网站还没设好 Google 登录。现在可以先用下面的“从文件放进来”。'],
  popup:['Google 登录没有完成','登录窗口被关掉或被浏览器挡住了。请再按一次，并允许弹出窗口。'],
  denied:['你还没同意让衣见读取','没有同意就读不到衣服。请再按一次，在 Google 的画面打勾并按“继续”。衣见只读取，不会改动或删除。'],
  expired:['Google 登录过期了','为了安全，登录大约一小时就会失效。请再登录一次，已经放进衣橱的衣服不受影响。'],
  offline:['连不上网络','请检查网络，然后再试一次。衣橱里的衣服不受影响。'],
  forbidden:['Google 不让衣见读取这个文件夹','请确认登录的是存衣服的那个 Google 账号，再试一次。'],
  busy:['Google 现在太忙','请等几分钟再试一次。'],
  gone:['找不到这个文件夹','它可能被删除了，或者属于另一个 Google 账号。请重新读取，或换一个账号登录。'],
  link:['这不是 Google Drive 文件夹的链接','请在 Google Drive 打开衣见的主文件夹，复制网址，再贴到这里。'],
  nosheet:['文件夹里没有衣服资料表','少了一份叫“'+SHEET_NAME+'”的表格。请到 Gemini 存一件衣服，它会自动建立。'],
  manysheets:['有不止一份衣服资料表','文件夹里有几份同名的“'+SHEET_NAME+'”，衣见不知道该读哪一份。请到 Google Drive 打开看看，只留下有资料的那份。'],
  badsheet:['衣服资料表的格式不对','“'+SHEET_NAME+'”第一页的标题被改过或少了几栏。请让 Gemini 按原来的 24 个标题修好，再读取一次。'],
  other:['Google Drive 读取失败','请过一会儿再试一次。衣橱里的衣服不受影响。'],
};
export class DriveError extends Error { code:DriveCode; constructor(code:DriveCode){super(EXPLAIN[code].join('。'));this.code=code;} }
type TokenReply={access_token?:string;error?:string;scope?:string};
type GIS={accounts:{oauth2:{initTokenClient(config:{client_id:string;scope:string;include_granted_scopes:boolean;callback:(r:TokenReply)=>void;error_callback:(e?:{type?:string})=>void}):{requestAccessToken(opts:{prompt:string}):void}}}};
const gis=()=> (window as unknown as {google?:GIS}).google;
let loaded:Promise<void>|undefined;
export function loadGoogle() {
  if(gis()?.accounts?.oauth2)return Promise.resolve();
  return loaded??=new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
    script.onload=()=>resolve();script.onerror=()=>{loaded=undefined;script.remove();reject(new DriveError('offline'));};document.head.append(script);
  });
}
export function authorize(clientId:string, prompt:''|'select_account'=''):Promise<string> {
  if(!/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))return Promise.reject(new DriveError('setup'));
  if(!gis())return Promise.reject(new DriveError('offline'));
  return new Promise((resolve,reject)=>{
    const c=gis()!.accounts.oauth2.initTokenClient({client_id:clientId,scope,include_granted_scopes:false,callback:r=>r.access_token&&r.scope?.split(' ').includes(scope)?resolve(r.access_token):reject(new DriveError('denied')),error_callback:()=>reject(new DriveError('popup'))});
    c.requestAccessToken({prompt});
  });
}
export function parseFolder(input:string) {
  const v=input.trim();if(/^[\w-]{10,}$/.test(v))return v;
  let u:URL;try{u=new URL(v);}catch{throw new DriveError('link');}if(u.origin!=='https://drive.google.com')throw new DriveError('link');
  const id=u.pathname.match(/\/folders\/([\w-]{10,})(?:\/|$)/)?.[1];if(!id)throw new DriveError('link');return id;
}
export type RemoteFile={id:string;name:string;mimeType:string;size?:string;createdTime?:string;md5Checksum?:string};
const folder='application/vnd.google-apps.folder', sheet='application/vnd.google-apps.spreadsheet';
function api(token:string) {
  const get=async(path:string, q:Record<string,string>={})=>{
    const r=await fetch(BASE+path+'?'+new URLSearchParams(q),{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'}).catch(()=>{throw new DriveError('offline');});
    if(!r.ok) {
      // 403 也可能是短时间读太多次，和没有权限分开说
      const why=r.status===403?await r.text().catch(()=>''):'';
      throw new DriveError(r.status===429||/rateLimitExceeded|quotaExceeded/i.test(why)?'busy':/accessNotConfigured|SERVICE_DISABLED/.test(why)?'setup':r.status===401?'expired':r.status===403?'forbidden':r.status===404?'gone':'other');
    }
    return r;
  };
  const find=async(q:string, fields:string)=>{
    let next='', result:RemoteFile[]=[];
    do {const r=await (await get('/files',{q,fields:'nextPageToken,files('+fields+')',pageSize:'1000',...(next?{pageToken:next}:{})})).json() as {files?:RemoteFile[];nextPageToken?:string};result.push(...(r.files??[]));next=r.nextPageToken??'';if(result.length>10000)throw new Error('这个文件夹里的文件太多，请分成几个文件夹');}while(next);
    return result;
  };
  const list=(parent:string)=>{
    if(!/^[\w-]+$/.test(parent))throw new DriveError('link');
    return find("'"+parent+"' in parents and trashed = false",'id,name,mimeType,size,md5Checksum');
  };
  return {get,find,list};
}
export type Root={id:string;name:string;createdTime?:string};
/** 在用户自己的 Drive 找主文件夹；有几个就回传几个，由用户选，不猜 */
export async function findRoots(token:string):Promise<Root[]> {
  const names=[ROOT_NAME,OLD_ROOT_NAME].map(n=>"name = '"+n+"'").join(' or ');
  const l=await api(token).find("("+names+") and mimeType = '"+folder+"' and trashed = false and 'me' in owners",'id,name,mimeType,createdTime');
  return l.filter(f=>f.mimeType===folder&&plainDash(f.name)===ROOT_NAME).sort((a,b)=>(b.createdTime??'').localeCompare(a.createdTime??''));
}
export async function scanDrive(token:string, root:string) {
  const id=parseFolder(root), {get,list}=api(token);
  const rootInfo=await (await get('/files/'+id,{fields:'id,name,mimeType,trashed'})).json() as RemoteFile&{trashed?:boolean};
  if(rootInfo.trashed)throw new DriveError('gone');
  if(rootInfo.mimeType!==folder)throw new DriveError('link');
  const children=await list(id), sheets=children.filter(f=>f.name===SHEET_NAME&&f.mimeType===sheet);
  if(sheets.length!==1)throw new DriveError(sheets.length?'manysheets':'nosheet');
  // 同名的子文件夹（Gemini 有时会重复建立）全部都读，不让整次读取失败
  const dirs=children.filter(f=>f.mimeType===folder&&READABLE.includes(plainDash(f.name)));
  const image=(f:RemoteFile)=>f.mimeType.startsWith('image/');
  const files=(await Promise.all(dirs.map(async d=>{
    const direct=await list(d.id), name=plainDash(d.name), subs=name===INBOX||name===ORIGINALS?[]:direct.filter(f=>f.mimeType===folder);
    return [...direct,...(await Promise.all(subs.map(s=>list(s.id)))).flat()].filter(image);
  }))).flat();
  const csv=await (await get('/files/'+sheets[0].id+'/export',{mimeType:'text/csv'})).text();
  const download=async(f:RemoteFile)=>{if(!files.some(x=>x.id===f.id))throw new Error('这张图不在衣见的文件夹里'); if(Number(f.size)>25*1024*1024)throw new Error('这张图超过 25 MB。请让 Gemini 输出小一点的图。');return (await get('/files/'+f.id,{alt:'media'})).blob();};
  return {csv,files,download,id,name:rootInfo.name};
}
