import 'server-only'

import { Buffer } from 'node:buffer'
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

// Courier provisioning uses Auth admin APIs and must bypass profiles RLS. Only accept
// service-role JWTs whose embedded project ref matches this app's Supabase project.
function isServiceRoleKeyForAppProject(value: string | undefined): value is string {
  const key = value?.trim()
  if (!key) return false

  const [, encodedPayload, signature] = key.split('.')
  if (!encodedPayload || !signature) return false

  try {
    const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as { role?: unknown; ref?: unknown }
    const projectRef = new URL(supabaseUrl).hostname.split('.')[0]
    return claims.role === 'service_role' && claims.ref === projectRef
  } catch {
    return false
  }
}

function serviceRoleKey() {
  const candidates = [
    process.env.TAJ_MENNA_SUPABASE_SERVICE_ROLE_KEY,
    process.env.JWT,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ]
  return candidates.find(isServiceRoleKeyForAppProject)?.trim()
}

export function createAdminClient(): SupabaseClient {
  const key = serviceRoleKey()
  if (!key) {
    const projectRef = new URL(supabaseUrl).hostname.split('.')[0]
    throw new AdminApiError(503, `Courier account creation is unavailable. Configure TAJ_MENNA_SUPABASE_SERVICE_ROLE_KEY, or a JWT/SUPABASE_SERVICE_ROLE_KEY for Supabase project ${projectRef}, then restart or redeploy the server runtime.`)
  }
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
