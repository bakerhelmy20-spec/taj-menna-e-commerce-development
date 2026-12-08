import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { admin } = await requireAdmin(request); const { id } = await context.params; const body = await request.json() as Record<string, unknown>
    const existing = await admin.from('staff_employees').select('user_id').eq('id', id).maybeSingle()
    if (existing.error || !existing.data) throw new AdminApiError(404, 'Employee not found.')
    const jobTitle = typeof body.job_title === 'string' ? body.job_title : undefined; const role = jobTitle === undefined ? undefined : jobTitle === 'Cashier' ? 'cashier' : 'employee'
    const fields = { ...body }; delete fields.email; delete fields.password; delete fields.user_id; delete fields.role
    if ('attendance_pin' in body && !/^\d{4}$/.test(String(body.attendance_pin ?? ''))) throw new AdminApiError(400, 'Attendance PIN must be exactly 4 digits.')
    if ('is_active' in body) fields.is_active = body.is_active === true
    const { data, error } = await admin.from('staff_employees').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', id).select('*').single()
    if (error || !data) throw new AdminApiError(500, error?.message ?? 'Could not update employee.')
    if (role || 'is_active' in body) {
      const roleUpdate: Record<string, unknown> = {}
      if (role) roleUpdate.role = role
      if ('is_active' in body) roleUpdate.is_active = body.is_active === true
      const roleResult = await admin.from('user_roles').update(roleUpdate).eq('user_id', existing.data.user_id)
      const profileResult = role ? await admin.from('profiles').update({ role }).eq('id', existing.data.user_id) : { error: null }
      if (roleResult.error || profileResult.error) throw new AdminApiError(500, roleResult.error?.message ?? profileResult.error?.message ?? 'Could not sync employee role.')
    }
    if (typeof body.password === 'string' && body.password.length >= 8) { const result = await admin.auth.admin.updateUserById(existing.data.user_id, { password: body.password }); if (result.error) throw new AdminApiError(400, result.error.message) }
    return Response.json({ employee: data })
  } catch (error) { return errorResponse(error, 'employee-management') }
}
