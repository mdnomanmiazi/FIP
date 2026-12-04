-- Diesel Shop Survey & Orders: schema + RLS. Run in Supabase SQL editor.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'agent' check (role in ('admin','agent')),
  created_at timestamptz not null default now()
);

create or replace function public.is_member() returns boolean
language sql security definer set search_path = public stable
as $$ select exists (select 1 from public.profiles where id = auth.uid()) $$;

create or replace function public.is_admin() returns boolean
language sql security definer set search_path = public stable
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

-- profile auto-created when an auth user is created (role comes from app_metadata, only settable server-side)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name',
          case when new.raw_app_meta_data->>'role' = 'admin' then 'admin' else 'agent' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_name text,
  phone text,
  whatsapp text,
  lat double precision,
  lng double precision,
  address text,
  division text,
  district text,
  upazila text,
  visited_at timestamptz not null default now(),
  photo_path text,
  works_other boolean not null default false,
  other_type text,        -- 'Generator' | 'Other'
  other_type_text text,
  status text not null default 'complete' check (status in ('draft','complete')),
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.shops (phone);
create index on public.shops (district);
create index on public.shops (visited_at);

create table public.test_benches (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text, model text
);
create table public.shop_vehicles (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  vehicle_type text, model_no text
);
create table public.product_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  category text not null,
  working_type text not null default 'diesel' check (working_type in ('diesel','other')),
  deals_in boolean not null default false,
  buy_price numeric,
  supplier text,
  recommended_price numeric,
  will_buy boolean not null default false,
  notes text
);
create table public.required_parts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  part_no text, name text, description text,
  qty numeric not null default 1,
  target_price numeric
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  status text not null default 'Pending' check (status in ('Pending','Confirmed','Delivered','Completed')),
  notes text,
  total numeric not null default 0,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.orders (status);
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  part_no text, name text, description text,
  qty numeric not null default 1,
  price numeric not null default 0
);
create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now()
);

-- triggers: status history, updated_at, order total
create or replace function public.log_order_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into order_status_history (order_id, from_status, to_status, changed_by) values (new.id, null, new.status, auth.uid());
  elsif new.status is distinct from old.status then
    insert into order_status_history (order_id, from_status, to_status, changed_by) values (new.id, old.status, new.status, auth.uid());
  end if;
  return null;
end $$;
create trigger orders_status_log after insert or update on public.orders
  for each row execute function public.log_order_status();

create or replace function public.touch_order() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger orders_touch before update on public.orders for each row execute function public.touch_order();

create or replace function public.recalc_order_total() returns trigger
language plpgsql security definer set search_path = public as $$
declare oid uuid := coalesce(new.order_id, old.order_id);
begin
  update orders set total = (select coalesce(sum(qty * price), 0) from order_items where order_id = oid) where id = oid;
  return null;
end $$;
create trigger order_items_total after insert or update or delete on public.order_items
  for each row execute function public.recalc_order_total();

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.test_benches enable row level security;
alter table public.shop_vehicles enable row level security;
alter table public.product_entries enable row level security;
alter table public.required_parts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (public.is_member());
-- no insert/update/delete policies on profiles: only the Edge Functions (service role) change users.

-- shops & orders: any team member reads/writes; only admin deletes
create policy shops_select on public.shops for select to authenticated using (public.is_member());
create policy shops_insert on public.shops for insert to authenticated with check (public.is_member());
create policy shops_update on public.shops for update to authenticated using (public.is_member()) with check (public.is_member());
create policy shops_delete on public.shops for delete to authenticated using (public.is_admin());

create policy orders_select on public.orders for select to authenticated using (public.is_member());
create policy orders_insert on public.orders for insert to authenticated with check (public.is_member());
create policy orders_update on public.orders for update to authenticated using (public.is_member()) with check (public.is_member());
create policy orders_delete on public.orders for delete to authenticated using (public.is_admin());

-- child tables: members have full access (form edits replace rows)
do $$
declare t text;
begin
  foreach t in array array['test_benches','shop_vehicles','product_entries','required_parts','order_items'] loop
    execute format('create policy %I on public.%I for all to authenticated using (public.is_member()) with check (public.is_member())', t || '_all', t);
  end loop;
end $$;

create policy history_select on public.order_status_history for select to authenticated using (public.is_member());

-- Storage bucket for shop photos (private)
insert into storage.buckets (id, name, public) values ('shop-photos', 'shop-photos', false) on conflict do nothing;
create policy photos_select on storage.objects for select to authenticated using (bucket_id = 'shop-photos' and public.is_member());
create policy photos_insert on storage.objects for insert to authenticated with check (bucket_id = 'shop-photos' and public.is_member());
create policy photos_update on storage.objects for update to authenticated using (bucket_id = 'shop-photos' and public.is_member());
create policy photos_delete on storage.objects for delete to authenticated using (bucket_id = 'shop-photos' and public.is_admin());
