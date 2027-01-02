import 'server-only'

import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticatorTransport, type CredentialDeviceType } from '@simplewebauthn/server'
import { createAdminClient, AdminApiError } from '@/lib/supabase/admin'

const RP_NAME = 'Taj Menna Staff'
const DEFAULT_HOST = 'v0-taj-meenna.vercel.app'

export function webAuthnConfig(request: Request) {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || request.headers.get('host')?.split(',')[0]?.trim() || (process.env.NODE_ENV === 'production' ? DEFAULT_HOST : 'localhost:3000')
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const protocol = forwardedProto || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')
  if (process.env.NODE_ENV === 'production' && (host.startsWith('localhost') || host.startsWith('127.0.0.1'))) throw new AdminApiError(400, 'Localhost is not allowed for production Passkeys.')
  return { rpID: host.split(':')[0], origin: `${protocol}://${host}` }
}

export function b64(value: Uint8Array | string) { return typeof value === 'string' ? value : Buffer.from(value).toString('base64url') }
export function bytes(value: string) { return new Uint8Array(Buffer.from(value, 'base64url')) }
export function admin() { return createAdminClient() }

export async function currentStaff(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !serviceKey) throw new AdminApiError(500, 'Missing Supabase server configuration.')

  const bearerToken = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
  const service = admin()
  const authResult = bearerToken
    ? await service.auth.getUser(bearerToken)
    : await (await import('@/lib/supabase/server')).createClient().then(client => client.auth.getUser())
  const { data: { user }, error } = authResult
  if (error || !user) throw new AdminApiError(401, 'Staff session required.')
  const { data: roleRow } = await service.from('user_roles').select('role,is_active').eq('user_id', user.id).maybeSingle()
  if (roleRow) {
    if (roleRow.is_active !== true || !['admin', 'employee', 'cashier', 'courier', 'kiosk'].includes(roleRow.role)) throw new AdminApiError(403, 'Active staff access required.')
    return { user, profile: roleRow, service }
  }
  const { data: profile } = await service.from('profiles').select('role,is_active').eq('id', user.id).maybeSingle()
  if (!profile || profile.is_active !== true || !['admin', 'employee', 'cashier', 'courier', 'kiosk'].includes(profile.role)) throw new AdminApiError(403, 'Active staff access required.')
  return { user, profile, service }
}

export async function registrationOptions(request: Request) {
  const { user, service } = await currentStaff(request); const { rpID } = webAuthnConfig(request)
  const { data: existing } = await service.from('staff_passkeys').select('credential_id,transports').eq('user_id', user.id)
  const options = await generateRegistrationOptions({ rpName: RP_NAME, rpID, userID: Uint8Array.from(new TextEncoder().encode(user.id)), userName: user.email ?? user.id, userDisplayName: user.user_metadata?.full_name || user.email || user.id, attestationType: 'none', excludeCredentials: (existing ?? []).map(row => ({ id: row.credential_id, transports: row.transports as AuthenticatorTransport[] })) })
  const { error: deleteError } = await service.from('webauthn_challenges').delete().eq('user_id', user.id).eq('purpose', 'register')
  if (deleteError) throw new AdminApiError(500, 'Could not prepare Passkey challenge storage.')
  const { error } = await service.from('webauthn_challenges').insert({ user_id: user.id, challenge: options.challenge, purpose: 'register', expires_at: new Date(Date.now() + 5 * 60_000).toISOString() })
  if (error) {
    const diagnostic = new AdminApiError(500, 'Could not store Passkey challenge.')
    Object.assign(diagnostic, { code: error.code })
    throw diagnostic
  }
  return { options, user, service }
}

export { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse }
export type { AuthenticatorTransport, CredentialDeviceType }
