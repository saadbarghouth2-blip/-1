-- Riq Store products admin setup
-- Run this once in the Supabase SQL editor for the project used by VITE_SUPABASE_URL.

create table if not exists public.product_admins (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint product_admins_email_lowercase check (email = lower(email))
);

insert into public.product_admins (email)
values ('saadsaad50begiseralex6@gmail.com')
on conflict (email) do nothing;

create table if not exists public.products (
  id text primary key,
  brand_id text not null,
  brand_en text not null,
  brand_ar text not null,
  name_en text not null,
  name_ar text not null,
  category text not null check (category in ('small', 'medium', 'large', 'gallon', 'glass', 'offer')),
  catalog_group text not null check (catalog_group in ('200ml', '330ml', 'over-330ml')),
  size text not null,
  quantity integer not null check (quantity > 0),
  price numeric(10, 2),
  original_price numeric(10, 2),
  pricing_mode text not null default 'fixed' check (pricing_mode in ('fixed', 'quote')),
  is_purchasable boolean not null default true,
  image_url text,
  description_en text not null default '',
  description_ar text not null default '',
  in_stock boolean not null default true,
  is_published boolean not null default true,
  catalog_order integer not null default 0,
  image_type text default 'case' check (image_type in ('case', 'offer', 'bottle', 'gallon')),
  image_fit text default 'balanced' check (image_fit in ('relaxed', 'balanced', 'tight', 'portrait')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_public_catalog_idx
  on public.products (is_published, catalog_group, catalog_order);

create or replace function public.is_product_admin()
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.product_admins
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function public.touch_products_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_touch_updated_at on public.products;
create trigger products_touch_updated_at
before update on public.products
for each row
execute function public.touch_products_updated_at();

alter table public.product_admins enable row level security;
alter table public.products enable row level security;

drop policy if exists "Product admins can read their admin row" on public.product_admins;
create policy "Product admins can read their admin row"
on public.product_admins
for select
to authenticated
using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "Anyone can read published products" on public.products;
create policy "Anyone can read published products"
on public.products
for select
to anon, authenticated
using (is_published = true or public.is_product_admin());

drop policy if exists "Product admins can insert products" on public.products;
create policy "Product admins can insert products"
on public.products
for insert
to authenticated
with check (public.is_product_admin());

drop policy if exists "Product admins can update products" on public.products;
create policy "Product admins can update products"
on public.products
for update
to authenticated
using (public.is_product_admin())
with check (public.is_product_admin());

drop policy if exists "Product admins can delete products" on public.products;
create policy "Product admins can delete products"
on public.products
for delete
to authenticated
using (public.is_product_admin());

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Anyone can read product images" on storage.objects;
create policy "Anyone can read product images"
on storage.objects
for select
to anon, authenticated
using (bucket_id = 'product-images');

drop policy if exists "Product admins can upload product images" on storage.objects;
create policy "Product admins can upload product images"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'product-images' and public.is_product_admin());

drop policy if exists "Product admins can update product images" on storage.objects;
create policy "Product admins can update product images"
on storage.objects
for update
to authenticated
using (bucket_id = 'product-images' and public.is_product_admin())
with check (bucket_id = 'product-images' and public.is_product_admin());

drop policy if exists "Product admins can delete product images" on storage.objects;
create policy "Product admins can delete product images"
on storage.objects
for delete
to authenticated
using (bucket_id = 'product-images' and public.is_product_admin());

do $$
begin
  if to_regclass('public.orders') is not null then
    execute 'drop policy if exists "Product admins can read all orders" on public.orders';
    execute 'create policy "Product admins can read all orders" on public.orders for select to authenticated using (public.is_product_admin())';
  end if;

  if to_regclass('public.order_items') is not null then
    execute 'drop policy if exists "Product admins can read all order items" on public.order_items';
    execute 'create policy "Product admins can read all order items" on public.order_items for select to authenticated using (public.is_product_admin())';
  end if;
end $$;

insert into public.products (
  id,
  brand_id,
  brand_en,
  brand_ar,
  name_en,
  name_ar,
  category,
  catalog_group,
  size,
  quantity,
  price,
  original_price,
  pricing_mode,
  is_purchasable,
  image_url,
  description_en,
  description_ar,
  in_stock,
  is_published,
  catalog_order,
  image_type,
  image_fit
)
values
  (
    'ava-200-24',
    'ava',
    'Ava',
    'Ø§ÙØ§',
    'Ava 200ml - 24 Bottles',
    'Ø§ÙØ§ 200 Ù…Ù„ 24 Ø­Ø¨Ø©',
    'small',
    '200ml',
    '200ml',
    24,
    '/images/offers/fly-campaign.jpeg',
    null,
    'quote',
    false,
    '/images/new/Ø§ÙØ§ 200 Ù…Ù„ÙŠ.png',
    'Ava 200ml water pack with 24 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø§ÙØ§ 200 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 24 Ø­Ø¨Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    46,
    'case',
    'balanced'
  ),
  (
    'oubi-1.5l-12',
    'oubi',
    'Oubi',
    'Ø§ÙˆØ¨ÙŠ',
    'Oubi 1.5L - 12 Bottles',
    'Ø§ÙˆØ¨ÙŠ 1.5 Ù„ØªØ± 12 Ù‚Ø§Ø±ÙˆØ±Ø©',
    'large',
    'over-330ml',
    '1.5L',
    12,
    null,
    null,
    'quote',
    false,
    '/images/new/Ø§ÙˆØ¨ÙŠ 1.5 Ù„ØªØ±.png',
    'Oubi 1.5L water carton with 12 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø§ÙˆØ¨ÙŠ 1.5 Ù„ØªØ± Ø¨Ø¹Ø¯Ø¯ 12 Ù‚Ø§Ø±ÙˆØ±Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    47,
    'case',
    'tight'
  ),
  (
    'oubi-real-600-28',
    'oubi',
    'Oubi',
    'Ø§ÙˆØ¨ÙŠ',
    'Oubi Real 600ml - 28 Bottles',
    'Ø§ÙˆØ¨ÙŠ Ø±ÙŠØ§Ù„ 600 Ù…Ù„ 28 Ù‚Ø§Ø±ÙˆØ±Ø©',
    'medium',
    'over-330ml',
    '600ml',
    28,
    null,
    null,
    'quote',
    false,
    '/images/new/Ø§ÙˆØ¨ÙŠ Ø±ÙŠØ§Ù„ 600 Ù…Ù„.png',
    'Oubi Real 600ml carton with 28 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø§ÙˆØ¨ÙŠ Ø±ÙŠØ§Ù„ 600 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 28 Ù‚Ø§Ø±ÙˆØ±Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    48,
    'case',
    'balanced'
  ),
  (
    'berain-600-28-new',
    'berain',
    'Berain',
    'Ø¨ÙŠØ±ÙŠÙ†',
    'Berain 600ml - 28 Bottles',
    'Ø¨ÙŠØ±ÙŠÙ† 600 Ù…Ù„ 28 Ù‚Ø§Ø±ÙˆØ±Ø©',
    'medium',
    'over-330ml',
    '600ml',
    28,
    null,
    null,
    'quote',
    false,
    '/images/new/Ø¨ÙŠØ±ÙŠÙ† 600 Ù…Ù„ÙŠ_.png',
    'Berain 600ml carton with 28 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø¨ÙŠØ±ÙŠÙ† 600 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 28 Ù‚Ø§Ø±ÙˆØ±Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    49,
    'case',
    'balanced'
  ),
  (
    'rode-200-48',
    'rode',
    'Rode Water',
    'Ø±ÙˆØ¯',
    'Rode Water 200ml - 48 Bottles',
    'Ø±ÙˆØ¯ 200 Ù…Ù„ 48 Ø­Ø¨Ø©',
    'small',
    '200ml',
    '200ml',
    48,
    null,
    null,
    'quote',
    false,
    '/images/new/Ø±ÙˆØ¯ 200 Ù…Ù„ÙŠ.png',
    'Rode Water 200ml carton with 48 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø±ÙˆØ¯ 200 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 48 Ø­Ø¨Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    50,
    'case',
    'balanced'
  ),
  (
    'rode-330-40',
    'rode',
    'Rode Water',
    'Ø±ÙˆØ¯',
    'Rode Water 330ml - 40 Bottles',
    'Ø±ÙˆØ¯ 330 Ù…Ù„ 40 Ø­Ø¨Ø©',
    'small',
    '330ml',
    '330ml',
    40,
    null,
    null,
    'quote',
    false,
    '/images/new/Ø±ÙˆØ¯ 330 Ù…Ù„ÙŠ.png',
    'Rode Water 330ml carton with 40 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø±ÙˆØ¯ 330 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 40 Ø­Ø¨Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    51,
    'case',
    'balanced'
  ),
  (
    'rode-600-24',
    'rode',
    'Rode Water',
    'Ø±ÙˆØ¯',
    'Rode Water 600ml - 24 Bottles',
    'Ø±ÙˆØ¯ 600 Ù…Ù„ 24 Ù‚Ø§Ø±ÙˆØ±Ø©',
    'medium',
    'over-330ml',
    '600ml',
    24,
    null,
    null,
    'quote',
    false,
    '/images/new/Ø±ÙˆØ¯ 600 Ù…Ù„ÙŠ_.png',
    'Rode Water 600ml carton with 24 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø±ÙˆØ¯ 600 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 24 Ù‚Ø§Ø±ÙˆØ±Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    52,
    'case',
    'balanced'
  ),
  (
    'sky-330-40-new',
    'sky',
    'Sky',
    'Ø³ÙƒØ§ÙŠ',
    'Sky 330ml - 40 Bottles',
    'Ø³ÙƒØ§ÙŠ 330 Ù…Ù„ 40 Ø­Ø¨Ø©',
    'small',
    '330ml',
    '330ml',
    40,
    null,
    null,
    'quote',
    false,
    '/images/new/Ø³ÙƒØ§ÙŠ 330 Ù…Ù„ÙŠ_.png',
    'Sky 330ml water carton with 40 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ Ø³ÙƒØ§ÙŠ 330 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 40 Ø­Ø¨Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    53,
    'case',
    'balanced'
  ),
  (
    'safa-5l-4',
    'safa',
    'Safa',
    'ØµÙØ§',
    'Safa Makkah 5L - 4 Bottles',
    'ØµÙØ§ Ù…ÙƒØ© 5 Ù„ØªØ± 4 Ø¹Ø¨ÙˆØ§Øª',
    'gallon',
    'over-330ml',
    '5L',
    4,
    null,
    null,
    'quote',
    false,
    '/images/new/ØµÙØ§ 5 Ù„ØªØ±.png',
    'Safa Makkah 5L carton with 4 large bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ ØµÙØ§ Ù…ÙƒØ© 5 Ù„ØªØ± Ø¨Ø¹Ø¯Ø¯ 4 Ø¹Ø¨ÙˆØ§Øª. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    54,
    'gallon',
    'tight'
  ),
  (
    'view-200-48',
    'view',
    'View',
    'ÙÙŠÙˆ',
    'View 200ml - 48 Bottles',
    'ÙÙŠÙˆ 200 Ù…Ù„ 48 Ø­Ø¨Ø©',
    'small',
    '200ml',
    '200ml',
    48,
    null,
    null,
    'quote',
    false,
    '/images/new/ÙÙŠÙˆ 200 Ù…Ù„ÙŠ_.png',
    'View 200ml water carton with 48 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ ÙÙŠÙˆ 200 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 48 Ø­Ø¨Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    55,
    'case',
    'balanced'
  ),
  (
    'view-330-40',
    'view',
    'View',
    'ÙÙŠÙˆ',
    'View 330ml - 40 Bottles',
    'ÙÙŠÙˆ 330 Ù…Ù„ 40 Ø­Ø¨Ø©',
    'small',
    '330ml',
    '330ml',
    40,
    null,
    null,
    'quote',
    false,
    '/images/new/ÙÙŠÙˆ 330 Ù…Ù„ÙŠ_.png',
    'View 330ml water carton with 40 bottles. Ask us for the current price on WhatsApp.',
    'ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ ÙÙŠÙˆ 330 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 40 Ø­Ø¨Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    56,
    'case',
    'balanced'
  ),
  (
    'marina-5l-1',
    'marina',
    'Marina',
    'Ù…Ø§Ø±ÙŠÙ†Ø§',
    'Marina 5L - 1 Bottle',
    'Ù…Ø§Ø±ÙŠÙ†Ø§ 5 Ù„ØªØ± Ø¹Ø¨ÙˆØ© ÙˆØ§Ø­Ø¯Ø©',
    'gallon',
    'over-330ml',
    '5L',
    1,
    null,
    null,
    'quote',
    false,
    '/images/new/Ù…Ø§Ø±ÙŠÙ†Ø§ 5 Ù„ØªØ±_.png',
    'Marina 5L large water bottle. Ask us for the current price on WhatsApp.',
    'Ø¹Ø¨ÙˆØ© Ù…ÙŠØ§Ù‡ Ù…Ø§Ø±ÙŠÙ†Ø§ 5 Ù„ØªØ±. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    57,
    'gallon',
    'portrait'
  ),
  (
    'nova-5l-1',
    'nova',
    'Nova',
    'Ù†ÙˆÙØ§',
    'Nova 5L - 1 Bottle',
    'Ù†ÙˆÙØ§ 5 Ù„ØªØ± Ø¹Ø¨ÙˆØ© ÙˆØ§Ø­Ø¯Ø©',
    'gallon',
    'over-330ml',
    '5L',
    1,
    null,
    null,
    'quote',
    false,
    '/images/new/Ù†ÙˆÙØ§ 5 Ù„ØªØ±_.png',
    'Nova 5L large water bottle. Ask us for the current price on WhatsApp.',
    'Ø¹Ø¨ÙˆØ© Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ 5 Ù„ØªØ±. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    58,
    'gallon',
    'portrait'
  ),
  (
    'nova-12l-1',
    'nova',
    'Nova',
    'Ù†ÙˆÙØ§',
    'Nova 12L - 1 Bottle',
    'Ù†ÙˆÙØ§ 12 Ù„ØªØ± Ø¹Ø¨ÙˆØ© ÙˆØ§Ø­Ø¯Ø©',
    'gallon',
    'over-330ml',
    '12L',
    1,
    null,
    null,
    'quote',
    false,
    '/images/new/Ù†ÙˆÙØ§ 12 Ù„ØªØ±.png',
    'Nova 12L large water bottle. Ask us for the current price on WhatsApp.',
    'Ø¹Ø¨ÙˆØ© Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ 12 Ù„ØªØ±. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    59,
    'gallon',
    'tight'
  ),
  (
    'nova-glass-250-24',
    'nova',
    'Nova',
    'Ù†ÙˆÙØ§',
    'Nova Glass 250ml - 24 Bottles',
    'Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ 250 Ù…Ù„ 24 Ø²Ø¬Ø§Ø¬Ø©',
    'glass',
    '200ml',
    '250ml',
    24,
    null,
    null,
    'quote',
    false,
    '/images/new/Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ 250 Ù…Ù„ÙŠ_.png',
    'Nova still water in 250ml glass bottles, 24 bottles per carton. Ask us for the current price on WhatsApp.',
    'Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ØºÙŠØ± ÙÙˆØ§Ø±Ø© 250 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 24 Ø²Ø¬Ø§Ø¬Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    60,
    'bottle',
    'tight'
  ),
  (
    'nova-glass-750-12',
    'nova',
    'Nova',
    'Ù†ÙˆÙØ§',
    'Nova Glass 750ml - 12 Bottles',
    'Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ 750 Ù…Ù„ 12 Ø²Ø¬Ø§Ø¬Ø©',
    'glass',
    'over-330ml',
    '750ml',
    12,
    null,
    null,
    'quote',
    false,
    '/images/new/Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ 750 Ù…Ù„ÙŠ_.png',
    'Nova still water in 750ml glass bottles, 12 bottles per carton. Ask us for the current price on WhatsApp.',
    'Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ØºÙŠØ± ÙÙˆØ§Ø±Ø© 750 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 12 Ø²Ø¬Ø§Ø¬Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    61,
    'bottle',
    'tight'
  ),
  (
    'nova-sparkling-glass-250-24',
    'nova',
    'Nova',
    'Ù†ÙˆÙØ§',
    'Nova Sparkling Glass 250ml - 24 Bottles',
    'Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ÙÙˆØ§Ø±Ø© 250 Ù…Ù„ 24 Ø²Ø¬Ø§Ø¬Ø©',
    'glass',
    '200ml',
    '250ml',
    24,
    null,
    null,
    'quote',
    false,
    '/images/new/Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ÙÙˆØ§Ø±Ø© 250 Ù…Ù„.png',
    'Nova sparkling water in 250ml glass bottles, 24 bottles per carton. Ask us for the current price on WhatsApp.',
    'Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ÙÙˆØ§Ø±Ø© 250 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 24 Ø²Ø¬Ø§Ø¬Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    62,
    'bottle',
    'tight'
  ),
  (
    'nova-sparkling-glass-750-12',
    'nova',
    'Nova',
    'Ù†ÙˆÙØ§',
    'Nova Sparkling Glass 750ml - 12 Bottles',
    'Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ÙÙˆØ§Ø±Ø© 750 Ù…Ù„ 12 Ø²Ø¬Ø§Ø¬Ø©',
    'glass',
    'over-330ml',
    '750ml',
    12,
    null,
    null,
    'quote',
    false,
    '/images/new/Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ÙÙˆØ§Ø±Ø© 750 Ù…Ù„.png',
    'Nova sparkling water in 750ml glass bottles, 12 bottles per carton. Ask us for the current price on WhatsApp.',
    'Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ Ø²Ø¬Ø§Ø¬ ÙÙˆØ§Ø±Ø© 750 Ù…Ù„ Ø¨Ø¹Ø¯Ø¯ 12 Ø²Ø¬Ø§Ø¬Ø©. Ø§Ù„Ø³Ø¹Ø± Ù…ØªØ§Ø­ Ø¹Ù†Ø¯ Ø§Ù„Ø·Ù„Ø¨ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨.',
    true,
    true,
    63,
    'bottle',
    'tight'
  ),
  (
    'offer-nova-330-15-plus-5',
    'nova',
    'Nova',
    'Ù†ÙˆÙØ§',
    'Nova 330ml 15 + 5 Cartons Offer',
    'Ø¹Ø±Ø¶ Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ 330 Ù…Ù„ 15 + 5 ÙƒØ±Ø§ØªÙŠÙ†',
    'offer',
    '330ml',
    '330ml',
    20,
    350.00,
    467.00,
    'fixed',
    true,
    '/images/offers/nova-campaign.png',
    'Special Nova 330ml offer: buy 15 cartons and get 5 cartons free, with free delivery in Riyadh for SAR 350 only.',
    'Ø¹Ø±Ø¶ Ù…Ù…ÙŠØ² Ø¹Ù„Ù‰ Ù…ÙŠØ§Ù‡ Ù†ÙˆÙØ§ 330 Ù…Ù„: Ø§Ø´ØªØ± 15 ÙƒØ±ØªÙˆÙ† ÙˆØ§Ø­ØµÙ„ Ø¹Ù„Ù‰ 5 ÙƒØ±Ø§ØªÙŠÙ† Ù…Ø¬Ø§Ù†Ø§ØŒ Ø´Ø§Ù…Ù„ Ø§Ù„ØªÙˆØµÙŠÙ„ Ø§Ù„Ù…Ø¬Ø§Ù†ÙŠ Ø¯Ø§Ø®Ù„ Ø§Ù„Ø±ÙŠØ§Ø¶ Ø¨Ø³Ø¹Ø± 350 Ø±ÙŠØ§Ù„ ÙÙ‚Ø·.',
    true,
    true,
    0,
    'offer',
    'balanced'
  ),
  (
    'offer-fly-15-plus-5',
    'fly',
    'Fly Water',
    'ÙÙ„Ø§ÙŠ',
    'Fly Water 15 + 5 Cartons Offer',
    'Ø¹Ø±Ø¶ Ù…ÙŠØ§Ù‡ ÙÙ„Ø§ÙŠ 15 + 5 ÙƒØ±Ø§ØªÙŠÙ†',
    'offer',
    '200ml',
    '200ml / 330ml',
    20,
    195.00,
    260.00,
    'fixed',
    true,
    null,
    'Buy 15 Fly Water cartons and get 5 cartons free. Available in 200ml x48 bottles or 330ml x40 bottles for SAR 195 including VAT and delivery in Riyadh.',
    'Ø§Ø´ØªØ± 15 ÙƒØ±ØªÙˆÙ† Ù…ÙŠØ§Ù‡ ÙÙ„Ø§ÙŠ ÙˆØ§Ø­ØµÙ„ Ø¹Ù„Ù‰ 5 ÙƒØ±Ø§ØªÙŠÙ† Ù…Ø¬Ø§Ù†Ø§. Ù…ØªÙˆÙØ± 200 Ù…Ù„ 48 Ø¹Ø¨ÙˆØ© Ø£Ùˆ 330 Ù…Ù„ 40 Ø¹Ø¨ÙˆØ© Ø¨Ø³Ø¹Ø± 195 Ø±ÙŠØ§Ù„ Ø´Ø§Ù…Ù„ Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© ÙˆØ§Ù„ØªÙˆØµÙŠÙ„ Ø¯Ø§Ø®Ù„ Ø§Ù„Ø±ÙŠØ§Ø¶.',
    true,
    true,
    1,
    'offer',
    'balanced'
  ),
  (
    'offer-fly-330-15-plus-5',
    'fly',
    'Fly Water',
    'فلاي',
    'Fly Water 330ml 15 + 5 Cartons Offer',
    'عرض مياه فلاي 330 مل 15 + 5 كراتين',
    'offer',
    '330ml',
    '330ml',
    20,
    195.00,
    260.00,
    'fixed',
    true,
    null,
    'Buy 15 Fly Water 330ml cartons and get 5 cartons free for SAR 195 including VAT and delivery in Riyadh.',
    'اشتر 15 كرتون مياه فلاي 330 مل واحصل على 5 كراتين مجانا بسعر 195 ريال شامل الضريبة والتوصيل داخل الرياض.',
    true,
    true,
    2,
    'offer',
    'balanced'
  )`r`non conflict (id) do update set
  brand_id = excluded.brand_id,
  brand_en = excluded.brand_en,
  brand_ar = excluded.brand_ar,
  name_en = excluded.name_en,
  name_ar = excluded.name_ar,
  category = excluded.category,
  catalog_group = excluded.catalog_group,
  size = excluded.size,
  quantity = excluded.quantity,
  price = excluded.price,
  original_price = excluded.original_price,
  pricing_mode = excluded.pricing_mode,
  is_purchasable = excluded.is_purchasable,
  image_url = excluded.image_url,
  description_en = excluded.description_en,
  description_ar = excluded.description_ar,
  in_stock = excluded.in_stock,
  is_published = excluded.is_published,
  catalog_order = excluded.catalog_order,
  image_type = excluded.image_type,
  image_fit = excluded.image_fit;


