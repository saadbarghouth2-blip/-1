-- PERMANENT ADMIN SALES RESET
-- Deletes every existing order and its dependent sales records.
-- It does NOT delete products, customers/auth users, product settings, or store configuration.
-- Run only in the intended Supabase project's SQL Editor.
-- The operation is atomic: if any statement fails, nothing is committed.

begin;

-- The app intentionally protects sales records from mutation. Remove only those
-- protections temporarily so this owner-approved reset can be completed.
drop trigger if exists invoice_events_prevent_mutation on public.invoice_events;
drop trigger if exists payment_events_prevent_mutation on public.payment_events;
drop trigger if exists order_items_prevent_mutation on public.order_items;
drop trigger if exists orders_prevent_mutation on public.orders;

-- Delete dependent records first because their foreign keys intentionally use RESTRICT.
delete from public.invoice_events;
delete from public.payment_events;
delete from public.order_items;
delete from public.orders;

-- Restore the append-only protections immediately for all new orders.
create trigger orders_prevent_mutation
before update or delete on public.orders
for each row execute function public.prevent_sales_mutation();

create trigger order_items_prevent_mutation
before update or delete on public.order_items
for each row execute function public.prevent_sales_mutation();

create trigger payment_events_prevent_mutation
before update or delete on public.payment_events
for each row execute function public.prevent_financial_event_mutation();

create trigger invoice_events_prevent_mutation
before update or delete on public.invoice_events
for each row execute function public.prevent_financial_event_mutation();

commit;

notify pgrst, 'reload schema';
