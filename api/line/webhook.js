import crypto from 'crypto';

export const config = { api: { bodyParser: false } };

const S = process.env.SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const LINE_SECRET = process.env.LINE_CHANNEL_SECRET;
const LINE_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const OPENAI_KEY = process.env.OPENAI_API_KEY;

async function rawBody(req){
  const chunks=[];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function sb(path, options={}){
  const r=await fetch(`${S}/rest/v1/${path}`,{
    ...options,
    headers:{
      apikey:K,
      Authorization:`Bearer ${K}`,
      'Content-Type':'application/json',
      ...(options.headers||{})
    }
  });
  const text=await r.text();
  if(!r.ok) throw new Error(text||`${r.status}`);
  return text?JSON.parse(text):null;
}

async function line(path,body){
  const r=await fetch(`https://api.line.me/v2/bot/${path}`,{
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      Authorization:`Bearer ${LINE_TOKEN}`
    },
    body:JSON.stringify(body)
  });
  if(!r.ok) throw new Error(await r.text());
  return r.json().catch(()=>({}));
}

function verify(raw,sig){
  if(!LINE_SECRET||!sig)return false;
  const expected=crypto.createHmac('sha256',LINE_SECRET).update(raw).digest('base64');
  try{
    return crypto.timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(sig)
    );
  }catch{
    return false;
  }
}

async function profile(uid){
  const r=await fetch(
    `https://api.line.me/v2/bot/profile/${encodeURIComponent(uid)}`,
    {headers:{Authorization:`Bearer ${LINE_TOKEN}`}}
  );
  return r.ok?r.json():{};
}

async function ai({messages,products,order}){
  if(!OPENAI_KEY){
    return {
      reply:'我已收到你的訊息，先幫你記下來。這件事需要紜朵確認後再回覆你。',
      needs_human:true,
      reason:'尚未設定 AI API'
    };
  }

  const system=`你是「紜朵」官方 LINE 小幫手。只能根據提供的資料回答。
規則：
1. 不得自行承諾退款、取消、特殊折扣、批發價、贈品、補償、提前到貨。
2. 訂單只有管理員確認後才算正式成立。
3. 缺資料或特殊要求時 needs_human=true。
4. 不透露其他客人的資料。
5. 自然、簡短、像真人客服，不提 AI。
6. 商品一般問題可直接回答。
商品：${JSON.stringify(products)}
目前訂單：${JSON.stringify(order||null)}
只回 JSON：{"reply":"...","needs_human":false,"reason":""}`;

  const input=messages.slice(-20).map(m=>({
    role:m.sender_type==='customer'?'user':'assistant',
    content:m.content
  }));

  const r=await fetch('https://api.openai.com/v1/chat/completions',{
    method:'POST',
    headers:{
      Authorization:`Bearer ${OPENAI_KEY}`,
      'Content-Type':'application/json'
    },
    body:JSON.stringify({
      model:process.env.OPENAI_MODEL||'gpt-5-mini',
      temperature:.2,
      response_format:{type:'json_object'},
      messages:[
        {role:'system',content:system},
        ...input
      ]
    })
  });

  if(!r.ok)throw new Error(await r.text());

  const d=await r.json();

  return JSON.parse(
    d.choices?.[0]?.message?.content||
    '{"reply":"我先幫你記下來，稍後由紜朵確認。","needs_human":true}'
  );
}

