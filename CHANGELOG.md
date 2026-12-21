# CHANGELOG
## 2026-12-21 整合 Round 4 → 完整專案包
- 確認 round4_1.zip = Ivy Round 4（index.html 指紋 56a15b6…）；與 V11 基準合併為完整專案 `yundo-v11-ivy-round4-FULL.zip`。
- 未改任何功能。main／Vercel 尚待使用者上傳與確認（此環境無 GitHub／Vercel 權限）。
## 2026-12-21 V11 Ivy 第四輪
- 商品／分類載入：只查白名單欄位、缺欄位自動降級、移除 select=* 與假備援分類；42501 顯示 SQL 提示。
- yundo-v11.sql：新增 Data API GRANT、補舊表 published／active／sort_order。
- Ivy 原分類：專案與 git 皆無，無法恢復，未編造。
- 測試：T1 24／T2 27／T5 4／T6 25 PASS（mock）。production 待執行 SQL 後驗證。
## 2026-12-21 V11 Ivy 第三輪
- 恢復首頁「☁️紜朵Yundo」品牌區（只此一項）。
- 背景改為雲朵世界（SVG 雙層＋白底商品卡）。
- api() 對非 JWT 的 sb_publishable key 只送 apikey（疑似商品／分類無法載入的原因，未於 production 驗證）。
- 新增 #/diag 連線診斷頁；分類備援 STARTER_CATS。
- Ivy 分類清單於專案中找不到，未自行猜測。測試：T1 24／T2 27／T5 4／T6 21 PASS（mock）。
## 2026-12-21 V11 Ivy 第二輪
- 查詢訂單改為導向 LINE 小幫手，移除網站查單表單。
- 首頁簡化：移除 header／Logo／🔍／♡／底部導覽／公告條／重複文案；頁尾品牌改 ☁️紜朵Yundo；到貨資訊各一次。
- 新增 CSS 多朵雲背景。
- 商品載入加入多級降級與欄位對應，失敗時顯示原因。
- 測試：T1 24／T2 27／T5 4／T6 18 PASS。SQL／API／後台未動。
## 2026-12-21 V11 Ivy
- 前台首頁改 Ivy 版面（依影片還原，保留紜朵品牌色與全部購物流程）。測試：T1 24／T2 28／T5 4 PASS。
- `vercel.json` 加 `/admin`→`/admin.html` rewrite。
- T2 兩個選擇器配合新首頁調整。SQL／API／後台未動。
## 2026-12-20 V11
- 後台重寫為手機優先完整後台（訂單／商品／相簿上傳／分類／客服）。原因：ZIP 內 admin 只有登入頁。測試：T1/T3/T4 PASS。
- 前台改為直接下單＋查單＋分類／相簿／庫存／限購。原因：原結帳只導去 LINE。測試：T2/T5 PASS。
- 新增 `yundo-v11.sql`（取代 checkout-rpc.sql）。測試：**未在真 Postgres 執行**。
- 修：SQL `images` 型別相容（`to_jsonb`）；送出後頁面捲回頂端（客人看不到訂單編號）。測試：T2 PASS。
- 刪除失真舊文件（V10 handoff／BLOCKERS／DEPLOYMENT_CHECKLIST／舊 README.txt／checkout-rpc.sql）；新增 `.vercelignore`、`.env.example`、`tests/`。
- 總測試：83/83 PASS（模擬後端）。
