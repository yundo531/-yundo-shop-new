# CHANGELOG

## 2026-12-18 — 接手 V10（-yundo-shop-new-main.zip）並補齊至「可部署前」狀態
### 發現的問題 → 處理
| # | 問題（實際檔案證據） | 處理 |
|---|---|---|
| 1 | 資料夾名稱是全形冒號 `：api/`，`message.js`、`order.js` 不在 `api/` 下 → 部署後這兩支 API 不存在 | 移到 `api/message.js`、`api/order.js`，刪除空資料夾 |
| 2 | README 寫 Webhook 是 `/api/line/webhook`，但檔案是 `api/webhook.js`（實際路由 `/api/webhook`） | 移到 `api/line/webhook.js` |
| 3 | `package.json` 沒有 `"type":"module"`，但所有 api 用 `import/export default` | 加上 `"type":"module"`、`engines.node>=18` |
| 4 | `order.js` 用 service role 呼叫 `yundo_confirm_order/cancel_order`，函式內用 `auth.uid()` 驗管理員 → 一定 `not authorized` | RPC 改用管理員自己的 JWT；加 UUID／status 驗證 |
| 5 | `message.js` 要 `{text,line_user_id}`，後台送 `{content}` 或 `{action:'resume_ai'}`；也沒有 resume_ai | 重寫：由 conversation 反查 LINE id；支援 resume_ai；先推 LINE 成功才寫入訊息 |
| 6 | 前台呼叫 `rpc/create_order`、`rpc/yundo_lookup`，但**整個專案沒有任何 SQL 定義**，且 migration 已 revoke anon 對 orders → 前台無法下單 | 新增 `checkout-rpc.sql`（驗證、庫存保留、限購、回傳訂單編號／摘要；查單需 IG＋手機皆符合） |
| 7 | `yundo_create_cart_order` 使用 `products.reserved_stock`，但沒有任何 SQL 新增此欄位 | `checkout-rpc.sql` 新增欄位 |
| 8 | 後台讀 `order_number/customer_name/total_amount/order_items`，資料庫實際是 `order_no/name/items`（total 欄位也不存在） | 後台改對應真實欄位；新增 `orders.total` |
| 9 | **後台完全沒有商品管理** | 新增商品分頁（新增／編輯／上下架／刪除／庫存／圖片網址） |
| 10 | 後台改狀態直接 PATCH，不通知 LINE、取消不釋放庫存 | 改走 `/api/order` |
| 11 | webhook：簽章長度不同時 `timingSafeEqual` 丟例外（500）；任一事件失敗整批失敗 | 長度檢查；逐事件 try/catch |
| 12 | 前台送單後只顯示「訂單已送出」，**沒有訂單編號與摘要**；查單顯示原始 JSON | 新增訂單編號＋摘要頁；查單改可讀卡片＋狀態中文 |
| 13 | 前台：結帳沒有內容摘要／空購物袋可進結帳；售罄可加入；可連點重複送單；購物袋殘留下架商品；分類名含單引號會壞；搜尋層不關；徽章 CSS 被拉長 | 全部修正 |
| 14 | 後台 token 不會更新；登出清空整個 localStorage；非管理員仍進得了畫面 | refresh_token 自動更新；只清自己的 key；登入後檢查 `admin_users` |
| 15 | `schema.sql`／`*.sql`／zip 會被 Vercel 當靜態檔公開 | 新增 `.vercelignore` |
| 16 | 前台沒有任何產生 `YUNDO_CART:` 的程式（webhook 的購物車路徑沒有入口） | 新增選用的「改用 LINE 送出」按鈕（需填 `LINE_OA_BASIC_ID`） |

### 新增檔案
`checkout-rpc.sql`、`supabase-diagnose.sql`、`.env.example`、`.vercelignore`、`PROJECT_HANDOFF.md`、`CHANGELOG.md`、`BLOCKERS.md`、`DEPLOYMENT_CHECKLIST.md`、`tests/e2e_chromium.py`、`tests/api_handlers.mjs`、`tests/screenshots/*`

### 修改檔案
`index.html`（patch）、`admin.html`（script 重寫，CSS／結構沿用）、`api/order.js`、`api/message.js`、`api/line/webhook.js`、`package.json`、`README.md`

### 未修改
`admin-schema.sql`、`supabase-v4-migration.sql`、`schema.sql`、`vercel.json`、舊 zip、`README.txt`

### 測試
Chromium E2E 57/57（模擬後端）、API handler 22/22（假 fetch）。SQL 未執行。詳見 `PROJECT_HANDOFF.md` §3。

---
## 禁止重做（已完成且已測，下一個 Claude 不要重新檢查或重寫）
- `：api` 資料夾修復、`api/line/webhook.js` 路徑、ESM 設定
- `api/order.js`（管理員 JWT）、`api/message.js`、webhook 簽章修正
- 前台：商品／詳情／購物袋／結帳／訂單編號與摘要／查單／售罄／防重複送出
- 後台：商品管理、訂單操作（走 `/api/order`）、對話、handoffs、token 更新
- `tests/` 兩套測試（可直接重跑，不要重寫）
- 舊 zip 與 `README.txt` 的內容盤點（確認為舊版，勿再解開比對）
**仍要做的只有：** 在真實 Supabase 執行 SQL、部署、對真實服務驗證（見 BLOCKERS.md）。
