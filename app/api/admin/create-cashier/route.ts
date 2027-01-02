import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function logSupabaseError(context: string, error: { code?: string; message: string; hint?: string; details?: string }) {
  console.error(`[cashier-account] ${context}`, { code: error.code, message: error.message, hint: error.hint, details: error.details })
}

async function rollbackAuthUser(admin: Awaited<ReturnType<typeof requireAdmin>>['admin'], userId: string) {
  try {
    const { error } = await admin.auth.admin.deleteUser(userId)
    if (error) logSupabaseError('Auth user rollback failed', error)
  } catch (error) {
    console.error('[cashier-account] Auth user rollback failed', error)
  }
}

export async function POST(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    let payload: unknown
    try {
      payload = await request.json()
    } catch {
      throw new AdminApiError(400, 'Request body must be valid JSON.')
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new AdminApiError(400, 'Request body must be a JSON object.')
    }
    const body = payload as Record<string, unknown>
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const name = typeof body.fullName === 'string' ? body.fullName.trim() : ''

    if (!EMAIL_PATTERN.test(email) || email.length > 254) throw new AdminApiError(400, 'Enter a valid email address.')
    if (password.length < 8 || password.length > 72) throw new AdminApiError(400, 'Password must be 8–72 characters.')
    if (name.length < 2 || name.length > 100) throw new AdminApiError(400, 'Full name must be 2–100 characters.')

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { ...(name ? { full_name: name } : {}), role: 'cashier' },
    })
    if (createError || !created.user) {
      if (createError) logSupabaseError('Auth user creation failed', createError)
      const duplicate = /already|registered|exists/i.test(createError?.message ?? '')
      const invalidInput = createError?.status === 400 || createError?.status === 422
      const message = createError
        ? duplicate
          ? 'An account with this email already exists.'
          : `Could not create cashier account: ${createError.message}`
        : 'Supabase Auth returned no user after createUser completed.'
      throw new AdminApiError(duplicate || invalidInput ? 400 : 500, message)
    }

    let { error: profileError } = await admin.from('profiles').upsert(
      { id: created.user.id, email, full_name: name, role: 'cashier', is_active: true },
      { onConflict: 'id' },
    )
    if (profileError && (profileError.code === '42703' || profileError.code === 'PGRST204')) {
      ;({ error: profileError } = await admin.from('profiles').upsert(
        { id: created.user.id, email, role: 'cashier', is_active: true },
        { onConflict: 'id' },
      ))
    }
    if (profileError) {
      logSupabaseError('Profile upsert failed', profileError)
      await rollbackAuthUser(admin, created.user.id)
      const missingCashierRole = profileError.code === '22P02'
      const message = missingCashierRole
        ? "Could not set profile role to 'cashier': add the cashier value to public.user_role by applying scripts/cashier-pos.sql."
        : `Could not save cashier profile: ${profileError.message}`
      throw new AdminApiError(500, message)
    }

    const { error: roleError } = await admin.from('user_roles').upsert(
      { user_id: created.user.id, email, full_name: name || null, role: 'cashier', is_active: true },
      { onConflict: 'user_id' },
    )
    if (roleError) {
      logSupabaseError('Role upsert failed', roleError)
      await rollbackAuthUser(admin, created.user.id)
      const missingRoleColumn = roleError.code === '42703' || roleError.code === 'PGRST204'
      const message = missingRoleColumn
        ? 'Could not save cashier role: public.user_roles is missing the email or full_name column. Apply scripts/cashier-pos.sql in Supabase.'
        : `Could not save cashier role: ${roleError.message}`
      throw new AdminApiError(500, message)
    }

    return Response.json({ cashier: { id: created.user.id, email, full_name: name, is_active: true, created_at: created.user.created_at } }, { status: 201 })
  } catch (error) {
    return errorResponse(error, 'cashier-management')
  }
}
