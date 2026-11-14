import { errorResponse, requireAdmin, AdminApiError, type CourierAccount } from '@/lib/supabase/admin'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[\d\s-]{7,20}$/

type ProfileRow = { id: string; email: string; role: string; is_active?: boolean | null; created_at?: string | null; full_name?: string | null; phone?: string | null }

const isMissingColumn = (code?: string) => code === '42703' || code === 'PGRST204'

export async function GET(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    let data: ProfileRow[] | null = null
    let error: { code?: string; message: string } | null = null
    ;({ data, error } = await admin
      .from('profiles')
      .select('id, email, role, is_active, created_at, full_name, phone')
      .eq('role', 'courier')
      .order('created_at', { ascending: false }))
    if (error && isMissingColumn(error.code)) {
      ;({ data, error } = await admin
        .from('profiles')
        .select('id, email, role, created_at, full_name, phone')
        .eq('role', 'courier')
        .order('created_at', { ascending: false }))
      if (error && isMissingColumn(error.code)) {
        ;({ data, error } = await admin
          .from('profiles')
          .select('id, email, role, created_at')
          .eq('role', 'courier')
          .order('created_at', { ascending: false }))
      }
    }
    if (error) {
      console.error('[v0] Courier profile query failed:', error)
      throw new AdminApiError(500, `Could not load couriers: ${error.message}`)
    }
    const profiles = (data ?? []) as ProfileRow[]
    const couriers: CourierAccount[] = profiles.map(profile => ({
      id: profile.id,
      email: profile.email ?? '',
      full_name: profile.full_name ?? '',
      phone: profile.phone ?? '',
      is_active: profile.is_active ?? true,
      created_at: profile.created_at ?? null,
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
    const body = (await request.json().catch(() => null)) as { fullName?: unknown; email?: unknown; password?: unknown; phone?: unknown } | null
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
      if (createError) console.error('[v0] Courier Auth user creation failed:', createError)
      const duplicate = createError?.status === 422 || /already/i.test(createError?.message ?? '')
      const message = createError
        ? duplicate
          ? 'An account with this email already exists.'
          : `Could not create auth user: ${createError.message}`
        : 'Supabase Auth returned no user after createUser completed.'
      throw new AdminApiError(duplicate ? 409 : 500, message)
    }

    const userId = created.user.id
    const baseProfile = { id: userId, email, role: 'courier' }
    let { error: profileError } = await admin.from('profiles').upsert({ ...baseProfile, full_name: fullName, phone: phone || null }, { onConflict: 'id' })
    if (profileError && isMissingColumn(profileError.code)) {
      ;({ error: profileError } = await admin.from('profiles').upsert(baseProfile, { onConflict: 'id' }))
    }
    if (profileError) {
      console.error('[v0] Courier profile upsert failed:', profileError)
      try {
        const { error: rollbackError } = await admin.auth.admin.deleteUser(userId)
        if (rollbackError) console.error('[v0] Failed to roll back courier Auth user after profile upsert failure:', rollbackError)
      } catch (rollbackError) {
        console.error('[v0] Failed to roll back courier Auth user after profile upsert failure:', rollbackError)
      }
      const invalidRole = profileError.code === '22P02'
      throw new AdminApiError(500, invalidRole ? "The profiles.role column does not accept 'courier'. Run scripts/courier-accounts.sql in the Supabase SQL editor." : `Could not save courier profile: ${profileError.message}`)
    }

    const courier: CourierAccount = { id: userId, email, full_name: fullName, phone, is_active: true, created_at: created.user.created_at, last_sign_in_at: null }
    return Response.json({ courier }, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
