const S=process.env.SUPABASE_URL,K=process.env.SUPABASE_SERVICE_ROLE_KEY,LINE_TOKEN=process.env.LINE_CHANNEL_ACCESS_TOKEN;
async function sb(path,opt={}){const r=await fetch(`${S}/rest/v1/${path}`,{...opt,headers:{apikey:K,Authorization:`Bearer ${K}`,"Content-Type":"application/json",...(opt.headers||{})}});const t=await r.text();if(!r.ok)throw Error(t||r.status);return t?JSON.parse(t):null}
export default async function handler(req,res){
 if(req.method!=="POST")return res.status(405).json({error:"Method Not Allowed"});
 try{
  const access=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!access)return res.status(401).json({error:"Unauthorized"});
  const ur=await fetch(`${S}/auth/v1/user`,{headers:{apikey:K,Authorization:`Bearer ${access}`}});
  if(!ur.ok)return res.status(401).json({error:"Unauthorized"});
  const user=await ur.json();
  const adm=await sb(`admin_users?user_id=eq.${user.id}&select=user_id`);
  if(!adm.length)return res.status(403).json({error:"Forbidden"});
  const {conversation_id,content,action}=req.body||{};
  if(!conversation_id)return res.status(400).json({error:"缺少 conversation_id"});
  const cid=encodeURIComponent(conversation_id);
  if(action==="resume_ai"){
   await sb(`conversations?id=eq.${cid}`,{method:"PATCH",body:JSON.stringify({ai_enabled:true})});
   return res.status(200).json({ok:true});
  }
  const text=String(content||"").trim();
  if(!text)return res.status(400).json({error:"訊息不能是空的"});
  const conv=(await sb(`conversations?id=eq.${cid}&select=id,customers(line_user_id)&limit=1`))[0];
  const to=conv?.customers?.line_user_id;
  if(!to)return res.status(404).json({error:"找不到這位客人的 LINE 資料"});
  if(!LINE_TOKEN)return res.status(500).json({error:"LINE_CHANNEL_ACCESS_TOKEN 未設定"});
  const r=await fetch("https://api.line.me/v2/bot/message/push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${LINE_TOKEN}`},body:JSON.stringify({to,messages:[{type:"text",text:text.slice(0,5000)}]})});
  if(!r.ok)return res.status(502).json({error:"LINE 傳送失敗："+(await r.text()).slice(0,200)});
  await sb("messages",{method:"POST",body:JSON.stringify({conversation_id,sender_type:"admin",content:text,metadata:{admin_user_id:user.id}})});
  await sb(`conversations?id=eq.${cid}`,{method:"PATCH",body:JSON.stringify({ai_enabled:false,status:"open"})});
  return res.status(200).json({ok:true});
 }catch(e){return res.status(500).json({error:String(e.message||e).slice(0,300)})}
}
