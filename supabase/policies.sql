-- Taj Menna - Complete RLS Policies, Triggers & Grants
-- Run this file in Supabase SQL Editor AFTER running supabase/schema.sql

-- 1. Helper function to read current staff role safely (avoids RLS recursion)
create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public
as $$select coalesce( (select role from public.user_roles where user_id = auth.uid() and is_active = true limit 1), (select role::text from public.profiles where id = auth.uid() and is_active = true limit 1) )$$;

revoke all on function public.current_staff_role() from public;
grant execute on function public.current_staff_role() to authenticated;

-- 2. Profiles (Admin full read/update + User self read/update)
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Admins manage all profiles" on public.profiles;
create policy "Admins manage all profiles" on public.profiles
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');

-- 3. Customer Order History (Logged-in customers read their own orders)
drop policy if exists "Customers read own orders" on public.orders;
create policy "Customers read own orders" on public.orders
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Customers read own order items" on public.order_items;
create policy "Customers read own order items" on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.orders
      where orders.id = order_items.order_id
        and orders.user_id = auth.uid()
    )
  );

-- 4. Courier Access & Status-Only Trigger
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

create or replace function public.enforce_courier_order_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$ begin if public.current_staff_role() = 'courier' and (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then raise exception 'Couriers can only update the order status' using errcode = '42501'; end if; return new; end; $$;

drop trigger if exists enforce_courier_order_update on public.orders;
create trigger enforce_courier_order_update
  before update on public.orders
  for each row execute function public.enforce_courier_order_update();

-- 5. Cashier POS Access
drop policy if exists "Cashiers read POS products" on public.products;
create policy "Cashiers read POS products" on public.products
  for select to authenticated
  using (is_published = true and public.current_staff_role() = 'cashier');

drop policy if exists "Cashiers decrement POS stock" on public.products;
create policy "Cashiers decrement POS stock" on public.products
  for update to authenticated
  using (public.current_staff_role() = 'cashier')
  with check (stock >= 0);

drop policy if exists "Cashiers create POS orders" on public.orders;
create policy "Cashiers create POS orders" on public.orders
  for insert to authenticated
  with check (order_source = 'pos' and cashier_id = auth.uid() and public.current_staff_role() = 'cashier');

drop policy if exists "Cashiers read POS orders" on public.orders;
create policy "Cashiers read POS orders" on public.orders
  for select to authenticated
  using (order_source = 'pos' and public.current_staff_role() = 'cashier');

drop policy if exists "Cashiers create POS order items" on public.order_items;
create policy "Cashiers create POS order items" on public.order_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.orders
      where id = order_id
        and order_source = 'pos'
        and cashier_id = auth.uid()
    )
  );

drop policy if exists "Cashiers read POS order items" on public.order_items;
create policy "Cashiers read POS order items" on public.order_items
  for select to authenticated
  using (
    public.current_staff_role() = 'cashier'
    and exists (select 1 from public.orders where id = order_id and order_source = 'pos')
  );

drop policy if exists "Cashiers read POS settings" on public.store_settings;
create policy "Cashiers read POS settings" on public.store_settings
  for select to authenticated
  using (public.current_staff_role() = 'cashier');

-- 6. Order Returns & Return Items (Admin + Cashier)
drop policy if exists "Admins manage order returns" on public.order_returns;
create policy "Admins manage order returns" on public.order_returns
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');

drop policy if exists "Cashiers manage POS returns" on public.order_returns;
create policy "Cashiers manage POS returns" on public.order_returns
  for all to authenticated
  using (public.current_staff_role() = 'cashier')
  with check (public.current_staff_role() = 'cashier');

drop policy if exists "Admins manage order return items" on public.order_return_items;
create policy "Admins manage order return items" on public.order_return_items
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');

drop policy if exists "Cashiers manage POS return items" on public.order_return_items;
create policy "Cashiers manage POS return items" on public.order_return_items
  for all to authenticated
  using (public.current_staff_role() = 'cashier')
  with check (public.current_staff_role() = 'cashier');

-- 7. Notifications (Read/Update own + Admin manage all)
drop policy if exists "Admins read inventory logs" on public.inventory_logs;
create policy "Admins read inventory logs" on public.inventory_logs for select to authenticated using (public.current_staff_role() = 'admin');
drop policy if exists "Staff insert inventory logs" on public.inventory_logs;
create policy "Staff insert inventory logs" on public.inventory_logs for insert to authenticated with check (public.current_staff_role() in ('admin','cashier'));
grant select, insert on public.inventory_logs to authenticated;
drop policy if exists "Users read notifications" on public.notifications;
create policy "Users read notifications" on public.notifications
  for select to authenticated
  using (auth.uid() = user_id or public.current_staff_role() = 'admin');

drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications" on public.notifications
  for update to authenticated
  using (auth.uid() = user_id or public.current_staff_role() = 'admin');
drop policy if exists "Staff delete notifications" on public.notifications;
create policy "Staff delete notifications" on public.notifications for delete to authenticated
  using (auth.uid() = user_id or public.current_staff_role() in ('admin','employee'));
