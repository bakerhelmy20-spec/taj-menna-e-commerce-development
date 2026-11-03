import 'server-only'

import { Buffer } from 'node:buffer'
import { createClient as createSupabaseClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { loggingFetch, supabaseAnonKey, supabaseUrl } from './config'

export type CourierAccount = {
  id: string
  email: string
  full_name: string
  phone: string
  is_active: boolean | null
  created_at: string | null
  last_sign_in_at: string | null
}

export class AdminApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

function appProjectRef() {
  return new URL(supabaseUrl).hostname.split('.')[0]
}

// Only accept service-role JWTs that belong to this app's Supabase project.
function isServiceRoleKeyForAppProject(value: string | undefined): value is string {
  const key = value?.trim()
  if (!key) return false

  const [, encodedPayload, signature] = key.split('.')
  if (!encodedPayload || !signature) return false

  try {
    const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as { role?: unknown; ref?: unknown }
    return claims.role === 'service_role' && claims.ref === appProjectRef()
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

function isPublicKeyForAppProject(value: string | undefined): value is string {
  const key = value?.trim()
  if (!key) return false
  if (key.startsWith('sb_publishable_')) return key === supabaseAnonKey.trim()

  const [, encodedPayload, signature] = key.split('.')
  if (!encodedPayload || !signature) return false

  try {
    const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as { role?: unknown; ref?: unknown }
    return claims.role === 'anon' && claims.ref === appProjectRef()
  } catch {
    return false
  }
}

function publicApiKey() {
  const environmentKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (isPublicKeyForAppProject(environmentKey)) return environmentKey

  const configuredKey = supabaseAnonKey.trim()
  if (isPublicKeyForAppProject(configuredKey)) return configuredKey

  throw new AdminApiError(503, 'Supabase public client key is not configured for this app project.')
}

function createPublicClient(accessToken?: string) {
  return createSupabaseClient(supabaseUrl, publicApiKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: loggingFetch,
      ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
    },
  })
}

export function createSignupClient() {
  return createPublicClient()
}

function createOptionalAdminClient() {
  const key = serviceRoleKey()
  return key
    ? createSupabaseClient(supabaseUrl, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: loggingFetch },
    })
    : null
}

export function createAdminClient(): SupabaseClient {
  const admin = createOptionalAdminClient()
  if (!admin) {
    throw new AdminApiError(503, `This account-management action requires a valid Supabase service-role key for project ${appProjectRef()}.`)
  }
  return admin
}

type ServiceRoleMode = 'required' | 'optional' | 'none'

export async function requireAdmin(request: Request, options: { serviceRole?: ServiceRoleMode } = {}) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) throw new AdminApiError(401, 'Missing admin session.')

  const userClient = createPublicClient(token)
  const { data: userData, error: userError } = await userClient.auth.getUser(token)
  if (userError || !userData.user) {
    if (userError) console.error('[v0] Could not verify Supabase admin session:', userError.message)
    throw new AdminApiError(401, 'Admin session is invalid or expired.')
  }

  const { data: profile, error: profileError } = await userClient.schema('public').from('profiles').select('role').eq('id', userData.user.id).maybeSingle()
  if (profileError) {
    console.error('[v0] Could not read admin role from profiles:', profileError.message)
    throw new AdminApiError(500, 'Could not verify admin role.')
  }
  if ((profile as { role?: string } | null)?.role !== 'admin') throw new AdminApiError(403, 'Only admins can manage courier accounts.')

  const serviceRole = options.serviceRole ?? 'required'
  const serviceAdmin = serviceRole === 'none' ? null : createOptionalAdminClient()
  if (serviceRole === 'required' && !serviceAdmin) {
    throw new AdminApiError(503, `This account-management action requires a valid Supabase service-role key for project ${appProjectRef()}.`)
  }

  return {
    admin: serviceAdmin ?? userClient,
    userClient,
    adminUser: userData.user,
    hasServiceRole: Boolean(serviceAdmin),
  }
}

export function isUserActive(user: Pick<User, 'banned_until'> | null | undefined) {
  if (!user?.banned_until) return true
  return new Date(user.banned_until).getTime() <= Date.now()
}

export const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' }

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

  return Response.json({ error: message || 'Courier management failed.' }, { status, headers: NO_STORE_HEADERS })
}
