import { createSignupClient, errorResponse, isUserActive, requireAdmin, AdminApiError, NO_STORE_HEADERS, type CourierAccount } from '@/lib/supabase/admin'
import type { SupabaseClient } from '@supabase/supabase-js'

const EMAIL_PATTERN = /^[^\s@]+@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/i
const PHONE_PATTERN = /^\+?[\d\s-]{7,20}$/

type ProfileRow = {
  id: string
  role: string
  email?: string | null
  full_name?: string | null
  name?: string | null
  phone?: string | null
  created_at?: string | null
}

const isMissingColumn = (code?: string) => code === '42703' || code === 'PGRST204'
const courierProfileSelections = [
  'id,email,role,created_at,full_name,phone',
  'id,email,role,created_at,full_name',
  'id,email,role,created_at,name,phone',
  'id,email,role,created_at,name',
  'id,email,role,created_at',
  'id,email,role',
  'id,role,name',
  'id,role,full_name',
  'id,role',
]

async function loadCourierProfiles(userClient: SupabaseClient): Promise<ProfileRow[]> {
  for (const columns of courierProfileSelections) {
    const { data, error } = await userClient
      .schema('public').from('profiles')
      .select(columns)
      .eq('role', 'courier')

    if (!error) {
      return ((data ?? []) as unknown as ProfileRow[]).sort((left, right) =>
        (right.created_at ?? '').localeCompare(left.created_at ?? ''),
      )
    }
    if (!isMissingColumn(error.code)) throw new AdminApiError(500, 'Could not load courier accounts.')
  }

  throw new AdminApiError(500, 'Could not load courier accounts.')
}

function signUpError(error: { code?: string; message: string; status?: number }) {
  const code = error.code?.toLowerCase() ?? ''
  console.error('[v0] Courier sign-up failed:', { status: error.status, code })

  if (error.status === 429 || code.includes('rate_limit')) {
    return new AdminApiError(429, 'Supabase sign-up is temporarily rate-limited. Wait a moment and try again.')
  }
  if (code === 'weak_password') return new AdminApiError(400, 'Password does not meet Supabase requirements.')
  if (code === 'email_address_invalid') return new AdminApiError(400, 'Enter a valid email address.')
  if (code === 'email_not_authorized') {
    return new AdminApiError(400, 'Supabase email delivery is not enabled for this recipient. Configure an allowed sender or SMTP provider.')
  }
  if (error.status === 422 || code === 'email_exists' || code === 'user_already_exists' || /already/i.test(error.message)) {
    return new AdminApiError(409, 'An account with this email already exists.')
  }
  if (code === 'signup_disabled') return new AdminApiError(403, 'Email sign-up is disabled for this Supabase project.')
  return new AdminApiError(500, 'Could not create the courier account. Please try again.')
}

function emailRedirectTo(request: Request) {
  return process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL?.trim()
    || new URL('/auth/callback?next=%2Fadmin%2Flogin', request.url).toString()
}

