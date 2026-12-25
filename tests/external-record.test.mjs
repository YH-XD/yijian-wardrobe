import test from 'node:test';
import assert from 'node:assert/strict';
import { columns, csv, records, validate, mappedType, exactFile, alphaStats } from '../src/logic/external-record.ts';
import { parseFolder } from '../src/logic/drive-import.ts';
const id='YJ-TOP-TSHIRT-SHORTSLEEVE-BLUE-20260101-001';
const data=Object.fromEntries(columns.map(k=>[k,'']));
Object.assign(data,{'Unique ID':'12345678-1234-4321-9234-1234567890ab','Item ID':id,'Item Name (EN)':'Blue T-shirt',Category:'Tops',Subcategory:'T-Shirt','Sleeve Length':'Short Sleeve','Primary Color':'Blue','Item Status':'Owned','Approval Status':'Approved','Processed Image File Name':id+'.png','Original Image File Name':id+'-ORIGINAL.jpg'});
const serialize=r=>columns.join(',')+'\r\n'+columns.map(k=>'"'+r[k].replaceAll('"','""')+'"').join(',');
test('24-column CSV accepts BOM, quoted commas, quotes and newline',()=>{const r={...data,Pattern:'Stars, "text"\nline 2'};assert.deepEqual(records('\uFEFF'+serialize(r)),[r]);});
test('malformed CSV and missing headers rejected',()=>{assert.throws(()=>csv('a,"test'));assert.throws(()=>records('x,y\n1,2'));assert.throws(()=>csv('"a"x'));});
test('approval, UUID, filenames and status validated',()=>{assert.equal(validate(data),'');for(const p of [{'Approval Status':'Pending'},{'Item Status':'Other'},{'Unique ID':'x'},{'Processed Image File Name':'other.png'},{'Original Image File Name':'../../foo.jpg'}])assert.notEqual(validate({...data,...p}),'');});
test('length and category mapping never turns short sleeves into long sleeves',()=>{const types={tee:{cat:'top'},longtee:{cat:'top'},shorts:{cat:'bottom'},casualpants:{cat:'bottom'}};assert.equal(mappedType(data,types),'tee');assert.equal(mappedType({...data,'Sleeve Length':'Long Sleeve'},types),'longtee');assert.equal(mappedType({...data,Category:'Bottoms'},types),'');assert.equal(mappedType({...data,Category:'Bottoms',Subcategory:'Pants','Garment Length':'Short'},types),'shorts');});
test('match exact names, reject duplicates',()=>{assert.equal(exactFile([{name:'a'}],'A'),undefined);assert.throws(()=>exactFile([{name:'a'},{name:'a'}],'a'));assert.equal(exactFile([{name:'a'}],'a').name,'a');});
test('genuine alpha versus fake white / all transparent',()=>{assert.equal(alphaStats(new Uint8ClampedArray([1,2,3,0,4,5,6,255,1,2,3,128])).valid,true);assert.equal(alphaStats(new Uint8ClampedArray([255,255,255,255])).valid,false);assert.equal(alphaStats(new Uint8ClampedArray([0,0,0,0])).valid,false);});
test('Google folder ID and URL validation',()=>{assert.equal(parseFolder('https://drive.google.com/drive/folders/FAKEfolder123?usp=sharing'),'FAKEfolder123');assert.throws(()=>parseFolder('https://evil.test/drive/folders/FAKEfolder123'));});

test('Drive scan reads only approved folder structure, skips unrelated folders and downloads matched image',async()=>{
  const {scanDrive}=await import('../src/logic/drive-import.ts');
  const original=globalThis.fetch;const calls=[];
  globalThis.fetch=async(url,opt)=>{
    const u=new URL(url);calls.push([u.pathname,u.searchParams.get('q'),opt?.method??'GET']);
    assert.equal(opt.headers.Authorization,'Bearer fake-token');
    assert.equal(u.origin,'https://www.googleapis.com');
    const j=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
    const type='application/vnd.google-apps.folder';
    if(u.pathname.endsWith('/FAKEfolder123')) return j({id:'FAKEfolder123',mimeType:type,name:'Synthetic'});
    if(u.pathname.endsWith('/files')) {
      const q=u.searchParams.get('q');
      if(q.includes("'FAKEfolder123'"))return j({files:[{id:'inbox',name:'00 — Inbox',mimeType:type},{id:'sheet',name:'Wardrobe Database',mimeType:'application/vnd.google-apps.spreadsheet'},{id:'private',name:'Other',mimeType:type}]});
      if(q.includes("'inbox'"))return j({files:[{id:'photo',name:id+'.png',mimeType:'image/png'}]});
      throw new Error('Unexpected folder query');
    }
    if(u.pathname.endsWith('/sheet/export'))return new Response(serialize(data));
    if(u.pathname.endsWith('/photo')&&u.searchParams.get('alt')==='media')return new Response('synthetic');
    throw new Error('Unexpected request');
  };
  try{const out=await scanDrive('fake-token','FAKEfolder123');assert.equal(out.files.length,1);assert.equal(records(out.csv)[0]['Item ID'],id);assert.equal(await (await out.download(out.files[0])).text(),'synthetic');await assert.rejects(out.download({id:'private',name:'private',mimeType:'image/png'}));assert.ok(calls.every(c=>c[2]==='GET'));}finally{globalThis.fetch=original;}
});
