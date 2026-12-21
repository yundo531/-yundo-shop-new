import json,sys,urllib.request,time
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:3000';MOCK='http://127.0.0.1:54321'
SUPA='https://fefaljdgngnofvtohwkj.supabase.co'
RES=[]
def check(name,cond,detail=''):
    RES.append((name,bool(cond)));print(('PASS ' if cond else 'FAIL ')+name+(' | '+str(detail) if (detail and not cond) else ''),flush=True)
def state():
    return json.load(urllib.request.urlopen(BASE+'/__state',timeout=10))
def post(path,body=None):
    r=urllib.request.Request(BASE+path,data=json.dumps(body or {}).encode(),method='POST',headers={'Content-Type':'application/json'});return json.load(urllib.request.urlopen(r,timeout=10))
def new_page(p,mobile=True):
    dev=p.devices['iPhone 13'] if mobile else {}
    br=p.chromium.launch()
    ctx=br.new_context(**dev)
    def handle(route):
        req=route.request;url=req.url.replace(SUPA,MOCK)
        r=route.fetch(url=url)
        route.fulfill(response=r)
    ctx.route(SUPA+'/**',handle)
    pg=ctx.new_page();pg.set_default_timeout(8000)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.errs=errs;pg.dialogs=[]
    def dlg(d):
        pg.dialogs.append(d.message);d.accept()
    pg.on('dialog',dlg)
    return br,ctx,pg
def finish(name):
    bad=[n for n,ok in RES if not ok]
    print(f'== {name}: {len(RES)-len(bad)}/{len(RES)} PASS'+(' FAIL: '+'; '.join(bad) if bad else ''),flush=True)
    sys.exit(1 if bad else 0)
def admin_login(pg,email='admin@yundo.test',pw='admin-pass'):
    pg.goto(BASE+'/admin.html');pg.fill('#email',email);pg.fill('#password',pw);pg.click('#loginBtn')
