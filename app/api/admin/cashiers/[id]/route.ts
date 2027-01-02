import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { admin } = await requireAdmin(request)
    const { id } = await params
    if (!UUID_PATTERN.test(id)) throw new AdminApiError(400, 'Invalid cashier account ID.')

    let payload: unknown
    try {
      payload = await request.json()
    } catch {
      throw new AdminApiError(400, 'Request body must be valid JSON.')
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new AdminApiError(400, 'Request body must be a JSON object.')
    }

    const action = (payload as Record<string, unknown>).action
    const { data: role, error: roleError } = await admin
      .from('user_roles')
      .select('user_id, email, full_name, is_active')
      .eq('user_id', id)
      .eq('role', 'cashier')
      .maybeSingle()
    if (roleError) {
      console.error('[cashier-management] Cashier role lookup failed', { code: roleError.code, message: roleError.message })
      throw new AdminApiError(500, 'Could not verify cashier account.')
    }
    if (!role) throw new AdminApiError(404, 'Cashier account not found.')

    if (action === 'activate' || action === 'deactivate') {
      const isActive = action === 'activate'
      const { data: authData, error: authError } = await admin.auth.admin.getUserById(id)
      if (authError || !authData.user?.email) {
        console.error('[cashier-management] Cashier Auth lookup failed', { code: authError?.code, message: authError?.message })
        throw new AdminApiError(500, 'Could not load cashier account details.')
      }
      const email = authData.user.email || role.email
      if (!email) throw new AdminApiError(500, 'Cashier account has no email address.')
      const fullName = role.full_name || authData.user.user_metadata.full_name || null
      const previousRoleActive = role.is_active
      let { error: profileError } = await admin.from('profiles').upsert(
        {
          id,
          email,
          full_name: fullName,
          role: 'cashier',
          is_active: isActive,
        },
        { onConflict: 'id' },
      )
      if (profileError && (profileError.code === '42703' || profileError.code === 'PGRST204')) {
        ;({ error: profileError } = await admin.from('profiles').upsert(
          { id, email, role: 'cashier', is_active: isActive },
          { onConflict: 'id' },
        ))
      }
      if (profileError) {
        console.error('[cashier-management] Cashier profile sync failed', { code: profileError.code, message: profileError.message })
        throw new AdminApiError(500, profileError.code === '22P02'
          ? "Could not set profile role to 'cashier': add the cashier value to public.user_role by applying scripts/cashier-pos.sql."
          : 'Could not synchronize cashier profile role.')
      }
      const { data, error } = await admin
        .from('user_roles')
        .update({ role: 'cashier', is_active: isActive, email, full_name: fullName })
        .eq('user_id', id)
        .eq('role', 'cashier')
        .select('user_id')
        .maybeSingle()
      if (error || !data) {
        console.error('[cashier-management] Cashier status update failed', { code: error?.code, message: error?.message })
        await admin.from('profiles').update({ role: 'cashier', is_active: previousRoleActive }).eq('id', id)
        throw new AdminApiError(500, 'Could not update cashier account status.')
      }
      return Response.json({ ok: true, is_active: isActive })
    }

    if (action === 'reset_password') {
      const password = (payload as Record<string, unknown>).password
      if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
        throw new AdminApiError(400, 'Password must be 8–72 characters.')
      }
      const { error } = await admin.auth.admin.updateUserById(id, { password })
      if (error) {
        console.error('[cashier-management] Cashier password reset failed', { code: error.code, message: error.message })
        throw new AdminApiError(500, 'Could not reset cashier password.')
      }
      return Response.json({ ok: true })
    }

    throw new AdminApiError(400, 'Unknown cashier account action.')
  } catch (error) {
    return errorResponse(error, 'cashier-management')
  }
}
