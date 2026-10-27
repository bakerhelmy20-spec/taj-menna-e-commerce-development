create table if not exists public.store_settings (
  id integer primary key check (id = 1),
  whatsapp_phone text not null default '',
  instagram_url text not null default '',
  facebook_url text not null default '',
  tiktok_url text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.store_settings enable row level security;

drop policy if exists "Public can read store settings" on public.store_settings;
create policy "Public can read store settings" on public.store_settings
  for select to anon, authenticated using (true);

drop policy if exists "Admins update store settings" on public.store_settings;
create policy "Admins update store settings" on public.store_settings
  for update to authenticated
  using (exists (select 1 from public.profiles where profiles.id = (select auth.uid()) and profiles.role = 'admin'))
  with check (exists (select 1 from public.profiles where profiles.id = (select auth.uid()) and profiles.role = 'admin'));

drop policy if exists "Admins insert store settings" on public.store_settings;
create policy "Admins insert store settings" on public.store_settings
  for insert to authenticated
  with check (exists (select 1 from public.profiles where profiles.id = (select auth.uid()) and profiles.role = 'admin'));

grant select on public.store_settings to anon, authenticated;
grant insert, update on public.store_settings to authenticated;

insert into public.store_settings (id) values (1) on conflict (id) do nothing;

notify pgrst, 'reload schema';
