# PROJECT_HANDOFF — 紜朵 YUNDO（V11）
更新：2026-12-20

## FILE BASELINE
唯一正式基準 = 本資料夾／`yundo-shop-v11.zip`（內含 `yundo-v11.sql`、`admin.html`、`index.html`、`api/`、`tests/`）。
舊版（`-yundo-shop-new-main_3.zip` 原檔、任何 V10 handoff 所述的 tests／57-57／migration／舊 admin）**全部是歷史，不可當 baseline**；V10 那些檔案其實從未存在於該 ZIP。

## CURRENT STATUS
程式碼完成且本機模擬測試全過；**尚未對真實 Supabase／Vercel／LINE／iPhone 驗證，不是已上線**。

## 部署鏈／整合（2026-12-21，最新；下一個 Claude 先讀這段）
**Ivy Round 4 已確認**：`yundo-v11-ivy-round4_1.zip` 的 `index.html`（56,091 bytes，git blob `56a15b6db410cd0ca41b88b9e165a1d17956fc71`）與先前 Round 4 完全相同；含 `ivyBrand`、`loadProducts()`、`#/diag`、雙層 SVG 雲背景、「LINE 小幫手・查詢訂單」，無 `STARTER_CATS`、無愛心、無底部導覽。**這是 Ivy 前台唯一正式來源。**
**整合方式**：該 ZIP 只含 9 個變更檔，所以已用 V11 基準（`admin.html`、`api/`、`admin-schema.sql`、`README.md`、`package.json`、`.env.example`、`.vercelignore`、其餘 `tests/`）＋Round 4 覆蓋，產出**完整專案** `yundo-v11-ivy-round4-FULL.zip`。覆蓋的檔案：`index.html`、`vercel.json`、`yundo-v11.sql`、三份文件、`tests/t2_customer.py`、`t5_network.py`、`t6_ui_round2.py`。Supabase／LINE／小幫手／訂單流程／後台／api 沒有改動。
**尚未完成（唯一 blocker）**：此環境無 GitHub／Vercel 權限，**Round 4 尚未推進 `yundo531/-yundo-shop-new` main**，也沒有確認 Vercel Production。使用者需把 FULL.zip 內容放進 main（網頁上傳或 git push，覆蓋同名檔案）。之後確認 Vercel Production Deployment 的 commit = main 最新 commit，用無痕視窗開首頁看到「☁️紜朵Yundo＋雲朵背景」即為 Round 4。
**不要再使用的舊版本**：第一份基準 ZIP 內的前台 `index.html`（約 38 KB，Ivy 之前）、round1／round2／round3 的 ZIP、`v11-ivy-preview` 上不含 `loadProducts` 的版本、任何舊 Vercel 專案。
**下一個 Claude 直接做**：使用者回報 main 的 commit 與 Vercel Production 的 commit；若 commit 相同但畫面仍舊→檢查 Domains 指向與 Root Directory；若畫面是 Round 4 但無商品→依第四輪段落（SQL 已執行後看 `#/diag`）。

