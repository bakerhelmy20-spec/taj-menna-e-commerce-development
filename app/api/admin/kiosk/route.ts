import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    const body = await request.json() as { email?: string; password?: string; label?: string }
    const email = body.email?.trim().toLowerCase(); const password = body.password ?? ''; const label = body.label?.trim() || 'Store Attendance Kiosk'
    if (!email || password.length < 8) throw new AdminApiError(400, 'Enter a valid email and a password of at least 8 characters.')
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: label } }); if (error || !data.user) throw error ?? new AdminApiError(500, 'Could not create kiosk account.')
    const profile = await admin.from('profiles').upsert({ id: data.user.id, email, full_name: label, role: 'kiosk', is_active: true }, { onConflict: 'id' }); if (profile.error) throw profile.error
    const roles = await admin.from('user_roles').upsert({ user_id: data.user.id, email, full_name: label, role: 'kiosk', is_active: true }, { onConflict: 'user_id' }); if (roles.error) throw roles.error
    return Response.json({ id: data.user.id, email, label })
  } catch (error) { return errorResponse(error, 'admin-kiosk') }
}
