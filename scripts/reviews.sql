-- Product reviews for Taj Menna (Supabase project kazkeonarfkcnhwjosdz).
-- Run once in the Supabase SQL editor. Safe to re-run.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id bigint not null references public.products(id) on delete cascade,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 80),
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  is_approved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists reviews_product_approved_idx on public.reviews (product_id, is_approved, created_at desc);
create index if not exists reviews_pending_idx on public.reviews (created_at desc) where is_approved = false;

alter table public.reviews enable row level security;

-- Public visitors only ever see approved reviews; admins see everything.
drop policy if exists "Public can read approved reviews" on public.reviews;
create policy "Public can read approved reviews" on public.reviews
  for select to anon, authenticated
  using (is_approved = true);

drop policy if exists "Admins read all reviews" on public.reviews;
create policy "Admins read all reviews" on public.reviews
  for select to authenticated
  using (exists (select 1 from public.profiles where profiles.id = (select auth.uid()) and profiles.role = 'admin'));

-- Anyone can submit a review, but it must arrive as pending (is_approved = false).
drop policy if exists "Public can submit pending reviews" on public.reviews;
create policy "Public can submit pending reviews" on public.reviews
  for insert to anon, authenticated
  with check (is_approved = false);

drop policy if exists "Admins approve reviews" on public.reviews;
create policy "Admins approve reviews" on public.reviews
  for update to authenticated
  using (exists (select 1 from public.profiles where profiles.id = (select auth.uid()) and profiles.role = 'admin'))
  with check (exists (select 1 from public.profiles where profiles.id = (select auth.uid()) and profiles.role = 'admin'));

drop policy if exists "Admins delete reviews" on public.reviews;
create policy "Admins delete reviews" on public.reviews
  for delete to authenticated
  using (exists (select 1 from public.profiles where profiles.id = (select auth.uid()) and profiles.role = 'admin'));

grant select, insert on public.reviews to anon;
grant select, insert, update, delete on public.reviews to authenticated;

notify pgrst, 'reload schema';
