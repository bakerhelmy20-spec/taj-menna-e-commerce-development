-- Staff Passkeys / WebAuthn storage.
-- Apply this migration through the normal Supabase migration workflow.

create table if not exists public.staff_passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  sign_count bigint not null default 0,
  transports text[] not null default '{}',
  device_label text not null default '',
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  challenge text not null unique,
  purpose text not null check (purpose in ('register', 'login')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.staff_passkeys enable row level security;
alter table public.webauthn_challenges enable row level security;

drop policy if exists "Staff passkey owners select" on public.staff_passkeys;
create policy "Staff passkey owners select"
  on public.staff_passkeys for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Admins select staff passkeys" on public.staff_passkeys;
create policy "Admins select staff passkeys"
  on public.staff_passkeys for select to authenticated
  using (exists (
    select 1 from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
      and profiles.is_active is distinct from false
  ));

drop policy if exists "Staff passkey owners delete" on public.staff_passkeys;
create policy "Staff passkey owners delete"
  on public.staff_passkeys for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "Admins delete staff passkeys" on public.staff_passkeys;
create policy "Admins delete staff passkeys"
  on public.staff_passkeys for delete to authenticated
  using (exists (
    select 1 from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
      and profiles.is_active is distinct from false
  ));

revoke all on table public.webauthn_challenges from anon, authenticated;
