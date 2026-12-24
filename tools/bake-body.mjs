// Bakes the CC0 MakeHuman base mesh into public/body/{body.bin,body.json}.
// usage: node tools/bake-body.mjs <folder with base.obj, *.target, t/*.target, default.mhskel, default_weights.mhw> <folder with the CC0 system assets: hair, brows, lashes>
import fs from 'fs';import path from 'path';
const D=process.argv[2],X=process.argv[3];const rd=f=>fs.readFileSync(path.join(D,f),'utf8');
const V=[],VT=[],bodyUV=[];let c;const G={};
for(const l of rd('base.obj').split('\n')){
  if(l.startsWith('v '))V.push(l.trim().split(/\s+/).slice(1,4).map(Number));
  else if(l.startsWith('vt '))VT.push(l.trim().split(/\s+/).slice(1,3).map(Number));
  else if(l.startsWith('g '))c=l.slice(2).trim();
  else if(l.startsWith('f ')){const q=l.trim().split(/\s+/).slice(1).map(s=>+s.split('/')[0]-1);(G[c]??=[]).push(q);if(c==='body')bodyUV.push(l.trim().split(/\s+/).slice(1).map(s=>+s.split('/')[1]-1));}
}
const target=f=>{const d=new Float32Array(V.length*3);for(const l of rd(f+'.target').split('\n')){if(!l||l[0]=='#')continue;const p=l.trim().split(/\s+/).map(Number);if(p.length<4)continue;d[p[0]*3]=p[1];d[p[0]*3+1]=p[2];d[p[0]*3+2]=p[3];}return d;};
const comb=(...a)=>{const d=new Float32Array(V.length*3);for(const [t,w] of a)for(let i=0;i<d.length;i++)d[i]+=t[i]*w;return d;};
const base0=new Float32Array(V.flat());
const skel=JSON.parse(rd('default.mhskel')),wt=JSON.parse(rd('default_weights.mhw')).weights;
const keep=n=>/^(root|spine0\d|neck0\d|head|clavicle|shoulder01|upperarm0\d|lowerarm0\d|wrist|finger|upperleg0\d|lowerleg0\d|foot|toe1-1)/.test(n);
const names=Object.keys(skel.bones);const up=n=>{while(!keep(n)){if(/^toe/.test(n))n='toe1-1'+n.slice(-2);else n=skel.bones[n].parent;}return n;};
// parent-first order
const bones=[];const visit=n=>{if(keep(n))bones.push(n);names.filter(m=>skel.bones[m].parent===n).forEach(visit);};visit('root');
const bi=Object.fromEntries(bones.map((b,i)=>[b,i]));
const parents=bones.map(b=>{const p=skel.bones[b].parent;return p?bi[up(p)]:-1;});
// vertex subset
const order=[],map=new Map();const add=i=>{if(!map.has(i)){map.set(i,order.length);order.push(i);}return map.get(i);};
const seg={};for(const [k,g] of [['body','body'],['tights','helper-tights'],['eyeL','helper-l-eye'],['eyeR','helper-r-eye']]){const s=order.length;const f=G[g].map(q=>q.map(add));seg[k]={vStart:s,vCount:order.length-s,faces:f};}
// hair, brows, lashes and eyes are pinned to three body vertices each, so they follow every body shape
const prox={};const proxy=(name,mh,ob)=>{const t=fs.readFileSync(path.join(X,mh),'utf8').split('\n'),o=fs.readFileSync(path.join(X,ob),'utf8').split('\n');const sc={};const ref=[],w=[],off=[];let on=false;for(const l of t){const p=l.trim().split(/\s+/);if(/^[xyz]_scale$/.test(p[0]))sc[p[0][0]]=[add(+p[1]),add(+p[2]),+p[3]];else if(p[0]==='verts')on=true;else if(on&&/^\d/.test(p[0])){const q=p.map(Number);if(q.length===1){ref.push(add(q[0]),0,0);w.push(1,0,0);off.push(0,0,0);}else{ref.push(...q.slice(0,3).map(add));w.push(...q.slice(3,6));off.push(...(q.length>8?q.slice(6,9):[0,0,0]));}}else if(on&&p[0]&&!/^(#|material)/.test(p[0]))on=false;}
  const vt=[],m=new Map(),src=[],uv=[],ix=[];for(const l of o){if(l.startsWith('vt '))vt.push(l.trim().split(/\s+/).slice(1,3).map(Number));else if(l.startsWith('f ')){const q=l.trim().split(/\s+/).slice(1).map(k=>{if(!m.has(k)){const [a,b]=k.split('/').map(Number);m.set(k,src.length);src.push(a-1);uv.push(...vt[b-1]);}return m.get(k);});for(let i=2;i<q.length;i++)ix.push(q[0],q[i-1],q[i]);}}
  prox[name]={sc,ref,w,off,src,uv,ix};};
const A=n=>proxy(n,n+'__'+n+'.mhclo',n+'__'+n+'.obj');proxy('eyes','eye_high-poly.mhclo','eye_high-poly.obj');for(const n of ['eyebrow001','eyebrow006','eyebrow009','eyebrow010','eyelashes02','eyelashes01','bob01','bob02','long01','ponytail01','braid01','short01','short02','short03','short04'])A(n);
const N=order.length;
const W=new Map();for(const b of names){if(!wt[b])continue;const j=bi[up(b)];for(const [v,w] of wt[b]){if(!map.has(v))continue;const m=W.get(v)??new Map();m.set(j,(m.get(j)||0)+w);W.set(v,m);}}
const si=new Uint8Array(N*4),sw=new Uint8Array(N*4);
order.forEach((v,i)=>{const a=[...(W.get(v)??new Map([[bi.head,1]]))].sort((x,y)=>y[1]-x[1]).slice(0,4);const s=a.reduce((q,x)=>q+x[1],0);let r=255;a.forEach(([j,w],k)=>{si[i*4+k]=j;const u=k==a.length-1?r:Math.min(r,Math.round(w/s*255));sw[i*4+k]=u;r-=u;});});
const jointV=bones.map(b=>skel.joints[skel.bones[b].head]);
const extra=['joint-head-2','joint-l-eye','joint-r-eye','joint-mouth','joint-jaw','joint-ground'].map(g=>[...new Set(G[g].flat())]);
const tailV=bones.map(b=>skel.joints[skel.bones[b].tail]);
const J=[...jointV,...tailV,...extra];
const pack=d=>{const o=new Int16Array((N+J.length)*3);order.forEach((v,i)=>{for(let a=0;a<3;a++)o[i*3+a]=Math.round(d[v*3+a]*3000);});J.forEach((vs,j)=>{for(let a=0;a<3;a++)o[(N+j)*3+a]=Math.round(vs.reduce((s,v)=>s+d[v*3+a],0)/vs.length*3000);});return o;};
const out=[],meta={n:N,scale:1/3000,bones,parents,extra:['headTop','eyeL','eyeR','mouth','jaw','ground'],seg:{},arrays:{}};let off=0;
const put=(name,arr)=>{const b=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength);const pad=(4-b.length%4)%4;meta.arrays[name]={off,len:arr.length,type:arr.constructor.name};out.push(b,Buffer.alloc(pad));off+=b.length+pad;};
for(const k in seg){put('f_'+k,new Uint16Array(seg[k].faces.flat()));meta.seg[k]={vStart:seg[k].vStart,vCount:seg[k].vCount};}
{const m=new Map(),uv=[],ex=[],fr=[];order.forEach(()=>uv.push(0,0));const seen=new Set();seg.body.faces.forEach((q,i)=>q.forEach((v,k)=>{const t=bodyUV[i][k],key=v+'/'+t;if(!m.has(key)){if(!seen.has(v)){seen.add(v);m.set(key,v);uv[v*2]=VT[t][0];uv[v*2+1]=VT[t][1];}else{m.set(key,N+ex.length);ex.push(v);uv.push(...VT[t]);}}fr.push(m.get(key));}));put('fr_body',new Uint16Array(fr));put('ex_body',new Uint16Array(ex));put('uv_body',new Uint16Array(uv.map(x=>Math.round(Math.min(1,Math.max(0,x))*65535))));}
put('si',si);put('sw',sw);
for(const g of ['female','male']){
  const U=(m,w)=>target(`universal-${g}-young-${m}muscle-${w}weight`);const avg=U('average','average');
  const eth=comb([target(`caucasian-${g}-young`),.45],[target(`asian-${g}-young`),.55]);
  const id=target(`${g}-young-averagemuscle-averageweight-idealproportions`);
  const hi=target(`${g}-young-averagemuscle-averageweight-maxheight`);
  const T=(n,w)=>[target('t/'+n),w],LR=(n,w)=>[T('l-'+n,w),T('r-'+n,w)];const look=JSON.parse(fs.readFileSync('tools/look.json','utf8'))[g];const extra=Object.entries(look).flatMap(([n,w])=>n.startsWith('*')?LR(n.slice(1),w):[T(n,w)]);
  const b=comb([base0,1],[eth,1],[avg,1],[id,g=='female'?.75:.6],[hi,g=='female'?.12:.05],...extra);
  put(g+'_base',pack(b));const d=(n,t,s=[avg,-1])=>put(g+'_'+n,pack(comb([t,1],s)));
  d('thin',U('average','min'));d('heavy',U('average','max'));d('muscle',U('max','average'));d('slack',U('min','average'));
  put(g+'_hip',pack(comb([target('hip-scale-horiz-incr'),1])));
  if(g=='female'){put('female_bustUp',pack(target('female-young-averagemuscle-averageweight-maxcup-averagefirmness')));put('female_bustDown',pack(target('female-young-averagemuscle-averageweight-mincup-averagefirmness')));}
}
fs.mkdirSync('public/body',{recursive:true});fs.writeFileSync('public/body/body.bin',Buffer.concat(out));fs.writeFileSync('public/body/body.json',JSON.stringify(meta));
console.log(N,bones.length,(off/1e6).toFixed(2)+'MB',bones.join(' '));

fs.mkdirSync('public/person',{recursive:true});for(const [n,p] of Object.entries(prox)){const parts=[new Uint16Array(p.ref),new Uint16Array(p.src),new Uint16Array(p.ix),new Float32Array(p.w),new Float32Array(p.off),new Float32Array(p.uv)];const h=Buffer.from(JSON.stringify({sc:p.sc,len:parts.map(a=>a.length)}));const bufs=[];let o=0;const w=b=>{bufs.push(b,Buffer.alloc((4-b.length%4)%4));o+=b.length+(4-b.length%4)%4;};w(Buffer.from(new Uint32Array([h.length]).buffer));w(h);for(const a of parts)w(Buffer.from(a.buffer));fs.writeFileSync('public/person/'+n+'.bin',Buffer.concat(bufs));}
