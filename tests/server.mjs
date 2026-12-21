// 啟動：模擬 Supabase(:54321) ＋ 靜態網站與真實 api/*.js(:3000)。測試用，勿部署。
import http from 'http';import fs from 'fs';import path from 'path';import {fileURLToPath,pathToFileURL} from 'url';
import {createMock} from './mock-supabase.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
process.env.SUPABASE_URL='http://127.0.0.1:54321';process.env.SUPABASE_SERVICE_ROLE_KEY='srv-key';process.env.LINE_CHANNEL_ACCESS_TOKEN='line-token';
const lines=[];const realFetch=globalThis.fetch;
globalThis.fetch=async(u,o)=>{if(String(u).startsWith('https://api.line.me/')){lines.push({url:String(u),body:JSON.parse(o.body)});return new Response('{}',{status:200})}return realFetch(u,o)};
const mock=createMock();await new Promise(r=>mock.server.listen(54321,'127.0.0.1',r));
const handlers={};for(const n of ['order','message']){handlers[n]=(await import(pathToFileURL(path.join(root,'api',n+'.js')).href)).default}
const app=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x');const chunks=[];for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks);
  const json=(c,b)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(b))};
  if(url.pathname==='/__state')return json(200,{...mock.T,lines,storage:Object.fromEntries(Object.entries(mock.storage).map(([k,v])=>[k,{type:v.type,size:v.data.length}]))});
  if(url.pathname==='/__seed'&&req.method==='POST'){const b=JSON.parse(raw.toString());for(const [t,rows] of Object.entries(b))mock.T[t].push(...rows);return json(200,{ok:true})}
  if(url.pathname==='/__reset'){for(const k of Object.keys(mock.T))if(k!=='admin_users')mock.T[k].length=0;for(const k of Object.keys(mock.storage))delete mock.storage[k];lines.length=0;return json(200,{ok:true})}
  if(url.pathname.startsWith('/api/')){const name=url.pathname.slice(5);const h=handlers[name];if(!h)return json(404,{error:'no api'});
    let body;try{body=JSON.parse(raw.toString()||'{}')}catch{body={}}
    const rq={method:req.method,headers:req.headers,body};const rs={status(c){this.c=c;return this},json(b){json(this.c||200,b)},send(b){res.writeHead(this.c||200);res.end(b)}};return h(rq,rs)}
  const f=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(['index.html','admin.html'].includes(f)){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(path.join(root,f)))}
  json(404,{error:'nf'})});
fs.writeFileSync(path.join(root,'tests','.server.pid'),String(process.pid));
app.listen(3000,'127.0.0.1',()=>console.log('READY'));
