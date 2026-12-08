import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const cashier = (title: string) => title === 'Cashier'
function clean(body: Record<string, unknown>) {
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const jobTitle = typeof body.job_title === 'string' ? body.job_title.trim() : 'Sales Associate'
  if (fullName.length < 2 || !EMAIL.test(email) || password.length < 8) throw new AdminApiError(400, 'Enter a valid name, email, and password of at least 8 characters.')
  const attendancePin = typeof body.attendance_pin === 'string' && /^\d{4}$/.test(body.attendance_pin) ? body.attendance_pin : ''
  return { fullName, email, password, jobTitle, attendancePin, role: cashier(jobTitle) ? 'cashier' : 'employee' as const }
}
async function rollback(admin: Awaited<ReturnType<typeof requireAdmin>>['admin'], id: string) { await admin.auth.admin.deleteUser(id) }

export async function POST(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    const body = await request.json() as Record<string, unknown>
    const value = clean(body)
    const { data, error } = await admin.auth.admin.createUser({ email: value.email, password: value.password, email_confirm: true, user_metadata: { full_name: value.fullName, role: value.role } })
    if (error || !data.user) throw new AdminApiError(400, error?.message ?? 'Could not create account.')
    let attendancePin = value.attendancePin
    if (!attendancePin) { for (let i = 0; i < 20; i++) { const candidate = String(Math.floor(1000 + Math.random() * 9000)); const exists = await admin.from('staff_employees').select('id').eq('attendance_pin', candidate).maybeSingle(); if (!exists.data) { attendancePin = candidate; break } } }
    if (!attendancePin) throw new AdminApiError(409, 'Could not generate a unique attendance PIN.')
    const row = { store_id: 'default', user_id: data.user.id, email: value.email, full_name: value.fullName, attendance_pin: attendancePin, phone: String(body.phone ?? '').trim(), job_title: value.jobTitle, branch_name: String(body.branch_name ?? 'Main Store').trim(), shift_id: body.shift_id || null, monthly_salary: Number(body.monthly_salary) || 0, working_days_per_month: Number(body.working_days_per_month) || 26, shift_hours_per_day: Number(body.shift_hours_per_day) || 8, hired_at: body.hired_at || new Date().toISOString().slice(0, 10), is_active: true }
    const profile = await admin.from('profiles').upsert({ id: data.user.id, email: value.email, full_name: value.fullName, role: value.role }, { onConflict: 'id' })
    const roles = await admin.from('user_roles').upsert({ user_id: data.user.id, email: value.email, full_name: value.fullName, role: value.role, is_active: true }, { onConflict: 'user_id' })
    const employee = await admin.from('staff_employees').insert(row).select('*').single()
    if (profile.error || roles.error || employee.error) { await rollback(admin, data.user.id); throw new AdminApiError(500, profile.error?.message ?? roles.error?.message ?? employee.error?.message ?? 'Could not save employee.') }
    return Response.json({ employee: employee.data }, { status: 201 })
  } catch (error) { return errorResponse(error, 'employee-management') }
}