/*
  新版網站訂單格式：

  1. 商品名稱 × 2（NT$ 300）
  2. 另一個商品 × 1（NT$ 150）

  解析規則：
  - 商品名稱必須完整相符
  - 商品必須唯一
  - 找不到任何一項 → 整筆人工
  - 同名商品 → 整筆人工
  - 不部分建立訂單
*/
function parseOrderText(text, products){
  const lines=text.split(/\r?\n/);
  const items=[];
  let foundOrderLines=false;

  for(const lineText of lines){
    const line=lineText.trim();

    /*
      支援：
      1. 商品名稱 × 2（NT$ 300）
      2. 商品名稱 x 2（NT$ 300）
      3. 商品名稱 ×2（NT$300）
    */
    const m=line.match(
      /^\s*\d+\.\s*(.+?)\s*[×xX]\s*(\d+)\s*[（(]\s*NT\$?\s*[\d,]+\s*[）)]\s*$/
    );

    if(!m)continue;

    foundOrderLines=true;

    const name=m[1].trim();
    const qty=Number(m[2]);

    if(!name||!Number.isInteger(qty)||qty<=0){
      return {
        ok:false,
        reason:'訂單商品格式無法辨識'
      };
    }

    let variant='';
    let matches=products.filter(
      p=>String(p.name||'').trim()===name
    );

    /* 款式格式：商品名稱【款式】 */
    const vm=name.match(/^(.+)【([^【】]+)】$/);
    if(matches.length===0&&vm){
      variant=vm[2].trim();
      matches=products.filter(
        p=>String(p.name||'').trim()===vm[1].trim()
      );
    }

    if(matches.length===0){
      return {
        ok:false,
        reason:`找不到商品：${name}`
      };
    }

    if(matches.length>1){
      return {
        ok:false,
        reason:`商品名稱無法唯一辨識：${name}`
      };
    }

    items.push({
      id:matches[0].id,
      product_id:matches[0].id,
      variant,
      qty
    });
  }

  if(!foundOrderLines){
    return {
      ok:false,
      reason:'沒有找到可辨識的訂單商品'
    };
  }

  if(!items.length){
    return {
      ok:false,
      reason:'訂單沒有商品'
    };
  }

  return {
    ok:true,
    items
  };
}

