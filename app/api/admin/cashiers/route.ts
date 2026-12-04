import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'

type CashierRoleRow = {
  user_id: string
  email: string | null
  full_name: string | null
  is_active: boolean | null
  created_at: string | null
}

export async function GET(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    const { data, error } = await admin
      .from('user_roles')
      .select('user_id, email, full_name, is_active, created_at')
      .eq('role', 'cashier')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[cashier-management] Cashier role query failed', { code: error.code, message: error.message, hint: error.hint })
      const missingColumn = error.code === '42703' || error.code === 'PGRST204'
      throw new AdminApiError(500, missingColumn
        ? 'Could not load cashier accounts: public.user_roles is missing the email or full_name column. Apply scripts/cashier-pos.sql in Supabase.'
        : `Could not load cashier accounts: ${error.message}`)
    }

    const cashiers = ((data ?? []) as CashierRoleRow[]).map(row => ({
      id: row.user_id,
      email: row.email ?? '',
      full_name: row.full_name ?? '',
      is_active: row.is_active ?? false,
      created_at: row.created_at,
    }))
    return Response.json({ cashiers })
  } catch (error) {
    return errorResponse(error, 'cashier-management')
  }
}
