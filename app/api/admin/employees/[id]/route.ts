import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { admin } = await requireAdmin(request); const { id } = await context.params; const body = await request.json() as Record<string, unknown>
    const existing = await admin.from('staff_employees').select('user_id, full_name, email, is_active').eq('id', id).maybeSingle()
    if (existing.error || !existing.data) throw new AdminApiError(404, 'Employee not found.')
    const jobTitle = typeof body.job_title === 'string' ? body.job_title : undefined; const role = jobTitle === undefined ? undefined : jobTitle === 'Cashier' ? 'cashier' : 'employee'
    const employeeColumns = ['full_name', 'phone', 'job_title', 'branch_name', 'shift_id', 'monthly_salary', 'working_days_per_month', 'shift_hours_per_day', 'hired_at', 'is_active'] as const
    const fields = Object.fromEntries(employeeColumns.filter(column => column in body).map(column => [column, body[column]])) as Record<string, unknown>
    if ('is_active' in body) fields.is_active = body.is_active === true
    const previousEmployee = existing.data
    const { data, error } = await admin.from('staff_employees').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', id).select('*').single()
    if (error || !data) throw new AdminApiError(500, error?.message ?? 'Could not update employee.')
    const userId = existing.data.user_id
    if (userId && (role || 'is_active' in body || typeof body.email === 'string' || typeof body.full_name === 'string')) {
      const roleUpdate: Record<string, unknown> = {}
      if (role) roleUpdate.role = role
      if ('is_active' in body) roleUpdate.is_active = body.is_active === true
      if (typeof body.email === 'string') roleUpdate.email = body.email.trim().toLowerCase()
      if (typeof body.full_name === 'string') roleUpdate.full_name = body.full_name.trim()
      const roleResult = await admin.from('user_roles').update(roleUpdate).eq('user_id', userId)
      const profileUpdate: Record<string, unknown> = {}
      if (role) profileUpdate.role = role
      if ('is_active' in body) profileUpdate.is_active = body.is_active === true
      if (typeof body.email === 'string') profileUpdate.email = body.email.trim().toLowerCase()
      if (typeof body.full_name === 'string') profileUpdate.full_name = body.full_name.trim()
      const profileResult = await admin.from('profiles').update(profileUpdate).eq('id', userId)
      if (roleResult.error || profileResult.error) {
        await admin.from('staff_employees').update(previousEmployee).eq('id', id)
        throw new AdminApiError(500, 'Could not synchronize employee account status.')
      }
    }
    if (userId && typeof body.email === 'string') {
      const email = body.email.trim().toLowerCase()
      const authEmail = await admin.auth.admin.updateUserById(userId, { email })
      if (authEmail.error) throw new AdminApiError(400, 'Could not synchronize employee email.')
    }
    if (userId && typeof body.password === 'string' && body.password.length >= 8) {
      const result = await admin.auth.admin.updateUserById(userId, { password: body.password })
      if (result.error) throw new AdminApiError(400, 'Could not update employee password.')
    }
    return Response.json({ employee: data })
  } catch (error) { return errorResponse(error, 'employee-management') }
}
