from t_common import *
def api(path,body,token=None):
    h={'Content-Type':'application/json'}
    if token:h['Authorization']='Bearer '+token
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode(),method='POST',headers=h)
    try:
        with urllib.request.urlopen(r,timeout=10) as x:return x.status,json.load(x)
    except urllib.error.HTTPError as e:return e.code,json.loads(e.read() or b'{}')
def login_token(email,pw):
    r=urllib.request.Request(MOCK+'/auth/v1/token?grant_type=password',data=json.dumps({'email':email,'password':pw}).encode(),method='POST',headers={'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(r))['access_token']
st=state();o1=[o for o in st['orders'] if o['total']==798][0];o2=[o for o in st['orders'] if o['total']==100][0]
lowid=o2['items'][0]['product_id']
# API 安全
check('/api/order 無授權 → 401',api('/api/order',{'order_id':o1['id'],'status':'confirmed'})[0]==401)
check('/api/order 非管理員 → 403',api('/api/order',{'order_id':o1['id'],'status':'confirmed'},login_token('client@yundo.test','client-pass'))[0]==403)
tok=login_token('admin@yundo.test','admin-pass')
check('/api/order 不合法狀態 → 400',api('/api/order',{'order_id':o1['id'],'status':'hacked'},tok)[0]==400)
with sync_playwright() as p:
    br,ctx,pg=new_page(p)
    admin_login(pg);pg.wait_for_selector('#app:not(.hidden)');pg.wait_for_selector('.card[data-oid]')
    check('訂單列表顯示 2 筆待確認',pg.locator('[data-oid]').count()==2 and pg.inner_text('#dotOrders')=='2',pg.inner_text('#dotOrders'))
    pg.screenshot(path='shots/admin-orders.png')
    pg.click('[data-f=pending]');check('狀態篩選：待確認',pg.locator('[data-oid]').count()==2)
    pg.click(f'[data-oid="{o1["id"]}"]');pg.wait_for_selector('[data-act]')
    t=pg.inner_text('#sheet')
    check('訂單詳情顯示商品、數量、金額、客人與門市資料',all(x in t for x in ['Hello Kitty','× 2','NT$ 798','小美','mei_test','0912345678','信義門市','請小心包裝']))
    pg.screenshot(path='shots/admin-order-detail.png')
    check('待確認訂單只提供「確認／取消」',sorted(pg.locator('[data-act]').evaluate_all('e=>e.map(x=>x.dataset.act)'))==['cancelled','confirmed'])
    pg.click('[data-act=confirmed]');pg.wait_for_function("document.querySelector('#sheet').classList.contains('hidden')")
    check('後台確認訂單 → 資料庫狀態 confirmed',[o for o in state()['orders'] if o['id']==o1['id']][0]['status']=='confirmed')
    # 客人查單同步
    cb,cc,cp=new_page(p);cp.goto(BASE+'/index.html#/orders');cp.wait_for_selector('#lkIg');cp.fill('#lkIg','mei_test');cp.fill('#lkPhone','0912345678');cp.click('#lkBtn')
    cp.wait_for_function("document.querySelector('#lkOut').innerText.includes('已確認')");check('客人查單立即看到「已確認」',True)
    # 出貨→完成
    pg.click('[data-f=all]')
    pg.click(f'[data-oid="{o1["id"]}"]');pg.wait_for_selector('[data-act=shipped]');pg.click('[data-act=shipped]');pg.wait_for_function("document.querySelector('#sheet').classList.contains('hidden')")
    pg.click(f'[data-oid="{o1["id"]}"]');pg.wait_for_selector('[data-act=completed]');pg.click('[data-act=completed]');pg.wait_for_function("document.querySelector('#sheet').classList.contains('hidden')")
    check('出貨 → 完成',[o for o in state()['orders'] if o['id']==o1['id']][0]['status']=='completed')
    pg.click(f'[data-oid="{o1["id"]}"]');pg.wait_for_selector('#sheet .muted:has-text("已結束")');check('已完成訂單不再提供任何操作按鈕',pg.locator('[data-act]').count()==0)
    pg.click('#sheet .top button')
    check('狀態歷程寫入 order_events（確認／出貨／完成）',len([e for e in state()['order_events'] if e['order_id']==o1['id']])==3,state()['order_events'])
    # 取消 → 釋放庫存
    before=[x for x in state()['products'] if x['id']==lowid][0]['reserved_stock']
    pg.click(f'[data-oid="{o2["id"]}"]');pg.wait_for_selector('[data-act=cancelled]');pg.click('[data-act=cancelled]')
    pg.wait_for_function("document.querySelector('#sheet').classList.contains('hidden')")
    after=[x for x in state()['products'] if x['id']==lowid][0]['reserved_stock']
    check('取消訂單 → 狀態 cancelled 並釋放保留庫存',before==1 and after==0 and [o for o in state()['orders'] if o['id']==o2['id']][0]['status']=='cancelled',(before,after))
    check('取消前有確認視窗',any('取消' in d for d in pg.dialogs))
    st2,body=api('/api/order',{'order_id':o2['id'],'status':'confirmed'},tok);check('已取消訂單不能被恢復（API 409）',st2==409,body)
    # 釋放後客人可再買
    cp.goto(BASE+'/index.html');cp.wait_for_selector('.card');cp.click('.card:has-text("限量小物")>>a>>nth=0');cp.wait_for_selector('.detailPrice')
    check('取消後該商品又可購買',cp.locator('.buyrow .btn:not([disabled])').count()==2)
    cb.close()
    pg.click('[data-tab=orders]');pg.wait_for_function("document.querySelector('#dotOrders').classList.contains('hidden')");check('待確認徽章歸零',True)
    check('後台沒有 JS 錯誤',not pg.errs,pg.errs)
    br.close()
finish('T3 後台：訂單管理')
