import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PayrollAdjustment, StaffAttendance, StaffEmployee, StaffLeave, StaffShift, StaffTab } from '../types'
import { loadDailyAttendance, loadPayrollData, loadStaffDirectory, loadStaffLeaves } from '../services'

export function useAdminStaffData(client: SupabaseClient, activeTab: StaffTab, selectedDate: string, monthKey: string, bounds: { start: string; end: string }, reloadToken: number) {
  const [employees, setEmployees] = useState<StaffEmployee[]>([])
  const [shifts, setShifts] = useState<StaffShift[]>([])
  const [attendance, setAttendance] = useState<StaffAttendance[]>([])
  const [leaves, setLeaves] = useState<StaffLeave[]>([])
  const [monthAttendance, setMonthAttendance] = useState<StaffAttendance[]>([])
  const [monthLeaves, setMonthLeaves] = useState<StaffLeave[]>([])
  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([])
  const [directoryLoading, setDirectoryLoading] = useState(true)
  const [viewLoading, setViewLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const loadDirectory = useCallback(async () => {
    setDirectoryLoading(true)
    setErrorMessage('')
    try {
      const result = await loadStaffDirectory(client)
      setEmployees(result.employees)
      setShifts(result.shifts)
    } catch (error) {
      console.error('[Taj Menna] Staff directory load failed:', error)
      setErrorMessage('Staff records could not be loaded.')
    } finally {
      setDirectoryLoading(false)
    }
  }, [client])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadDirectory(), 0)
    return () => window.clearTimeout(timer)
  }, [loadDirectory])

  useEffect(() => {
    if (activeTab !== 'attendance') return
    let active = true
    const timer = window.setTimeout(() => {
      setViewLoading(true)
      void loadDailyAttendance(client, selectedDate).then(data => {
      if (!active) return
      setAttendance(data)
      setViewLoading(false)
      }).catch(error => {
        if (!active) return
        console.error('[Taj Menna] Daily attendance load failed:', error)
        setErrorMessage('Attendance could not be loaded.')
        setViewLoading(false)
      })
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [activeTab, client, reloadToken, selectedDate])

  useEffect(() => {
    if (activeTab !== 'leaves') return
    let active = true
    const timer = window.setTimeout(() => {
      setViewLoading(true)
      void loadStaffLeaves(client).then(data => {
      if (!active) return
      setLeaves(data)
      setViewLoading(false)
      }).catch(error => {
        if (!active) return
        console.error('[Taj Menna] Staff leave load failed:', error)
        setErrorMessage('Leave requests could not be loaded.')
        setViewLoading(false)
      })
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [activeTab, client, reloadToken])

  useEffect(() => {
    if (activeTab !== 'payroll') return
    let active = true
    const timer = window.setTimeout(() => {
      setViewLoading(true)
      void loadPayrollData(client, monthKey, bounds.start, bounds.end).then(data => {
      if (!active) return
      setMonthAttendance(data.attendance)
      setMonthLeaves(data.leaves)
      setAdjustments(data.adjustments)
      setViewLoading(false)
      }).catch(error => {
        if (!active) return
        console.error('[Taj Menna] Payroll data load failed:', error)
        setErrorMessage('Payroll data could not be loaded.')
        setViewLoading(false)
      })
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [activeTab, bounds.end, bounds.start, client, monthKey, reloadToken])

  return {
    employees, setEmployees, shifts, setShifts, attendance, setAttendance,
    leaves, setLeaves, monthAttendance, setMonthAttendance, monthLeaves,
    setMonthLeaves, adjustments, setAdjustments, directoryLoading, viewLoading,
    errorMessage, setErrorMessage, reloadDirectory: loadDirectory,
  }
}
