-- Run AFTER 001_schema.sql. Adds: parts catalog, bench list, retailer list, new item model, matrix view.
create extension if not exists pg_trgm with schema extensions;

-- ===== Shop phone number is the unique identity of a shop =====
create unique index if not exists shops_phone_unique on public.shops (phone) where phone is not null;

-- ===== Parts catalog (bulk uploaded + auto-grown) =====
create table public.catalog_parts (
  id uuid primary key default gen_random_uuid(),
  part_number text not null,
  part_key text not null unique,
  oem_number text, stamping_number text, name text, description text,
  vehicle_models text, pump_model text, price numeric,
  category text, brand text, related_part text, kit_used_in text,
  search_text text,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.catalog_before() returns trigger language plpgsql as $$
begin
  new.part_number := trim(new.part_number);
  new.part_key := lower(regexp_replace(new.part_number, '\s+', '', 'g'));
  new.search_text := lower(concat_ws(' ', new.part_number, new.oem_number, new.stamping_number, new.name, new.description,
    regexp_replace(new.part_number, '[^a-zA-Z0-9]', '', 'g'),
    regexp_replace(coalesce(new.oem_number, ''), '[^a-zA-Z0-9]', '', 'g'),
    regexp_replace(coalesce(new.stamping_number, ''), '[^a-zA-Z0-9]', '', 'g')));
  new.updated_at := now();
  return new;
end $$;
create trigger catalog_before_trg before insert or update on public.catalog_parts
  for each row execute function public.catalog_before();
create index catalog_search_trgm on public.catalog_parts using gin (search_text extensions.gin_trgm_ops);

-- ===== Test bench list =====
create table public.bench_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null, model text,
  created_at timestamptz not null default now()
);
create unique index bench_catalog_uq on public.bench_catalog (lower(name), lower(coalesce(model, '')));

-- ===== Retailer / supplier list =====
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  person_name text, shop_name text, phone text,
  created_at timestamptz not null default now()
);

-- ===== New item model (replaces product_entries) =====
alter table public.product_entries rename to product_entries_legacy;
create table public.shop_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  working_type text not null default 'diesel' check (working_type in ('diesel','other')),
  origin text not null default 'standard' check (origin in ('standard','china')),
  category text not null,            -- Injector | Nozzle | Plunger | Delivery Valve | KIT | Others
  sub_type text,                     -- used by Others
  part_number text, oem_number text, stamping_number text, brand text, name text, description text,
  vehicle_models text,
  related_part text,                 -- plunger: delivery valve used; delivery valve: plunger used
  kit_used_in text[] not null default '{}',
  photo_path text,
  buy_price numeric,
  supplier_person text, supplier_shop text, supplier_phone text,
  will_buy boolean not null default false,
  asking_price numeric,
  movement text check (movement in ('fast','slow')),
  monthly_sales numeric,
  ref_photos text[] not null default '{}',
  notes text,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.shop_items (shop_id);
create index on public.shop_items (lower(regexp_replace(coalesce(part_number, ''), '\s+', '', 'g')));

-- ===== RLS =====
alter table public.catalog_parts enable row level security;
alter table public.bench_catalog enable row level security;
alter table public.suppliers enable row level security;
alter table public.shop_items enable row level security;
alter table public.product_entries_legacy enable row level security;

do $$
declare t text;
begin
  foreach t in array array['catalog_parts','bench_catalog','suppliers'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member())', t || '_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t || '_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_del', t);
  end loop;
end $$;
create policy shop_items_all on public.shop_items for all to authenticated using (public.is_member()) with check (public.is_member());

