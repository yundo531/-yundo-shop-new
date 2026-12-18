-- 紜朵後台基礎強化 SQL
-- 先執行本檔；不刪除既有 products / orders 資料。

create extension if not exists pgcrypto;

alter table public.products add column if not exists updated_at timestamptz default now();
alter table public.products add column if not exists published_at timestamptz;
alter table public.products add column if not exists sort_order integer default 0;
alter table public.products add column if not exists variants jsonb default '[]'::jsonb;
alter table public.products add column if not exists quantity_promotions jsonb default '[]'::jsonb;
alter table public.products add column if not exists purchase_limit integer;

-- 建立訂單主表（若舊系統已存在則保留）
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 order_no text unique default ('YD-' || to_char(now(),'YYYYMMDDHH24MISS') || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,6)),
 name text not null,
 phone text,
 instagram text,
 store text,
 store_name text,
 store_address text,
 note text,
 items jsonb not null default '[]'::jsonb,
 status text not null default 'pending',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

alter table public.orders add column if not exists updated_at timestamptz default now();
alter table public.orders add column if not exists status text default 'pending';

-- 前台只讀已上架商品
alter table public.products enable row level security;
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products for select to anon, authenticated using (published = true);

-- 後台由 Supabase Auth 使用者操作；實際管理員限制仍以既有 yundo_is_admin / admin RPC 為準。
alter table public.orders enable row level security;

create index if not exists products_sort_idx on public.products(sort_order, created_at desc);
create index if not exists orders_created_idx on public.orders(created_at desc);
create index if not exists orders_status_idx on public.orders(status);

create or replace function public.yundo_touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists products_touch_updated_at on public.products;
create trigger products_touch_updated_at before update on public.products for each row execute function public.yundo_touch_updated_at();

drop trigger if exists orders_touch_updated_at on public.orders;
create trigger orders_touch_updated_at before update on public.orders for each row execute function public.yundo_touch_updated_at();
