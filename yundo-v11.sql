-- 紜朵 V11：後台（商品／分類／圖片／訂單／客服）＋前台下單所需的全部資料庫設定
-- 可重複執行（idempotent）。不會刪除既有商品／訂單資料。
-- 執行順序：admin-schema.sql（若已執行過可略）→ 本檔。本檔取代舊的 checkout-rpc.sql。
-- 執行後務必做最後一段「設定管理員」。

create extension if not exists pgcrypto;

-- ───────── 管理員 ─────────
create table if not exists public.admin_users (
  user_id uuid primary key,
  created_at timestamptz default now()
);
alter table public.admin_users enable row level security;

create or replace function public.yundo_admin_check()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid())
$$;
revoke all on function public.yundo_admin_check() from public;
grant execute on function public.yundo_admin_check() to anon, authenticated;

drop policy if exists admin_users_self_read on public.admin_users;
create policy admin_users_self_read on public.admin_users for select to authenticated using (user_id = auth.uid());

-- ───────── 商品 ─────────
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
-- 舊版資料表可能沒有 published：先以 true 補上（既有商品維持可見），再把新商品預設改為未上架
alter table public.products add column if not exists published boolean default true;
alter table public.products alter column published set default false;
alter table public.products add column if not exists brand text;
alter table public.products add column if not exists character text;
alter table public.products add column if not exists country text;
alter table public.products add column if not exists status text default '現貨';
alter table public.products add column if not exists arrival_time text;
alter table public.products add column if not exists stock integer;
alter table public.products add column if not exists reserved_stock integer not null default 0;
alter table public.products add column if not exists description text;
alter table public.products add column if not exists images jsonb default '[]'::jsonb;
alter table public.products add column if not exists og_image text;
alter table public.products add column if not exists main_cat text;
alter table public.products add column if not exists category text;
alter table public.products add column if not exists subcategory text;
alter table public.products add column if not exists sort_order integer default 0;
alter table public.products add column if not exists purchase_limit integer;
alter table public.products add column if not exists updated_at timestamptz default now();
alter table public.products add column if not exists published_at timestamptz;

alter table public.products enable row level security;
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products for select to anon, authenticated using (published = true);
drop policy if exists products_admin_all on public.products;
create policy products_admin_all on public.products for all to authenticated
  using (public.yundo_admin_check()) with check (public.yundo_admin_check());

-- ───────── 分類 ─────────
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.categories add column if not exists sort_order integer not null default 0;
alter table public.categories add column if not exists active boolean not null default true;
alter table public.categories add column if not exists created_at timestamptz not null default now();
alter table public.categories enable row level security;
drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories for select to anon, authenticated using (active = true);
drop policy if exists categories_admin_all on public.categories;
create policy categories_admin_all on public.categories for all to authenticated
  using (public.yundo_admin_check()) with check (public.yundo_admin_check());

-- ───────── 客人／客服／訂單相關表（LINE webhook 使用） ─────────
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  line_user_id text unique,
  display_name text,
  picture_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete cascade,
  channel text not null default 'line',
  status text not null default 'open',
  ai_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade,
  sender_type text not null,
  content text,
  external_message_id text,
  requires_human boolean default false,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.assistant_handoffs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade,
  reason text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid,
  event_type text,
  old_status text,
  new_status text,
  created_at timestamptz not null default now()
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text unique default ('YD-' || to_char(now(),'YYYYMMDDHH24MISS') || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,6)),
  name text not null, phone text, instagram text, store text, store_name text, store_address text, note text,
  items jsonb not null default '[]'::jsonb,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders add column if not exists total integer not null default 0;
alter table public.orders add column if not exists source text default 'website';
alter table public.orders add column if not exists customer_id uuid;
alter table public.orders add column if not exists conversation_id uuid;
create unique index if not exists messages_external_uidx on public.messages(external_message_id) where external_message_id is not null;
create index if not exists messages_conv_idx on public.messages(conversation_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['orders','customers','conversations','messages','assistant_handoffs','order_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_admin_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.yundo_admin_check()) with check (public.yundo_admin_check())', t||'_admin_all', t);
  end loop;
end $$;
-- 匿名使用者對訂單／客人資料完全沒有權限（只能透過下面兩個函式下單、查單）
revoke all on public.orders, public.customers, public.conversations, public.messages, public.assistant_handoffs, public.order_events from anon;

-- ───────── 商品圖片儲存（Supabase Storage，公開讀取、僅管理員寫入） ─────────
insert into storage.buckets (id, name, public) values ('product-images','product-images', true)
  on conflict (id) do update set public = true;
drop policy if exists yundo_img_admin_insert on storage.objects;
create policy yundo_img_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.yundo_admin_check());
drop policy if exists yundo_img_admin_update on storage.objects;
create policy yundo_img_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.yundo_admin_check());
drop policy if exists yundo_img_admin_delete on storage.objects;
create policy yundo_img_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.yundo_admin_check());
drop policy if exists yundo_img_admin_select on storage.objects;
create policy yundo_img_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and public.yundo_admin_check());

