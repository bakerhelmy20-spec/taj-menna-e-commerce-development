# Client Setup Guide

Use this checklist to rebrand and deploy a new client store quickly.

## Step 1: Rebranding — الهوية والمحتوى

### Logo and social assets

Replace these files in `public/` with the new client’s assets, keeping the same filenames and suitable dimensions:

- `public/taj-menna-logo.png` — main logo used throughout the storefront and staff screens.
- `public/icon-192.png` — 192×192 app icon.
- `public/icon-512.png` — 512×512 app icon.
- `public/apple-icon.png` — Apple touch icon.
- `public/og-image.jpg` — social sharing preview image.

### Colors and hero imagery

In `app/globals.css`, update the `:root` variables:

```css
:root {
  --cream: ...;
  --paper: ...;
  --blush: ...;
  --rose: ...;
  --gold: ...;
  --ink: ...;
  --muted: ...;
  --line: ...;
}
```

The hero image is configured by `HERO_IMAGE_URL` in `components/storefront-app.tsx` and rendered as `.hero-image`; replace that URL (and update the alt text nearby) for the new client. The `.hero` and `.hero-image` layout rules are in `app/globals.css`. Keep the image optimized and hosted locally or on a trusted CDN.

### Brand text, numbering, and content search

Search and replace the brand name in these exact files:

`app/layout.tsx`, `app/manifest.ts`, `app/our-story/page.tsx`, `app/faqs/page.tsx`, `app/delivery-and-returns/page.tsx`, `app/auth/callback/page.tsx`, `app/admin/admin-login.tsx`, `app/kiosk/page.tsx`, `components/storefront-app.tsx`, `components/footer.tsx`, `components/customer-account-page.tsx`, `components/customer-auth-form.tsx`, `components/customer-order-details-dialog.tsx`, `components/cashier-pos.tsx`, `components/courier-dashboard.tsx`, `components/employee-portal.tsx`, `components/employee-portal-v2.tsx`, `components/staff-pin-kiosk-modal.tsx`, `components/admin-notification-center.tsx`, `components/admin-settings.tsx`, `components/admin-staff-management.tsx`, `components/admin-user-guide.tsx`, `components/coupon-management.tsx`, `components/product-reviews.tsx`, `components/barcode-print-manager.tsx`, `lib/supabase/push-delivery.ts`, `lib/customer-cart.ts`, `lib/customer-wishlist.ts`, `app/api/admin/push/test/route.ts`, `app/api/admin/upload-image/route.ts`, `app/api/notifications/events/route.ts`, and `public/sw.js`.

Also search the whole repository for `Taj Menna`, `TAJ MENNA`, and `تاج منة` so newly added copy is not missed. The Arabic copy currently includes both `تاج منة` and a few legacy spellings; review each replacement rather than applying a blind global substitution.

The order number prefix `#TM-` and barcode prefix `TM-` are generated in `components/storefront-app.tsx`. Update those formatters if the new client needs different prefixes.

Static story/FAQ and policy content is in:

- `app/our-story/page.tsx`
- `app/faqs/page.tsx`
- `app/delivery-and-returns/page.tsx`
- `components/language-provider.tsx` — English and Arabic storefront/story/FAQ strings

Review these files for product promises, delivery times, contact wording, copyright text, and translations.

## Step 2: Supabase Database Setup — إعداد قاعدة البيانات

1. Create a new project at [supabase.com](https://supabase.com/).
2. Open the project’s **SQL Editor**.
3. Use `supabase db push` to apply `supabase/migrations/` in timestamp order.
   The legacy files under `supabase/legacy/` are reference-only and must not be
   applied alongside migrations.
5. In **Authentication → Users**, create the first administrator user with the intended email and password.
6. In the SQL Editor, replace the email below and run:

   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'admin@example.com';

   insert into public.user_roles (user_id, email, role, is_active)
   select id, email, 'admin', true
   from auth.users
   where email = 'admin@example.com'
   on conflict (user_id) do update
   set email = excluded.email, role = 'admin', is_active = true;
   ```

7. In **Authentication → URL Configuration**, add the production site URL and callback URL, for example:

   - `https://your-domain.example`
   - `https://your-domain.example/auth/callback`
   - `http://localhost:3000/auth/callback` for local development

   Add the exact final domain, including protocol, to **Redirect URLs**. Update `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` only when a development redirect override is needed.

   Staff password login uses `/admin/login` and `/admin-login`; it does not require a
   staff-specific redirect URL. The `/auth/callback` URL is required for flows that
   use email confirmation or password-recovery callbacks.

   Configure `ADMIN_EMAIL` only when an explicitly allowlisted profile-only admin
   fallback is required. Normal staff authorization should use an active row in
   `public.user_roles`; leave `ADMIN_EMAIL` and `NEXT_PUBLIC_ADMIN_EMAIL` unset
   unless that legacy profile fallback is intentionally needed.

## Step 3: API Keys and Deployment — المفاتيح والنشر على Vercel

## Current storefront and admin capabilities

The canonical `supabase/migrations/` setup includes the current Storefront & Brand Control and inventory features:

- Storefront branding controls, including accent/icon colors and heading font selection.
- Governorate-specific shipping rates with a configurable default shipping cost.
- Configurable free-shipping threshold (`0` disables the promotion).
- Configurable low-stock alert threshold.
- `inventory_logs` for stock movement history, protected by row-level security.
- Four Admin Settings sections: Storefront & Brand, Shipping & Inventory, Contact & Payments, and Team & Security.

Apply migrations in timestamp order for a fresh deployment. Do not execute the archived files under `supabase/legacy/` or older scripts in `scripts/` as a substitute.

1. Copy `.env.example` to `.env.local` for local work, or add the same values in **Vercel → Project → Settings → Environment Variables**.
2. Set the required Supabase URL, public key, service-role key, ImgBB key, and production `NEXT_PUBLIC_SITE_URL`.
3. Use the Supabase service-role key only as a server-side secret. Do not prefix it with `NEXT_PUBLIC_`.
4. Use the server-only `IMGBB_API_KEY` for product and payment-receipt image uploads. Never expose an ImgBB key with a `NEXT_PUBLIC_` prefix.
5. Add the three VAPID variables if web push is wanted. Leave them unset to disable push gracefully.
6. Import the repository into Vercel, select the correct production branch, add the environment variables for Preview and Production as appropriate, and deploy.
7. Set the production domain in Vercel, then update `NEXT_PUBLIC_SITE_URL` and the Supabase Auth redirect URLs to match it exactly.

### Five-minute post-deploy smoke test

- **Storefront:** Open the site, confirm the logo/colors/content, load products, switch language, add a product to the cart, and submit a small test order.
- **Admin:** Sign in with the admin user, confirm products/orders/settings load, edit one harmless setting, and verify image upload if enabled.
- **POS:** Open the cashier/POS route, sign in with a cashier role, create a test POS order, confirm stock and receipt details, and verify returns if used.
- **Kiosk:** Open the kiosk route, sign in with the kiosk account, confirm the attendance screen and PIN flow.
- **Courier:** Sign in with a courier account, confirm assigned orders load, and test a status update.
- Check the browser console and Vercel function logs for missing environment variables or Supabase permission errors. Remove any test records afterward if they should not remain.
## Fresh Supabase project SQL order

For a new client project, use the Supabase CLI:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

The migration files in `supabase/migrations/` are the only database source of
truth. `supabase/legacy/` contains archived pre-migration SQL and is not for
fresh deployments.
