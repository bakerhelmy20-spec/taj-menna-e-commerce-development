create or replace function public.current_staff_role() returns text language sql stable security definer set search_path = public as $$ select coalesce((select role from public.user_roles where user_id = auth.uid() and is_active limit 1),(select role::text from public.profiles where id = auth.uid() and is_active limit 1)) $$;
revoke all on function public.current_staff_role() from public;
grant execute on function public.current_staff_role() to authenticated;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$ begin insert into public.profiles (id,email,full_name,phone,role) values (new.id,coalesce(new.email,''),new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'phone',case when new.raw_user_meta_data->>'role'='courier' then 'courier'::public.user_role when new.raw_user_meta_data->>'role'='cashier' then 'cashier'::public.user_role else 'customer'::public.user_role end) on conflict (id) do update set email=excluded.email; return new; end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.enforce_courier_order_update() returns trigger language plpgsql security definer set search_path = public as $$ begin if public.current_staff_role()='courier' and (to_jsonb(new)-'status'-'updated_at') is distinct from (to_jsonb(old)-'status'-'updated_at') then raise exception 'Couriers can only update the order status' using errcode='42501'; end if; return new; end; $$;
drop trigger if exists enforce_courier_order_update on public.orders;
create trigger enforce_courier_order_update before update on public.orders for each row execute function public.enforce_courier_order_update();

