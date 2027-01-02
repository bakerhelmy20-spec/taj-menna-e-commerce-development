import { generateAuthenticationOptions } from '@simplewebauthn/server'
import { admin, webAuthnConfig } from '@/lib/passkey-webauthn'
import { errorResponse, AdminApiError } from '@/lib/supabase/admin'
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!email) throw new AdminApiError(400, 'Email is required.')
    const service = admin()
    const { data: profile } = await service.from('profiles').select('id,role,is_active').eq('email', email).maybeSingle()
    if (!profile || profile.is_active !== true || !['admin', 'employee', 'cashier', 'courier', 'kiosk'].includes(profile.role)) {
      throw new AdminApiError(403, 'Active staff access required.')
    }
    const { data: roleRow } = await service.from('user_roles').select('role,is_active').eq('user_id', profile.id).maybeSingle()
    if (roleRow && (roleRow.is_active !== true || roleRow.role !== profile.role)) {
      throw new AdminApiError(403, 'Active staff access required.')
    }
    const credentials = (await service.from('staff_passkeys').select('credential_id,transports').eq('user_id', profile.id)).data ?? []
    const options = await generateAuthenticationOptions({
      rpID: webAuthnConfig(request).rpID,
      userVerification: 'required',
      allowCredentials: credentials.map(row => ({ id: row.credential_id, transports: row.transports })),
    })
    await service.from('webauthn_challenges').delete().eq('purpose', 'login').eq('user_id', profile.id)
    const { error } = await service.from('webauthn_challenges').insert({
      user_id: profile.id,
      challenge: options.challenge,
      purpose: 'login',
      expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    })
    if (error) throw new AdminApiError(500, 'Could not store Passkey challenge.')
    return Response.json(options)
  } catch (error) {
    return errorResponse(error, 'passkey-login-options')
  }
}
