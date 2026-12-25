import fs from 'fs';const HH=process.env.HH||'https://black-forest-labs-flux-2-klein-4b.hf.space',H=HH+'/gradio_api',[,,src,out,seed='1']=process.argv;
const prompt=fs.readFileSync('prompt.txt','utf8').trim();let g=[];
if(src!=='-'){const fd=new FormData();fd.append('files',new Blob([fs.readFileSync(src)],{type:'image/jpeg'}),'a.jpg');const [p]=await(await fetch(H+'/upload',{method:'POST',body:fd})).json();g=[{image:{path:p,meta:{_type:'gradio.FileData'}},caption:null}]}
const cfg=await(await fetch(HH+'/config')).json(),fn=cfg.dependencies.find(d=>d.api_name==='infer').id,s=Math.random().toString(36).slice(2);
const j=await(await fetch(H+'/queue/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({data:[prompt,g,'Distilled (4 steps)',+seed,false,768,1024,4,1,false],fn_index:fn,session_hash:s,trigger_id:null,event_data:null})})).json();
const r=await fetch(H+'/queue/data?session_hash='+s,{signal:AbortSignal.timeout(100000)});let t='';for await(const c of r.body){t+=Buffer.from(c);if(/process_completed/.test(t)&&/\n\n$/.test(t))break}
const L=t.split('\n').filter(x=>/process_completed/.test(x)).pop()||t.slice(-500);const m=L.match(/"url":\s*"([^"]+)"/);if(!m){console.log(src,L.slice(0,700));process.exit()}
fs.writeFileSync(out,Buffer.from(await(await fetch(m[1])).arrayBuffer()));console.log(src,'ok');process.exit()
