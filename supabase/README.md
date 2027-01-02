# Taj Menna Supabase setup

`supabase/migrations/` is the single source of truth. Run migrations in timestamp
order through the Supabase CLI or Dashboard migration workflow. The files in
`supabase/legacy/` are retained only for historical comparison and must not be
applied to a project that uses migrations.

## 1. Create the project
1. Open [supabase.com](https://supabase.com), create a free project, and save the database password.
2. Link the project and apply `supabase/migrations/` with `supabase db push`.
3. In **Authentication → Users**, create the staff email/password account. Confirm the email if email confirmation is enabled.
4. In **Table Editor → profiles**, insert a row using the new Auth user's UUID, email, and `admin` role, and add the matching active `user_roles` row:

```sql
insert into public.profiles (id, email, role)
values ('AUTH_USER_UUID', 'admin@example.com', 'admin')
on conflict (id) do update set email = excluded.email, role = 'admin';

insert into public.user_roles (user_id, email, role, is_active)
values ('AUTH_USER_UUID', 'admin@example.com', 'admin', true)
on conflict (user_id) do update
set email = excluded.email, role = 'admin', is_active = true;
```

Never put a service-role key or database password in browser code.

## 2. Environment configuration
The app uses the public Supabase URL and publishable/anon key. Copy the values from **Project Settings → API** into `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

The app also accepts `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Restart the Next.js dev server after changing environment variables.
Courier account management requires the server-side `SUPABASE_SERVICE_ROLE_KEY`. Keep service-role keys private and never use a real service-role key with a `NEXT_PUBLIC_` name.

## 3. Where credentials live
- Project URL: **Project Settings → API → Project URL**.
- Publishable key: **Project Settings → API → Publishable key** (legacy projects may label this `anon` key).
- Database user, password, host, and connection strings: **Project Settings → Database → Connection string**. These are for server-side tools/migrations only, not `.env.local` browser code.

## 4. Admin security model
- Customer storefront queries only published products.
- Admin sign-in uses Supabase Auth email/password and then verifies an active `user_roles` row,
  with `profiles` used only as a controlled fallback.
- The dashboard is not rendered without an authorized session.
- RLS blocks unauthenticated reads and writes for orders, order items, and unpublished inventory. The SQL also grants only the Data API capabilities needed by each role.
- To revoke access, disable/delete the Auth user and remove their `admin` profile row. Sign out existing sessions when rotating access.

## 5. Product image storage setup

Create the storage bucket used by the Admin Dashboard before uploading products:

1. Open **Storage** in the Supabase dashboard and select **New bucket**.
2. Name the bucket exactly `product-images`.
3. Enable **Public bucket**, then create it.
4. The app uploads files under `products/` and stores the generated public URL in `products.image_url`.
5. For production, add Storage policies that allow authenticated admin users to insert/update objects in `product-images`; keep the public read policy enabled so storefront thumbnails can load. Never expose a service-role key in the browser.

You can also create the bucket with this SQL in the Supabase SQL Editor:

```sql
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;
```

## 6. Verify
Sign in through **Staff sign in**, confirm the dashboard loads, and verify that customers can still place cash-on-delivery orders. In Supabase Table Editor, confirm rows appear in `orders` and `order_items` after checkout.
