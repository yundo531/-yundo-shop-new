-- 紜朵：前台結帳 / 查單 RPC
-- 執行順序：admin-schema.sql → supabase-v4-migration.sql → 本檔 → schema.sql（可略，內容已被前兩者涵蓋）
-- 原因：前台 index.html 呼叫 rpc/create_order 與 rpc/yundo_lookup，但原專案沒有任何 SQL 定義它們
--       （migration 已 revoke anon 對 orders 的存取，所以前台只能透過這兩個 security definer 函式下單／查單）。
-- 若 Supabase 上已存在同名舊函式，下方 drop function 會先移除再重建，避免回傳型別衝突。

alter table public.products add column if not exists reserved_stock integer not null default 0;
alter table public.orders   add column if not exists total integer not null default 0;

-- ── 下單：驗證商品 / 庫存 / 限購，同一交易內保留庫存並建立訂單，回傳訂單編號與摘要 ──
drop function if exists public.create_order(text,text,text,text,text,text,text,jsonb);
create or replace function public.create_order(
  p_name text,
  p_phone text,
  p_instagram text,
  p_store text,
  p_store_name text,
  p_store_address text,
  p_note text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.orders;
  item jsonb;
  pid uuid;
  qty integer;
  p public.products;
  normalized jsonb := '[]'::jsonb;
  total integer := 0;
begin
  if coalesce(btrim(p_name),'') = '' or coalesce(btrim(p_instagram),'') = '' then
    raise exception '請填寫姓名與 IG／社群名稱';
  end if;
  if p_phone is null or p_phone !~ '^09[0-9]{8}$' then
    raise exception '手機格式不正確';
  end if;
  if length(coalesce(btrim(p_store_name),'')) < 2 or length(coalesce(btrim(p_store_address),'')) < 6 then
    raise exception '請填寫完整門市資料';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception '購物袋是空的';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception '單筆訂單商品項目過多';
  end if;

  for item in select * from jsonb_array_elements(p_items) loop
    pid := nullif(item->>'product_id','')::uuid;
    qty := coalesce((item->>'quantity')::integer, 1);
    if qty < 1 or qty > 99 then raise exception '商品數量不正確'; end if;

    select * into p from public.products where id = pid and published = true for update;
    if not found then raise exception '商品不存在或已下架'; end if;

    if p.purchase_limit is not null and qty > p.purchase_limit then
      raise exception '商品「%」每筆訂單限購 % 件', p.name, p.purchase_limit;
    end if;
    -- stock 為 null 代表不追蹤庫存（前台顯示「下單時確認」）
    if p.stock is not null and p.stock - coalesce(p.reserved_stock,0) < qty then
      raise exception '商品「%」庫存不足', p.name;
    end if;

    update public.products set reserved_stock = coalesce(reserved_stock,0) + qty where id = p.id;

    -- id/qty 供 yundo_cancel_order 釋放庫存；product_id/quantity 供後台與舊顯示邏輯
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'id', p.id, 'product_id', p.id, 'name', p.name, 'variant', '',
      'qty', qty, 'quantity', qty, 'price', coalesce(p.price,0)
    ));
    total := total + coalesce(p.price,0) * qty;
  end loop;

  insert into public.orders(name, phone, instagram, store, store_name, store_address, note, items, total, status, source)
  values (btrim(p_name), btrim(p_phone), btrim(p_instagram), p_store, btrim(p_store_name), btrim(p_store_address),
          nullif(btrim(coalesce(p_note,'')),''), normalized, total, 'pending', 'website')
  returning * into r;

  return jsonb_build_object(
    'order_no', r.order_no, 'status', r.status, 'total', r.total, 'items', r.items,
    'created_at', r.created_at, 'name', r.name, 'store', r.store, 'store_name', r.store_name
  );
end;
$$;
revoke all on function public.create_order(text,text,text,text,text,text,text,jsonb) from public;
grant execute on function public.create_order(text,text,text,text,text,text,text,jsonb) to anon, authenticated;

-- ── 查單：IG／社群名稱 + 手機 兩者都要符合，才回傳該客人的訂單（不含電話與其他客人資料） ──
drop function if exists public.yundo_lookup(text,text);
create or replace function public.yundo_lookup(p_instagram text, p_phone text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select case
    when length(coalesce(btrim(p_instagram),'')) < 2 or coalesce(btrim(p_phone),'') !~ '^09[0-9]{8}$'
      then '[]'::jsonb
    else coalesce((
      select jsonb_agg(jsonb_build_object(
               'order_no', o.order_no, 'status', o.status, 'total', o.total,
               'items', o.items, 'created_at', o.created_at, 'store_name', o.store_name)
             order by o.created_at desc)
      from (
        select * from public.orders
        where lower(btrim(instagram)) = lower(btrim(p_instagram)) and phone = btrim(p_phone)
        order by created_at desc limit 20
      ) o
    ), '[]'::jsonb)
  end;
$$;
revoke all on function public.yundo_lookup(text,text) from public;
grant execute on function public.yundo_lookup(text,text) to anon, authenticated;
