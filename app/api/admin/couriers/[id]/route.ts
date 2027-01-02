import { errorResponse, requireAdmin, AdminApiError } from '@/lib/supabase/admin'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { admin } = await requireAdmin(request)
    const body = (await request.json().catch(() => null)) as { action?: unknown; password?: unknown } | null
    const action = body?.action

    const { data: roleRow, error: roleError } = await admin.from('user_roles').select('role,is_active').eq('user_id', id).maybeSingle()
    if (roleError) throw new AdminApiError(503, 'Could not load courier authorization.')
    const courierRole = roleRow as { role?: string; is_active?: boolean } | null
    if (courierRole?.role !== 'courier') throw new AdminApiError(404, 'Courier account not found.')

    if (action === 'deactivate' || action === 'activate') {
      const isActive = action === 'activate'
      const roleResult = await admin.from('user_roles').update({ role: 'courier', is_active: isActive }).eq('user_id', id)
      const profileResult = await admin.from('profiles').update({ role: 'courier', is_active: isActive }).eq('id', id)
      if (roleResult.error || profileResult.error) {
        await admin.from('user_roles').update({ role: 'courier', is_active: courierRole.is_active }).eq('user_id', id)
        await admin.from('profiles').update({ role: 'courier', is_active: courierRole.is_active }).eq('id', id)
        throw new AdminApiError(500, 'Could not synchronize courier account status.')
      }
      return Response.json({ ok: true, is_active: isActive })
    }

    if (action === 'reset_password') {
      const password = typeof body?.password === 'string' ? body.password : ''
      if (password.length < 8 || password.length > 72) throw new AdminApiError(400, 'Password must be 8–72 characters.')
      const { error } = await admin.auth.admin.updateUserById(id, { password })
      if (error) throw new AdminApiError(500, `Could not reset password: ${error.message}`)
      return Response.json({ ok: true })
    }

    throw new AdminApiError(400, 'Unknown action.')
  } catch (error) {
    return errorResponse(error)
  }
}
