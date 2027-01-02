import { errorResponse, requireAdmin, AdminApiError, type CourierAccount } from '@/lib/supabase/admin'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[\d\s-]{7,20}$/

const isMissingColumn = (code?: string) => code === '42703' || code === 'PGRST204'
const databaseError = (operation: string, error: { code?: string; message: string }) => {
  const code = error.code
  if (code === '42P01' || code === 'PGRST205') return `Could not ${operation}: the profiles table is missing from the Supabase API schema.`
  if (code === '42501' || code === 'PGRST301') return `Could not ${operation}: Supabase denied access. Check the service role key and database permissions.`
  if (code === '22P02') return "Could not save courier profile: profiles.role does not accept 'courier'. Apply scripts/courier-accounts.sql in Supabase."
  return `Could not ${operation}: ${error.message}`
}

function logSupabaseError(context: string, error: { code?: string; message: string; hint?: string; details?: string }) {
  console.error(`[courier-management] ${context}`, { code: error.code, message: error.message, hint: error.hint, details: error.details })
}

export async function GET(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    const { data, error } = await admin
      .from('user_roles')
      .select('user_id, email, full_name, is_active, created_at')
      .eq('role', 'courier')
      .order('created_at', { ascending: false })
    if (error) {
      logSupabaseError('Courier role query failed', error)
      throw new AdminApiError(503, 'Courier accounts are temporarily unavailable.')
    }
    const roleRows = (data ?? []) as Array<{ user_id: string; email: string | null; full_name: string | null; is_active: boolean | null; created_at: string | null }>
    const couriers: CourierAccount[] = roleRows.map(row => ({
      id: row.user_id,
      email: row.email ?? '',
      full_name: row.full_name ?? '',
      phone: '',
      is_active: row.is_active === true,
      created_at: row.created_at ?? null,
      last_sign_in_at: null,
    }))
    return Response.json({ couriers })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    let body: { fullName?: unknown; email?: unknown; password?: unknown; phone?: unknown } | null
    try {
      body = await request.json()
    } catch {
      throw new AdminApiError(400, 'Request body must be valid JSON.')
    }
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : ''
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : ''

    if (fullName.length < 2 || fullName.length > 100) throw new AdminApiError(400, 'Full name must be 2–100 characters.')
    if (!EMAIL_PATTERN.test(email) || email.length > 254) throw new AdminApiError(400, 'Enter a valid email address.')
    if (password.length < 8 || password.length > 72) throw new AdminApiError(400, 'Password must be 8–72 characters.')
    if (phone && !PHONE_PATTERN.test(phone)) throw new AdminApiError(400, 'Enter a valid phone number.')

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, phone: phone || null, role: 'courier' },
    })
    if (createError || !created.user) {
      if (createError) logSupabaseError('Courier Auth user creation failed', createError)
      const duplicate = /already|registered|exists/i.test(createError?.message ?? '')
      const message = createError
        ? duplicate
          ? 'An account with this email already exists.'
          : `Could not create courier auth user: ${createError.message}`
        : 'Supabase Auth returned no user after createUser completed.'
      const invalidInput = createError?.status === 400 || createError?.status === 422
      throw new AdminApiError(duplicate || invalidInput ? 400 : 500, message)
    }

    const userId = created.user.id
    const baseProfile = { id: userId, email, role: 'courier', is_active: true }
    let { error: profileError } = await admin.from('profiles').upsert({ ...baseProfile, full_name: fullName, phone: phone || null }, { onConflict: 'id' })
    if (profileError && isMissingColumn(profileError.code)) {
      ;({ error: profileError } = await admin.from('profiles').upsert(baseProfile, { onConflict: 'id' }))
    }
    if (profileError) {
      logSupabaseError('Courier profile upsert failed', profileError)
      try {
        const { error: rollbackError } = await admin.auth.admin.deleteUser(userId)
        if (rollbackError) console.error('[v0] Failed to roll back courier Auth user after profile upsert failure:', rollbackError)
      } catch (rollbackError) {
        console.error('[v0] Failed to roll back courier Auth user after profile upsert failure:', rollbackError)
      }
      const duplicate = profileError.code === '23505'
      throw new AdminApiError(duplicate ? 400 : 500, duplicate ? 'An account with this email already exists.' : databaseError('save courier profile', profileError))
    }

    const { error: roleError } = await admin.from('user_roles').upsert({
      user_id: userId,
      email,
      full_name: fullName,
      role: 'courier',
      is_active: true,
    }, { onConflict: 'user_id' })
    if (roleError) {
      await admin.from('profiles').delete().eq('id', userId)
      await admin.auth.admin.deleteUser(userId)
      logSupabaseError('Courier role upsert failed', roleError)
      throw new AdminApiError(503, 'Could not save courier authorization record.')
    }

    const courier: CourierAccount = { id: userId, email, full_name: fullName, phone, is_active: true, created_at: created.user.created_at, last_sign_in_at: null }
    return Response.json({ courier }, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
