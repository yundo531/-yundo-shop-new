# BLOCKERS — 目前環境做不到、需要外部權限／資訊的事項

原則：程式已準備好；下表只列「必須有外部權限或本人操作」的部分。每項都寫明：缺什麼／為什麼／要提供什麼／拿到後執行什麼／能否一次完成／誰操作／如何驗證。

| ID | 缺什麼 | 為什麼目前做不到 | 需要你提供／操作 | 拿到後執行 | 一次完成？ | 一定要你本人？ | 驗證 |
|---|---|---|---|---|---|---|---|
| **B1** | Supabase 專案存取（SQL Editor） | 本環境無外網、無 Supabase 權限；環境也沒有 Postgres，`checkout-rpc.sql` 從未執行過 | ① 登入 Supabase 專案 `fefaljdgngnofvtohwkj` ② 執行 `supabase-diagnose.sql` 並貼回**全部結果** ③ 依序執行 `admin-schema.sql` → `supabase-v4-migration.sql` → `checkout-rpc.sql` | Claude 讀診斷結果，若欄位／函式與假設不同則先修 SQL，再給你最終版一次貼上 | 是（診斷＋修正＋最終執行各一次） | 登入與按 Run 需本人（或給有權限的 Claude 帳號） | DEPLOYMENT_CHECKLIST Step 2、6 的 curl／SQL 驗證 |
| **B2** | 確認管理員帳號 | migration 寫死 uuid `870de910-…`，必須存在於 `auth.users` | Supabase → Authentication → Users：確認該帳號存在、知道登入 Email／密碼；若不存在就新增並把新 uuid 給 Claude | 把 migration 內的 uuid 換成正確值 | 是 | 密碼只有你知道 | 後台能登入且看到商品分頁 |
| **B3** | GitHub 存取 | 無權限、無外網 | 建立／提供 repo；把本專案**整個資料夾內容**（不含舊 zip 也可）推上去 | `git init && git add . && git commit && git push`（指令在 Checklist Step 3） | 是 | 登入／授權需本人 | repo 內有 `api/line/webhook.js`、無 `：api` |
| **B4** | Vercel 存取＋環境變數 | 無權限；金鑰是機密不能由 Claude 取得 | Vercel 匯入 GitHub repo（Framework 選 Other，無 build）；填入 `.env.example` 的變數 | 部署後 Claude 可用 Checklist 的 curl 驗證 | 是 | **一定要你本人**（機密金鑰） | `/` 能開、`/api/order` GET 回 405 |
| **B5** | LINE Messaging API channel | 需要 LINE 官方帳號／Channel secret／Access token／Basic ID | LINE Developers 建 channel；提供（填入 Vercel，不要貼到對話）；Webhook URL 設為 `https://<你的網域>/api/line/webhook` 並開啟 Use webhook；把 Basic ID 給 Claude 填入 `index.html` 的 `LINE_OA_BASIC_ID` | 填 Basic ID、重新部署 | 是 | **一定要你本人** | 傳訊息給官方帳號 → 後台「小幫手」出現對話 |
| **B6** | OpenAI API key（選用） | 機密；沒設也能運作（改為一律轉人工） | 在 Vercel 填 `OPENAI_API_KEY`（可選 `OPENAI_MODEL`） | 重新部署 | 是 | **一定要你本人** | LINE 問「有貨嗎」→ 收到 AI 回覆；問退款 → 轉入「需要我處理」 |
| **B7** | 對真實服務的端對端驗證 | 本環境測試全是模擬 | 完成 B1～B4 後，把網址給 Claude（或你照 Checklist Step 7 手動做） | 跑 Checklist 的 curl 驗證＋手動下單走一遍 | 是 | 手動下單可由 Claude 指示你做 | Checklist Step 7 全部打勾 |
| **B8** | 網域（選用） | 無 DNS 權限 | 提供網域並在 Vercel 綁定 | 無 | 是 | 本人 | HTTPS 可開 |
| **B9** | 商業決策（會影響程式） | 不是權限問題，是規則未定 | 請決定：① 庫存何時扣（確認／出貨／完成）② 是否收運費／是否串金流 ③ 新訂單要不要即時通知店主（LINE／Email）④ 圖片是否要後台上傳（Supabase Storage） | Claude 依決定一次修改並更新測試 | 是 | 本人決定 | 新增對應測試 |

## 只能在有權限後才能確認的「未知」
- 正式 `products` 的實際欄位與 `id` 型別（假設 uuid）。→ B1 診斷。
- 正式庫是否已存在舊版 `create_order`／`yundo_lookup`（`checkout-rpc.sql` 會先 drop 再建）。→ B1 診斷。
- 正式庫現有 RLS policy 是否與 migration 衝突。→ B1 診斷。
- LINE／OpenAI 實際行為（webhook 邏輯已用假 fetch 測過，真實服務未測）。→ B5、B6。
