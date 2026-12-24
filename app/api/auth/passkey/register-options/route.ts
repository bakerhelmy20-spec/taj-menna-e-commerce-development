import { registrationOptions } from '@/lib/passkey-webauthn'
import { errorResponse } from '@/lib/supabase/admin'
export async function POST(request: Request) { try { const { options } = await registrationOptions(request); return Response.json(options) } catch (error) { return errorResponse(error, 'passkey-register-options') } }
