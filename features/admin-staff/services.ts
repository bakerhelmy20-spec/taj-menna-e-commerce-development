import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  PayrollAdjustment,
  StaffAttendance,
  StaffEmployee,
  StaffLeave,
  StaffShift,
} from './types'

const STORE_ID = 'default'

export async function loadStaffDirectory(client: SupabaseClient) {
  const [employees, shifts] = await Promise.all([
    client.from('staff_employees').select('*').eq('store_id', STORE_ID).order('full_name'),
    client.from('staff_shifts').select('*').eq('store_id', STORE_ID).order('name'),
  ])
  if (employees.error || shifts.error) throw employees.error ?? shifts.error
  return {
    employees: (employees.data ?? []) as StaffEmployee[],
    shifts: (shifts.data ?? []) as StaffShift[],
  }
}

export async function loadDailyAttendance(client: SupabaseClient, selectedDate: string) {
  const { data, error } = await client
    .from('staff_attendance')
    .select('*')
    .eq('store_id', STORE_ID)
    .eq('work_date', selectedDate)
  if (error) throw error
  return (data ?? []) as StaffAttendance[]
}

export async function loadStaffLeaves(client: SupabaseClient) {
  const { data, error } = await client
    .from('staff_leaves')
    .select('*')
    .eq('store_id', STORE_ID)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return (data ?? []) as StaffLeave[]
}

export async function loadPayrollData(client: SupabaseClient, monthKey: string, start: string, end: string) {
  const [attendance, leaves, adjustments] = await Promise.all([
    client.from('staff_attendance').select('*').eq('store_id', STORE_ID).gte('work_date', start).lte('work_date', end),
    client.from('staff_leaves').select('*').eq('store_id', STORE_ID).eq('status', 'approved').lte('start_date', end).gte('end_date', start),
    client.from('staff_payroll_adjustments').select('*').eq('store_id', STORE_ID).eq('month_key', monthKey),
  ])
  const error = attendance.error ?? leaves.error ?? adjustments.error
  if (error) throw error
  return {
    attendance: (attendance.data ?? []) as StaffAttendance[],
    leaves: (leaves.data ?? []) as StaffLeave[],
    adjustments: (adjustments.data ?? []) as PayrollAdjustment[],
  }
}

async function authorizedJson(client: SupabaseClient, url: string, init: RequestInit) {
  const session = await client.auth.getSession()
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.data.session?.access_token ?? ''}`,
      ...(init.headers ?? {}),
    },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((body as { error?: string }).error ?? 'Staff operation failed.')
  return body
}

export async function createKioskAccount(client: SupabaseClient, input: { email: string; password: string; label: string }) {
  return authorizedJson(client, '/api/admin/kiosk', { method: 'POST', body: JSON.stringify(input) })
}

export async function saveEmployee(client: SupabaseClient, id: string | null, input: Record<string, unknown>) {
  const body = await authorizedJson(client, id ? `/api/admin/employees/${id}` : '/api/admin/employees', {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(input),
  }) as { employee: StaffEmployee }
  return body.employee
}
