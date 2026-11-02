import { errorResponse, requireAdmin, AdminApiError } from '@/lib/supabase/admin'

const BAN_FOREVER = '876000h'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { admin } = await requireAdmin(request)
    const body = (await request.json().catch(() => null)) as { action?: unknown; password?: unknown } | null
    const action = body?.action

    const { data: profile, error: profileError } = await admin.schema('public').from('profiles').select('role').eq('id', id).maybeSingle()
    if (profileError) throw new AdminApiError(500, 'Could not load courier profile.')
    if ((profile as { role?: string } | null)?.role !== 'courier') throw new AdminApiError(404, 'Courier account not found.')

    if (action === 'deactivate' || action === 'activate') {
      const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: action === 'deactivate' ? BAN_FOREVER : 'none' })
      if (error) throw new AdminApiError(500, `Could not update account status: ${error.message}`)
      return Response.json({ ok: true, is_active: action === 'activate' })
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
