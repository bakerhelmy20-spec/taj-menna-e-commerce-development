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

export async function passkeyAction(auth: SupabaseClient['auth'], action: 'signIn' | 'register') {
  void auth
  void action
  return {
    data: null,
    error: new Error('Passkeys are not yet available in this SDK release. Please sign in with email and password. / ميزة Passkeys غير متاحة بعد في إصدار SDK الحالي. يرجى تسجيل الدخول بالبريد الإلكتروني وكلمة المرور.'),
  }
}
