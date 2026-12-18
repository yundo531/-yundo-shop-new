const S=process.env.SUPABASE_URL,K=process.env.SUPABASE_SERVICE_ROLE_KEY,LINE_TOKEN=process.env.LINE_CHANNEL_ACCESS_TOKEN;
const STATUSES=["pending","confirmed","paid","processing","shipped","completed","cancelled","rejected"];
const RELEASE=["cancelled","rejected"];
async function sb(path,opt={}){const r=await fetch(`${S}/rest/v1/${path}`,{...opt,headers:{apikey:K,Authorization:`Bearer ${K}`,"Content-Type":"application/json",...(opt.headers||{})}});const t=await r.text();if(!r.ok)throw Error(t||r.status);return t?JSON.parse(t):null}
export default async function handler(req,res){
 if(req.method!=="POST")return res.status(405).json({error:"Method Not Allowed"});
 try{
  if(!S||!K)return res.status(500).json({error:"伺服器環境變數未設定（SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY）"});
  const access=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!access)return res.status(401).json({error:"Unauthorized"});
  const ur=await fetch(`${S}/auth/v1/user`,{headers:{apikey:K,Authorization:`Bearer ${access}`}});
  if(!ur.ok)return res.status(401).json({error:"Unauthorized"});
  const user=await ur.json();
  const adm=await sb(`admin_users?user_id=eq.${user.id}&select=user_id`);
  if(!adm.length)return res.status(403).json({error:"Forbidden"});
  const {order_id,status}=req.body||{};
  if(!order_id||!STATUSES.includes(status))return res.status(400).json({error:"參數錯誤"});
  const o=(await sb(`orders?id=eq.${encodeURIComponent(order_id)}&select=*&limit=1`))[0];
  if(!o)return res.status(404).json({error:"找不到訂單"});
  const old=o.status;
  if(old===status)return res.status(200).json({ok:true,status,notified:false});
  if(RELEASE.includes(old)&&!RELEASE.includes(status))return res.status(409).json({error:"已取消／拒絕的訂單不能恢復，請請客人重新下單"});
  if(RELEASE.includes(status)&&!RELEASE.includes(old)){
   for(const it of (Array.isArray(o.items)?o.items:[])){
    const pid=it.product_id||it.id,q=Number(it.qty??it.quantity??0);
    if(!pid||!q)continue;
    const p=(await sb(`products?id=eq.${encodeURIComponent(pid)}&select=id,reserved_stock&limit=1`))[0];
    if(p)await sb(`products?id=eq.${encodeURIComponent(pid)}`,{method:"PATCH",body:JSON.stringify({reserved_stock:Math.max(0,(p.reserved_stock||0)-q)})});
   }
  }
  await sb(`orders?id=eq.${encodeURIComponent(order_id)}`,{method:"PATCH",body:JSON.stringify({status})});
  try{await sb("order_events",{method:"POST",body:JSON.stringify({order_id,event_type:"status_change",old_status:old,new_status:status})})}catch{}
  let notified=false;
  try{
   if(LINE_TOKEN&&o.customer_id){
    const c=(await sb(`customers?id=eq.${o.customer_id}&select=line_user_id&limit=1`))[0];
    const txt={confirmed:"你的訂單已確認",shipped:"你的訂單已出貨",completed:"你的訂單已完成",cancelled:"你的訂單已取消",rejected:"很抱歉，這筆訂單無法成立"}[status];
    if(c?.line_user_id&&txt){const r=await fetch("https://api.line.me/v2/bot/message/push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${LINE_TOKEN}`},body:JSON.stringify({to:c.line_user_id,messages:[{type:"text",text:`${txt}（訂單編號 ${o.order_no}）`}]})});notified=r.ok}
   }
  }catch{}
  return res.status(200).json({ok:true,status,notified});
 }catch(e){return res.status(500).json({error:String(e.message||e).slice(0,300)})}
}