## V11 Ivy 第四輪（2026-12-21，最新；下一個 Claude 先讀這段）
**本輪實際修改**：`index.html`（商品／分類載入）、`yundo-v11.sql`（權限與舊表欄位）、`tests/t6_ui_round2.py`（新增 4 項載入韌性測試）、三份文件。品牌區、雲朵背景、已刪除的 header／搜尋／愛心／查單／底部導覽**都沒動**。
**products 實際結構（依 SQL）**：id, name, price, published(預設 false), created_at, brand, character, country, status('現貨'/'預購'), arrival_time, stock, reserved_stock, description, images(jsonb), og_image, main_cat, category, subcategory, sort_order, purchase_limit, updated_at, published_at。**前台只查白名單欄位**（id,name,brand,character,price,status,arrival_time,stock,reserved_stock,purchase_limit,description,images,og_image,main_cat,category,subcategory,published,sort_order,created_at），**不使用 `select=*`**；專案內沒有成本／供應商欄位，若真實資料庫有，前台也不會讀。
**categories 實際結構**：id, name(unique), sort_order, active(預設 true), created_at。前台查 `name`、`active=eq.true`、`order=sort_order`；分類篩選比對 `main_cat||category||subcategory`（已 trim）與分類名稱。
**RLS（專案 SQL 內）**：`products_public_read`（anon,authenticated；`published=true`）、`categories_public_read`（`active=true`）；後台以 `yundo_admin_check()` 全權。**真實資料庫的 RLS 實際結果：無法取得，未驗證。**
**本輪在專案內找到並修正的載入缺口**：
1. （上輪）`api()` 對非 JWT 的 `sb_publishable_` key 也送 `Authorization: Bearer` → 可能 401。已改只送 `apikey`。
2. SQL 沒有任何 `GRANT`：新版 Supabase 不一定自動把 public 資料表開放給 Data API，anon 會得到 `permission denied (42501)`，products 與 categories 會同時讀不到。已加 `grant usage on schema public`、`grant select on products, categories to anon, authenticated`、`grant select/insert/update/delete on 後台表 to authenticated`（資料可見性仍由 RLS 決定；anon 對訂單等表仍無權限）。
3. 舊版資料表若缺 `published`／`active`／`sort_order`，查詢會 400。SQL 補欄位（舊商品補 `published=true` 維持可見，新商品預設未上架）；前台 `loadProducts()`／`loadCats()` 遇 42703「欄位不存在」會自動去掉該欄位重試。
4. 舊 `select=*` 後備查詢會把內部欄位送到瀏覽器 → 已移除。
5. 移除前台假的備援分類（STARTER_CATS）：分類只來自資料庫，讀不到時由商品的分類欄位推導，沒有就不顯示分類列。
**真正錯誤才顯示**：載入失敗時顯示原因；42501 會加「需執行最新版 yundo-v11.sql」。正常時無任何提示，沒有假商品。
**Ivy 分類來源與最終結果**：已查 git（專案沒有 `.git`）、上傳 ZIP（沒有 `.git`／Ivy 檔案）、PROJECT_HANDOFF／CHANGELOG／IVY_REBUILD_PLAN／README／SQL／index／admin／tests：**沒有任何 Ivy 分類資料。目前專案無法恢復 Ivy 原分類。** 未自行編造；影片是 Ivy 店自己的分類，未採用。分類由後台「分類」管理。
**測試（本機 mock）**：T1 24/24、T2 27/27、T5 4/4、T6 25/25（含：缺欄位自動降級、無 select=*、categories 缺 active 降級、42501 顯示提示且無假商品）。
**唯一 blocker**：production 需要有人在 Supabase SQL Editor 執行更新後的 `yundo-v11.sql`（可重複執行），並在後台把商品設為上架。此環境無法連線 Supabase，無法代為執行或驗證。
**下一個 Claude 直接做**：使用者回報執行 SQL 後的結果。若 production 仍讀不到，請使用者開 `網址/#/diag` 的輸出（已改為只查 id/name/published、不列內部欄位），依 HTTP 狀態判斷（401/403／42501＝權限；200 且 0 筆＝無已上架商品；404＝資料表不存在）。不要重做品牌區、雲朵背景、不要恢復已刪除的 UI。

