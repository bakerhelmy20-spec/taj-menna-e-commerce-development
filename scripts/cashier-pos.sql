-- Taj Menna cashier/POS extension. Run after the base schema.
do $$ begin
  alter type public.user_role add value if not exists 'cashier';
exception when duplicate_object then null; end $$;

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null check (role in ('admin', 'cashier', 'delivery')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.user_roles add column if not exists email text;
alter table public.user_roles add column if not exists full_name text;
alter table public.orders add column if not exists order_source text not null default 'online';
alter table public.orders add column if not exists cashier_id uuid references auth.users(id);
alter table public.orders add column if not exists cashier_email text;
alter table public.orders add column if not exists pos_notes text;
alter table public.orders add column if not exists receipt_number text;
alter table public.store_settings add column if not exists pos_enabled boolean not null default true;
alter table public.store_settings add column if not exists pos_store_label text not null default 'Taj Menna';
alter table public.store_settings add column if not exists pos_receipt_footer text not null default 'Thank you for shopping with Taj Menna.';
alter table public.user_roles enable row level security;
drop policy if exists "Users read own active role" on public.user_roles;
create policy "Users read own active role" on public.user_roles for select to authenticated using (user_id = auth.uid());
drop policy if exists "Admins manage user roles" on public.user_roles;
create policy "Admins manage user roles" on public.user_roles for all to authenticated using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')) with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
grant select on public.user_roles to authenticated;
grant insert, update, delete on public.user_roles to authenticated;
drop policy if exists "Cashiers read POS products" on public.products;
create policy "Cashiers read POS products" on public.products for select to authenticated using (is_published = true and exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'cashier' and is_active));
drop policy if exists "Cashiers decrement POS stock" on public.products;
create policy "Cashiers decrement POS stock" on public.products for update to authenticated using (exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'cashier' and is_active)) with check (stock >= 0);
drop policy if exists "Cashiers create POS orders" on public.orders;
create policy "Cashiers create POS orders" on public.orders for insert to authenticated with check (order_source = 'pos' and cashier_id = auth.uid() and exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'cashier' and is_active));
drop policy if exists "Cashiers create POS order items" on public.order_items;
create policy "Cashiers create POS order items" on public.order_items for insert to authenticated with check (exists (select 1 from public.orders where id = order_id and order_source = 'pos' and cashier_id = auth.uid()));
drop policy if exists "Cashiers read POS settings" on public.store_settings;
create policy "Cashiers read POS settings" on public.store_settings for select to authenticated using (exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'cashier' and is_active));
grant select on public.products, public.store_settings to authenticated;
notify pgrst, 'reload schema';
