-- 紜朵：部署前安全檢查／公開商品讀取
-- 已有 products 時可只執行 RLS 區段。
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products FOR SELECT TO anon, authenticated USING (published = true);
-- 商品管理請使用 Supabase Auth + 管理員角色/RPC，不要在前端放管理員密碼。