## V11 Ivy 第三輪（2026-12-21，最新；下一個 Claude 先讀這段）
**重要：商品載入問題在 production 尚未驗證。** 沙盒沒有對外網路，網頁抓取工具也拒絕帶 API key 的 URL，所以無法連到真實 Supabase。本機測試（mock）全過，**不代表 production 已修好**。
**1. Ivy 最終確認的商品分類**：專案內**找不到**。已搜尋 PROJECT_HANDOFF／CHANGELOG／IVY_REBUILD_PLAN／README／兩份 SQL／index.html／admin.html／tests：沒有任何 Ivy 分類清單。找不到的是「上一個（已遺失）對話或原 Ivy index.html 裡的分類資料」。目前前台分類 = 資料庫 `categories` 表（`active=true`，後台「分類」管理）；若讀不到才用備援 `STARTER_CATS`＝Sanrio／生活雜貨／海外連線（與 `yundo-v11.sql` 起始分類相同）。影片裡的分類屬於 Ivy 那間店自己，未獲使用者確認為紜朵分類，**沒有採用**。待使用者提供確認清單後，在後台新增或由我寫進 SQL。
**2. 商品資料來源**：Supabase REST，`/rest/v1/products`（訪客唯讀，條件 `published=eq.true`）與 `/rest/v1/categories`。
**3. products schema（依 yundo-v11.sql）**：id, name, price, published, created_at, brand, character, country, status(現貨/預購), arrival_time, stock, reserved_stock, description, images(jsonb 陣列), og_image, main_cat, category, subcategory, sort_order, purchase_limit, updated_at, published_at。前台使用：id,name,brand,character,price,status,arrival_time,stock,reserved_stock,purchase_limit,description,images,og_image,main_cat/category/subcategory,published,sort_order,created_at；分類取 `main_cat||category||subcategory`。`load()` 欄位逐級降級到 `select=*`，`normP()` 做替代欄位對應。
**4. Supabase 連線**：`index.html` 內寫死 `SUPA=https://fefaljdgngnofvtohwkj.supabase.co`、`KEY=sb_publishable_…`（公開 key，非 JWT）；沒有環境變數，靜態檔，Vercel build 不涉及這些值。`api()`：非 JWT key 只送 `apikey` 標頭；若 401/403 才重試加 `Authorization: Bearer`。
**5. RLS 狀態**：依 SQL：`products_public_read`（anon／authenticated，`published=true`）、`categories_public_read`（`active=true`）。**真實資料庫的實際狀態未驗證**（SQL 從未在真 DB 執行過）。
**6. 商品載入問題的原因（推測，未驗證）**：上一版 `api()` 對 `sb_publishable_` key 也送 `Authorization: Bearer <key>`；該 key 不是 JWT，Supabase 可能回 401，會讓 products 與 categories **同時**失敗——和「商品與分類一起消失」吻合。已改成只送 `apikey`。其他可能：HTTP 200 但 0 筆＝RLS 擋住或沒有已上架商品；404＝資料表不存在（尚未執行 SQL）。
**如何確認**：在實際網站網址後加 `#/diag`（例如 `https://你的網址/#/diag`），頁面會用同一組 key 打 products／categories，顯示 HTTP 狀態、筆數、欄位，並附判讀。把這頁截圖給下一個 Claude 即可判斷第幾層出問題。
**7. 本輪改了什麼**：恢復首頁「☁️紜朵Yundo」品牌區（純文字、非連結、在現貨／預購說明上方；未恢復 header／搜尋／愛心／底部導覽）；背景改為「雲朵世界」（前後兩層 SVG：固定的粉／奶油／淡紫漸層＋大雲＋星星小點；捲動／底部雲海；商品卡改白底圓角浮在上面）；`api()` 標頭修正；分類備援 `STARTER_CATS`；新增 `#/diag` 連線診斷頁；測試同步更新（T6 增加分類顯示／切換與品牌區檢查）。
**8. 無法用 production 驗證**：真實 products／categories 讀取、RLS、Vercel build、手機實機畫面。
**測試（本機 mock）**：T1 24/24、T2 27/27、T5 4/4、T6 21/21。
**下一步**：使用者上傳到 `v11-ivy-preview`，開 `#/diag` 截圖；並提供確認過的紜朵分類清單。不要重做 Ivy、不要恢復查單表單／header／愛心／底部導覽。

