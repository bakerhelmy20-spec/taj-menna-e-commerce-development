-- Make active user_roles rows authoritative. A deactivated role row must not fall
-- back to profiles; profiles is used only when no user_roles row exists.
do $$ begin
  alter type public.user_role add value if not exists 'employee';
exception when duplicate_object then null; end $$;
do $$ begin
  alter type public.user_role add value if not exists 'staff';
exception when duplicate_object then null; end $$;

alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles
  add constraint user_roles_role_check
  check (role in ('admin','customer','courier','cashier','kiosk','employee','staff','delivery'));

create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1
      from public.user_roles
      where user_id = auth.uid()
    ) then (
      select role::text
      from public.user_roles
      where user_id = auth.uid()
        and is_active = true
      limit 1
    )
    else (
      select role::text
      from public.profiles
      where id = auth.uid()
        and is_active = true
      limit 1
    )
  end
$$;

revoke all on function public.current_staff_role() from public;
grant execute on function public.current_staff_role() to authenticated;
