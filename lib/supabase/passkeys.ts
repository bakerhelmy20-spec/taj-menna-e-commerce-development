import type { SupabaseClient } from '@supabase/supabase-js'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'

export function webAuthnAvailability(): string | null {
  if (typeof window === 'undefined' || !('PublicKeyCredential' in window)) {
    return 'Passkeys are not supported in this browser. Use a current browser or email/password. / البصمة غير مدعومة في هذا المتصفح.'
  }
  if (!window.isSecureContext) {
    return 'Passkeys require HTTPS (or localhost). Open the secure staff portal URL. / يلزم استخدام HTTPS لتسجيل الدخول بالبصمة.'
  }
  return null
}

export async function passkeyAction(auth: SupabaseClient['auth'], action: 'signIn' | 'register', email?: string) {
  try {
    const { data: { session } } = await auth.getSession()
    const headers: HeadersInit = { 'content-type': 'application/json' }
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`
    const optionsResponse = await fetch(`/api/auth/passkey/${action === 'register' ? 'register-options' : 'login-options'}`, { method: 'POST', headers, credentials: 'include', body: JSON.stringify(email ? { email } : {}) })
    const options = await optionsResponse.json() as Record<string, unknown>
    if (!optionsResponse.ok) throw new Error(typeof options.error === 'string' ? options.error : 'Passkey options could not be created.')
    const response = action === 'register' ? await startRegistration({ optionsJSON: options as never }) : await startAuthentication({ optionsJSON: options as never })
    const verifyResponse = await fetch(`/api/auth/passkey/${action === 'register' ? 'register-verify' : 'login-verify'}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(action === 'signIn' && email ? { ...response, email } : response) })
    const result = await verifyResponse.json() as { error?: string; tokenHash?: string }
    if (!verifyResponse.ok) throw new Error(result.error || 'Passkey verification failed.')
    if (action === 'signIn' && result.tokenHash) { const session = await auth.verifyOtp({ token_hash: result.tokenHash, type: 'magiclink' }); if (session.error) throw session.error; return session }
    return { data: result, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error('Passkey authentication failed.') }
  }
}
