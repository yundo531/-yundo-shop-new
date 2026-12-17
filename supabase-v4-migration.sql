-- 紜朵 v4 自動化核心資料層
-- 保留既有 products / orders / 舊欄位，不刪資料。

create extension if not exists pgcrypto;

-- 管理員
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;

create or replace function public.yundo_is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;
revoke all on function public.yundo_is_admin() from public;
grant execute on function public.yundo_is_admin() to authenticated;

insert into public.admin_users(user_id)
values ('870de910-ead7-4df8-a4f2-a413ec88d232')
on conflict do nothing;

-- 客人
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  line_user_id text unique,
  display_name text,
  picture_url text,
  phone text,
  instagram text,
  note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 對話
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  channel text not null default 'line',
  status text not null default 'open',
  ai_enabled boolean not null default true,
  last_message_at timestamptz,
  last_message_preview text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 訊息
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_type text not null check (sender_type in ('customer','assistant','admin','system')),
  content text not null,
  external_message_id text,
  metadata jsonb not null default '{}'::jsonb,
  requires_human boolean not null default false,
  created_at timestamptz not null default now()
);

-- 人工接手
create table if not exists public.assistant_handoffs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reason text not null,
  status text not null default 'open',
  admin_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- 訂單串聯
alter table public.orders add column if not exists customer_id uuid references public.customers(id) on delete set null;
alter table public.orders add column if not exists source text default 'website';
alter table public.orders add column if not exists conversation_id uuid references public.conversations(id) on delete set null;
alter table public.orders add column if not exists confirmed_at timestamptz;
alter table public.orders add column if not exists confirmed_by uuid references auth.users(id) on delete set null;

-- 訂單事件
create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null,
  old_status text,
  new_status text,
  message_to_customer text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 索引
create index if not exists customers_line_idx on public.customers(line_user_id);
create index if not exists conversations_customer_idx on public.conversations(customer_id, last_message_at desc);
create index if not exists conversations_status_idx on public.conversations(status, last_message_at desc);
create index if not exists messages_conversation_idx on public.messages(conversation_id, created_at);
create index if not exists handoffs_status_idx on public.assistant_handoffs(status, created_at desc);
create index if not exists orders_customer_idx on public.orders(customer_id, created_at desc);
create index if not exists orders_conversation_idx on public.orders(conversation_id, created_at desc);
create index if not exists order_events_order_idx on public.order_events(order_id, created_at desc);
create unique index if not exists messages_external_unique
on public.messages(external_message_id)
where external_message_id is not null;

-- updated_at
create or replace function public.yundo_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists customers_touch_updated_at on public.customers;
create trigger customers_touch_updated_at before update on public.customers
for each row execute function public.yundo_touch_updated_at();

drop trigger if exists conversations_touch_updated_at on public.conversations;
create trigger conversations_touch_updated_at before update on public.conversations
for each row execute function public.yundo_touch_updated_at();

drop trigger if exists products_touch_updated_at on public.products;
create trigger products_touch_updated_at before update on public.products
for each row execute function public.yundo_touch_updated_at();

drop trigger if exists orders_touch_updated_at on public.orders;
create trigger orders_touch_updated_at before update on public.orders
for each row execute function public.yundo_touch_updated_at();

-- 新訊息自動更新對話
create or replace function public.yundo_message_touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set last_message_at = new.created_at,
      last_message_preview = left(new.content, 160),
      updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
after insert on public.messages
for each row execute function public.yundo_message_touch_conversation();

-- 訂單狀態自動留下事件
create or replace function public.yundo_order_status_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(old.status,'') is distinct from coalesce(new.status,'') then
    insert into public.order_events(order_id,event_type,old_status,new_status)
    values (new.id,'status_changed',old.status,new.status);
  end if;
  return new;
end;
$$;

drop trigger if exists orders_status_event on public.orders;
create trigger orders_status_event
after update of status on public.orders
for each row execute function public.yundo_order_status_event();

-- RLS
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.customers enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.assistant_handoffs enable row level security;
alter table public.order_events enable row level security;

-- 商品：前台可讀已上架；管理員可完整讀寫
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
for select to anon, authenticated
using (published = true);

drop policy if exists products_admin_read on public.products;
create policy products_admin_read on public.products
for select to authenticated
using (public.yundo_is_admin());

drop policy if exists products_admin_insert on public.products;
create policy products_admin_insert on public.products
for insert to authenticated
with check (public.yundo_is_admin());

drop policy if exists products_admin_update on public.products;
create policy products_admin_update on public.products
for update to authenticated
using (public.yundo_is_admin())
with check (public.yundo_is_admin());

drop policy if exists products_admin_delete on public.products;
create policy products_admin_delete on public.products
for delete to authenticated
using (public.yundo_is_admin());

-- 訂單：完全禁止匿名讀取
revoke all on public.orders from anon;
drop policy if exists orders_admin_read on public.orders;
create policy orders_admin_read on public.orders
for select to authenticated
using (public.yundo_is_admin());

drop policy if exists orders_admin_update on public.orders;
create policy orders_admin_update on public.orders
for update to authenticated
using (public.yundo_is_admin())
with check (public.yundo_is_admin());

-- 新資料全部僅管理員讀寫；LINE Webhook 使用 server-side service role
revoke all on public.customers, public.conversations, public.messages, public.assistant_handoffs, public.order_events from anon;

