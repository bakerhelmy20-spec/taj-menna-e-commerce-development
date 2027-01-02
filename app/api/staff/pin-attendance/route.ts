import { AdminApiError, errorResponse, requireRole } from '@/lib/supabase/admin'
import { generateEmployeeOtp, getOtpWindow } from '@/lib/staff-otp'

const cairoDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date())
const cairoClock = (date = new Date()) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)])) as { hour: number; minute: number; second: number }
const clockMinutes = (time: string) => { const [hour, minute] = String(time).slice(0, 5).split(':').map(Number); return hour * 60 + minute }

export async function POST(request: Request) {
  try {
    const { admin, adminUser } = await requireRole(request, ['admin', 'cashier', 'kiosk'])
    const body = await request.json() as { pin?: string; action?: string }; if (!/^\d{6}$/.test(body.pin ?? '') || !['check_in', 'check_out'].includes(body.action ?? '')) throw new AdminApiError(400, 'Enter a valid 6-digit code and action.')
    const { data: attemptState, error: attemptError } = await admin.rpc('check_staff_otp_attempt', { p_actor_id: adminUser.id })
    if (attemptError) throw new AdminApiError(503, 'Attendance verification is temporarily unavailable.')
    const attempt = Array.isArray(attemptState) ? attemptState[0] : attemptState
    if (!attempt || attempt.allowed !== true) throw new AdminApiError(429, 'Too many attendance attempts. Try again later.')
    const window = getOtpWindow(); const { data: employees } = await admin.from('staff_employees').select('*, staff_shifts(*)').eq('is_active', true); const employee = employees?.find(item => generateEmployeeOtp(item.id, window.windowIndex) === body.pin); if (!employee) {
      await admin.rpc('record_staff_otp_failure', { p_actor_id: adminUser.id })
      throw new AdminApiError(401, 'Invalid or expired attendance code.')
    }
    await admin.rpc('reset_staff_otp_attempts', { p_actor_id: adminUser.id })
    const workDate = cairoDate(); const { data: existing } = await admin.from('staff_attendance').select('*').eq('employee_id', employee.id).eq('work_date', workDate).maybeSingle(); const now = new Date()
    if (body.action === 'check_in') { if (existing?.check_in_at) throw new AdminApiError(409, 'Employee is already checked in today.'); const shift = employee.staff_shifts; const current = cairoClock(now); let minutesAfterStart = (current.hour * 60 + current.minute + current.second / 60) - clockMinutes(shift?.start_time ?? `${current.hour}:${current.minute}`); if (minutesAfterStart < 0) minutesAfterStart += 1440; const late = minutesAfterStart > Number(shift?.grace_minutes ?? 0) ? Math.floor(minutesAfterStart) : 0; const status = late > 0 ? 'late' : 'present'; const { error: save } = await admin.from('staff_attendance').upsert({ store_id: employee.store_id, employee_id: employee.id, shift_id: employee.shift_id, work_date: workDate, status, check_in_at: now.toISOString(), check_out_at: null, worked_minutes: 0, late_minutes: late, overtime_minutes: 0, check_in_method: 'pin' }, { onConflict: 'employee_id,work_date' }); if (save) throw save; return Response.json({ employeeName: employee.full_name, jobTitle: employee.job_title, action: body.action, time: now.toISOString(), status, lateMinutes: late, workedMinutes: 0 }) }
    if (!existing?.check_in_at) throw new AdminApiError(409, 'Employee has not checked in today.'); if (existing.check_out_at) throw new AdminApiError(409, 'Employee is already checked out today.'); const worked = Math.max(0, Math.round((now.getTime() - new Date(existing.check_in_at).getTime()) / 60000)); const shiftMinutes = Number(employee.shift_hours_per_day ?? employee.staff_shifts?.shift_hours ?? 8) * 60; const { error: save } = await admin.from('staff_attendance').update({ check_out_at: now.toISOString(), worked_minutes: worked, overtime_minutes: Math.max(0, worked - shiftMinutes), check_in_method: 'pin' }).eq('id', existing.id); if (save) throw save; return Response.json({ employeeName: employee.full_name, jobTitle: employee.job_title, action: body.action, time: now.toISOString(), status: existing.status, lateMinutes: existing.late_minutes ?? 0, workedMinutes: worked })
  } catch (error) { return errorResponse(error, 'pin-attendance') }
}
