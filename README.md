# 紜朵 V10（yundo-shop）

靜態前台 + 管理後台 + Vercel Serverless API + Supabase + LINE 小幫手。

> **接手請先讀：`PROJECT_HANDOFF.md` → `BLOCKERS.md` → `DEPLOYMENT_CHECKLIST.md`。**

| 檔案 | 用途 |
|---|---|
| `index.html` | 客人前台：商品、詳情、購物袋、結帳、訂單編號/摘要、查單 |
| `admin.html` | 後台：商品管理、訂單、客戶、小幫手對話、需要我處理（assistant_handoffs） |
| `api/order.js` | 後台改訂單狀態＋LINE 通知（`POST /api/order`） |
| `api/message.js` | 後台回覆客人／恢復 AI（`POST /api/message`） |
| `api/line/webhook.js` | LINE Webhook＋AI 客服（`POST /api/line/webhook`） |
| `admin-schema.sql` → `supabase-v4-migration.sql` → `checkout-rpc.sql` | Supabase 結構／RLS／RPC，**依此順序執行** |
| `supabase-diagnose.sql` | 唯讀診斷，確認正式資料庫實際結構 |
| `.env.example` | Vercel 需要的環境變數 |
| `tests/` | Chromium E2E（模擬後端）與 API handler 測試 |
| `*.zip`、`README.txt`、`schema.sql` | **舊版／備份，不要部署、不要拿來改**（`.vercelignore` 已排除） |

本機測試：`python3 tests/e2e_chromium.py`、`node tests/api_handlers.mjs`