export default async function handler(req,res){
  if(req.method!=='POST'){
    return res.status(405).send('Method Not Allowed');
  }

  const raw=await rawBody(req);
  const sig=req.headers['x-line-signature'];

  if(!verify(raw,sig)){
    return res.status(401).send('invalid signature');
  }

  let body;
  try{
    body=JSON.parse(raw.toString('utf8'));
  }catch{
    return res.status(400).send('invalid json');
  }

  for(const ev of body.events||[]){
    if(
      ev.type!=='message'||
      ev.message?.type!=='text'||
      !ev.source?.userId
    )continue;

    const uid=ev.source.userId;
    const text=ev.message.text||'';
    const ext=ev.message.id;

    const existing=(
      await sb(
        `messages?external_message_id=eq.${encodeURIComponent(ext)}&select=id&limit=1`
      )
    )[0];

    if(existing)continue;

    const p=await profile(uid);

    let customer=(
      await sb(
        `customers?line_user_id=eq.${encodeURIComponent(uid)}&select=*&limit=1`
      )
    )[0];

    if(!customer){
      customer=(
        await sb('customers',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            line_user_id:uid,
            display_name:p.displayName||'LINE 客人',
            picture_url:p.pictureUrl||null
          })
        })
      )[0];
    }else{
      await sb(
        `customers?id=eq.${customer.id}`,
        {
          method:'PATCH',
          body:JSON.stringify({
            display_name:p.displayName||customer.display_name,
            picture_url:p.pictureUrl||customer.picture_url
          })
        }
      );
    }

    let conv=(
      await sb(
        `conversations?customer_id=eq.${customer.id}&channel=eq.line&order=created_at.desc&limit=1&select=*`
      )
    )[0];

    if(!conv){
      conv=(
        await sb('conversations',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            customer_id:customer.id,
            channel:'line'
          })
        })
      )[0];
    }

    await sb('messages',{
      method:'POST',
      headers:{Prefer:'return=representation'},
      body:JSON.stringify({
        conversation_id:conv.id,
        sender_type:'customer',
        content:text,
        external_message_id:ext
      })
    });

    /*
      新版網站訂單：
      不再使用 YUNDO_CART。
      直接從 LINE 訊息中的商品名稱建立訂單。
    */
    const productsForOrder=await sb(
      'products?select=id,name,price,stock,description,brand,character,country,arrival_time,status&published=eq.true&order=sort_order.asc&limit=300'
    );

    const parsed=parseOrderText(text,productsForOrder);

    /*
      只有看起來像訂單，但解析失敗時才進人工。
      一律整筆不建單，不部分建立。
    */
    const looksLikeOrder=
      /^\s*\d+\.\s*.+?\s*[×xX]\s*\d+\s*[（(]\s*NT\$?/m.test(text);

    if(looksLikeOrder){
      if(!parsed.ok){
        const reply=
          '我有收到你的訂單，但目前有商品無法自動辨識，已先交給紜朵人工確認，請先不用重複下單。';

        await sb('assistant_handoffs',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            conversation_id:conv.id,
            reason:`訂單無法自動建立：${parsed.reason}`
          })
        });

        await sb(
          `conversations?id=eq.${conv.id}`,
          {
            method:'PATCH',
            body:JSON.stringify({
              ai_enabled:false,
              status:'open'
            })
          }
        );

        await sb('messages',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            conversation_id:conv.id,
            sender_type:'assistant',
            content:reply,
            requires_human:true
          })
        });

        await line('message/push',{
          to:uid,
          messages:[{type:'text',text:reply}]
        });

        continue;
      }

      try{
        const order=await sb(
          'rpc/yundo_create_cart_order',
          {
            method:'POST',
            body:JSON.stringify({
              p_customer_id:customer.id,
              p_conversation_id:conv.id,
              p_name:p.displayName||'LINE 客人',
              p_items:parsed.items,
              p_note:'網站訂單經 LINE 小幫手送出'
            })
          }
        );

        await sb('assistant_handoffs',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            conversation_id:conv.id,
            reason:`新訂單 ${order.order_no} 待紜朵確認庫存與訂單內容`
          })
        });

        await sb(
          `conversations?id=eq.${conv.id}`,
          {
            method:'PATCH',
            body:JSON.stringify({
              ai_enabled:false,
              status:'open'
            })
          }
        );

        const reply=
          `收到你的訂單了！已先登記 ${parsed.items.length} 項商品，訂單編號 ${order.order_no}。紜朵會確認庫存與訂單內容，確認後再通知你；目前還不代表訂單正式成立。`;

        await sb('messages',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            conversation_id:conv.id,
            sender_type:'assistant',
            content:reply
          })
        });

        await line('message/push',{
          to:uid,
          messages:[{type:'text',text:reply}]
        });

        continue;

      }catch(e){
        const reply=
          '我有收到你的訂單，但目前建立訂單時遇到問題，已先交給紜朵人工確認，請先不用重複下單。';

        await sb('assistant_handoffs',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            conversation_id:conv.id,
            reason:`訂單建立失敗：${String(e.message||e).slice(0,300)}`
          })
        });

        await sb(
          `conversations?id=eq.${conv.id}`,
          {
            method:'PATCH',
            body:JSON.stringify({
              ai_enabled:false,
              status:'open'
            })
          }
        );

        await sb('messages',{
          method:'POST',
          headers:{Prefer:'return=representation'},
          body:JSON.stringify({
            conversation_id:conv.id,
            sender_type:'assistant',
            content:reply,
            requires_human:true
          })
        });

        await line('message/push',{
          to:uid,
          messages:[{type:'text',text:reply}]
        });

        continue;
      }
    }

    const products=productsForOrder;

    const messages=await sb(
      `messages?conversation_id=eq.${conv.id}&select=sender_type,content,created_at&order=created_at.asc&limit=30`
    );

    const latestOrder=(
      await sb(
        `orders?conversation_id=eq.${conv.id}&select=*&order=created_at.desc&limit=1`
      )
    )[0]||null;

    let result;

    try{
      result=await ai({
        messages,
        products,
        order:latestOrder
      });
    }catch{
      result={
        reply:'我先幫你記下來，這件事需要紜朵確認後再回覆你。',
        needs_human:true,
        reason:'AI 暫時無法處理'
      };
    }

    if(result.needs_human){
      await sb('assistant_handoffs',{
        method:'POST',
        headers:{Prefer:'return=representation'},
        body:JSON.stringify({
          conversation_id:conv.id,
          reason:result.reason||'需要紜朵人工確認'
        })
      });

      await sb(
        `conversations?id=eq.${conv.id}`,
        {
          method:'PATCH',
          body:JSON.stringify({
            ai_enabled:false
          })
        }
      );
    }

    await sb('messages',{
      method:'POST',
      headers:{Prefer:'return=representation'},
      body:JSON.stringify({
        conversation_id:conv.id,
        sender_type:'assistant',
        content:result.reply,
        requires_human:!!result.needs_human
      })
    });

    await line('message/push',{
      to:uid,
      messages:[
        {
          type:'text',
          text:String(result.reply).slice(0,5000)
        }
      ]
    });
  }

  return res.status(200).json({ok:true});
}
