-- Prevent authenticated users from escalating themselves by changing profile
-- authorization fields. Service-role updates remain available.
create or replace function public.protect_profile_authorization_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and (
       new.role is distinct from old.role
       or new.is_active is distinct from old.is_active
     ) then
    raise exception 'Profile role and activation status can only be changed by an administrator'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_authorization_fields on public.profiles;
create trigger protect_profile_authorization_fields
before update on public.profiles
for each row execute function public.protect_profile_authorization_fields();

-- Keep public checkout inserts narrow. Privileged fields and POS/courier
-- assignments must go through server/service-role workflows.
drop policy if exists "Allow public insert on orders" on public.orders;
create policy "Allow public insert on orders"
  on public.orders for insert
  to anon, authenticated
  with check (
    (auth.uid() is null or user_id = auth.uid())
    and coalesce(order_source, 'online') = 'online'
    and coalesce(status::text, 'Pending') = 'Pending'
    and cashier_id is null
    and courier_id is null
  );

drop policy if exists "Allow public insert on order_items" on public.order_items;
create policy "Allow public insert on order_items"
  on public.order_items for insert
  to anon, authenticated
  with check (
    exists (
      select 1
      from public.orders
      where orders.id = order_items.order_id
        and (
          (auth.uid() is null and orders.user_id is null)
          or orders.user_id = auth.uid()
        )
        and coalesce(orders.order_source, 'online') = 'online'
    )
  );

-- Passkey administration must use the same recursive-safe role helper.
drop policy if exists "Admins select staff passkeys" on public.staff_passkeys;
create policy "Admins select staff passkeys"
  on public.staff_passkeys for select
  to authenticated
  using (public.current_staff_role() = 'admin');

drop policy if exists "Admins delete staff passkeys" on public.staff_passkeys;
create policy "Admins delete staff passkeys"
  on public.staff_passkeys for delete
  to authenticated
  using (public.current_staff_role() = 'admin');

-- OTP rate-limit functions are server/service-role helpers only.
revoke all on function public.check_staff_otp_attempt(uuid) from public, authenticated;
revoke all on function public.record_staff_otp_failure(uuid) from public, authenticated;
revoke all on function public.reset_staff_otp_attempts(uuid) from public, authenticated;
