import type { SupabaseClient } from '@supabase/supabase-js'

export function webAuthnAvailability(): string | null {
  if (typeof window === 'undefined' || !('PublicKeyCredential' in window)) {
    return 'Passkeys are not supported in this browser. Use a current browser or email/password. / البصمة غير مدعومة في هذا المتصفح.'
  }
  if (!window.isSecureContext) {
    return 'Passkeys require HTTPS (or localhost). Open the secure staff portal URL. / يلزم استخدام HTTPS لتسجيل الدخول بالبصمة.'
  }
  return null
}

type AuthWithOptionalPasskeys = SupabaseClient['auth'] & Record<string, unknown>

export async function passkeyAction(auth: SupabaseClient['auth'], action: 'signIn' | 'register', email?: string) {
  const api = auth as AuthWithOptionalPasskeys
  const names = action === 'signIn'
    ? ['signInWithPasskey', 'signInWithWebAuthn']
    : ['registerPasskey', 'enrollPasskey', 'registerWebAuthn']
  const methodName = names.find(name => typeof api[name] === 'function')
  if (!methodName) {
    return { data: null, error: new Error('Passkeys are not enabled in this Supabase Auth project/SDK. Enable Passkeys in Supabase Auth, then try again. / يجب تفعيل Passkeys في Supabase Auth أولاً.') }
  }
  const method = api[methodName] as (options?: { email?: string }) => Promise<{ data: unknown; error: Error | null }>
  return method(action === 'signIn' && email ? { email } : undefined)
}