drop policy if exists customers_admin_all on public.customers;
create policy customers_admin_all on public.customers
for all to authenticated
using (public.yundo_is_admin())
with check (public.yundo_is_admin());

drop policy if exists conversations_admin_all on public.conversations;
create policy conversations_admin_all on public.conversations
for all to authenticated
using (public.yundo_is_admin())
with check (public.yundo_is_admin());

drop policy if exists messages_admin_all on public.messages;
create policy messages_admin_all on public.messages
for all to authenticated
using (public.yundo_is_admin())
with check (public.yundo_is_admin());

drop policy if exists handoffs_admin_all on public.assistant_handoffs;
create policy handoffs_admin_all on public.assistant_handoffs
for all to authenticated
using (public.yundo_is_admin())
with check (public.yundo_is_admin());

drop policy if exists order_events_admin_all on public.order_events;
create policy order_events_admin_all on public.order_events
for all to authenticated
using (public.yundo_is_admin())
with check (public.yundo_is_admin());

grant select, insert, update, delete on public.products to authenticated;
grant select, update on public.orders to authenticated;
grant select, insert, update, delete on public.customers, public.conversations, public.messages, public.assistant_handoffs, public.order_events to authenticated;

create index if not exists products_sort_idx on public.products(sort_order, created_at desc);
create index if not exists orders_created_idx on public.orders(created_at desc);
create index if not exists orders_status_idx on public.orders(status);

-- 管理員可讀自己的 admin_users 記錄，避免後台以空資料判斷失敗
revoke all on public.admin_users from anon;
grant select on public.admin_users to authenticated;
drop policy if exists admin_users_self_read on public.admin_users;
create policy admin_users_self_read on public.admin_users
for select to authenticated
using (user_id = auth.uid());

-- 避免同一筆 LINE 訊息重複建立訂單
create unique index if not exists messages_external_unique_idx
on public.messages(external_message_id)
where external_message_id is not null;

-- 訂單確認時自動記錄確認時間與確認管理員
create or replace function public.yundo_confirm_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare r public.orders;
begin
  if not public.yundo_is_admin() then raise exception 'not authorized'; end if;
  update public.orders
  set status='confirmed', confirmed_at=now(), confirmed_by=auth.uid(), updated_at=now()
  where id=p_order_id
  returning * into r;
  if not found then raise exception 'order not found'; end if;
  insert into public.order_events(order_id,event_type,new_status,message_to_customer,created_by)
  values(r.id,'admin_confirmed',r.status,'訂單已由紜朵確認，請由小幫手通知客人。',auth.uid());
  return r;
end;
$$;
revoke all on function public.yundo_confirm_order(uuid) from public;
grant execute on function public.yundo_confirm_order(uuid) to authenticated;

-- 購物車下單：驗證商品與庫存並在同一交易內建立訂單，避免超賣
create or replace function public.yundo_create_cart_order(
  p_customer_id uuid,
  p_conversation_id uuid,
  p_name text,
  p_items jsonb,
  p_note text default null
)
returns public.orders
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
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)=0 then
    raise exception '購物車是空的';
  end if;
  for item in select * from jsonb_array_elements(p_items) loop
    pid := nullif(item->>'id','')::uuid;
    qty := greatest(1, coalesce((item->>'qty')::integer,1));
    select * into p from public.products where id=pid and published=true for update;
    if not found then raise exception '商品不存在或已下架'; end if;
    if coalesce(p.stock,0)-coalesce(p.reserved_stock,0) < qty then
      raise exception '商品「%」庫存不足', p.name;
    end if;
    update public.products set reserved_stock=coalesce(reserved_stock,0)+qty where id=p.id;
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'id',p.id,'name',p.name,'variant',coalesce(item->>'variant',''),'qty',qty,'price',p.price
    ));
    total := total + coalesce(p.price,0)*qty;
  end loop;
  insert into public.orders(customer_id,conversation_id,source,name,items,note,status)
  values(p_customer_id,p_conversation_id,'line_assistant',coalesce(p_name,'LINE 客人'),normalized,p_note,'pending')
  returning * into r;
  return r;
end;
$$;
revoke all on function public.yundo_create_cart_order(uuid,uuid,text,jsonb,text) from public;
grant execute on function public.yundo_create_cart_order(uuid,uuid,text,jsonb,text) to service_role;

-- 取消訂單時釋放尚未出貨的保留庫存；僅允許管理員呼叫
create or replace function public.yundo_cancel_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.orders;
  item jsonb;
  pid uuid;
  qty integer;
begin
  if not public.yundo_is_admin() then raise exception 'not authorized'; end if;
  select * into r from public.orders where id=p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if r.status in ('cancelled','completed','shipped') then return r; end if;
  for item in select * from jsonb_array_elements(coalesce(r.items,'[]'::jsonb)) loop
    pid := nullif(item->>'id','')::uuid;
    qty := greatest(1,coalesce((item->>'qty')::integer,1));
    update public.products set reserved_stock=greatest(0,coalesce(reserved_stock,0)-qty) where id=pid;
  end loop;
  update public.orders set status='cancelled',updated_at=now() where id=p_order_id returning * into r;
  return r;
end;
$$;
revoke all on function public.yundo_cancel_order(uuid) from public;
grant execute on function public.yundo_cancel_order(uuid) to authenticated;
