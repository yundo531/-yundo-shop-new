const S=process.env.SUPABASE_URL,K=process.env.SUPABASE_SERVICE_ROLE_KEY,LINE_TOKEN=process.env.LINE_CHANNEL_ACCESS_TOKEN;
async function sb(path,opt={}){const r=await fetch(`${S}/rest/v1/${path}`,{...opt,headers:{apikey:K,Authorization:`Bearer ${K}`,"Content-Type":"application/json",...(opt.headers||{})}});const t=await r.text();if(!r.ok)throw Error(t||r.status);return t?JSON.parse(t):null}
export default async function handler(req,res){
 if(req.method!=="POST")return res.status(405).send("Method Not Allowed");
 const auth=req.headers.authorization||"",access=auth.replace(/^Bearer\s+/i,"");
 if(!access)return res.status(401).send("Unauthorized");
 const ur=await fetch(`${S}/auth/v1/user`,{headers:{apikey:K,Authorization:`Bearer ${access}`}});
 if(!ur.ok)return res.status(401).send("Unauthorized");
 const user=await ur.json();
 const admin=await sb(`admin_users?user_id=eq.${user.id}&select=user_id`);
 if(!admin.length)return res.status(403).send("Forbidden");
 const {conversation_id,text,line_user_id}=req.body||{};
 if(!conversation_id||!text||!line_user_id)return res.status(400).send("Missing fields");
 await sb("messages",{method:"POST",headers:{"Prefer":"return=representation"},body:JSON.stringify({conversation_id,sender_type:"admin",content:text,metadata:{admin_user_id:user.id}})});
 const r=await fetch("https://api.line.me/v2/bot/message/push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${LINE_TOKEN}`},body:JSON.stringify({to:line_user_id,messages:[{type:"text",text:String(text).slice(0,5000)}]})});
 if(!r.ok)return res.status(502).send(await r.text());
 await sb(`conversations?id=eq.${conversation_id}`,{method:"PATCH",body:JSON.stringify({ai_enabled:false,status:"open"})});
 return res.status(200).json({ok:true});
}