export async function GET(request: Request) {
  try {
    const { admin, userClient, hasServiceRole } = await requireAdmin(request, { serviceRole: 'optional' })
    const profiles = await loadCourierProfiles(userClient)

    const couriers: CourierAccount[] = await Promise.all(profiles.map(async profile => {
      let user: Awaited<ReturnType<typeof admin.auth.admin.getUserById>>['data']['user'] = null
      if (hasServiceRole) {
        const { data: authData, error: authError } = await admin.auth.admin.getUserById(profile.id)
        if (authError) console.error('[v0] Could not load courier Auth metadata:', authError.message)
        user = authData?.user ?? null
      }
      const metadata = (user?.user_metadata ?? {}) as { full_name?: string; name?: string; display_name?: string; phone?: string }
      const email = profile.email?.trim() || user?.email?.trim() || ''
      const fullName = profile.full_name?.trim() || profile.name?.trim() || metadata.full_name?.trim() || metadata.name?.trim() || metadata.display_name?.trim() || email
      return {
        id: profile.id,
        email,
        full_name: fullName,
        phone: profile.phone?.trim() || metadata.phone?.trim() || '',
        is_active: user ? isUserActive(user) : null,
        created_at: profile.created_at ?? user?.created_at ?? null,
        last_sign_in_at: user?.last_sign_in_at ?? null,
      }
    }))
    return Response.json({ couriers, authManagementAvailable: hasServiceRole }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request) {
  try {
    const { admin } = await requireAdmin(request, { serviceRole: 'optional' })
    const body = (await request.json().catch(() => null)) as { action?: unknown; orderId?: unknown; courierId?: unknown } | null
    if (body?.action !== 'assign_order') throw new AdminApiError(400, 'Unknown courier action.')

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
      throw new AdminApiError(400, 'A valid order ID is required.')
    }
    if (!Object.prototype.hasOwnProperty.call(body, 'courierId')) {
      throw new AdminApiError(400, 'Courier ID is required; use null to unassign.')
    }

    const courierId = body.courierId === null || (typeof body.courierId === 'string' && body.courierId.trim() === '')
      ? null
      : typeof body.courierId === 'string' ? body.courierId.trim() : ''
    if (courierId !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courierId)) {
      throw new AdminApiError(400, 'A valid courier UUID is required.')
    }

    if (courierId) {
      const { data: courier, error: courierError } = await admin.schema('public').from('profiles')
        .select('id')
        .eq('id', courierId)
        .eq('role', 'courier')
        .maybeSingle()
      if (courierError) throw new AdminApiError(500, 'Could not verify the courier account.')
      if (!courier) throw new AdminApiError(400, 'The selected account is not a courier.')
    }

    const { data: order, error: assignmentError } = await admin.schema('public').from('orders')
      .update({ courier_id: courierId })
      .eq('id', orderId)
      .select('id,courier_id')
      .maybeSingle()
    if (assignmentError) {
      console.error('[v0] Courier order assignment failed:', { code: assignmentError.code })
      throw new AdminApiError(500, 'Could not update the courier assignment.')
    }
    if (!order) throw new AdminApiError(404, 'Order not found.')

    return Response.json({ order }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const { userClient } = await requireAdmin(request, { serviceRole: 'none' })
    const body = (await request.json().catch(() => null)) as { fullName?: unknown; email?: unknown; password?: unknown; phone?: unknown } | null
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : ''
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : ''

    if (fullName.length < 2 || fullName.length > 100) throw new AdminApiError(400, 'Full name must be 2–100 characters.')
    if (!EMAIL_PATTERN.test(email) || email.length > 254) throw new AdminApiError(400, 'Enter a valid email address.')
    if (password.length < 8 || password.length > 72) throw new AdminApiError(400, 'Password must be 8–72 characters.')
    if (phone && !PHONE_PATTERN.test(phone)) throw new AdminApiError(400, 'Enter a valid phone number.')

    const signupClient = createSignupClient()
    const { data: created, error: createError } = await signupClient.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: emailRedirectTo(request),
        data: { full_name: fullName, phone: phone || null },
      },
    })
    if (createError) throw signUpError(createError)
    if (!created.user || created.user.identities?.length === 0) {
      throw new AdminApiError(409, 'An account with this email already exists or could not be created.')
    }

    const userId = created.user.id
    const baseProfile = { id: userId, email, role: 'courier' }
    let { error: profileError } = await userClient.schema('public').from('profiles').upsert(
      { ...baseProfile, full_name: fullName, phone: phone || null },
      { onConflict: 'id' },
    )
    if (profileError && isMissingColumn(profileError.code)) {
      ;({ error: profileError } = await userClient.schema('public').from('profiles').upsert(baseProfile, { onConflict: 'id' }))
    }
    if (profileError) {
      console.error('[v0] Courier profile upsert failed:', { code: profileError.code, message: profileError.message })
      const invalidRole = profileError.code === '22P02'
      throw new AdminApiError(
        500,
        invalidRole
          ? "The profiles.role column does not accept 'courier'."
          : 'Could not assign the courier role. Check the admin-only courier provisioning policy.',
      )
    }

    const courier: CourierAccount = {
      id: userId,
      email,
      full_name: fullName,
      phone,
      is_active: created.session ? true : null,
      created_at: created.user.created_at,
      last_sign_in_at: null,
    }
    return Response.json({ courier, emailConfirmationRequired: !created.session }, { status: 201, headers: NO_STORE_HEADERS })
  } catch (error) {
    return errorResponse(error)
  }
}
