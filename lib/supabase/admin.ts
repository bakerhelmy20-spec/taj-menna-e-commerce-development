import 'server-only'

import { Buffer } from 'node:buffer'
import { createClient as createSupabaseClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { supabaseAnonKey, supabaseUrl } from './config'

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

function serviceRoleKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim()
}

export function createAdminClient(): SupabaseClient {
  const key = serviceRoleKey()
  if (!key) throw new AdminApiError(503, 'Missing Supabase admin credentials: SUPABASE_SERVICE_ROLE_KEY is not configured.')
  return createSupabaseClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function requireAdmin(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) throw new AdminApiError(401, 'Missing admin session.')
  const serviceKey = serviceRoleKey()
  const admin = serviceKey
    ? createSupabaseClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : createSupabaseClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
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
  console.error('[v0] Courier management request failed:', { status, message })

  return Response.json(
    { error: 'Courier management is temporarily unavailable. Please try again later.' },
    { status },
  )
}
