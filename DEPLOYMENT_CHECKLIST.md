# DEPLOYMENT_CHECKLIST — 從現在到正式上線

打勾規則：只有「驗證」那行實際看到結果才能打勾。`<…>` 為要替換的值。
**不要把 service_role／LINE／OpenAI 金鑰貼進對話或 GitHub。**

## Step 0 — 本機基準（無需任何權限）
- [ ] `python3 tests/e2e_chromium.py` → `57/57 PASS`
- [ ] `node tests/api_handlers.mjs` → `22/22 PASS`

## Step 1 — 診斷（你本人，Supabase SQL Editor）
- [ ] 執行 `supabase-diagnose.sql`，把全部結果貼給 Claude
- [ ] Claude 對照 `products.id` 型別、欄位、現有函式／policy；有差異先修 SQL（B1）

## Step 2 — 資料庫（你本人按 Run，順序固定）
1. [ ] `admin-schema.sql`
2. [ ] `supabase-v4-migration.sql`（若 B2 uuid 有改，先改檔案再執行）
3. [ ] `checkout-rpc.sql`
- 驗證（Supabase SQL Editor）：
  ```sql
  select proname from pg_proc where proname in ('create_order','yundo_lookup','yundo_create_cart_order','yundo_confirm_order','yundo_cancel_order');   -- 5 列
  select count(*) from public.admin_users;                                                                                                      -- ≥ 1
  ```
- [ ] 重跑 `supabase-diagnose.sql` 第 3、4 段：`orders/customers/conversations/messages/assistant_handoffs/order_events` 皆 `rls_enabled = true`，且 **anon 對 orders/customers/… 沒有任何權限**

## Step 3 — GitHub（你本人）
```bash
cd <專案資料夾>
git init && git add . && git commit -m "yundo v10"
git branch -M main
git remote add origin https://github.com/<帳號>/<repo>.git
git push -u origin main
```
- [ ] 驗證：repo 內有 `api/line/webhook.js`、`api/order.js`、`api/message.js`、`.vercelignore`；**沒有** `：api` 資料夾；沒有 `.env`

## Step 4 — Vercel（你本人）
- [ ] Import repo → Framework Preset：**Other** → Build Command 留空 → Output Directory 留空
- [ ] Settings → Environment Variables 填入 `.env.example` 全部（Production＋Preview）
- [ ] Deploy
- 驗證：
  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" https://<domain>/                 # 200
  curl -s -o /dev/null -w "%{http_code}\n" https://<domain>/api/order        # 405（GET）
  curl -s -o /dev/null -w "%{http_code}\n" https://<domain>/schema.sql       # 404（.vercelignore 生效）
  curl -s -X POST -o /dev/null -w "%{http_code}\n" https://<domain>/api/line/webhook   # 401（無簽章）
  ```

## Step 5 — Supabase Auth 設定（你本人）
- [ ] Authentication → Providers → Email：**關閉公開註冊**（Disable sign ups），只保留你的管理員帳號
- [ ] Authentication → URL Configuration：Site URL 設為正式網域

## Step 6 — 對真實資料庫驗證 RLS（任何人可執行；`<ANON>` 為前台已公開的 publishable key）
```bash
S=https://fefaljdgngnofvtohwkj.supabase.co; K=<ANON>
curl -s "$S/rest/v1/products?select=name,published&limit=5" -H "apikey: $K"                 # 只回 published=true
curl -s "$S/rest/v1/orders?select=*" -H "apikey: $K" -H "Authorization: Bearer $K"          # 必須是錯誤或 []，不可有訂單
curl -s "$S/rest/v1/customers?select=*" -H "apikey: $K" -H "Authorization: Bearer $K"       # 必須是錯誤或 []
curl -s "$S/rest/v1/assistant_handoffs?select=*" -H "apikey: $K" -H "Authorization: Bearer $K"  # 必須是錯誤或 []
curl -s -X POST "$S/rest/v1/rpc/yundo_lookup" -H "apikey: $K" -H "Content-Type: application/json" -d '{"p_instagram":"nobody","p_phone":"0900000000"}'   # []
```
- [ ] 以上全部符合預期（任何一項洩漏資料＝**停止上線**並回報）

## Step 7 — 真實端對端（手動，約 10 分鐘）
- [ ] 正式網址開首頁，看得到已上架商品與圖片
- [ ] 進商品詳情 → 加入購物袋 → 前往結帳 → 填資料送出 → **看到訂單編號與摘要**
- [ ] 同一筆用「IG＋手機」查單，看到狀態「待紜朵確認」
- [ ] 後台 `/admin.html` 登入 → 訂單分頁看到該筆 → 按「確認訂單」→ 狀態「已確認」→ 回前台查單變「已確認」
- [ ] 後台商品分頁：新增一個測試商品並上架 → 前台立刻出現 → 改成未上架 → 前台消失 → 刪除
- [ ] 庫存：把某商品庫存設 1，下單 2 件 → 前台應顯示「庫存不足」；下單 1 件成功後再下 1 件失敗；後台取消該單 → 又可下單
- [ ] 刪除所有測試訂單／商品（Supabase Table Editor）

## Step 8 — LINE ＋ AI 客服（B5、B6）
- [ ] LINE Developers：Webhook URL＝`https://<domain>/api/line/webhook`，Use webhook 開啟，按 Verify 成功
- [ ] 用手機加官方帳號好友，傳「你好」→ 後台「小幫手」出現對話、「客戶」出現你
- [ ] 傳「我要退款」→ 後台「需要我處理」出現一筆 open，且該對話 AI 變「關（人工接手）」
- [ ] 後台回覆一則 → 手機收到；再按「恢復 AI」→ handoff 變 resolved
- [ ] （選用）把 `index.html` 的 `LINE_OA_BASIC_ID` 填入（如 `@abc1234`）→ 重新部署 → 結帳頁出現「改用 LINE 小幫手送出購物車」→ 按下後 LINE 內傳出購物車 → 收到含訂單編號的回覆，且後台訂單出現（來源 `line_assistant`）
- [ ] 確認訂單後，LINE 客人收到通知

## Step 9 — 上線前最後確認
- [ ] 刪除舊測試資料；`SUPABASE_SERVICE_ROLE_KEY` 只存在於 Vercel
- [ ] BLOCKERS.md B9 的商業決策已做出並（若需要）已實作
- [ ] 更新 `PROJECT_HANDOFF.md`：把本表實際打勾結果寫進去（含日期）
