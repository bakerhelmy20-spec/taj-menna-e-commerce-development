import 'server-only'

import { createClient as createSupabaseClient, type SupabaseClient, type User } from '@supabase/supabase-js'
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

export class AdminApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

// Courier provisioning uses Auth admin APIs and must bypass profiles RLS. Use only the
// service-role key paired with this app's Supabase project; a generic JWT may target another project.
function serviceRoleKey() {
  return process.env.TAJ_MENNA_SUPABASE_SERVICE_ROLE_KEY?.trim()
}

export function createAdminClient(): SupabaseClient {
  const key = serviceRoleKey()
  if (!key) throw new AdminApiError(503, 'Missing Supabase admin credentials: TAJ_MENNA_SUPABASE_SERVICE_ROLE_KEY is required for courier account administration.')
  return createSupabaseClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function requireAdmin(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) throw new AdminApiError(401, 'Missing admin session.')
  const admin = createAdminClient()
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) {
    if (userError) console.error('[v0] Could not verify Supabase admin session:', userError)
    throw new AdminApiError(401, 'Admin session is invalid or expired.')
  }
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', userData.user.id).maybeSingle()
  if (profileError) {
    console.error('[v0] Could not read admin role from profiles:', profileError)
    throw new AdminApiError(500, 'Could not verify admin role.')
  }
  if ((profile as { role?: string } | null)?.role !== 'admin') throw new AdminApiError(403, 'Only admins can manage courier accounts.')
  return { admin, adminUser: userData.user }
}

export function isUserActive(user: Pick<User, 'banned_until'> | null | undefined) {
  if (!user?.banned_until) return true
  return new Date(user.banned_until).getTime() <= Date.now()
}

export function errorResponse(error: unknown) {
  const message = error instanceof Error
    ? error.message
    : error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : String(error)
  const status = error instanceof AdminApiError ? error.status : 500

  if (status >= 500) {
    console.error('[v0] Courier admin API failed:', {
      status,
      message,
      stack: error instanceof Error ? error.stack : undefined,
      error,
    })
  }

  return Response.json({ error: message || 'Courier management failed.' }, { status })
}
