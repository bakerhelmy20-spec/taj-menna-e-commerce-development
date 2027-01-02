import { verifyAuthenticationResponse } from '@simplewebauthn/server'
import { admin, webAuthnConfig, bytes } from '@/lib/passkey-webauthn'
import { errorResponse, AdminApiError } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    const response = await request.json(); const service = admin()
    const { data: passkey } = await service.from('staff_passkeys').select('id,user_id,credential_id,public_key,sign_count,transports').eq('credential_id', response.id).maybeSingle()
    if (!passkey) throw new AdminApiError(401, 'Passkey is not registered.')
    const { data: loginProfile } = response.email ? await service.from('profiles').select('id').eq('email', String(response.email).toLowerCase()).maybeSingle() : { data: null }
    if (!loginProfile?.id || loginProfile.id !== passkey.user_id) throw new AdminApiError(401, 'Passkey does not match the staff account.')
    const challengeQuery = service.from('webauthn_challenges').select('id,challenge,expires_at').eq('purpose', 'login').eq('user_id', passkey.user_id)
    const { data: challenge } = await challengeQuery.order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (!challenge || new Date(challenge.expires_at).getTime() < Date.now()) throw new AdminApiError(400, 'Passkey login challenge expired.')
    const config = webAuthnConfig(request)
    const result = await verifyAuthenticationResponse({ response, expectedChallenge: challenge.challenge, expectedOrigin: config.origin, expectedRPID: config.rpID, credential: { id: passkey.credential_id, publicKey: bytes(passkey.public_key), counter: Number(passkey.sign_count), transports: passkey.transports }, requireUserVerification: true })
    await service.from('webauthn_challenges').delete().eq('id', challenge.id)
    if (!result.verified) throw new AdminApiError(401, 'Passkey verification failed.')
    const { data: profile } = await service.from('profiles').select('email,role,is_active').eq('id', passkey.user_id).maybeSingle()
    const { data: roleRow } = await service.from('user_roles').select('role,is_active').eq('user_id', passkey.user_id).maybeSingle()
    if (!profile || profile.is_active !== true || !['admin', 'employee', 'cashier', 'courier', 'kiosk'].includes(profile.role)) throw new AdminApiError(403, 'Active staff access required.')
    if (roleRow && (roleRow.is_active !== true || roleRow.role !== profile.role)) throw new AdminApiError(403, 'Active staff access required.')
    const { error: updateError } = await service.from('staff_passkeys').update({ sign_count: result.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq('id', passkey.id)
    if (updateError) throw new AdminApiError(500, 'Could not update Passkey usage.')
    const link = await service.auth.admin.generateLink({ type: 'magiclink', email: profile.email })
    if (link.error || !link.data.properties?.hashed_token) throw new AdminApiError(500, 'Could not create a staff session.')
    return Response.json({ tokenHash: link.data.properties.hashed_token, email: profile.email })
  } catch (error) { return errorResponse(error, 'passkey-login-verify') }
}
