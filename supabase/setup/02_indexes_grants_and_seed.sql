-- Indexes, API privileges, and deterministic default data.
create unique index if not exists products_barcode_unique_idx on public.products (upper(btrim(barcode))) where barcode is not null and btrim(barcode) <> '';
create index if not exists products_category_idx on public.products(category);
create index if not exists products_category_id_idx on public.products(category_id);
create index if not exists products_created_at_idx on public.products(created_at desc);
create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_user_id_idx on public.orders(user_id);
create index if not exists orders_courier_id_idx on public.orders(courier_id);
create index if not exists order_items_order_id_idx on public.order_items(order_id);
create index if not exists inventory_logs_product_created_idx on public.inventory_logs(product_id, created_at desc);
create index if not exists inventory_logs_created_idx on public.inventory_logs(created_at desc);
create index if not exists customer_addresses_user_id_idx on public.customer_addresses(user_id);
create index if not exists wishlist_items_product_id_idx on public.wishlist_items(product_id);
create unique index if not exists cart_items_user_product_variant_idx on public.cart_items(user_id, product_id, (coalesce(selected_variant, '')));
create index if not exists order_returns_order_id_idx on public.order_returns(order_id);
create index if not exists notifications_user_read_idx on public.notifications(user_id, is_read);
create index if not exists staff_attendance_store_date_idx on public.staff_attendance(store_id, work_date);
create index if not exists staff_leaves_employee_idx on public.staff_leaves(employee_id);
create index if not exists admin_targets_status_idx on public.admin_targets(status);

grant select on public.products, public.categories, public.store_settings, public.reviews, public.coupons to anon, authenticated;
grant insert on public.orders, public.order_items, public.reviews to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
insert into public.store_settings (id) values (1) on conflict (id) do nothing;

