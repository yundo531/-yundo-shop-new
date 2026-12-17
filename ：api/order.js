const S=process.env.SUPABASE_URL;
const K=process.env.SUPABASE_SERVICE_ROLE_KEY;
const LINE_TOKEN=process.env.LINE_CHANNEL_ACCESS_TOKEN;

async function sb(path,options={}){
  const r=await fetch(`${S}/rest/v1/${path}`,{...options,headers:{apikey:K,Authorization:`Bearer ${K}`,'Content-Type':'application/json',...(options.headers||{})}});
  const t=await r.text(); if(!r.ok)throw new Error(t||`${r.status}`); return t?JSON.parse(t):null;
}
async function authUser(req){
  const h=req.headers.authorization||''; if(!h.startsWith('Bearer '))return null;
  const r=await fetch(`${S}/auth/v1/user`,{headers:{apikey:K,Authorization:h}}); if(!r.ok)return null; return r.json();
}
async function push(uid,text){
  if(!uid||!LINE_TOKEN)return;
  const r=await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${LINE_TOKEN}`},body:JSON.stringify({to:uid,messages:[{type:'text',text:text.slice(0,5000)}]})});
  if(!r.ok)throw new Error(await r.text());
}
const messages={
 confirmed:'你的訂單已由紜朵確認，接下來會依商品狀態安排出貨／到貨，若有需要補充的資訊，小幫手會再通知你。',
 processing:'你的訂單已進入處理中，紜朵會依進度更新你。',
 shipped:'你的訂單已出貨，請留意取貨／配送通知。',
 completed:'你的訂單已完成，謝謝你支持紜朵。',
 cancelled:'這筆訂單目前已取消，如有任何問題可以直接在這裡詢問小幫手。'
};
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({error:'Method Not Allowed'});
 try{
  const user=await authUser(req); if(!user)return res.status(401).json({error:'未登入'});
  const admin=(await sb(`admin_users?user_id=eq.${user.id}&select=user_id&limit=1`))[0]; if(!admin)return res.status(403).json({error:'沒有管理權限'});
  const {order_id,status}=req.body||{};
  if(!order_id||!['confirmed','processing','shipped','completed','cancelled'].includes(status))return res.status(400).json({error:'無效的訂單操作'});
  let order;
  if(status==='confirmed'){
   const r=await sb('rpc/yundo_confirm_order',{method:'POST',body:JSON.stringify({p_order_id:order_id})}); order=r;
  }else{
   order=(await sb(`orders?id=eq.${encodeURIComponent(order_id)}&select=*&limit=1`))[0]; if(!order)throw new Error('找不到訂單');
   if(status==='cancelled') order=await sb('rpc/yundo_cancel_order',{method:'POST',body:JSON.stringify({p_order_id:order_id})});
   else order=(await sb(`orders?id=eq.${encodeURIComponent(order_id)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({status,updated_at:new Date().toISOString()})}))[0];
   await sb('order_events',{method:'POST',body:JSON.stringify({order_id:order.id,event_type:'admin_status_changed',old_status:null,new_status:status,message_to_customer:messages[status],created_by:user.id})});
  }
  const customer=order.customer_id?(await sb(`customers?id=eq.${order.customer_id}&select=*&limit=1`))[0]:null;
  const text=messages[status];
  if(customer?.line_user_id&&text){
   await push(customer.line_user_id,text);
   if(order.conversation_id)await sb('messages',{method:'POST',body:JSON.stringify({conversation_id:order.conversation_id,sender_type:'assistant',content:text,metadata:{order_id:order.id,order_status:status}})});
  }
  return res.status(200).json({ok:true,order});
 }catch(e){return res.status(500).json({error:e.message||String(e)})}
}
