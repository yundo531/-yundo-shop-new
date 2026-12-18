# PROJECT_HANDOFF — 紜朵 V10

最後更新：2026-12-18　｜　來源：-yundo-shop-new-main.zip（接手後實際解壓、逐檔閱讀、修改、測試）
**一句話現況：程式碼層面前台／後台／API 已補齊並通過本機模擬測試；尚未部署、尚未對真實 Supabase／LINE／OpenAI 驗證，所以「還不是正式上線」。**

## 0. 接手第一步（照做，不要重新分析）
1. 讀 `BLOCKERS.md`（缺什麼、誰要做）與 `DEPLOYMENT_CHECKLIST.md`（逐步指令＋驗證）。
2. 本機先跑一次確認基準：`python3 tests/e2e_chromium.py`（應 57/57）、`node tests/api_handlers.mjs`（應 22/22）。
3. 有 Supabase 權限 → 先跑 `supabase-diagnose.sql`，再依 DEPLOYMENT_CHECKLIST 走。沒有權限 → 請使用者把診斷 SQL 的結果貼回來。

## 1. 專案結構（以實際檔案為準）
| 路徑 | 狀態 |
|---|---|
| `index.html` | 前台（單檔、hash 路由）。已改：結帳摘要、訂單編號＋摘要頁、查單顯示、售罄擋下、防連點、空購物袋、徽章版面 |
| `admin.html` | 後台。腳本已重寫：新增「商品」管理、欄位對齊資料庫、改走 `/api/order`、token 自動更新、管理員檢查、handoff 標記處理 |
| `api/order.js` | 已重寫：RPC 改用**管理員 JWT**（原本用 service role 會 not authorized） |
| `api/message.js` | 已重寫：對齊後台送出的格式；先推 LINE 成功才寫入訊息 |
| `api/line/webhook.js` | 由 `api/webhook.js` 移來（對齊 README 的 `/api/line/webhook`）；修簽章長度例外、單一事件失敗不致整批 500 |
| `checkout-rpc.sql` | **新增**：`create_order`、`yundo_lookup`、`reserved_stock`、`orders.total`（原專案前台呼叫它們但沒有任何 SQL 定義） |
| `supabase-v4-migration.sql`、`admin-schema.sql` | 原樣保留（未修改） |
| `supabase-diagnose.sql`、`.env.example`、`.vercelignore`、`package.json`(+`"type":"module"`) | 新增／修改 |
| `tests/` | `e2e_chromium.py`、`api_handlers.mjs`、`screenshots/`、`last-run.json` |
| `yundo-clean*.zip`、`yundo-system-backend.zip`、`README.txt`、`schema.sql` | 舊版／備份，內容已被現行檔案取代，**不要用** |

## 2. 已確認完成（有實際檔案修改＋測試佐證）
- 前台：首頁、分類、排序、搜尋、商品詳情、數量、購物袋（＋／−／移除／localStorage）、立即購買、結帳（含內容摘要）、送出、**訂單編號與訂單摘要**、查單（可讀版）、購物須知、手機版。
- 後台：登入（非管理員會被擋）、商品新增／編輯／上下架／刪除、訂單列表／詳情／歷程、確認／處理中／已出貨／已完成／取消（釋放庫存）、客戶、LINE 對話與回覆、恢復 AI、需要我處理（assistant_handoffs）。
- 前後台串接（在模擬後端內）：後台上架→前台立刻看到；前台下單→後台看到；後台確認→客人查單看到「已確認」。
- API：授權、輸入驗證、管理員 JWT 呼叫 RPC、LINE 推播順序、webhook 簽章與購物車建單流程。

## 3. 測試結果（誠實版）
| 測試 | 結果 | 範圍與限制 |
|---|---|---|
| `tests/e2e_chromium.py` | **57/57 PASS**，連跑 5 次穩定 | 真實 Chromium 跑真實 `index.html`/`admin.html`；Supabase 與 `/api/*` 為 Playwright **記憶體模擬**。驗證前端流程與前端↔API 契約，**不驗證**真實資料庫／RLS |
| `tests/api_handlers.mjs` | **22/22 PASS** | Node 直接執行 `api/*.js`，fetch 為假。已做反向驗證：把舊 bug 改回去，測試會失敗 |
| JS 語法檢查 | 通過 | 三個 api 檔＋兩個 html 的 script |
| **未能執行** | — | SQL（環境無 Postgres，**checkout-rpc.sql 完全沒跑過**）、真實 Supabase、LINE、OpenAI、Vercel 部署 |

## 4. 已知缺口／風險（尚未處理，不要誤以為已完成）
1. `checkout-rpc.sql` 未在真 Postgres 執行過；其中假設 `products.id` 為 uuid（原 `yundo_create_cart_order` 也這樣假設）、有 `published/stock/purchase_limit/name/price` 欄位。**先跑 diagnose。**
2. `supabase-v4-migration.sql` 會 `insert admin_users('870de910-…')`，該 uuid 必須已存在於正式專案的 `auth.users`，否則外鍵失敗。
3. `yundo_create_cart_order`（LINE 購物車路徑）用 `coalesce(stock,0)`，**stock 為 NULL 的商品無法經 LINE 路徑下單**，與 `create_order`（NULL＝不追蹤）不一致。未改，待決定庫存政策。
4. 庫存政策未定：目前只用 `reserved_stock` 保留，出貨／完成後 `stock` 不會自動扣減。可售量＝`stock − reserved_stock`。
5. 沒有金流、沒有運費、沒有新訂單 Email／LINE 通知給店主（只能進後台看）。「訂單」＝需求單，由店主人工確認。
6. 圖片只能貼網址，沒有 Supabase Storage 上傳。前台未使用 `variants`／`quantity_promotions`。
7. `yundo_lookup` 無限流，可被拿來暴力猜 IG＋手機；admin token 存在 localStorage；無 CSP。
8. 前台購物車「LINE 送出」按鈕預設隱藏，需在 `index.html` 填 `LINE_OA_BASIC_ID`。
9. 在 Supabase 直接改 `orders.status='cancelled'`（不經後台）不會釋放保留庫存。

## 5. 不要重做（已完成且已測）
見 `CHANGELOG.md` 末段「禁止重做」。重點：資料夾 `：api` 的修復、ESM 設定、order/message/webhook 修正、前台訂單流程、後台商品管理、測試套件。

## 6. 下一步（可直接執行）
依 `DEPLOYMENT_CHECKLIST.md` 的 Step 0→9。一定要使用者本人做的：Supabase／Vercel／GitHub／LINE／OpenAI 的登入與金鑰。其餘我（或下一個 Claude）可一次完成。
