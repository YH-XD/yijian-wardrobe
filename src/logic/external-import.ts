import { S, saveExternalItem, type Item } from './store';
import { TYPES } from './taxonomy';
import { alphaStats, mappedType, norm, validate, type RecordRow } from './external-record';
import { ctx, newCanvas, toBlob } from '../ai/photo';
import { palette, fitCut } from '../ai/pipeline';

export async function inspectPng(b: Blob) {
  if (b.size > 25*1024*1024) throw new Error('修整图超过 25 MB，请缩小后再试');
  const header = new Uint8Array(await b.slice(0,24).arrayBuffer());
  if (header.length!==24 || ![137,80,78,71,13,10,26,10].every((v,i)=>header[i]===v)) throw new Error('文件不是真正的 PNG');
  const view = new DataView(header.buffer), w=view.getUint32(16), h=view.getUint32(20);
  if(!w || !h || w*h>16e6) throw new Error('修整图尺寸超出 1600 万像素');
  const bmp=await createImageBitmap(b), canvas=newCanvas(bmp.width,bmp.height); ctx(canvas).drawImage(bmp,0,0); bmp.close();
  const stats=alphaStats(ctx(canvas).getImageData(0,0,canvas.width,canvas.height).data);
  if(!stats.valid) throw new Error('没有真实透明背景或衣物主体不完整，请让 AI 重新输出');
  return { canvas, stats };
}
const patterns: [RegExp,string][] = [[/graphic|print|logo|text/i,'graphic'],[/floral|flower/i,'floral'],[/stripe/i,'stripe'],[/check|plaid/i,'check'],[/polka|dot/i,'dot'],[/geometric/i,'geo'],[/color.block/i,'block']];
export async function importExternal(row:RecordRow, png:Blob, original:Blob|undefined, profile:string, chosenType?:string) {
  const err=validate(row);if(err)throw new Error(err);
  const t=chosenType||mappedType(row,TYPES), def=TYPES[t]; if(!def)throw new Error('请手动确认衣物类型');
  if(row['Original Image File Name']&&!original)throw new Error('缺少原始照片');
  if(original) { if(original.size>25*1024*1024)throw new Error('原图超过 25 MB'); const bitmap=await createImageBitmap(original); bitmap.close(); }
  const {canvas}=await inspectPng(png);
  const scale=Math.min(1,340/Math.max(canvas.width,canvas.height)), thumb=newCanvas(Math.max(1,Math.round(canvas.width*scale)),Math.max(1,Math.round(canvas.height*scale)));ctx(thumb).drawImage(canvas,0,0,thumb.width,thumb.height);
  const id='external:'+profile+':'+row['Unique ID'].toLowerCase();
  const color=palette(canvas); if(!color.length)throw new Error('无法读取衣物颜色');
  const date=Date.parse(row['Created Date']);
  const item:Item={id,profile,closet:norm(row['Item Status'])==='wishlist'?'wish':'mine',type:t,name:row['Item Name (CN)']||row['Item Name (EN)'],colors:color,pattern:patterns.find(([r])=>r.test(row.Pattern))?.[1]??'plain',fabric:def.fabric??'cotton',cut:fitCut(t,canvas).cut??def.cut,height:def.height,seasons:/all season/i.test(row.Season)?['spring','summer','autumn','winter']:['spring','summer','autumn','winter'].filter(x=>row.Season.toLowerCase().includes(x)),styles:['casual','minimal','sport','street','office','formal','sweet','vintage','boho'].filter(x=>row.Style.toLowerCase().includes(x)),occasions:['daily','work','date','party','formal','sport','travel','home'].filter(x=>row.Occasion.toLowerCase().includes(x)),brand:norm(row.Brand)==='unknown'?'':row.Brand,price:0,boughtAt:'',status:'ok',fav:false,note:'',link:'',createdAt:Number.isFinite(date)?date:Date.now(),rev:1,external:{uniqueId:row['Unique ID'],itemId:row['Item ID'],fields:{...row}}};
  if(!S.profiles.some(p=>p.id===profile))throw new Error('目标衣橱不存在');
  return saveExternalItem(item,png,await toBlob(thumb,'image/png'),original);
}
