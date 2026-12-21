from t_common import *
import os
post('/__reset')
FX=os.path.abspath('fixtures')
with sync_playwright() as p:
    br,ctx,pg=new_page(p)
    # 登入
    admin_login(pg,pw='wrong');pg.wait_for_selector('#msg.err');check('錯誤密碼被擋',pg.inner_text('#msg').startswith('登入失敗'))
    pg.fill('#password','');admin_login(pg,'client@yundo.test','client-pass');pg.wait_for_function("document.querySelector('#msg').textContent.includes('不是管理員')")
    check('非管理員帳號被擋',True);check('非管理員看不到後台',pg.is_hidden('#app'))
    admin_login(pg);pg.wait_for_selector('#app:not(.hidden)');check('管理員登入成功',True)
    pg.reload();pg.wait_for_selector('#app:not(.hidden)');check('重新整理後保持登入',True)
    # 分類
    pg.click('[data-tab=cats]');pg.wait_for_selector('#addCat')
    for n in ['Sanrio','生活雜貨','海外連線']:
        pg.fill('#newCat',n);pg.click('#addCat');pg.wait_for_function(f"document.body.innerText.includes('{n}')")
    check('新增 3 個分類',[c['name'] for c in state()['categories']]==['Sanrio','生活雜貨','海外連線'])
    pg.fill('#newCat','Sanrio');pg.click('#addCat');pg.wait_for_selector('#cMsg .err');check('重複分類被擋',pg.inner_text('#cMsg')=='已有同名分類')
    pg.once('dialog',lambda d:None)
    pg.evaluate("window.prompt=()=>'日本連線'")
    pg.click('[data-ren]>>nth=2');pg.wait_for_function("document.body.innerText.includes('日本連線')")
    check('分類改名',[c['name'] for c in state()['categories']][2]=='日本連線')
    pg.click('[data-up]>>nth=2');pg.wait_for_timeout(600)
    check('分類排序（上移）',[c['name'] for c in sorted(state()['categories'],key=lambda c:c['sort_order'])]==['Sanrio','日本連線','生活雜貨'])
    pg.screenshot(path='shots/admin-cats.png')
    # 新增商品＋相簿上傳
    pg.click('[data-tab=products]');pg.wait_for_selector('#addP');pg.click('#addP');pg.wait_for_selector('#fAlbum',state='attached')
    inp=pg.query_selector('#fAlbum')
    check('相簿輸入：accept=image/*、可多選、沒有 capture（會開 iPhone 照片圖庫）',inp.get_attribute('accept')=='image/*' and inp.get_attribute('multiple') is not None and inp.get_attribute('capture') is None)
    check('相機輸入獨立存在（capture）',pg.get_attribute('#fCam','capture')=='environment')
    pg.fill('#fName','Hello Kitty 陶瓷杯');pg.fill('#fPrice','350');pg.fill('#fStock','5');pg.select_option('#fCat','Sanrio');pg.fill('#fBrand','Sanrio');pg.fill('#fLimit','3')
    pg.set_input_files('#fAlbum',[FX+'/IMG_0001.jpg',FX+'/IMG_0002.jpg',FX+'/IMG_0003.png'])
    pg.wait_for_function("document.querySelectorAll('#imgs .imgcell').length===3",timeout=30000)
    check('一次選 3 張（含 4032×3024 原圖與 PNG）全部上傳',True)
    st=state()['storage'];check('Storage 收到 3 個檔案且皆為 JPEG',len(st)==3 and all(v['type']=='image/jpeg' for v in st.values()),st)
    # 驗證縮圖尺寸：下載實際檔案
    import io;from PIL import Image
    sizes=[]
    for k in st:
        im=Image.open(io.BytesIO(urllib.request.urlopen(f'{MOCK}/storage/v1/object/public/{k}').read()));sizes.append(im.size)
    check('旋轉已正確套用：第一張為直式 1200×1600，第二張直式 1200×1600',sorted(sizes)[0]==(800,800) and sizes.count((1200,1600))==2,sizes)
    # 設封面／移除
    pg.click('#imgs .imgcell:nth-child(2) [data-cv]');pg.wait_for_timeout(200)
    pg.click('#imgs .imgcell:nth-child(3) .x');pg.wait_for_function("document.querySelectorAll('#imgs .imgcell').length===2")
    pg.fill('#fDesc','正版授權陶瓷杯');pg.check('#fPub');pg.screenshot(path='shots/admin-product-form.png',full_page=False)
    pg.click('#saveP');pg.wait_for_selector('#sheet.hidden',state='attached');pg.wait_for_function("document.body.innerText.includes('Hello Kitty 陶瓷杯')")
    pr=state()['products'];check('商品已寫入資料庫',len(pr)==1 and pr[0]['name']=='Hello Kitty 陶瓷杯' and pr[0]['price']==350 and pr[0]['stock']==5 and pr[0]['main_cat']=='Sanrio' and pr[0]['purchase_limit']==3 and pr[0]['published'] is True)
    check('商品有 2 張圖，封面=og_image',len(pr[0]['images'])==2 and pr[0]['og_image']==pr[0]['images'][0])
    check('被移除的照片已從 Storage 刪除',len(state()['storage'])==2)
    # 編輯
    pg.click('[data-pid]');pg.wait_for_selector('#fName');pg.fill('#fName','Hello Kitty 陶瓷杯 2026');pg.fill('#fPrice','399');pg.fill('#fStock','');pg.click('#saveP')
    pg.wait_for_function("document.body.innerText.includes('2026')")
    pr=state()['products'][0];check('編輯商品（改名／改價／庫存留空=不追蹤）',pr['name'].endswith('2026') and pr['price']==399 and pr['stock'] is None)
    # 驗證
    pg.click('#addP');pg.wait_for_selector('#saveP');pg.click('#saveP');check('空白名稱被擋',pg.inner_text('#pMsg').find('商品名稱')>=0)
    pg.fill('#fName','測試商品B');pg.fill('#fPrice','-5');pg.click('#saveP');check('負數價格被擋',pg.inner_text('#pMsg').find('價格')>=0)
    pg.fill('#fPrice','120');pg.fill('#fStock','2');pg.select_option('#fCat','生活雜貨');pg.set_input_files('#fCam',[FX+'/IMG_0003.png']);pg.wait_for_function("document.querySelectorAll('#imgs .imgcell').length===1")
    pg.click('#saveP');pg.wait_for_function("document.body.innerText.includes('測試商品B')")
    pr=[x for x in state()['products'] if x['name']=='測試商品B'][0];check('新增第二個商品（未勾上架）預設未上架',pr['published'] is False)
    # 非圖片檔
    pg.click('[data-pid]>>nth=0');pg.wait_for_selector('#fAlbum',state='attached');pg.set_input_files('#fAlbum',[FX+'/not-image.txt']);pg.wait_for_selector('#upMsg .err');check('非圖片檔顯示錯誤、不會壞掉',True)
    pg.click('#sheet .top button');pg.wait_for_timeout(200)
    # 刪除
    pg.click('[data-pid]>>nth=0');pg.wait_for_selector('#delP');n0=len(state()['products']);pg.click('#delP');pg.wait_for_function("document.querySelector('#sheet').classList.contains('hidden')")
    pg.wait_for_timeout(500);check('刪除商品（含確認）',len(state()['products'])==n0-1 and any('刪除' in d for d in pg.dialogs))
    check('頁面沒有 JS 錯誤',not pg.errs,pg.errs)
    br.close()
finish('T1 後台：登入／分類／商品／相簿上傳')
