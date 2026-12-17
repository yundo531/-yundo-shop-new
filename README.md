# 紜朵 v4

完整部署包：前台購物車、LINE 小幫手 Webhook、Supabase 對話/訂單資料層、管理後台。

## Vercel Environment Variables
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- LINE_CHANNEL_SECRET
- LINE_CHANNEL_ACCESS_TOKEN
- OPENAI_API_KEY
- OPENAI_MODEL（可選）

## Supabase
先執行 `supabase-v4-migration.sql`。

## LINE
Webhook URL：`https://你的網域/api/line/webhook`

前台 `index.html` 的 `LINE_OA_BASIC_ID` 需填入 LINE Official Account Basic ID。
