import { createHmac, timingSafeEqual } from 'node:crypto'
import { AdminApiError, createAdminClient, errorResponse } from '@/lib/supabase/admin'
export const runtime = 'nodejs'
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim() || ''
const cairoDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date())
function validToken(token: string) { const value = token.trim(); const current = Math.floor(Date.now() / 45000); return [current, current - 1].some(window => { const payload = `default.${window}`; const expected = createHmac('sha256', secret()).update(payload).digest('base64url'); if (/^[A-F0-9]{6}$/i.test(value)) return value.toUpperCase() === expected.slice(0, 6).toUpperCase(); const [store, windowText, provided] = value.split('.'); return store === 'default' && windowText === String(window) && !!provided && expected.length === provided.length && timingSafeEqual(Buffer.from(expected), Buffer.from(provided)) }) }
export async function POST(request: Request) {
  try {
    const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim(); const body = await request.json() as { token?: unknown; action?: unknown }
    if (!bearer || !secret() || typeof body.token !== 'string' || !validToken(body.token) || !['check_in', 'check_out'].includes(String(body.action))) throw new AdminApiError(400, 'The QR code is expired or invalid.')
    const admin = createAdminClient(); const { data, error } = await admin.auth.getUser(bearer); if (error || !data.user) throw new AdminApiError(401, 'Employee session is invalid or expired.')
    const { data: role } = await admin.from('user_roles').select('role,is_active').eq('user_id', data.user.id).maybeSingle(); if (role?.role !== 'employee' || role.is_active !== true) throw new AdminApiError(403, 'Only active employees may use attendance QR.')
    const { data: employee } = await admin.from('staff_employees').select('*, staff_shifts(*)').eq('user_id', data.user.id).eq('is_active', true).maybeSingle(); if (!employee) throw new AdminApiError(404, 'Employee record not found.')
    const shift = employee.staff_shifts as Record<string, unknown> | null; const workDate = cairoDate(); const now = new Date(); const existing = await admin.from('staff_attendance').select('*').eq('employee_id', employee.id).eq('work_date', workDate).maybeSingle(); const checkout = body.action === 'check_out'; const checkIn = existing.data?.check_in_at ? new Date(existing.data.check_in_at) : now
    if (checkout && !existing.data?.check_in_at) throw new AdminApiError(400, 'Check in before checking out.')
    const shiftStart = shift?.start_time ? new Date(`${workDate}T${String(shift.start_time).slice(0, 8)}`) : now; const late = checkout ? Number(existing.data?.late_minutes ?? 0) : Math.max(0, Math.round((now.getTime() - shiftStart.getTime()) / 60000) - Number(shift?.grace_minutes ?? 0)); const worked = checkout ? Math.max(0, Math.round((now.getTime() - checkIn.getTime()) / 60000)) : 0; const shiftMinutes = Number(employee.shift_hours_per_day ?? shift?.shift_hours ?? 8) * 60
    const result = await admin.from('staff_attendance').upsert({ store_id: 'default', employee_id: employee.id, shift_id: employee.shift_id, work_date: workDate, status: late > 0 ? 'late' : 'present', check_in_at: checkIn.toISOString(), check_out_at: checkout ? now.toISOString() : null, worked_minutes: worked, late_minutes: late, overtime_minutes: Math.max(0, worked - shiftMinutes), check_in_method: 'qr' }, { onConflict: 'employee_id,work_date' }).select('*').single()
    if (result.error) throw result.error; return Response.json({ attendance: result.data })
  } catch (error) { return errorResponse(error, 'staff-qr-attendance') }
}