-- ───────── updated_at ─────────
create or replace function public.yundo_touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists products_touch_updated_at on public.products;
create trigger products_touch_updated_at before update on public.products for each row execute function public.yundo_touch_updated_at();
drop trigger if exists orders_touch_updated_at on public.orders;
create trigger orders_touch_updated_at before update on public.orders for each row execute function public.yundo_touch_updated_at();

-- ───────── 前台下單：驗證商品／庫存／限購，同一交易保留庫存並建立訂單 ─────────
drop function if exists public.create_order(text,text,text,text,text,text,text,jsonb);
create or replace function public.create_order(
  p_name text, p_phone text, p_instagram text, p_store text, p_store_name text,
  p_store_address text, p_note text, p_items jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.orders; item jsonb; pid uuid; qty integer; p public.products;
  normalized jsonb := '[]'::jsonb; total integer := 0;
begin
  if coalesce(btrim(p_name),'') = '' or coalesce(btrim(p_instagram),'') = '' then
    raise exception '請填寫姓名與 IG／社群名稱'; end if;
  if p_phone is null or p_phone !~ '^09[0-9]{8}$' then raise exception '手機格式不正確'; end if;
  if length(coalesce(btrim(p_store_name),'')) < 2 or length(coalesce(btrim(p_store_address),'')) < 6 then
    raise exception '請填寫完整門市資料'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception '購物袋是空的'; end if;
  if jsonb_array_length(p_items) > 50 then raise exception '單筆訂單商品項目過多'; end if;

  for item in select * from jsonb_array_elements(p_items) loop
    pid := nullif(item->>'product_id','')::uuid;
    qty := coalesce((item->>'quantity')::integer, 1);
    if qty < 1 or qty > 99 then raise exception '商品數量不正確'; end if;
    select * into p from public.products where id = pid and published = true for update;
    if not found then raise exception '商品不存在或已下架'; end if;
    if p.purchase_limit is not null and qty > p.purchase_limit then
      raise exception '商品「%」每筆訂單限購 % 件', p.name, p.purchase_limit; end if;
    if p.stock is not null and p.stock - coalesce(p.reserved_stock,0) < qty then
      raise exception '商品「%」庫存不足', p.name; end if;
    update public.products set reserved_stock = coalesce(reserved_stock,0) + qty where id = p.id;
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'id', p.id, 'product_id', p.id, 'name', p.name, 'variant', '',
      'qty', qty, 'quantity', qty, 'price', coalesce(p.price,0),
      'image', case when jsonb_typeof(to_jsonb(p.images)) = 'array' then to_jsonb(p.images)->>0 else null end));
    total := total + coalesce(p.price,0) * qty;
  end loop;

  insert into public.orders(name, phone, instagram, store, store_name, store_address, note, items, total, status, source)
  values (btrim(p_name), btrim(p_phone), btrim(p_instagram), p_store, btrim(p_store_name), btrim(p_store_address),
          nullif(btrim(coalesce(p_note,'')),''), normalized, total, 'pending', 'website')
  returning * into r;

  return jsonb_build_object('order_no', r.order_no, 'status', r.status, 'total', r.total, 'items', r.items,
    'created_at', r.created_at, 'name', r.name, 'store', r.store, 'store_name', r.store_name);
end; $$;
revoke all on function public.create_order(text,text,text,text,text,text,text,jsonb) from public;
grant execute on function public.create_order(text,text,text,text,text,text,text,jsonb) to anon, authenticated;

-- ───────── 查單：IG + 手機都要符合 ─────────
drop function if exists public.yundo_lookup(text,text);
create or replace function public.yundo_lookup(p_instagram text, p_phone text)
returns jsonb language sql security definer set search_path = public stable as $$
  select case
    when length(coalesce(btrim(p_instagram),'')) < 2 or coalesce(btrim(p_phone),'') !~ '^09[0-9]{8}$' then '[]'::jsonb
    else coalesce((
      select jsonb_agg(jsonb_build_object('order_no', o.order_no, 'status', o.status, 'total', o.total,
               'items', o.items, 'created_at', o.created_at, 'store_name', o.store_name) order by o.created_at desc)
      from (select * from public.orders
            where lower(btrim(instagram)) = lower(btrim(p_instagram)) and phone = btrim(p_phone)
            order by created_at desc limit 20) o), '[]'::jsonb)
  end;
$$;
revoke all on function public.yundo_lookup(text,text) from public;
grant execute on function public.yundo_lookup(text,text) to anon, authenticated;

-- ───────── Data API 權限（新版 Supabase 不一定自動開放 public 資料表；實際可見資料仍由 RLS 決定） ─────────
grant usage on schema public to anon, authenticated;
grant select on public.products, public.categories to anon, authenticated;
grant select, insert, update, delete on public.admin_users, public.products, public.categories, public.customers, public.conversations, public.messages, public.assistant_handoffs, public.order_events, public.orders to authenticated;

-- ───────── 起始分類（只在分類表是空的時候加入） ─────────
insert into public.categories(name, sort_order)
select v.name, v.ord from (values ('Sanrio',1),('生活雜貨',2),('海外連線',3)) as v(name, ord)
where not exists (select 1 from public.categories);

-- ───────── 最後一步：設定管理員（把 Email 換成你在 Supabase Auth 建立的管理員帳號） ─────────
-- insert into public.admin_users(user_id) select id from auth.users where email = '你的管理員Email' on conflict do nothing;
