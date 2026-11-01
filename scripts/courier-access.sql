-- Courier access: couriers can read orders/order items and change ONLY the order status
-- (Pending, Shipped, Delivered). Everything else (products management, coupons, settings,
-- analytics) stays admin-only through the existing policies.

create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role::text from public.profiles where id = auth.uid()
$$;

revoke all on function public.current_staff_role() from public;
grant execute on function public.current_staff_role() to authenticated;

drop policy if exists "Couriers read orders" on public.orders;
create policy "Couriers read orders" on public.orders
  for select to authenticated
  using (public.current_staff_role() = 'courier');

drop policy if exists "Couriers read order items" on public.order_items;
create policy "Couriers read order items" on public.order_items
  for select to authenticated
  using (public.current_staff_role() = 'courier');

drop policy if exists "Couriers read products" on public.products;
create policy "Couriers read products" on public.products
  for select to authenticated
  using (public.current_staff_role() = 'courier');

drop policy if exists "Couriers update order status" on public.orders;
create policy "Couriers update order status" on public.orders
  for update to authenticated
  using (public.current_staff_role() = 'courier')
  with check (public.current_staff_role() = 'courier' and status in ('Pending', 'Shipped', 'Delivered'));

-- RLS cannot restrict columns, so a trigger blocks couriers from editing anything except status.
create or replace function public.enforce_courier_order_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_staff_role() = 'courier'
     and (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
    raise exception 'Couriers can only update the order status' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_courier_order_update on public.orders;
create trigger enforce_courier_order_update
  before update on public.orders
  for each row execute function public.enforce_courier_order_update();
