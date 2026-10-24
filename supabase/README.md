# Taj Menna Supabase setup

1. Create a free project at https://supabase.com/dashboard and wait for the database to finish provisioning.
2. Open **SQL Editor**, paste `supabase/schema.sql`, and run it once.
3. Open **Project Settings → API**. Copy the Project URL and the publishable/anon key.
4. In the project root, create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

5. Restart the Next.js dev server. The app gracefully uses its demo catalog until both values exist.

For direct database tools, open **Project Settings → Database**. The connection details include the database user (`postgres`), database password you chose, host, and pooled/direct connection strings. Never expose those server credentials or a service-role key in browser code.

The storefront inserts an order into `orders`, then its line items into `order_items`. The admin product actions write to `products`. RLS is enabled; create an authenticated profile with role `admin` before using privileged admin queries in production.
