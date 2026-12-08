import { createHmac } from 'node:crypto'
import { AdminApiError, createAdminClient, errorResponse } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim() || ''
const signature = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

export async function GET(request: Request) {
  try {
    const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
    if (!bearer || !secret()) throw new AdminApiError(401, 'A valid staff session is required.')
    const admin = createAdminClient(); const { data, error } = await admin.auth.getUser(bearer)
    if (error || !data.user) throw new AdminApiError(401, 'Staff session is invalid or expired.')
    const { data: role } = await admin.from('user_roles').select('role,is_active').eq('user_id', data.user.id).maybeSingle()
    if (!role?.is_active || !['admin', 'cashier'].includes(role.role)) throw new AdminApiError(403, 'Only active cashiers or admins may display attendance QR codes.')
    const window = Math.floor(Date.now() / 45000); const payload = `default.${window}`
    const token = `${payload}.${signature(payload)}`; const expiresAt = (window + 1) * 45000
    return Response.json({ token, expiresInSeconds: Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000)), expiresAt, fallbackCode: signature(payload).slice(0, 6).toUpperCase() })
  } catch (error) { return errorResponse(error, 'staff-qr-token') }
}
