create table if not exists public.staff_otp_attempts (
  actor_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.staff_otp_attempts enable row level security;

create or replace function public.check_staff_otp_attempt(p_actor_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.staff_otp_attempts%rowtype;
begin
  select * into v_row
  from public.staff_otp_attempts
  where actor_id = p_actor_id
  for update;

  if not found then
    insert into public.staff_otp_attempts(actor_id) values (p_actor_id);
    return jsonb_build_object('allowed', true, 'failed_attempts', 0);
  end if;

  if v_row.locked_until is not null and v_row.locked_until > now() then
    return jsonb_build_object('allowed', false, 'failed_attempts', v_row.failed_attempts, 'retry_after_seconds', greatest(0, ceil(extract(epoch from (v_row.locked_until - now())))::integer));
  end;

  if v_row.locked_until is not null and v_row.locked_until <= now() then
    update public.staff_otp_attempts
    set failed_attempts = 0, locked_until = null, updated_at = now()
    where actor_id = p_actor_id;
  end;

  return jsonb_build_object('allowed', true, 'failed_attempts', 0);
end;
$$;

create or replace function public.record_staff_otp_failure(p_actor_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempts integer;
begin
  insert into public.staff_otp_attempts(actor_id, failed_attempts)
  values (p_actor_id, 1)
  on conflict (actor_id) do update
  set failed_attempts = case
        when public.staff_otp_attempts.locked_until is not null and public.staff_otp_attempts.locked_until <= now() then 1
        else public.staff_otp_attempts.failed_attempts + 1
      end,
      locked_until = case
        when public.staff_otp_attempts.locked_until is not null and public.staff_otp_attempts.locked_until <= now() then null
        else public.staff_otp_attempts.locked_until
      end,
      updated_at = now()
  returning failed_attempts into v_attempts;

  if v_attempts >= 5 then
    update public.staff_otp_attempts
    set locked_until = now() + interval '15 minutes'
    where actor_id = p_actor_id;
  end;
end;
$$;

create or replace function public.reset_staff_otp_attempts(p_actor_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$ begin
  delete from public.staff_otp_attempts where actor_id = p_actor_id;
end;
$$;

revoke all on function public.check_staff_otp_attempt(uuid) from public;
revoke all on function public.record_staff_otp_failure(uuid) from public;
revoke all on function public.reset_staff_otp_attempts(uuid) from public;
grant execute on function public.check_staff_otp_attempt(uuid) to authenticated;
grant execute on function public.record_staff_otp_failure(uuid) to authenticated;
grant execute on function public.reset_staff_otp_attempts(uuid) to authenticated;
