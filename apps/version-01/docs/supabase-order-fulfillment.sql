-- Optional additive setup. Review before running. No existing order is changed.
-- Requires the existing public.is_product_admin() helper.
begin;
create table if not exists public.order_fulfillment (
  order_id uuid primary key references public.orders(id),
  status text not null check (status in ('pending', 'delivered', 'cancelled')),
  updated_at timestamptz not null default now(),
  updated_by uuid not null default auth.uid() references auth.users(id)
);
alter table public.order_fulfillment enable row level security;
create or replace function public.stamp_order_fulfillment()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_product_admin() then
    raise exception 'Admin access required';
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'stamp_order_fulfillment_change' and tgrelid = 'public.order_fulfillment'::regclass) then
    create trigger stamp_order_fulfillment_change before insert or update on public.order_fulfillment for each row execute function public.stamp_order_fulfillment();
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_fulfillment' and policyname='Admins read fulfillment') then
    create policy "Admins read fulfillment" on public.order_fulfillment for select to authenticated using (public.is_product_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_fulfillment' and policyname='Admins insert fulfillment') then
    create policy "Admins insert fulfillment" on public.order_fulfillment for insert to authenticated with check (public.is_product_admin() and updated_by=auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_fulfillment' and policyname='Admins update fulfillment') then
    create policy "Admins update fulfillment" on public.order_fulfillment for update to authenticated using (public.is_product_admin()) with check (public.is_product_admin() and updated_by=auth.uid());
  end if;
end $$;
revoke all on public.order_fulfillment from anon;
grant select, insert, update on public.order_fulfillment to authenticated;
commit;
