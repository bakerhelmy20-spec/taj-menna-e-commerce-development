import { registrationOptions } from '@/lib/passkey-webauthn'
import { AdminApiError } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    const { options } = await registrationOptions(request)
    return Response.json(options)
  } catch (error) {
    const detail = error && typeof error === 'object' ? error as Record<string, unknown> : null
    const message = error instanceof Error ? error.message : String(error)
    const status = error instanceof AdminApiError ? error.status : 500
    const code = typeof detail?.code === 'string' ? detail.code : error instanceof AdminApiError ? 'PASSKEY_REGISTER_OPTIONS_FAILED' : 'PASSKEY_REGISTER_OPTIONS_UNEXPECTED'
    console.error('[passkey-register-options] Request failed', { status, code, message })
    return Response.json({ error: error instanceof AdminApiError ? message : 'Passkey registration could not be started.' }, { status })
  }
}
