from t_common import *
import uuid,datetime
now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
cid,vid,hid=str(uuid.uuid4()),str(uuid.uuid4()),str(uuid.uuid4())
post('/__seed',{'customers':[{'id':cid,'line_user_id':'Utest123','display_name':'LINE小花','created_at':now()}],
 'conversations':[{'id':vid,'customer_id':cid,'channel':'line','status':'open','ai_enabled':False,'created_at':now(),'updated_at':now()}],
 'messages':[{'id':str(uuid.uuid4()),'conversation_id':vid,'sender_type':'customer','content':'我想退款，可以嗎？','created_at':now()},{'id':str(uuid.uuid4()),'conversation_id':vid,'sender_type':'assistant','content':'我先幫你記下來，由紜朵確認。','created_at':now()}],
 'assistant_handoffs':[{'id':hid,'conversation_id':vid,'reason':'客人詢問退款','status':'open','created_at':now()}]})
with sync_playwright() as p:
    br,ctx,pg=new_page(p)
    admin_login(pg);pg.wait_for_selector('#app:not(.hidden)');pg.click('[data-tab=cs]');pg.wait_for_selector('[data-cv]')
    check('客服徽章顯示 1 件待處理',pg.inner_text('#dotCs')=='1')
    check('「需要我處理」列出客人與原因','LINE小花' in pg.inner_text('#view') and '客人詢問退款' in pg.inner_text('#view'))
    pg.screenshot(path='shots/admin-cs.png')
    pg.click('[data-cv]');pg.wait_for_selector('#reply')
    t=pg.inner_text('#thread');check('對話顯示客人與小幫手訊息','我想退款' in t and '小幫手' in t)
    pg.click('#sendR');check('空訊息不會送出',len(state()['lines'])==0)
    pg.fill('#reply','您好，退款需要先確認訂單狀態，請提供訂單編號。');pg.click('#sendR');pg.wait_for_function("document.querySelector('#thread').innerText.includes('請提供訂單編號')")
    L=state()['lines'];check('回覆真的推送到 LINE（正確 userId 與內容）',len(L)==1 and L[0]['body']['to']=='Utest123' and '請提供訂單編號' in L[0]['body']['messages'][0]['text'],L)
    m=[x for x in state()['messages'] if x['sender_type']=='admin'];check('回覆已存入訊息紀錄（sender=admin）',len(m)==1)
    pg.screenshot(path='shots/admin-cs-thread.png')
    pg.click('[data-res]');pg.wait_for_function("document.querySelector('#sheet').classList.contains('hidden')")
    check('標記已處理 → handoff resolved、徽章消失',state()['assistant_handoffs'][0]['status']=='resolved')
    pg.click('[data-m=all]');pg.click('[data-cv]');pg.wait_for_selector('#resumeAi');pg.click('#resumeAi');pg.wait_for_function("document.querySelector('#sheet').classList.contains('hidden')")
    check('恢復 AI → conversation.ai_enabled=true',state()['conversations'][0]['ai_enabled'] is True)
    check('後台沒有 JS 錯誤',not pg.errs,pg.errs)
    br.close()
finish('T4 後台：客服')
