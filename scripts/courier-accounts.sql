-- Courier account management: allow the 'courier' role and store courier contact details.
-- Safe to run multiple times.

do $$
begin
  if exists (select 1 from pg_type where typname = 'user_role' and typnamespace = 'public'::regnamespace) then
    alter type public.user_role add value if not exists 'courier';
  end if;
end $$;

alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists phone text;

create index if not exists profiles_role_idx on public.profiles(role);
