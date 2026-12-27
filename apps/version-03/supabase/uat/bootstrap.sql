-- RUN ONLY ON THE NEW EMPTY riq-payments-sandbox PROJECT.
-- No production records are copied. Refuses any existing store schema.
begin;
do $$ begin
  if to_regclass('public.orders') is not null or to_regclass('public.products') is not null
    or to_regclass('public.profiles') is not null or exists(select 1 from auth.users)
  then raise exception 'UAT bootstrap requires a new empty project. Stop: do not run on an existing store.';
  end if;
end $$;
create table public.riq_test_environment (
  name text primary key check(name='RIQ_SANDBOX_ONLY'),
  created_at timestamptz not null default now()
);
insert into public.riq_test_environment(name) values('RIQ_SANDBOX_ONLY');
alter table public.riq_test_environment enable row level security;
revoke all on public.riq_test_environment from anon,authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id), email text not null,
  full_name text, phone text, default_address text, default_lat double precision,
  default_lng double precision, locale text not null default 'ar',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.orders (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
  payment_reference text not null unique, source text not null default 'web_store',
  customer_name text not null, customer_phone text not null, customer_email text,
  customer_address text, customer_notes text, customer_lat double precision, customer_lng double precision,
  total_items integer not null check(total_items>0), subtotal numeric(12,2) not null,
  delivery_fee numeric(12,2) not null, discount numeric(12,2) not null default 0,
  final_total numeric(12,2) not null check(final_total>0),
  locale text not null default 'ar', payment_status text not null default 'unpaid',
  created_at timestamptz not null default now()
);
create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  product_id text not null, name text not null, quantity integer not null check(quantity>0),
  unit_price numeric(12,2) not null, line_total numeric(12,2) not null, image text,
  created_at timestamptz not null default now(), unique(order_id,product_id)
);
create table public.products (
  id text primary key, brand_id text not null, brand_en text not null, brand_ar text not null,
  name_en text not null, name_ar text not null, category text not null,
  catalog_group text not null, size text not null, quantity integer not null,
  price numeric(12,2), original_price numeric(12,2), pricing_mode text not null default 'fixed',
  is_purchasable boolean not null default true, image_url text,
  description_en text not null default '', description_ar text not null default '',
  in_stock boolean not null default true, is_published boolean not null default true,
  catalog_order integer not null default 0, image_type text default 'offer', image_fit text default 'balanced',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.product_city_delivery_rules (
  product_id text not null references public.products(id), city_id text not null,
  is_available boolean not null default true, delivery_mode text not null,
  delivery_fee numeric(12,2), primary key(product_id,city_id)
);
create table public.payment_events (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  provider text not null default 'ngenius', provider_event_id text not null unique,
  provider_payment_id text, status text not null check(status in('initiated','pending','paid','failed','cancelled','refunded')),
  amount numeric(12,2), currency text not null default 'SAR' check(currency='SAR'),
  is_live boolean not null default false check(is_live=false), created_at timestamptz not null default now()
);
create table public.invoice_events (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  payment_event_id uuid references public.payment_events(id), channel text not null default 'whatsapp',
  provider_message_id text unique, template_name text not null, status text not null,
  error_code text, created_at timestamptz not null default now(), unique(order_id,payment_event_id,template_name)
);
alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.products enable row level security;
alter table public.product_city_delivery_rules enable row level security;
alter table public.payment_events enable row level security;
alter table public.invoice_events enable row level security;
revoke all on public.profiles,public.orders,public.order_items,public.products,
  public.product_city_delivery_rules,public.payment_events,public.invoice_events from anon,authenticated;
grant select,insert,update on public.profiles to authenticated;
grant select,insert on public.orders,public.order_items to authenticated;
grant select on public.products,public.product_city_delivery_rules to anon,authenticated;
grant select on public.payment_events,public.invoice_events to authenticated;
grant all on public.profiles,public.orders,public.order_items,public.products,
  public.product_city_delivery_rules,public.payment_events,public.invoice_events,public.riq_test_environment to service_role;
create policy profiles_own_select on public.profiles for select to authenticated using(id=auth.uid());
create policy profiles_own_insert on public.profiles for insert to authenticated with check(id=auth.uid());
create policy profiles_own_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy orders_own_select on public.orders for select to authenticated using(user_id=auth.uid());
create policy orders_own_insert on public.orders for insert to authenticated with check(user_id=auth.uid());
create policy items_own_select on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid()));
create policy items_own_insert on public.order_items for insert to authenticated with check(exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid()));
create policy public_test_catalog on public.products for select to anon,authenticated using(is_published=true);
create policy public_test_delivery on public.product_city_delivery_rules for select to anon,authenticated using(true);
create policy payment_own_select on public.payment_events for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid()));
create policy invoice_own_select on public.invoice_events for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid()));
insert into public.products(id,brand_id,brand_en,brand_ar,name_en,name_ar,category,catalog_group,size,quantity,price,image_type)
values('offer-sandbox-uat','sandbox','Sandbox','اختبار فقط','Sandbox test offer — not for sale','عرض اختبار وهمي — غير مخصص للبيع','offer','330ml','330ml',50,1,'offer');
insert into public.product_city_delivery_rules(product_id,city_id,delivery_mode,delivery_fee)
values('offer-sandbox-uat','riyadh','free',0);
notify pgrst,'reload schema';
commit;
