// 本機「模擬 Supabase」：實作前台／後台／API 會用到的 Auth、PostgREST、RPC、Storage 子集。
// 注意：這是 JS 重現 SQL 邏輯的模擬，不是真的 Postgres；SQL 檔本身需在真實 Supabase 執行驗證。
import http from 'http';import crypto from 'crypto';
const uid=()=>crypto.randomUUID();
export function createMock(){
  const adminId=uid(),otherId=uid();
  const users={'admin@yundo.test':{id:adminId,password:'admin-pass'},'client@yundo.test':{id:otherId,password:'client-pass'}};
  const T={products:[],categories:[],orders:[],customers:[],conversations:[],messages:[],assistant_handoffs:[],order_events:[],admin_users:[{user_id:adminId}]};
  const tokens={'srv-key':'__service__'};const storage={};let orderSeq=0;
  const seq={categories:0};
  const J=(res,code,body,extra={})=>{res.writeHead(code,{'Content-Type':'application/json',...extra});res.end(body===undefined?'':JSON.stringify(body))};
  const isAdmin=u=>u&&(u==='__service__'||T.admin_users.some(a=>a.user_id===u));
  function who(req){const a=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');return tokens[a]||null}
  const cmp=(a,op,b)=>{const A=a===undefined?null:a;if(op==='eq')return String(A)===b||(b==='true'&&A===true)||(b==='false'&&A===false);if(op==='neq')return String(A)!==b;if(op==='in'){return b.replace(/^\(|\)$/g,'').split(',').includes(String(A))}return true};
  function filt(rows,q){let r=rows;for(const [k,v] of q){if(['select','order','limit','offset'].includes(k))continue;const m=v.match(/^(eq|neq|in)\.(.*)$/);if(m)r=r.filter(x=>cmp(x[k],m[1],m[2]))}
    const ord=q.get('order');if(ord)for(const part of ord.split(',').reverse()){const [f,d]=part.split('.');r=[...r].sort((a,b)=>{const x=a[f],y=b[f];if(x==y)return 0;return (x>y?1:-1)*(d==='desc'?-1:1)})}
    const lim=q.get('limit');if(lim)r=r.slice(0,+lim);return r}
  function embed(table,rows,sel){if(!sel||!/customers\(/.test(sel)||table!=='conversations')return rows;return rows.map(c=>({...c,customers:T.customers.find(x=>x.id===c.customer_id)||null}))}
  // RLS 規則
  function canRead(table,u){if(table==='products'||table==='categories')return true;if(table==='admin_users')return !!u;return isAdmin(u)}
  function rowsFor(table,u){let rows=T[table];if(isAdmin(u))return rows;if(table==='products')return rows.filter(x=>x.published);if(table==='categories')return rows.filter(x=>x.active);if(table==='admin_users')return rows.filter(x=>x.user_id===u);return []}
  const PNUM=['price','stock','reserved_stock','purchase_limit','sort_order'];
  function coerce(table,b){const o={...b};if(table==='products'){for(const k of PNUM)if(k in o&&o[k]!==null)o[k]=Number(o[k])}return o}
  function rpc(name,b,u){
    if(name==='create_order'){
      const err=m=>{const e=new Error(m);e.status=400;throw e};
      if(!(b.p_name||'').trim()||!(b.p_instagram||'').trim())err('請填寫姓名與 IG／社群名稱');
      if(!/^09[0-9]{8}$/.test(b.p_phone||''))err('手機格式不正確');
      if((b.p_store_name||'').trim().length<2||(b.p_store_address||'').trim().length<6)err('請填寫完整門市資料');
      if(!Array.isArray(b.p_items)||!b.p_items.length)err('購物袋是空的');
      // 先全部驗證（模擬交易：失敗則整筆 rollback）
      const reserve=[],norm=[];let total=0;const planned={};
      for(const it of b.p_items){const p=T.products.find(x=>x.id===it.product_id&&x.published);if(!p)err('商品不存在或已下架');
        const q=it.quantity??1;if(!(q>=1&&q<=99))err('商品數量不正確');
        if(p.purchase_limit!=null&&q>p.purchase_limit)err(`商品「${p.name}」每筆訂單限購 ${p.purchase_limit} 件`);
        const already=planned[p.id]||0;
        if(p.stock!=null&&p.stock-(p.reserved_stock||0)-already<q)err(`商品「${p.name}」庫存不足`);
        planned[p.id]=already+q;reserve.push([p,q]);
        norm.push({id:p.id,product_id:p.id,name:p.name,variant:'',qty:q,quantity:q,price:p.price||0,image:(p.images||[])[0]||null});total+=(p.price||0)*q}
      reserve.forEach(([p,q])=>p.reserved_stock=(p.reserved_stock||0)+q);
      orderSeq++;const o={id:uid(),order_no:'YD-'+new Date().toISOString().replace(/\D/g,'').slice(0,14)+'-'+String(orderSeq).padStart(6,'0'),name:b.p_name.trim(),phone:b.p_phone.trim(),instagram:b.p_instagram.trim(),store:b.p_store,store_name:b.p_store_name.trim(),store_address:b.p_store_address.trim(),note:(b.p_note||'').trim()||null,items:norm,total,status:'pending',source:'website',created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
      T.orders.push(o);return {order_no:o.order_no,status:o.status,total:o.total,items:o.items,created_at:o.created_at,name:o.name,store:o.store,store_name:o.store_name}}
    if(name==='yundo_lookup'){const ig=(b.p_instagram||'').trim().toLowerCase(),ph=(b.p_phone||'').trim();if(ig.length<2||!/^09[0-9]{8}$/.test(ph))return [];
      return T.orders.filter(o=>(o.instagram||'').trim().toLowerCase()===ig&&o.phone===ph).sort((a,b)=>a.created_at<b.created_at?1:-1).slice(0,20).map(o=>({order_no:o.order_no,status:o.status,total:o.total,items:o.items,created_at:o.created_at,store_name:o.store_name}))}
    const e=new Error('function not found');e.status=404;throw e}
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://x');const chunks=[];for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks);
    const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'};
    if(req.method==='OPTIONS'){res.writeHead(204,cors);return res.end()}
    const send=(c,b)=>J(res,c,b,cors);
    try{
      if(url.pathname==='/auth/v1/token'){const b=JSON.parse(raw.toString());const gt=url.searchParams.get('grant_type');
        if(gt==='password'){const u=users[b.email];if(!u||u.password!==b.password)return send(400,{error_description:'Invalid login credentials'});
          const at='at-'+uid(),rt='rt-'+uid();tokens[at]=u.id;tokens[rt]='refresh:'+u.id;return send(200,{access_token:at,refresh_token:rt,user:{id:u.id}})}
        if(gt==='refresh_token'){const v=tokens[b.refresh_token];if(!v||!v.startsWith('refresh:'))return send(400,{error:'bad refresh'});const at='at-'+uid();tokens[at]=v.slice(8);return send(200,{access_token:at,refresh_token:b.refresh_token})}}
      if(url.pathname==='/auth/v1/user'){const u=who(req);if(!u)return send(401,{msg:'invalid'});return send(200,{id:u})}
      if(url.pathname.startsWith('/storage/v1/object/')){
        const rest=url.pathname.slice('/storage/v1/object/'.length);
        if(rest.startsWith('public/')){const f=storage[rest.slice(7)];if(!f)return send(404,{error:'not found'});res.writeHead(200,{'Content-Type':f.type,...cors});return res.end(f.data)}
        const u=who(req);if(!isAdmin(u))return send(403,{message:'new row violates row-level security policy'});
        if(req.method==='POST'){storage[rest]={type:req.headers['content-type'],data:raw};return send(200,{Key:rest})}
        if(req.method==='DELETE'){delete storage[rest];return send(200,{})}}
      if(url.pathname.startsWith('/rest/v1/rpc/')){const u=who(req);try{return send(200,rpc(url.pathname.slice(13),JSON.parse(raw.toString()||'{}'),u))}catch(e){return send(e.status||400,{message:e.message})}}
      if(url.pathname.startsWith('/rest/v1/')){
        const table=url.pathname.slice(9),u=who(req);if(!T[table])return send(404,{message:'no table'});
        const q=url.searchParams,prefer=req.headers.prefer||'';
        if(req.method==='GET'){if(!canRead(table,u))return send(401,{message:'permission denied'});return send(200,embed(table,filt(rowsFor(table,u),q),q.get('select')))}
        if(!isAdmin(u))return send(table==='products'||table==='categories'?403:401,{message:'new row violates row-level security policy'});
        if(req.method==='POST'){const b=JSON.parse(raw.toString());const rows=(Array.isArray(b)?b:[b]).map(r=>{const o=coerce(table,{id:uid(),created_at:new Date().toISOString(),...r});
            if(table==='products'){o.reserved_stock=o.reserved_stock||0;if(o.name==null)o.name=null}if(table==='categories'){if(T.categories.some(c=>c.name===o.name)){const e=new Error('duplicate key value violates unique constraint');e.status=409;throw e}o.active=o.active??true;o.sort_order=o.sort_order??++seq.categories}
            if(table==='conversations'||table==='orders')o.updated_at=new Date().toISOString();T[table].push(o);return o});
          return prefer.includes('return=representation')?send(201,rows):(res.writeHead(201,cors),res.end())}
        if(req.method==='PATCH'){const b=coerce(table,JSON.parse(raw.toString()));const rows=filt(T[table],q);rows.forEach(r=>Object.assign(r,b,table==='orders'||table==='products'||table==='conversations'?{updated_at:new Date().toISOString()}:{}));return prefer.includes('return=representation')?send(200,rows):(res.writeHead(204,cors),res.end())}
        if(req.method==='DELETE'){const rows=filt(T[table],q);T[table]=T[table].filter(x=>!rows.includes(x));return send(204)}}
      if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html'||url.pathname==='/admin.html')){return send(404,{})}
      send(404,{error:'not found '+url.pathname})
    }catch(e){send(e.status||500,{message:e.message})}});
  return {server,T,adminId,storage,users};
}
