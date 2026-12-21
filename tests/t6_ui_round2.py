# 第二輪首頁 UI 檢查（需先跑 T1 建立商品）
import sys,re;sys.path.insert(0,'.')
from t_common import *
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    br,ctx,pg=new_page(p)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
    pg.goto(BASE+'/index.html');pg.wait_for_selector('.card')
    body=pg.inner_text('body');html=pg.content()
    check('沒有 JS error',errs==[],errs)
    check('沒有 header／舊 logo／公告條',pg.locator('header,.logo,.announce').count()==0)
    check('☁️紜朵Yundo 品牌區在「現貨約 1–2 週」上方、不是連結',body.find('☁️紜朵Yundo')>=0 and body.find('☁️紜朵Yundo')<body.find('現貨約 1–2 週') and pg.locator('.ivyBrand').count()==1 and pg.locator('.ivyBrand a,a .ivyBrand').count()==0)
    check('沒有「正版授權・海外連線・各國可愛小物」',('各國可愛小物' not in body) and ('海外連線・各國' not in body))
    check('「現貨約 1–2 週・預購約 4–8 週」只出現一次',body.count('現貨約 1–2 週・預購約 4–8 週')==1 and body.count('4–8 週')==1,body.count('4–8 週'))
    check('供應狀態提醒只出現一次',body.count('每件商品都標示「現貨」或「預購」，下單前請先確認供應狀態與到貨時間。')==1)
    check('沒有愛心',pg.locator('.heart').count()==0 and '♡' not in body and '♥' not in body)
    check('沒有搜尋圖示按鈕／搜尋覆蓋層（保留首頁搜尋框）',pg.locator('.searchOverlay,[aria-label="搜尋"]').count()==0 and pg.locator('#homeQ').count()==1 and '⌕' not in body)
    check('沒有底部固定導覽列',pg.locator('.mobileNav').count()==0 and '選物' not in body.split('☁️紜朵Yundo')[0][-0:] if False else pg.locator('.mobileNav').count()==0)
    check('下方品牌名稱是 ☁️紜朵Yundo',pg.inner_text('.footerTitle').startswith('☁️紜朵Yundo') and body.count('☁️紜朵Yundo')==2)
    check('沒有外部連結（只允許站內 # 連結）',pg.evaluate("[...document.querySelectorAll('a[href]')].filter(a=>!a.getAttribute('href').startsWith('#')).length")==0 and 'claude' not in html.lower())
    check('首頁沒有 IG＋電話／訂單編號查單',pg.locator('#lkIg,#lkPhone').count()==0 and '訂單編號查' not in body)
    check('首頁「查詢訂單」只有一個入口（LINE 小幫手）',pg.locator('button:has-text("查詢訂單")').count()==1)
    pills=pg.locator('.cats').nth(1).locator('.cat');check('分類 pills 出現（含「全部」）',pills.count()>=2,pills.all_inner_texts())
    pg.click('.cats >> nth=1 >> .cat >> nth=1');pg.wait_for_timeout(200);n1=pg.locator('.grid .card').count();pg.click('.cats >> nth=1 >> .cat >> nth=0');pg.wait_for_timeout(200);n2=pg.locator('.grid .card').count();check('分類可切換篩選商品',n1<=n2 and n2>=1,(n1,n2))
    c=pg.locator('.grid .card').first
    check('商品卡含 圖片／品牌／名稱／價格／狀態',c.locator('img').count()==1 and c.locator('.brand').inner_text().strip()!='' and c.locator('.name').inner_text().strip()!='' and 'NT$' in c.locator('.price').inner_text() and c.locator('.badge').inner_text().strip()!='')
    check('商品圖片實際載入',pg.evaluate("[...document.querySelectorAll('.grid .card img')].some(i=>i.complete&&i.naturalWidth>0)"))
    pg.evaluate("window._o=[];window.open=u=>{window._o.push(u)};0");pg.click('button:has-text("查詢訂單")');o=pg.evaluate('window._o');check('查詢訂單 → LINE 小幫手',len(o)==1 and 'line.me' in o[0],o)
    bg=pg.evaluate("[getComputedStyle(document.body,'::before').backgroundImage,getComputedStyle(document.body,'::after').backgroundImage].map(x=>x.includes('data:image/svg+xml'))");check('雲朵世界背景（前後兩層 SVG）',all(bg),bg)
    check('手機版沒有橫向溢出',pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    pg.screenshot(path='shots/round2-home.png',full_page=False)
    check('點商品進商品頁',(pg.click('.grid .card a'),pg.wait_for_selector('.detailPrice'))!=None)

    # --- 載入韌性（第四輪）：缺欄位自動降級、不用 select=*、權限錯誤有提示、分類不靠假資料
    import json as _j
    reqs=[]
    def mk(mode):
        def h(route):
            u=route.request.url;reqs.append(u)
            if mode=='cols' and ('purchase_limit' in u or 'reserved_stock' in u or 'arrival_time' in u):
                c='purchase_limit' if 'purchase_limit' in u else 'reserved_stock' if 'reserved_stock' in u else 'arrival_time'
                return route.fulfill(status=400,content_type='application/json',body=_j.dumps({'code':'42703','message':'column products.%s does not exist'%c}))
            if mode=='perm':
                return route.fulfill(status=401,content_type='application/json',body=_j.dumps({'code':'42501','message':'permission denied for table products'}))
            route.fallback()
        return h
    pgA=ctx.new_page();pgA.route(SUPA+'/rest/v1/products*',mk('cols'));pgA.route(SUPA+'/rest/v1/categories*',lambda r:r.fulfill(status=400,content_type='application/json',body=_j.dumps({'code':'42703','message':'column categories.active does not exist'})) if 'active=eq.true' in r.request.url else r.fallback())
    pgA.goto(BASE+'/index.html');pgA.wait_for_selector('.grid .card',timeout=8000)
    check('缺欄位（purchase_limit／reserved_stock／arrival_time）時商品仍正常載入',pgA.locator('.grid .card').count()>=1,len(reqs))
    check('前台 products 查詢從不使用 select=*（不暴露內部欄位）',not any('products?select=*' in u or 'select=%2A' in u for u in reqs),[u for u in reqs if 'select=*' in u])
    check('categories 缺 active 欄位時降級後分類仍出現',pgA.locator('.cats').nth(1).locator('.cat').count()>=2)
    pgA.close();reqs.clear()
    pgB=ctx.new_page();pgB.route(SUPA+'/rest/v1/products*',mk('perm'))
    pgB.goto(BASE+'/index.html');pgB.wait_for_selector('.empty',timeout=8000)
    t=pgB.inner_text('.empty');check('權限被擋時顯示錯誤原因與 SQL 提示，且沒有假商品',('商品載入失敗' in t) and ('yundo-v11.sql' in t) and pgB.locator('.grid .card').count()==0,t[:80])
    pgB.close()
    br.close()
