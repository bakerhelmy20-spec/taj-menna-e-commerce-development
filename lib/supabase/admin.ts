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

// The connected integration's SUPABASE_SERVICE_ROLE_KEY belongs to a different project.
// Prefer the Taj Menna-specific key; JWT is the configured fallback for the same project.
function serviceRoleKey() {
  return process.env.TAJ_MENNA_SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.JWT?.trim()
}

export function createAdminClient(): SupabaseClient {
  const key = serviceRoleKey()
  if (!key) throw new AdminApiError(503, 'Missing Supabase admin credentials: neither TAJ_MENNA_SUPABASE_SERVICE_ROLE_KEY nor JWT is configured.')
  return createSupabaseClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function requireAdmin(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) throw new AdminApiError(401, 'Missing admin session.')
  const admin = createAdminClient()
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) throw new AdminApiError(401, 'Admin session is invalid or expired.')
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', userData.user.id).maybeSingle()
  if (profileError) throw new AdminApiError(500, 'Could not verify admin role.')
  if ((profile as { role?: string } | null)?.role !== 'admin') throw new AdminApiError(403, 'Only admins can manage courier accounts.')
  return { admin, adminUser: userData.user }
}

export function isUserActive(user: Pick<User, 'banned_until'> | null | undefined) {
  if (!user?.banned_until) return true
  return new Date(user.banned_until).getTime() <= Date.now()
}

export function errorResponse(error: unknown) {
  if (error instanceof AdminApiError && error.status < 500) {
    return Response.json({ error: error.message }, { status: error.status })
  }

  const message = error instanceof Error ? error.message : String(error)
  console.error('[v0] Courier admin API failed:', message)
  const status = error instanceof AdminApiError ? error.status : 500

  return Response.json(
    { error: 'Courier management is temporarily unavailable. Please try again later.' },
    { status },
  )
}
