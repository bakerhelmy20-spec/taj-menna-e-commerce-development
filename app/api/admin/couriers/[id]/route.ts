import { errorResponse, requireAdmin, AdminApiError } from '@/lib/supabase/admin'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { admin } = await requireAdmin(request)
    const body = (await request.json().catch(() => null)) as { action?: unknown; password?: unknown } | null
    const action = body?.action

    const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', id).maybeSingle()
    if (profileError) throw new AdminApiError(500, 'Could not load courier profile.')
    if ((profile as { role?: string } | null)?.role !== 'courier') throw new AdminApiError(404, 'Courier account not found.')

    if (action === 'deactivate' || action === 'activate') {
      const isActive = action === 'activate'
      const { error } = await admin.from('profiles').update({ is_active: isActive }).eq('id', id)
      if (error) {
        console.error('[v0] Courier profile status update failed:', error)
        throw new AdminApiError(500, 'Could not update courier profile status.')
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
