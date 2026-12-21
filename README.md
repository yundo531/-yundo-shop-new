# 紜朵 YUNDO 網站（V11）

> 接手請只先讀 `PROJECT_HANDOFF.md` → `CHANGELOG.md` → 本檔。目前狀態：程式完成、模擬測試 83/83；尚待真實 Supabase 執行 SQL 與手機驗證。

前台 `index.html`＋手機優先後台 `admin.html`＋Vercel API（`api/`）＋Supabase＋LINE 小幫手。

## 這一版做了什麼（相對於收到的 ZIP）
收到的 ZIP 實際上只有：前台只能導去 LINE、後台只有登入頁。以下為本版新增／補齊：
- **前台**：直接下單（結帳表單 → 訂單編號與摘要）、查詢訂單（IG＋手機）、分類來自資料庫、商品相簿縮圖、庫存／限購／售罄處理、連點防重複送單。LINE 小幫手下單保留為備用按鈕。
- **後台（手機優先，底部四個分頁）**：訂單（篩選、詳情、確認／處理中／出貨／完成／取消）、商品（新增／編輯／上下架／刪除）、**商品相簿上傳**、分類（新增／改名／排序／隱藏／刪除）、客服（待處理、對話、回覆 LINE、恢復 AI）。
- **圖片上傳**：後台「📷 從相簿選取」開啟 iPhone 照片圖庫，可一次多選；自動轉正方向、縮到最長邊 1600px、轉 JPEG 後上傳 Supabase Storage（不需先處理圖片）。另有「拍照」按鈕。
- **資料庫**：`yundo-v11.sql`（可重複執行；取代舊 checkout-rpc.sql）。

## 部署順序
1. Supabase → SQL Editor：先確認 `admin-schema.sql` 已跑過（沒跑過就先跑），再執行 `yundo-v11.sql`。
2. Supabase → Authentication：確認管理員帳號存在，然後執行 `yundo-v11.sql` 最後一行（取消註解並換成你的 Email）：
   `insert into public.admin_users(user_id) select id from auth.users where email='你的Email' on conflict do nothing;`
3. Supabase → Authentication → 關閉公開註冊（只留管理員帳號）。
4. GitHub 推上去 → Vercel 匯入（Framework: Other，無 build）→ 依 `.env.example` 填環境變數。
5. 用手機開 `/admin.html` 登入，依序：建立分類 → 新增商品（從相簿選照片）→ 上架。
6. 自己當客人：前台看商品 → 加入購物袋 → 結帳 → 記下訂單編號 → 後台「訂單」確認 → 前台「查詢訂單」看到「已確認」。測完刪除測試訂單／商品。

## 測試（本機）
```
tests/run-server.sh start     # 啟動：模擬 Supabase(:54321)＋網站與真實 api/*.js(:3000)
tests/run-all.sh              # 分段執行 T1~T5，各段獨立逾時，log 在 tests/logs/
```
T1 後台登入／分類／商品／相簿上傳　T2 前台看商品→下單→查單　T3 後台訂單管理　T4 客服　T5 前台請求與權限邊界。
**目前結果：T1 24、T2 28、T3 18、T4 9、T5 4，共 83 項全過**（真實 Chromium、iPhone 13 規格，上傳用真實 JPEG／PNG，含 4032×3024＋EXIF 旋轉）。

## 誠實說明：哪些「沒有」被驗證
- **`yundo-v11.sql` 沒有在真實 Postgres／Supabase 執行過**（本環境沒有 Postgres、也不能上網）。測試用的是 JS 模擬後端，重現了 SQL 的邏輯，但**不能證明 SQL 語法、RLS、Storage policy 在你的資料庫一定通過**。第一次執行請看有沒有報錯，有的話把錯誤貼回來。
- 你現有資料庫的實際欄位（尤其 `products.id` 是否 uuid、`images` 型別）未知；SQL 已盡量相容（`images` 用 `to_jsonb()` 處理），但仍需實測。
- **沒有在真正的 iPhone 上測過**。已驗證檔案輸入框設定（`accept="image/*"`、可多選、無 `capture`）與桌機 Chromium 的 iPhone 模擬；相簿選取的實際體驗請部署後用手機確認一次。
- LINE、OpenAI、Vercel 部署都沒有對真實服務測試（LINE 推播用假的 fetch 驗證內容與對象）。
- LINE webhook 的「購物車」路徑呼叫 `rpc/yundo_create_cart_order`，本專案沒有它的 SQL（ZIP 內缺 migration），目前網站前台也不會觸發這條路徑；是否存在於你的資料庫未知。

## 已知限制／待你決定
- 庫存政策：下單時只「保留」庫存（可售量＝stock − reserved_stock）；取消會釋放，但出貨／完成**不會**自動扣 `stock`，需要你在後台商品頁手動調整。
- 沒有金流、運費、新訂單即時通知（只能看後台徽章）。「訂單」＝需求單，由你確認後再聯絡付款。
- 後台登入 token 存在瀏覽器 localStorage；`yundo_lookup` 沒有限流。