## V11 Ivy 第二輪修正（2026-12-21，最新；下一個 Claude 先讀這段）
**查詢訂單**：不再有任何網站查單表單。首頁按鈕「LINE 小幫手・查詢訂單」、下單完成頁按鈕、`#/orders`（只剩一個前往按鈕的頁面）全部呼叫 `openHelper()` → 開 `LINE_HELPER_URL`（`https://line.me/R/ti/p/@446pwtzb`，原本就在 index.html 內）。已刪 `orders()` 表單與 `lookup()`；SQL 的 `yundo_lookup` 仍在資料庫，但前台不再呼叫。
**商品資料來源**：Supabase `products` 表（REST，anon key），分類來自 `categories` 表；無假資料。`load()` 逐級降級：完整欄位 → 精簡欄位 → `select=*`（有 published 過濾）→ `select=*`（無過濾，改在前端排除 `published===false`）；`normP()` 會把 title/image_url/desc 等替代欄位對應到 name/images/description。全部失敗時畫面會顯示簡短錯誤原因，方便判斷（常見原因：Supabase 尚未執行 `yundo-v11.sql`／RLS 擋讀取）。
**已刪除的 UI**：頂部公告條、整個 header（含 ☁️紜朵 Logo、導覽連結、🔍、♡）、底部固定導覽列、搜尋覆蓋層、卡片愛心與收藏、品牌區標語、首頁重複的到貨說明。首頁沒有任何站外連結。
**保留／變更文字**：頁尾品牌 = `☁️紜朵Yundo`；「現貨約 1–2 週・預購約 4–8 週」與「每件商品都標示「現貨」或「預購」…」各只在首頁出現一次。（商品頁、購物須知頁的說明文字未動。）
**購物袋入口**：首頁按鈕「購物袋 N」；商品頁加入後自動開抽屜。header 已不存在，故無頁首購物袋圖示。
**多朵雲背景**：純 CSS。`body::before` 固定定位，10 朵雲 × 4 個 radial-gradient 圓（不同大小、白色 0.75–0.9 透明度、邊緣漸層淡出），底色 `#f5ebe3`；`pointer-events:none`，不佔版面。
**測試（本機模擬）**：T1 24/24、T2 27/27、T5 4/4、新增 `tests/t6_ui_round2.py` 18/18（無 JS error、無 header/愛心/底部導覽/外部連結、到貨資訊各一次、品牌名、查詢訂單→LINE、雲背景、無橫向溢出）。T3/T4 未重跑（後台／API 未動）。T2/T5 已改：查單測試改為驗證導向 LINE 且沒有查單表單。
**修改檔案**：`index.html`、`tests/t2_customer.py`、`tests/t5_network.py`、`tests/t6_ui_round2.py`（新）、三份文件。`vercel.json` 本輪未動（上一輪已含 `/admin` rewrite）。
**完全沒動**：Supabase／SQL／api／admin.html／商品頁／購物袋邏輯／結帳／建單。
**尚未做**：真實 Supabase 上驗證商品是否顯示（若仍「商品載入失敗」，看畫面上的錯誤原因）；GitHub `v11-ivy-preview` → Vercel Preview → 手機實測。
**下一步**：使用者檢查本輪結果；通過後上傳到 `v11-ivy-preview`。不要重做 Ivy／不要新增查單系統。

## V11 → IVY（2026-12-21，新增；下一個 Claude 先讀這段）
**版本**：V11 ＋ Ivy 首頁。原 Ivy 原始檔已遺失，已依影片＋使用者規格從 V11 還原（詳見 `IVY_REBUILD_PLAN.md`）。
**已完成**：Ivy 首頁（品牌區、公告、三入口、批發零售貨源、sticky 搜尋、狀態／分類 pills 含數量、橫向區、2 欄 grid、商品卡含「共 N 張」／簡介／售罄）；`/admin` rewrite。
**沿用 V11**：商品頁、購物袋、結帳、查單、後台、api、SQL（全部未動）。
**依影片還原**：版面結構與資訊順序。**無法確認／自訂**：「新上架」= `created_at` 14 天內；「現貨」= status 不含「預購」；簡介 = description 前 44 字。
**隔離**：Ivy 裝飾區（品牌區、橫向區）包在 `safe()`，出錯不影響商品 grid 與購物流程。
**測試（本機模擬）**：T1 24/24、T2 28/28、T5 4/4；手機尺寸 smoke：無 JS 錯誤、搜尋／狀態篩選有效。T3/T4 未重跑（後台／API 未動）。T2 改了 2 個選擇器（Ivy 橫向區會讓同商品卡重複出現、分類列多了狀態列與數量）。
**修改檔案**：`index.html`、`vercel.json`、`tests/t2_customer.py`、`PROJECT_HANDOFF.md`、`CHANGELOG.md`、`IVY_REBUILD_PLAN.md`（新）。
**尚未做（需使用者）**：推到 GitHub `v11-ivy-preview`（此環境無網路／無權限）→ Vercel Preview → 手機實測 → 才可 merge main。Supabase 仍需執行 `yundo-v11.sql`（從未在真 DB 跑過）。
**下一步**：Preview 上實測 首頁→商品→購物袋→下單→查單、`/admin`；無誤再進 main。
**不要重做**：Ivy 首頁、V11 功能、全部 83 項測試。不要加許願／倒數／熱賣／揪朋友。

