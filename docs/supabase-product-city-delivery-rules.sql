-- Optional, additive city-delivery controls for Riq Store products and offers.
-- Review and run ONCE in Supabase SQL Editor only when the admin is ready.
-- It does NOT delete, truncate, reset, or update existing products, offers,
-- orders, sales, invoices, payments, policies, or triggers.

create table if not exists public.product_city_delivery_rules (
  product_id text not null references public.products(id) on delete restrict,
  city_id text not null check (city_id in ('riyadh', 'dammam', 'al-ahsa', 'jeddah', 'makkah', 'madinah')),
  is_available boolean not null default false,
  delivery_mode text not null default 'paid' check (delivery_mode in ('free', 'paid')),
  delivery_fee numeric(10, 2) check (delivery_fee is null or delivery_fee >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (product_id, city_id)
);

create index if not exists product_city_delivery_rules_city_idx
  on public.product_city_delivery_rules (city_id, is_available);

alter table public.product_city_delivery_rules enable row level security;

-- Table permissions are deliberately narrow; RLS policies below still decide
-- which rows can be read or changed. There is intentionally no DELETE grant.
grant select on table public.product_city_delivery_rules to anon, authenticated;
grant insert, update on table public.product_city_delivery_rules to authenticated;

-- Policies are only created when the exact name does not already exist.
-- Existing access controls are never dropped, replaced, or changed by this file.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_city_delivery_rules'
      and policyname = 'Anyone can read published product city delivery rules'
  ) then
    create policy "Anyone can read published product city delivery rules"
    on public.product_city_delivery_rules
    for select
    to anon, authenticated
    using (
      exists (
        select 1 from public.products
        where public.products.id = product_city_delivery_rules.product_id
          and (public.products.is_published = true or public.is_product_admin())
      )
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_city_delivery_rules'
      and policyname = 'Product admins can insert city delivery rules'
  ) then
    create policy "Product admins can insert city delivery rules"
    on public.product_city_delivery_rules
    for insert
    to authenticated
    with check (public.is_product_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_city_delivery_rules'
      and policyname = 'Product admins can update city delivery rules'
  ) then
    create policy "Product admins can update city delivery rules"
    on public.product_city_delivery_rules
    for update
    to authenticated
    using (public.is_product_admin())
    with check (public.is_product_admin());
  end if;
end;
$$;

-- Intentionally no UPDATE timestamp trigger and no DELETE policy: this remains
-- a strictly additive setup. Administrators disable a city using is_available.

-- Make the new table visible to the Supabase REST API immediately.
notify pgrst, 'reload schema';