-- ===== Merge RPCs: any team member can ADD records (never overwrite / delete) =====
create or replace function public.catalog_merge(rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare r jsonb; n int := 0; k text;
begin
  if not public.is_member() then raise exception 'not allowed'; end if;
  for r in select * from jsonb_array_elements(rows) loop
    k := lower(regexp_replace(coalesce(r->>'part_number', ''), '\s+', '', 'g'));
    if k = '' then continue; end if;
    insert into public.catalog_parts as c
      (part_number, part_key, oem_number, stamping_number, name, description, vehicle_models, category, brand, related_part, kit_used_in, source)
    values (trim(r->>'part_number'), k, nullif(trim(r->>'oem_number'), ''), nullif(trim(r->>'stamping_number'), ''),
            nullif(trim(r->>'name'), ''), nullif(trim(r->>'description'), ''), nullif(trim(r->>'vehicle_models'), ''),
            nullif(trim(r->>'category'), ''), nullif(trim(r->>'brand'), ''), nullif(trim(r->>'related_part'), ''),
            nullif(trim(r->>'kit_used_in'), ''), 'manual')
    on conflict (part_key) do update set
      oem_number      = coalesce(nullif(c.oem_number, ''), excluded.oem_number),
      stamping_number = coalesce(nullif(c.stamping_number, ''), excluded.stamping_number),
      name            = coalesce(nullif(c.name, ''), excluded.name),
      description     = coalesce(nullif(c.description, ''), excluded.description),
      category        = coalesce(nullif(c.category, ''), excluded.category),
      brand           = coalesce(nullif(c.brand, ''), excluded.brand),
      related_part    = coalesce(nullif(c.related_part, ''), excluded.related_part),
      kit_used_in     = coalesce(nullif(c.kit_used_in, ''), excluded.kit_used_in),
      vehicle_models  = case
        when coalesce(excluded.vehicle_models, '') = '' then c.vehicle_models
        when coalesce(c.vehicle_models, '') = '' then excluded.vehicle_models
        when position(lower(excluded.vehicle_models) in lower(c.vehicle_models)) > 0 then c.vehicle_models
        else c.vehicle_models || ', ' || excluded.vehicle_models end;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.bench_merge(rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare cnt int;
begin
  if not public.is_member() then raise exception 'not allowed'; end if;
  insert into public.bench_catalog (name, model)
  select distinct on (lower(x.n), lower(coalesce(x.m, ''))) x.n, x.m
  from (select nullif(trim(r->>'name'), '') n, nullif(trim(r->>'model'), '') m from jsonb_array_elements(rows) r) x
  where x.n is not null and not exists (
    select 1 from public.bench_catalog b where lower(b.name) = lower(x.n) and lower(coalesce(b.model, '')) = lower(coalesce(x.m, '')));
  get diagnostics cnt = row_count;
  return cnt;
end $$;

create or replace function public.supplier_merge(rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare cnt int;
begin
  if not public.is_member() then raise exception 'not allowed'; end if;
  insert into public.suppliers (person_name, shop_name, phone)
  select distinct on (lower(coalesce(x.p, '')), lower(coalesce(x.s, '')), coalesce(x.ph, '')) x.p, x.s, x.ph
  from (select nullif(trim(r->>'person_name'), '') p, nullif(trim(r->>'shop_name'), '') s, nullif(trim(r->>'phone'), '') ph
        from jsonb_array_elements(rows) r) x
  where (x.p is not null or x.s is not null) and not exists (
    select 1 from public.suppliers t
    where lower(coalesce(t.person_name, '')) = lower(coalesce(x.p, ''))
      and lower(coalesce(t.shop_name, '')) = lower(coalesce(x.s, ''))
      and coalesce(t.phone, '') = coalesce(x.ph, ''));
  get diagnostics cnt = row_count;
  return cnt;
end $$;

-- ===== Demand matrix: one row per part number across ALL shops =====
create or replace view public.part_matrix with (security_invoker = true) as
with req as (
  select lower(regexp_replace(part_no, '\s+', '', 'g')) k, count(distinct shop_id) c
  from public.required_parts where coalesce(trim(part_no), '') <> '' group by 1
)
select m.*, coalesce(req.c, 0) as required_shops
from (
  select lower(regexp_replace(part_number, '\s+', '', 'g')) as part_key,
         max(part_number) as part_number,
         max(category) as category,
         max(coalesce(brand, '')) as brand,
         max(coalesce(name, '')) as name,
         count(distinct shop_id) as shops_count,
         count(*) as entries,
         count(distinct shop_id) filter (where will_buy) as will_buy_shops,
         count(*) filter (where movement = 'fast') as fast_count,
         count(*) filter (where movement = 'slow') as slow_count,
         coalesce(sum(monthly_sales), 0) as monthly_sales_total,
         avg(buy_price) as avg_buy_price,
         avg(asking_price) as avg_asking_price
  from public.shop_items
  where coalesce(trim(part_number), '') <> ''
  group by 1
) m left join req on req.k = m.part_key;
