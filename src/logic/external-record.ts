// Provider-neutral, strict CSV contract; no network or AI dependency.
export const columns = ['Unique ID','Item ID','Item Name (CN)','Item Name (EN)','Category','Subcategory','Sleeve Length','Garment Length','Primary Color','Secondary Color','Pattern','Style','Occasion','Season','Brand','Material','Size','Item Status','Approval Status','Processed Image File Name','Original Image File Name','Target Folder','Created Date','Last Updated'] as const;
export type RecordRow = Record<typeof columns[number], string>;
export function csv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], field = '', quoted = false, closed = false;
  text = text.replace(/^\uFEFF/, '');
  const end = () => { row.push(field); field = ''; closed = false; };
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (quoted) { if (c === '"') { if (text[i+1] === '"') { field += '"'; i++; } else { quoted=false; closed=true; } } else field+=c; }
    else if (c === ',' || c === '\n' || c === '\r') { end(); if(c!==',') { if(c==='\r' && text[i+1]==='\n') i++; rows.push(row); row=[]; } }
    else if (closed) throw new Error('CSV 引号格式错误');
    else if(c === '"') { if(field) throw new Error('CSV 引号格式错误'); quoted=true; }
    else field+=c;
  }
  if(quoted) throw new Error('CSV 引号未闭合');
  if(field || row.length || closed) { end(); rows.push(row); }
  return rows.filter(r=>r.some(v=>v.trim()));
}
export function records(text: string): RecordRow[] {
  const [head,...rows] = csv(text);
  if (!head || columns.some(c=>head.filter(h=>h.trim()===c).length!==1)) throw new Error('请选择包含 24 个标准表头的 Wardrobe Database CSV');
  if(rows.length>3000) throw new Error('一次最多读取 3000 条记录，请分批导出');
  return rows.map(r=>Object.fromEntries(columns.map(c=>[c,(r[head.findIndex(h=>h.trim()===c)]??'').trim()])) as RecordRow);
}
export const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g,'');
const groups: Record<string, string> = { tops:'top', bottoms:'bottom', dresses:'dress', outerwear:'outer', shoes:'shoes', bags:'bag', hats:'hat', eyewear:'eyewear', accessories:'acc', socks:'socks' };
const aliases: Record<string, string> = { tshirt:'tee', longsleevetshirt:'longtee', shortsleevetshirt:'tee', tanktop:'tank', camisole:'cami', buttonupshirt:'shirt', shirt:'shirt', poloshirt:'polo', polo:'polo', sweater:'sweater', pullover:'sweater', turtleneck:'turtleneck', sweatshirt:'sweatshirt', hoodie:'hoodie', vest:'vest', cardigan:'cardigan', jacket:'jacket', denimjacket:'denimjacket', leatherjacket:'leatherjacket', blazer:'blazer', coat:'coat', trenchcoat:'coat', pufferjacket:'puffer', dress:'dress', slipdress:'slipdress', maxidress:'maxidress', jeans:'jeans', trousers:'trousers', pants:'casualpants', casualpants:'casualpants', chinos:'casualpants', sweatpants:'sweatpants', joggers:'sweatpants', widelegpants:'widepants', leggings:'leggings', shorts:'shorts', skirt:'skirt', pencilskirt:'pencilskirt', miniskirt:'miniskirt', sneakers:'sneakers', boots:'boots', loafers:'leathershoes', leathershoes:'leathershoes', flats:'flats', heels:'heels', sandals:'sandals', handbag:'handbag', totebag:'handbag', crossbodybag:'crossbody', backpack:'backpack', cap:'cap', baseballcap:'cap', beanie:'beanie', buckethat:'bucket', widebrimhat:'widebrim', glasses:'glasses', eyeglasses:'glasses', sunglasses:'sunglasses', socks:'socks', scarf:'scarf', necklace:'necklace', earrings:'earring', watch:'watch', belt:'belt', tie:'tie', blouse:'blouse' };
export function mappedType(r: RecordRow, types: Record<string,{cat:string}>): string {
  let t=aliases[norm(r.Subcategory)]??'';
  const sleeve=norm(r['Sleeve Length']), len=norm(r['Garment Length']);
  if(t==='tee' && sleeve==='longsleeve') t='longtee';
  if(t==='shirt' && sleeve==='shortsleeve') t='shortshirt';
  if(t==='casualpants' && ['short','shortlength','shorts'].includes(len)) t='shorts';
  if(t==='dress' && ['maxi','maxilength'].includes(len)) t='maxidress';
  return types[t]?.cat===groups[norm(r.Category)] ? t : '';
}
export function validate(r: RecordRow): string {
  if(norm(r['Approval Status'])!=='approved') return '未确认满意，跳过';
  if(!['owned','wishlist'].includes(norm(r['Item Status']))) return 'Owned / Wishlist 不明确';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r['Unique ID'])) return 'Unique ID 不是 UUID';
  if(!/^YJ-[A-Z0-9]+(?:-[A-Z0-9]+)+-\d{8}-\d{3,}$/i.test(r['Item ID'])) return 'Item ID 格式不正确';
  if(!r['Item Name (CN)'] && !r['Item Name (EN)']) return '缺少衣物名称';
  if(r['Processed Image File Name']!==r['Item ID']+'.png') return '修整图文件名不符合 Item ID.png';
  if(r['Original Image File Name'] && ![...['jpg','jpeg','png','webp']].some(x=>r['Original Image File Name'].toLowerCase()===(r['Item ID']+'-ORIGINAL.'+x).toLowerCase())) return '原图文件名不符合 Item ID-ORIGINAL';
  return '';
}
export function exactFile<T extends {name:string}>(files:T[], name:string): T|undefined {
  const matches=files.filter(f=>f.name===name);
  if(matches.length>1) throw new Error('存在重名文件，请只保留一个：'+name);
  return matches[0];
}
export function alphaStats(data: Uint8ClampedArray) {
  let zero=0, solid=0, partial=0;
  for(let i=3;i<data.length;i+=4) {const a=data[i]; if(a===0)zero++;else if(a===255)solid++;else partial++;}
  return {zero,solid,partial,valid:zero>0 && solid>0};
}
