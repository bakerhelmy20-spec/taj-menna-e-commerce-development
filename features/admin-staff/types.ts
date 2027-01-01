export type StaffShift = {
  id: string
  store_id: string
  name: string
  start_time: string
  end_time: string
  shift_hours: number
  grace_minutes: number
  weekly_off_days: string[]
  is_active: boolean
}

export type StaffEmployee = {
  id: string
  store_id: string
  full_name: string
  email: string
  phone: string
  job_title: string
  branch_name: string
  shift_id: string | null
  monthly_salary: number
  working_days_per_month: number
  shift_hours_per_day: number
  hired_at: string
  is_active: boolean
}

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'on_leave' | 'off_day'
export type StaffAttendance = {
  id: string
  store_id: string
  employee_id: string
  work_date: string
  shift_id: string | null
  status: AttendanceStatus
  check_in_at: string | null
  check_out_at: string | null
  worked_minutes: number
  late_minutes: number
  overtime_minutes: number
  notes: string
}
export type ExistingAttendanceRecord = Pick<
  StaffAttendance,
  'work_date' | 'shift_id' | 'check_in_at' | 'check_out_at' | 'worked_minutes' | 'late_minutes' | 'overtime_minutes' | 'notes'
>
export type LeaveType = 'annual' | 'sick' | 'casual' | 'unpaid'
export type LeaveStatus = 'pending' | 'approved' | 'rejected'
export type StaffLeave = {
  id: string
  store_id: string
  employee_id: string
  leave_type: LeaveType
  start_date: string
  end_date: string
  is_paid: boolean
  status: LeaveStatus
  reason: string
  reviewed_by: string | null
  created_at: string
}
export type PayrollAdjustment = {
  id: string
  store_id: string
  employee_id: string
  month_key: string
  bonuses: number
  advances: number
  manual_deductions: number
  notes: string
  is_paid: boolean
  paid_at: string | null
  updated_at: string
}
export type EmployeeDraft = {
  email: string
  password: string
  full_name: string
  phone: string
  job_title: string
  branch_name: string
  shift_id: string
  monthly_salary: string
  working_days_per_month: string
  shift_hours_per_day: string
  hired_at: string
  is_active: boolean
}
export type ShiftDraft = {
  name: string
  start_time: string
  end_time: string
  shift_hours: string
  grace_minutes: string
  weekly_off_days: string[]
  is_active: boolean
}
export type LeaveDraft = {
  employee_id: string
  leave_type: LeaveType
  start_date: string
  end_date: string
  is_paid: boolean
  reason: string
}
export type TimeDraft = { checkIn: string; checkOut: string }
export type AdjustmentDraft = { bonuses: string; advances: string; manual_deductions: string }
export type StaffTab = 'attendance' | 'employees' | 'leaves' | 'payroll'
export type PayrollSummary = {
  employee: StaffEmployee
  adjustment: PayrollAdjustment | null
  baseSalary: number
  expectedMonthlyHours: number
  hourlyRate: number
  dailyRate: number
  presentDays: number
  lateMinutes: number
  absentDays: number
  leaveDays: number
  unpaidLeaveDays: number
  overtimeMinutes: number
  bonuses: number
  advances: number
  manualDeductions: number
  lateDeduction: number
  absenceDeduction: number
  overtimePay: number
  earlyLeaveMinutes: number
  earlyLeaveDeduction: number
  netSalary: number
}