## COMPLETED
- 前台 `index.html`：結帳表單→`rpc/create_order`→訂單編號摘要頁、IG＋手機查單（`yundo_lookup`）、分類來自 `categories` 表、相簿縮圖、庫存／限購／售罄、防連點、送出後捲回頂端。LINE 小幫手下單保留為備用。
- 後台 `admin.html`（手機優先，4 分頁）：訂單（走 `/api/order`）、商品 CRUD、相簿上傳（iPhone 照片圖庫，多選，縮 1600px JPEG→Storage `product-images`）、分類 CRUD／排序、客服（待處理、對話、回覆走 `/api/message`、恢復 AI）。
- `yundo-v11.sql`：admin 檢查函式、商品／分類／客服／訂單表與 RLS、Storage bucket＋policy、`create_order`、`yundo_lookup`、起始分類。可重複執行。
- `api/order.js`、`api/message.js`、`api/line/webhook.js`：原樣（未改），已被測試驗證 order／message。
- `.vercelignore`、`.env.example`、`tests/`。

## TESTED（本機，真實 Chromium iPhone 13＋JS 模擬 Supabase）
`tests/run-all.sh`：T1 24／T2 28／T3 18／T4 9／T5 4 = **83/83 PASS**。涵蓋登入／非管理員被擋、分類、商品 CRUD、相簿上傳（含 4032×3024＋EXIF）、前台下單→查單、限購／庫存／搶最後庫存、後台確認→客人查單同步、取消釋放庫存、客服回覆推送 LINE（假 fetch）、前台只用 anon key。

## NOT TESTED
- `yundo-v11.sql` 從未在真 Postgres 跑過（語法／RLS／storage policy 皆未驗）。
- 真實 iPhone 相簿選取、Supabase Storage 上傳、真實 LINE／OpenAI／Vercel。
- `yundo_create_cart_order`（webhook 購物車路徑）SQL 不在專案內，前台也不觸發。

## BLOCKERS（需使用者本人）
1. 在 Supabase SQL Editor 執行 `yundo-v11.sql` 並設定管理員（檔尾註解那行）。
2. Vercel 環境變數（見 `.env.example`）、GitHub、LINE channel。
3. 決策：庫存何時扣 `stock`（目前只 `reserved_stock`，出貨／完成不自動扣）。

## NEXT ACTION
使用者執行 SQL 後若報錯 → 讀錯誤訊息，只修 `yundo-v11.sql` 對應段落，不動前後台。無錯誤 → 部署後用手機走 README 步驟 6。

## EXACT NEXT PROMPT
```
接手紜朵專案。只讀 PROJECT_HANDOFF.md、CHANGELOG.md、README.md，不要掃描其他檔案。基準是 yundo-shop-v11.zip。
我在 Supabase 執行 yundo-v11.sql 的結果／錯誤如下：<貼上>。
請只修正 yundo-v11.sql 中相關段落，修完用 tests/run-all.sh 重跑受影響的測試段（先 tests/run-server.sh start），然後更新 PROJECT_HANDOFF.md 與 CHANGELOG.md。
```

## 下一個 Claude 第一步只需要做什麼
讀這三份文件，向使用者取得 SQL 執行結果（或部署後的問題），然後只修那一處。

## 請不要做什麼
- 不要重掃整個專案、不要重讀 api／SQL／HTML 全文（除非要改它）。
- 不要重做或重測已通過的功能（83 項）；只重跑被你改動影響的測試段。
- 不要重寫 admin／index／tests；不要把舊 V10 文件當事實。
- 不要啟動測試伺服器時用 `pkill -f`（會殺掉自己的 shell）；用 `tests/run-server.sh`。背景程序要 `setsid -f` 脫離，否則工具呼叫會卡住。
