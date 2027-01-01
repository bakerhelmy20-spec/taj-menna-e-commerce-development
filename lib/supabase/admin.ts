import 'server-only'

import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'
import { supabaseUrl } from './config'

export type CourierAccount = {
  id: string
  email: string
  full_name: string
  phone: string
  is_active: boolean
  created_at: string | null
  last_sign_in_at: string | null
}

export type StaffRole = 'admin' | 'cashier' | 'courier' | 'staff' | 'employee' | 'kiosk'

export class AdminApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

function serviceRoleKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim()
}

export function createAdminClient(): SupabaseClient {
  const key = serviceRoleKey()
  if (!key) throw new AdminApiError(503, 'Missing Supabase admin credentials: SUPABASE_SERVICE_ROLE_KEY is not configured.')
  return createSupabaseClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function verifiedSession(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) throw new AdminApiError(401, 'Missing admin session.')
  const serviceKey = serviceRoleKey()
  if (!serviceKey) throw new AdminApiError(503, 'Courier management is not configured: set SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) on the server.')
  const admin = createSupabaseClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) {
    if (userError) console.warn('[courier-management] Supabase session verification failed', { code: userError.code, status: userError.status, message: userError.message })
    throw new AdminApiError(401, 'Admin session is invalid or expired.')
  }
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', userData.user.id).maybeSingle()
  if (profileError) {
    console.error('[courier-management] Admin profile lookup failed', { code: profileError.code, message: profileError.message, hint: profileError.hint })
    throw new AdminApiError(500, `Could not verify admin role: ${profileError.message}`)
  }
  return {
    admin,
    adminUser: userData.user,
    role: (profile as { role?: string } | null)?.role ?? '',
  }
}

export async function requireRole(request: Request, allowedRoles: readonly StaffRole[]) {
  const session = await verifiedSession(request)
  const role = session.role as StaffRole
  if (!allowedRoles.includes(role)) {
    throw new AdminApiError(403, 'You do not have permission to perform this action.')
  }
  return session
}

export async function requireAdmin(request: Request) {
  return requireRole(request, ['admin'])
}

export function errorResponse(error: unknown, context = 'courier-management') {
  const message = error instanceof Error
    ? error.message
    : error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : String(error)
  const status = error instanceof AdminApiError ? error.status : 500
  const detail = error && typeof error === 'object' ? error as Record<string, unknown> : null
  console.error(`[${context}] Request failed`, {
    status,
    message,
    code: typeof detail?.code === 'string' ? detail.code : undefined,
    hint: typeof detail?.hint === 'string' ? detail.hint : undefined,
    details: typeof detail?.details === 'string' ? detail.details : undefined,
  })

  return Response.json(
    { error: error instanceof AdminApiError ? message : `Unexpected ${context.replace(/-/g, ' ')} error. Check the server logs for details.` },
    { status },
  )
}
