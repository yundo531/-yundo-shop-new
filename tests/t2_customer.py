from t_common import *
import uuid,datetime
st=state();hk=[p for p in st['products'] if p['name'].startswith('Hello Kitty')]
check('前置：T1 建立的商品存在（前台資料來自後台）',len(hk)==1 and hk[0]['published'],[p['name'] for p in st['products']])
hk=hk[0]
low={'id':str(uuid.uuid4()),'name':'限量小物（庫存1）','price':100,'published':True,'stock':1,'reserved_stock':0,'images':[],'main_cat':'生活雜貨','status':'現貨','created_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sort_order':0}
hidden={'id':str(uuid.uuid4()),'name':'未上架商品XYZ','price':50,'published':False,'stock':9,'reserved_stock':0,'images':[],'main_cat':'生活雜貨','created_at':datetime.datetime.now(datetime.timezone.utc).isoformat()}
post('/__seed',{'products':[low,hidden]})
with sync_playwright() as p:
    br,ctx,pg=new_page(p)
    pg.goto(BASE+'/index.html');pg.wait_for_selector('.card')
    check('前台看得到後台新增的商品',pg.locator('.grid .card',has_text='Hello Kitty').count()==1)
    check('未上架商品不會出現在前台','未上架商品XYZ' not in pg.inner_text('body'))
    cats=[__import__('re').sub(r'\s*\d+$','',t) for t in pg.locator('.cats').nth(1).locator('.cat').all_inner_texts()];check('前台分類來自後台分類表（含改名後的名稱與順序）',cats==['全部','Sanrio','日本連線','生活雜貨'],cats)
    pg.click('.cat:has-text("Sanrio")');pg.wait_for_function("document.querySelectorAll('.card').length===1");check('分類篩選',True)
    pg.screenshot(path='shots/customer-home.png')
    pg.click('.card a');pg.wait_for_selector('.galleryMain img')
    check('商品頁顯示相簿縮圖（2 張）',pg.locator('.thumbs img').count()==2)
    src0=pg.get_attribute('#mainImg','src');pg.click('.thumbs img>>nth=1');check('點縮圖可切換主圖',pg.get_attribute('#mainImg','src')!=src0)
    check('商品圖片實際載入成功',pg.evaluate("document.querySelector('#mainImg').naturalWidth")>0)
    # 限購 3
    for _ in range(3):pg.click('.qtybox button:has-text("＋")')
    pg.click('.buyrow .btn.light');check('超過限購件數被擋並提示',any('限購 3' in d for d in pg.dialogs),pg.dialogs)
    pg.reload();pg.wait_for_selector('.qtybox')
    pg.click('.qtybox button:has-text("＋")');pg.click('.buyrow .btn.light');pg.wait_for_selector('.drawer.on')
    check('加入購物袋（2 件）',sum(x['qty'] for x in json.loads(pg.evaluate("localStorage.getItem('yundo_cart')")))==2 and '合計 NT$ 798' in pg.inner_text('#cartTotal'),pg.inner_text('#cartTotal'))
    pg.screenshot(path='shots/customer-cart.png')
    pg.click('.drawer .primary');pg.wait_for_selector('#coForm');check('前往結帳顯示商品摘要',pg.inner_text('.notice').find('Hello Kitty')>=0)
    # 驗證
    pg.click('#coBtn');check('空白表單被擋',pg.inner_text('#coErr')!='')
    pg.fill('#coName','小美');pg.fill('#coIg','mei_test');pg.fill('#coPhone','123');pg.fill('#coStoreName','信義門市');pg.fill('#coStoreAddr','台北市信義區松仁路1號')
    pg.click('#coBtn');check('手機格式錯誤被擋',pg.inner_text('#coErr').find('手機')>=0)
    check('驗證失敗時尚未建立訂單',len(state()['orders'])==0)
    pg.fill('#coPhone','0912-345-678');pg.fill('#coNote','請小心包裝')
    # 連點兩次
    pg.evaluate("document.getElementById('coBtn').click();document.getElementById('coBtn').click()")
    pg.wait_for_selector('#orderNo');on=pg.inner_text('#orderNo')
    pg.wait_for_timeout(500);od=state()['orders']
    check('連點送出只建立 1 筆訂單',len(od)==1,len(od))
    o=od[0];check('訂單內容正確（品項／數量／總額／狀態／聯絡資料）',o['order_no']==on and o['total']==798 and o['status']=='pending' and o['items'][0]['qty']==2 and o['phone']=='0912345678' and o['instagram']=='mei_test' and o['store_name']=='信義門市' and o['note']=='請小心包裝',o)
    check('完成頁顯示訂單編號、金額與「待紜朵確認」','NT$ 798' in pg.inner_text('body') and '待紜朵確認' in pg.inner_text('body'))
    check('下單後購物袋已清空',json.loads(pg.evaluate("localStorage.getItem('yundo_cart')"))==[])
    check('送出後自動捲到頁面頂端，客人一眼看到訂單編號',pg.evaluate('window.scrollY')<5 and pg.locator('#orderNo').is_visible() and pg.evaluate("document.querySelector('#orderNo').getBoundingClientRect().top")<500,pg.evaluate('window.scrollY'))
    pg.screenshot(path='shots/customer-done.png')
    # 查單
    pg.evaluate("window._opened=[];window.open=(u)=>{window._opened.push(u)};0");pg.click('#doneHelper');o=pg.evaluate('window._opened');check('下單完成頁的查詢訂單導向 LINE 小幫手',len(o)==1 and 'line.me' in o[0],o)
    pg.goto(BASE+'/index.html#/orders');pg.wait_for_selector('.helperPage');check('#/orders 沒有 IG／手機／訂單編號查單表單',pg.locator('input').count()==0 and 'lkIg' not in pg.content())
    # 庫存：限量 1 件
    pg.goto(BASE+'/index.html');pg.wait_for_selector('.card');pg.click('.card:has-text("限量小物")>>a>>nth=0');pg.wait_for_selector('.qtybox')
    pg.click('.qtybox button:has-text("＋")');pg.click('.buyrow .btn.light');check('加購超過庫存被擋',any('庫存只剩 1' in d for d in pg.dialogs),pg.dialogs)
    pg.reload();pg.wait_for_selector('.qtybox');pg.click('.buyrow .btn:not(.light)');pg.wait_for_selector('#coForm')
    pg.click('#coBtn')  # 表單記住上一筆資料
    pg.wait_for_selector('#orderNo');lo=[x for x in state()['products'] if x['id']==low['id']][0]
    check('下單後庫存被保留（reserved_stock=1）',lo['reserved_stock']==1,lo)
    pg.goto(BASE+'/index.html');pg.wait_for_selector('.card');pg.click('.card:has-text("限量小物")>>a>>nth=0');pg.wait_for_selector('.detailPrice')
    check('庫存賣完後商品頁顯示售罄且無法購買','目前售罄' in pg.inner_text('.buyrow') and pg.locator('.buyrow .btn:not([disabled])').count()==0)
    # 兩個分頁同時搶最後庫存的情況（頁面是舊資料）→ 伺服器擋下
    n_orders=len(state()['orders'])
    pg2=ctx.new_page();pg2.on('dialog',lambda d:d.accept());pg2.goto(BASE+'/index.html');pg2.wait_for_selector('.card')
    pg2.evaluate("cart=[{id:'%s',qty:1}];save()"%low['id']);pg2.evaluate("products.find(p=>p.id==='%s').reserved_stock=0"%low['id']);pg2.evaluate("location.hash='#/checkout'");pg2.wait_for_selector('#coForm')
    pg2.click('#coBtn');pg2.wait_for_function("document.querySelector('#coErr')&&document.querySelector('#coErr').innerText.includes('庫存不足')")
    check('過期頁面搶最後庫存：伺服器擋下並顯示「庫存不足」，不建立訂單',len(state()['orders'])==n_orders)
    pg.goto(BASE+'/index.html#/done');pg.wait_for_selector('.card');check('#/done 無資料回首頁',pg.evaluate("location.hash")=='#/')
    pg.screenshot(path='shots/customer-soldout.png')
    check('前台沒有 JS 錯誤',not pg.errs,pg.errs)
    br.close()
finish('T2 前台：看商品→下單→查單')
