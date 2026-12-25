"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Check,
  Clock3,
  Pencil,
  Plus,
  Printer,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { StaffPinKioskModal } from "./staff-pin-kiosk-modal";
import { createClient } from "@/lib/supabase/client";
import { calculateStaffPayroll } from "@/lib/staff-payroll";

type StaffShift = {
  id: string;
  store_id: string;
  name: string;
  start_time: string;
  end_time: string;
  shift_hours: number;
  grace_minutes: number;
  weekly_off_days: string[];
  is_active: boolean;
};

type StaffEmployee = {
  id: string;
  store_id: string;
  full_name: string;
  email: string;
  phone: string;
  job_title: string;
  branch_name: string;
  shift_id: string | null;
  monthly_salary: number;
  working_days_per_month: number;
  shift_hours_per_day: number;
  hired_at: string;
  is_active: boolean;
};

type AttendanceStatus = "present" | "late" | "absent" | "on_leave" | "off_day";

type StaffAttendance = {
  id: string;
  store_id: string;
  employee_id: string;
  work_date: string;
  shift_id: string | null;
  status: AttendanceStatus;
  check_in_at: string | null;
  check_out_at: string | null;
  worked_minutes: number;
  late_minutes: number;
  overtime_minutes: number;
  notes: string;
};

type ExistingAttendanceRecord = Pick<
  StaffAttendance,
  | "work_date"
  | "shift_id"
  | "check_in_at"
  | "check_out_at"
  | "worked_minutes"
  | "late_minutes"
  | "overtime_minutes"
  | "notes"
>;

type LeaveType = "annual" | "sick" | "casual" | "unpaid";
type LeaveStatus = "pending" | "approved" | "rejected";

type StaffLeave = {
  id: string;
  store_id: string;
  employee_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  is_paid: boolean;
  status: LeaveStatus;
  reason: string;
  reviewed_by: string | null;
  created_at: string;
};

type PayrollAdjustment = {
  id: string;
  store_id: string;
  employee_id: string;
  month_key: string;
  bonuses: number;
  advances: number;
  manual_deductions: number;
  notes: string;
  is_paid: boolean;
  paid_at: string | null;
  updated_at: string;
};

type EmployeeDraft = {
  email: string;
  password: string;
  full_name: string;
  phone: string;
  job_title: string;
  branch_name: string;
  shift_id: string;
  monthly_salary: string;
  working_days_per_month: string;
  shift_hours_per_day: string;
  hired_at: string;
  is_active: boolean;
};

type ShiftDraft = {
  name: string;
  start_time: string;
  end_time: string;
  shift_hours: string;
  grace_minutes: string;
  weekly_off_days: string[];
  is_active: boolean;
};

type LeaveDraft = {
  employee_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  is_paid: boolean;
  reason: string;
};

type TimeDraft = { checkIn: string; checkOut: string };
type AdjustmentDraft = {
  bonuses: string;
  advances: string;
  manual_deductions: string;
};
type StaffTab = "attendance" | "employees" | "leaves" | "payroll";

type PayrollSummary = {
  employee: StaffEmployee;
  adjustment: PayrollAdjustment | null;
  baseSalary: number;
  expectedMonthlyHours: number;
  hourlyRate: number;
  dailyRate: number;
  presentDays: number;
  lateMinutes: number;
  absentDays: number;
  leaveDays: number;
  unpaidLeaveDays: number;
  overtimeMinutes: number;
  bonuses: number;
  advances: number;
  manualDeductions: number;
  lateDeduction: number;
  absenceDeduction: number;
  overtimePay: number;
  earlyLeaveMinutes: number;
  earlyLeaveDeduction: number;
  netSalary: number;
};

const STORE_ID = "default";
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const LEAVE_TYPES: LeaveType[] = ["annual", "sick", "casual", "unpaid"];

function copy(isArabic: boolean, english: string, arabic: string) {
  return isArabic ? arabic : english;
}

function localDateValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function currentMonthValue(date: Date) {
  return localDateValue(date).slice(0, 7);
}

function monthBounds(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${monthKey}-01`,
    end: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
  };
}

function dateRange(start: string, end: string) {
  const dates: string[] = [];
  const current = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  if (
    !Number.isFinite(current.getTime()) ||
    !Number.isFinite(last.getTime()) ||
    current > last
  )
    return dates;
  while (current <= last) {
    dates.push(localDateValue(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

function localTimeValue(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function currentTimeValue() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function minutesFromTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes)
    ? hours * 60 + minutes
    : 0;
}

function timestampForDate(date: string, time: string, previousTime?: string) {
  if (!time) return null;
  const value = new Date(`${date}T${time}:00`);
  if (!Number.isFinite(value.getTime())) return null;
  if (previousTime && time < previousTime) value.setDate(value.getDate() + 1);
  return value.toISOString();
}

function lateMinutesFor(checkIn: string, shift: StaffShift | undefined) {
  if (!checkIn || !shift) return 0;
  let checkInMinutes = minutesFromTime(checkIn);
  const shiftStart = minutesFromTime(shift.start_time);
  if (checkInMinutes < shiftStart) checkInMinutes += 24 * 60;
  return Math.max(
    0,
    checkInMinutes - shiftStart - Math.max(0, shift.grace_minutes),
  );
}

function workedMinutesFor(checkIn: string, checkOut: string) {
  if (!checkIn || !checkOut) return 0;
  let worked = minutesFromTime(checkOut) - minutesFromTime(checkIn);
  if (worked < 0) worked += 24 * 60;
  return worked;
}

function isShiftOffDay(date: string, shift: StaffShift | undefined) {
  if (!shift) return false;
  const weekday = new Date(`${date}T00:00:00`)
    .toLocaleDateString("en-US", { weekday: "long" })
    .toLowerCase();
  return shift.weekly_off_days.some(
    (day) => day.trim().toLowerCase() === weekday,
  );
}

function numberValue(value: number | string | null | undefined) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function payrollDraft(adjustment?: PayrollAdjustment | null): AdjustmentDraft {
  return {
    bonuses: String(numberValue(adjustment?.bonuses)),
    advances: String(numberValue(adjustment?.advances)),
    manual_deductions: String(numberValue(adjustment?.manual_deductions)),
  };
}

function buildPayrollSummary(
  employee: StaffEmployee,
  monthKey: string,
  attendance: StaffAttendance[],
  leaves: StaffLeave[],
  adjustment: PayrollAdjustment | null,
  draft?: AdjustmentDraft,
): PayrollSummary {
  const bounds = monthBounds(monthKey);
  const logs = attendance.filter((row) => row.employee_id === employee.id);
  const workedLogs = logs.filter(
    (row) => row.status === "present" || row.status === "late",
  );
  const absentDates = new Set(
    logs.filter((row) => row.status === "absent").map((row) => row.work_date),
  );
  const leaveDates = new Set(
    logs.filter((row) => row.status === "on_leave").map((row) => row.work_date),
  );
  const unpaidLeaveDates = new Set<string>();
  leaves
    .filter(
      (leave) =>
        leave.employee_id === employee.id && leave.status === "approved",
    )
    .forEach((leave) => {
      const dates = dateRange(
        leave.start_date < bounds.start ? bounds.start : leave.start_date,
        leave.end_date > bounds.end ? bounds.end : leave.end_date,
      );
      dates.forEach((date) => {
        leaveDates.add(date);
        if (!leave.is_paid || leave.leave_type === "unpaid")
          unpaidLeaveDates.add(date);
      });
    });

  const baseSalary = numberValue(employee.monthly_salary);
  const workingDays = Math.max(1, numberValue(employee.working_days_per_month));
  const expectedMonthlyHours =
    workingDays * Math.max(0, numberValue(employee.shift_hours_per_day));
  const hourlyRate =
    expectedMonthlyHours > 0 ? baseSalary / expectedMonthlyHours : 0;
  const dailyRate = baseSalary / workingDays;
  const lateMinutes = workedLogs.reduce(
    (sum, row) => sum + Math.max(0, numberValue(row.late_minutes)),
    0,
  );
  const overtimeMinutes = workedLogs.reduce(
    (sum, row) => sum + Math.max(0, numberValue(row.overtime_minutes)),
    0,
  );
  const shiftMinutes =
    Math.max(0, numberValue(employee.shift_hours_per_day)) * 60;
  const earlyLeaveMinutes = workedLogs.reduce((sum, row) => {
    if (!row.check_out_at || !shiftMinutes) return sum;
    return (
      sum +
      Math.max(
        0,
        shiftMinutes -
          numberValue(row.late_minutes) -
          numberValue(row.worked_minutes),
      )
    );
  }, 0);
  const absentDays = [...absentDates].filter(
    (date) => !unpaidLeaveDates.has(date),
  ).length;
  const bonuses = Math.max(
    0,
    numberValue(draft?.bonuses ?? adjustment?.bonuses),
  );
  const advances = Math.max(
    0,
    numberValue(draft?.advances ?? adjustment?.advances),
  );
  const manualDeductions = Math.max(
    0,
    numberValue(draft?.manual_deductions ?? adjustment?.manual_deductions),
  );
  const lateDeduction = (lateMinutes / 60) * hourlyRate;
  const absenceDeduction = (absentDays + unpaidLeaveDates.size) * dailyRate;
  const overtimePay = (overtimeMinutes / 60) * hourlyRate;
  const earlyLeaveDeduction = (earlyLeaveMinutes / 60) * hourlyRate;
  const netSalary = Math.max(
    0,
    baseSalary +
      overtimePay +
      bonuses -
      lateDeduction -
      absenceDeduction -
      earlyLeaveDeduction -
      advances -
      manualDeductions,
  );

  return {
    employee,
    adjustment,
    baseSalary,
    expectedMonthlyHours,
    hourlyRate,
    dailyRate,
    presentDays: new Set(workedLogs.map((row) => row.work_date)).size,
    lateMinutes,
    absentDays,
    leaveDays: leaveDates.size,
    unpaidLeaveDays: unpaidLeaveDates.size,
    overtimeMinutes,
    bonuses,
    advances,
    manualDeductions,
    lateDeduction,
    absenceDeduction,
    overtimePay,
    earlyLeaveMinutes,
    earlyLeaveDeduction,
    netSalary,
  };
}

function formatCurrency(value: number, isArabic: boolean) {
  const amount = numberValue(value).toLocaleString(
    isArabic ? "ar-EG" : "en-EG",
    { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  );
  return `${amount} ${isArabic ? "ج.م" : "EGP"}`;
}

function attendanceStatusLabel(
  status: AttendanceStatus | "unmarked",
  isArabic: boolean,
) {
  const labels: Record<AttendanceStatus | "unmarked", [string, string]> = {
    present: ["Present", "حاضر"],
    late: ["Late", "متأخر"],
    absent: ["Absent", "غائب"],
    on_leave: ["On leave", "في إجازة"],
    off_day: ["Off day", "عطلة أسبوعية"],
    unmarked: ["Not marked", "لم يُسجّل"],
  };
  return copy(isArabic, ...labels[status]);
}

function leaveTypeLabel(type: LeaveType, isArabic: boolean) {
  const labels: Record<LeaveType, [string, string]> = {
    annual: ["Annual", "سنوية"],
    sick: ["Sick", "مرضية"],
    casual: ["Casual", "عارضة"],
    unpaid: ["Unpaid", "بدون أجر"],
  };
  return copy(isArabic, ...labels[type]);
}

export function AdminStaffManagement({ isArabic }: { isArabic: boolean }) {
  const client = useMemo(() => createClient(), []);
  const [activeTab, setActiveTab] = useState<StaffTab>("attendance");
  const [employees, setEmployees] = useState<StaffEmployee[]>([]);
  const [shifts, setShifts] = useState<StaffShift[]>([]);
  const [attendance, setAttendance] = useState<StaffAttendance[]>([]);
  const [leaves, setLeaves] = useState<StaffLeave[]>([]);
  const [monthAttendance, setMonthAttendance] = useState<StaffAttendance[]>([]);
  const [monthLeaves, setMonthLeaves] = useState<StaffLeave[]>([]);
  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([]);
  const [payrollDrafts, setPayrollDrafts] = useState<
    Record<string, AdjustmentDraft>
  >({});
  const [selectedDate, setSelectedDate] = useState(() =>
    localDateValue(new Date()),
  );
  const [monthKey, setMonthKey] = useState(() => currentMonthValue(new Date()));
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [viewLoading, setViewLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [employeeFormOpen, setEmployeeFormOpen] = useState(false);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(
    null,
  );
  const [employeeDraft, setEmployeeDraft] = useState<EmployeeDraft>(() => ({
    email: "",
    password: "",
    full_name: "",
    phone: "",
    job_title: "Sales Associate",
    branch_name: "Main Store",
    shift_id: "",
    monthly_salary: "0",
    working_days_per_month: "26",
    shift_hours_per_day: "8",
    hired_at: localDateValue(new Date()),
    is_active: true,
  }));
  const [shiftsPanelOpen, setShiftsPanelOpen] = useState(false);
  const [shiftFormOpen, setShiftFormOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftDraft, setShiftDraft] = useState<ShiftDraft>({
    name: "",
    start_time: "10:00",
    end_time: "18:00",
    shift_hours: "8",
    grace_minutes: "15",
    weekly_off_days: ["Friday"],
    is_active: true,
  });
  const [leaveDraft, setLeaveDraft] = useState<LeaveDraft>(() => ({
    employee_id: "",
    leave_type: "annual",
    start_date: localDateValue(new Date()),
    end_date: localDateValue(new Date()),
    is_paid: true,
    reason: "",
  }));
  const [timeDrafts, setTimeDrafts] = useState<Record<string, TimeDraft>>({});
  const [attendanceSavingId, setAttendanceSavingId] = useState<string | null>(
    null,
  );
  const [employeeSaving, setEmployeeSaving] = useState(false);
  const [shiftSaving, setShiftSaving] = useState(false);
  const [leaveSaving, setLeaveSaving] = useState(false);
  const [leaveReviewingId, setLeaveReviewingId] = useState<string | null>(null);
  const [payrollSavingId, setPayrollSavingId] = useState<string | null>(null);
  const [activePayslip, setActivePayslip] = useState<PayrollSummary | null>(
    null,
  );
  const [pinKioskOpen, setPinKioskOpen] = useState(false);
  const [kioskDraft, setKioskDraft] = useState({
    email: "",
    password: "",
    label: "",
  });
  const [kioskSaving, setKioskSaving] = useState(false);
  const [kioskMessage, setKioskMessage] = useState("");

  const createKioskAccount = async (event: FormEvent) => {
    event.preventDefault();
    setKioskSaving(true);
    setKioskMessage("");
    try {
      const session = await client.auth.getSession();
      const response = await fetch("/api/admin/kiosk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify(kioskDraft),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error ?? "Could not create kiosk account.");
      setKioskMessage(`Kiosk account created: ${data.email}`);
      setKioskDraft({ email: "", password: "", label: "" });
    } catch (error) {
      setKioskMessage(
        error instanceof Error
          ? error.message
          : "Could not create kiosk account.",
      );
    } finally {
      setKioskSaving(false);
    }
  };

  const activeEmployees = useMemo(
    () => employees.filter((employee) => employee.is_active),
    [employees],
  );
  const employeeById = useMemo(
    () => new Map(employees.map((employee) => [employee.id, employee])),
    [employees],
  );
  const shiftById = useMemo(
    () => new Map(shifts.map((shift) => [shift.id, shift])),
    [shifts],
  );
  const attendanceByEmployee = useMemo(
    () => new Map(attendance.map((row) => [row.employee_id, row])),
    [attendance],
  );

  const loadDirectory = useCallback(async () => {
    setDirectoryLoading(true);
    setErrorMessage("");
    try {
      const [employeeResult, shiftResult] = await Promise.all([
        client
          .from("staff_employees")
          .select("*")
          .eq("store_id", STORE_ID)
          .order("full_name"),
        client
          .from("staff_shifts")
          .select("*")
          .eq("store_id", STORE_ID)
          .order("name"),
      ]);
      if (employeeResult.error || shiftResult.error) {
        const error = employeeResult.error ?? shiftResult.error;
        console.error(
          "[Taj Menna] Staff directory load failed:",
          error.message,
        );
        setErrorMessage(
          copy(
            isArabic,
            "Staff records could not be loaded. Check table access and try again.",
            "تعذر تحميل بيانات الموظفين. تحققي من صلاحيات الجداول ثم حاولي مجدداً.",
          ),
        );
        return;
      }
      setEmployees((employeeResult.data ?? []) as StaffEmployee[]);
      setShifts((shiftResult.data ?? []) as StaffShift[]);
    } catch (loadError) {
      console.error("[Taj Menna] Staff directory load failed:", loadError);
      setErrorMessage(
        copy(
          isArabic,
          "Staff records could not be loaded.",
          "تعذر تحميل بيانات الموظفين.",
        ),
      );
    } finally {
      setDirectoryLoading(false);
    }
  }, [client, isArabic]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (activeTab !== "attendance") return;
    let active = true;
    const loadAttendance = async () => {
      setViewLoading(true);
      setErrorMessage("");
      const { data, error } = await client
        .from("staff_attendance")
        .select("*")
        .eq("store_id", STORE_ID)
        .eq("work_date", selectedDate);
      if (!active) return;
      if (error) {
        console.error(
          "[Taj Menna] Daily attendance load failed:",
          error.message,
        );
        setErrorMessage(
          copy(
            isArabic,
            "Attendance could not be loaded.",
            "تعذر تحميل سجل الحضور.",
          ),
        );
      } else {
        setAttendance((data ?? []) as StaffAttendance[]);
      }
      setViewLoading(false);
    };
    void loadAttendance();
    return () => {
      active = false;
    };
  }, [activeTab, client, isArabic, reloadToken, selectedDate]);

  useEffect(() => {
    if (activeTab !== "leaves") return;
    let active = true;
    const loadLeaves = async () => {
      setViewLoading(true);
      setErrorMessage("");
      const { data, error } = await client
        .from("staff_leaves")
        .select("*")
        .eq("store_id", STORE_ID)
        .order("created_at", { ascending: false })
        .limit(200);
      if (!active) return;
      if (error) {
        console.error("[Taj Menna] Staff leave load failed:", error.message);
        setErrorMessage(
          copy(
            isArabic,
            "Leave requests could not be loaded.",
            "تعذر تحميل طلبات الإجازات.",
          ),
        );
      } else {
        setLeaves((data ?? []) as StaffLeave[]);
      }
      setViewLoading(false);
    };
    void loadLeaves();
    return () => {
      active = false;
    };
  }, [activeTab, client, isArabic, reloadToken]);

  useEffect(() => {
    if (activeTab !== "payroll") return;
    let active = true;
    const loadPayroll = async () => {
      setViewLoading(true);
      setErrorMessage("");
      const bounds = monthBounds(monthKey);
      const [attendanceResult, leaveResult, adjustmentResult] =
        await Promise.all([
          client
            .from("staff_attendance")
            .select("*")
            .eq("store_id", STORE_ID)
            .gte("work_date", bounds.start)
            .lte("work_date", bounds.end),
          client
            .from("staff_leaves")
            .select("*")
            .eq("store_id", STORE_ID)
            .eq("status", "approved")
            .lte("start_date", bounds.end)
            .gte("end_date", bounds.start),
          client
            .from("staff_payroll_adjustments")
            .select("*")
            .eq("store_id", STORE_ID)
            .eq("month_key", monthKey),
        ]);
      if (!active) return;
      const failed =
        attendanceResult.error ?? leaveResult.error ?? adjustmentResult.error;
      if (failed) {
        console.error("[Taj Menna] Payroll data load failed:", failed.message);
        setErrorMessage(
          copy(
            isArabic,
            "Payroll data could not be loaded.",
            "تعذر تحميل بيانات المرتبات.",
          ),
        );
      } else {
        const loadedAdjustments = (adjustmentResult.data ??
          []) as PayrollAdjustment[];
        setMonthAttendance((attendanceResult.data ?? []) as StaffAttendance[]);
        setMonthLeaves((leaveResult.data ?? []) as StaffLeave[]);
        setAdjustments(loadedAdjustments);
        setPayrollDrafts(
          Object.fromEntries(
            loadedAdjustments.map((adjustment) => [
              adjustment.employee_id,
              payrollDraft(adjustment),
            ]),
          ),
        );
      }
      setViewLoading(false);
    };
    void loadPayroll();
    return () => {
      active = false;
    };
  }, [activeTab, client, isArabic, monthKey, reloadToken]);

  useEffect(() => {
    if (!employees.length) return;
    setLeaveDraft((current) =>
      current.employee_id
        ? current
        : { ...current, employee_id: activeEmployees[0]?.id ?? "" },
    );
  }, [activeEmployees, employees.length]);

  useEffect(() => {
    if (!activePayslip) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActivePayslip(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [activePayslip]);

  const payrollSummaries = useMemo(
    () =>
      activeEmployees.map((employee) => {
        const adjustment =
          adjustments.find((row) => row.employee_id === employee.id) ?? null;
        const draft = payrollDrafts[employee.id];
        return calculateStaffPayroll(
          employee,
          monthKey,
          monthAttendance.filter((row) => row.employee_id === employee.id),
          monthLeaves.filter((row) => row.employee_id === employee.id),
          { ...adjustment, ...draft },
        );
      }),
    [
      activeEmployees,
      adjustments,
      monthAttendance,
      monthKey,
      monthLeaves,
      payrollDrafts,
    ],
  );

  const staffOverview = useMemo(() => {
    const today = localDateValue(new Date());
    return {
      active: activeEmployees.length,
      presentToday:
        selectedDate === today
          ? attendance.filter(
              (row) =>
                row.work_date === today &&
                ["present", "late"].includes(row.status),
            ).length
          : 0,
      pendingLeaves: leaves.filter((leave) => leave.status === "pending")
        .length,
      payroll: activeEmployees.reduce(
        (total, employee) => total + numberValue(employee.monthly_salary),
        0,
      ),
    };
  }, [activeEmployees, attendance, leaves, selectedDate]);

  const updateEmployeeDraft = (
    key: keyof EmployeeDraft,
    value: string | boolean,
  ) => {
    setEmployeeDraft((current) => ({ ...current, [key]: value }));
  };

  const openNewEmployeeForm = () => {
    setEditingEmployeeId(null);
    setEmployeeDraft({
      email: "",
      password: "",
      full_name: "",
      phone: "",
      job_title: "Sales Associate",
      branch_name: "Main Store",
      shift_id: "",
      monthly_salary: "0",
      working_days_per_month: "26",
      shift_hours_per_day: "8",
      hired_at: localDateValue(new Date()),
      is_active: true,
    });
    setEmployeeFormOpen(true);
  };

  const openEmployeeForm = (employee: StaffEmployee) => {
    setEditingEmployeeId(employee.id);
    setEmployeeDraft({
      email: employee.email ?? "",
      password: "",
      full_name: employee.full_name,
      phone: employee.phone,
      job_title: employee.job_title,
      branch_name: employee.branch_name,
      shift_id: employee.shift_id ?? "",
      monthly_salary: String(employee.monthly_salary),
      working_days_per_month: String(employee.working_days_per_month),
      shift_hours_per_day: String(employee.shift_hours_per_day),
      hired_at: employee.hired_at,
      is_active: employee.is_active,
    });
    setEmployeeFormOpen(true);
  };

  const saveEmployee = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const monthlySalary = Number(employeeDraft.monthly_salary);
    const workingDays = Number(employeeDraft.working_days_per_month);
    const shiftHours = Number(employeeDraft.shift_hours_per_day);
    if (
      !employeeDraft.full_name.trim() ||
      !Number.isFinite(monthlySalary) ||
      monthlySalary < 0 ||
      !Number.isInteger(workingDays) ||
      workingDays < 1 ||
      workingDays > 31 ||
      !Number.isFinite(shiftHours) ||
      shiftHours <= 0 ||
      !employeeDraft.hired_at
    ) {
      toast.error(
        copy(
          isArabic,
          "Enter a name, valid salary, working days, shift hours, and hire date.",
          "أدخلي الاسم والراتب وأيام العمل وساعات الوردية وتاريخ التعيين بشكل صحيح.",
        ),
      );
      return;
    }
    setEmployeeSaving(true);
    const payload = {
      email: employeeDraft.email.trim(),
      ...(employeeDraft.password ? { password: employeeDraft.password } : {}),
      full_name: employeeDraft.full_name.trim(),
      phone: employeeDraft.phone.trim(),
      job_title: employeeDraft.job_title.trim() || "Sales Associate",
      branch_name: employeeDraft.branch_name.trim() || "Main Store",
      shift_id: employeeDraft.shift_id || null,
      monthly_salary: monthlySalary,
      working_days_per_month: workingDays,
      shift_hours_per_day: shiftHours,
      hired_at: employeeDraft.hired_at,
      is_active: employeeDraft.is_active,
      updated_at: new Date().toISOString(),
    };
    const session = await client.auth.getSession();
    const response = await fetch(
      editingEmployeeId
        ? `/api/admin/employees/${editingEmployeeId}`
        : "/api/admin/employees",
      {
        method: editingEmployeeId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify(payload),
      },
    );
    const resultBody = await response.json().catch(() => ({}));
    const result = {
      data: resultBody.employee as StaffEmployee | null,
      error: response.ok
        ? null
        : { message: resultBody.error ?? "Could not save employee." },
    };
    setEmployeeSaving(false);
    if (result.error || !result.data) {
      console.error(
        "[Taj Menna] Employee save failed:",
        result.error?.message ?? "No employee returned",
      );
      toast.error(
        `${copy(isArabic, "Could not save this employee.", "تعذر حفظ بيانات الموظف.")} ${result.error?.message ?? ""}`.trim(),
      );
      return;
    }
    const saved = result.data as StaffEmployee;
    setEmployees((current) =>
      editingEmployeeId
        ? current.map((employee) =>
            employee.id === saved.id ? saved : employee,
          )
        : [...current, saved].sort((a, b) =>
            a.full_name.localeCompare(b.full_name),
          ),
    );
    setEmployeeFormOpen(false);
    toast.success(copy(isArabic, "Employee saved.", "تم حفظ بيانات الموظف."));
  };

  const toggleEmployeeActive = async (employee: StaffEmployee) => {
    const nextActive = !employee.is_active;
    const session = await client.auth.getSession();
    const response = await fetch(`/api/admin/employees/${employee.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.data.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ is_active: nextActive }),
    });
    const body = await response.json().catch(() => ({}));
    const data = body.employee as StaffEmployee | null;
    const error = response.ok
      ? null
      : { message: body.error ?? "Could not update employee status." };
    if (error || !data) {
      console.error(
        "[Taj Menna] Employee status update failed:",
        error?.message ?? "No employee returned",
      );
      toast.error(
        `${copy(isArabic, "Could not update employee status.", "تعذر تحديث حالة الموظف.")} ${error?.message ?? ""}`.trim(),
      );
      return;
    }
    const saved = data as StaffEmployee;
    setEmployees((current) =>
      current.map((value) => (value.id === employee.id ? saved : value)),
    );
  };

  const openNewShiftForm = () => {
    setEditingShiftId(null);
    setShiftDraft({
      name: "",
      start_time: "10:00",
      end_time: "18:00",
      shift_hours: "8",
      grace_minutes: "15",
      weekly_off_days: ["Friday"],
      is_active: true,
    });
    setShiftFormOpen(true);
  };

  const openShiftForm = (shift: StaffShift) => {
    setEditingShiftId(shift.id);
    setShiftDraft({
      name: shift.name,
      start_time: shift.start_time.slice(0, 5),
      end_time: shift.end_time.slice(0, 5),
      shift_hours: String(shift.shift_hours),
      grace_minutes: String(shift.grace_minutes),
      weekly_off_days: [...shift.weekly_off_days],
      is_active: shift.is_active,
    });
    setShiftFormOpen(true);
  };

  const saveShift = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const shiftHours = Number(shiftDraft.shift_hours);
    const graceMinutes = Number(shiftDraft.grace_minutes);
    if (
      !shiftDraft.name.trim() ||
      !Number.isFinite(shiftHours) ||
      shiftHours <= 0 ||
      shiftHours > 24 ||
      !Number.isInteger(graceMinutes) ||
      graceMinutes < 0
    ) {
      toast.error(
        copy(
          isArabic,
          "Enter a shift name, valid hours, and a non-negative grace period.",
          "أدخلي اسم الوردية والساعات وفترة سماح صحيحة.",
        ),
      );
      return;
    }
    setShiftSaving(true);
    const payload = {
      name: shiftDraft.name.trim(),
      start_time: shiftDraft.start_time,
      end_time: shiftDraft.end_time,
      shift_hours: shiftHours,
      grace_minutes: graceMinutes,
      weekly_off_days: shiftDraft.weekly_off_days,
      is_active: shiftDraft.is_active,
    };
    const result = editingShiftId
      ? await client
          .from("staff_shifts")
          .update(payload)
          .eq("store_id", STORE_ID)
          .eq("id", editingShiftId)
          .select("*")
          .single()
      : await client
          .from("staff_shifts")
          .insert({ store_id: STORE_ID, ...payload })
          .select("*")
          .single();
    setShiftSaving(false);
    if (result.error || !result.data) {
      console.error(
        "[Taj Menna] Shift save failed:",
        result.error?.message ?? "No shift returned",
      );
      toast.error(
        copy(isArabic, "Could not save this shift.", "تعذر حفظ الوردية."),
      );
      return;
    }
    const saved = result.data as StaffShift;
    setShifts((current) =>
      editingShiftId
        ? current.map((shift) => (shift.id === saved.id ? saved : shift))
        : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)),
    );
    setShiftFormOpen(false);
    toast.success(copy(isArabic, "Shift saved.", "تم حفظ الوردية."));
  };

  const toggleShiftActive = async (shift: StaffShift) => {
    const { data, error } = await client
      .from("staff_shifts")
      .update({ is_active: !shift.is_active })
      .eq("store_id", STORE_ID)
      .eq("id", shift.id)
      .select("*")
      .single();
    if (error || !data) {
      console.error(
        "[Taj Menna] Shift status update failed:",
        error?.message ?? "No shift returned",
      );
      toast.error(
        copy(
          isArabic,
          "Could not update shift status.",
          "تعذر تحديث حالة الوردية.",
        ),
      );
      return;
    }
    const saved = data as StaffShift;
    setShifts((current) =>
      current.map((value) => (value.id === shift.id ? saved : value)),
    );
  };

  const saveAttendance = async (
    employee: StaffEmployee,
    status: AttendanceStatus,
    checkIn: string,
    checkOut: string,
  ) => {
    setAttendanceSavingId(employee.id);
    const shift = employee.shift_id
      ? shiftById.get(employee.shift_id)
      : undefined;
    const lateMinutes = lateMinutesFor(checkIn, shift);
    const workedMinutes = workedMinutesFor(checkIn, checkOut);
    const overtimeMinutes = Math.max(
      0,
      workedMinutes -
        Math.round(
          numberValue(shift?.shift_hours ?? employee.shift_hours_per_day) * 60,
        ),
    );
    const finalStatus: AttendanceStatus =
      status === "absent" || status === "on_leave" || status === "off_day"
        ? status
        : lateMinutes > 0 || status === "late"
          ? "late"
          : "present";
    const payload = {
      store_id: STORE_ID,
      employee_id: employee.id,
      work_date: selectedDate,
      shift_id: employee.shift_id,
      status: finalStatus,
      check_in_at: timestampForDate(selectedDate, checkIn),
      check_out_at: timestampForDate(selectedDate, checkOut, checkIn),
      worked_minutes: workedMinutes,
      late_minutes: lateMinutes,
      overtime_minutes: overtimeMinutes,
    };
    const { data, error } = await client
      .from("staff_attendance")
      .upsert(payload, { onConflict: "employee_id,work_date" })
      .select("*")
      .single();
    setAttendanceSavingId(null);
    if (error || !data) {
      console.error(
        "[Taj Menna] Attendance save failed:",
        error?.message ?? "No attendance row returned",
      );
      toast.error(
        copy(isArabic, "Could not save attendance.", "تعذر حفظ سجل الحضور."),
      );
      return;
    }
    const saved = data as StaffAttendance;
    setAttendance((current) => [
      ...current.filter((row) => row.employee_id !== employee.id),
      saved,
    ]);
    setTimeDrafts((current) => ({
      ...current,
      [employee.id]: {
        checkIn: localTimeValue(saved.check_in_at),
        checkOut: localTimeValue(saved.check_out_at),
      },
    }));
  };

  const attendanceDraftFor = (employee: StaffEmployee) =>
    timeDrafts[employee.id] ?? {
      checkIn: localTimeValue(
        attendanceByEmployee.get(employee.id)?.check_in_at ?? null,
      ),
      checkOut: localTimeValue(
        attendanceByEmployee.get(employee.id)?.check_out_at ?? null,
      ),
    };

  const markAttendance = (
    employee: StaffEmployee,
    status: "present" | "late" | "absent",
  ) => {
    const draft = attendanceDraftFor(employee);
    const checkIn =
      status === "absent"
        ? ""
        : draft.checkIn ||
          (selectedDate === localDateValue(new Date())
            ? currentTimeValue()
            : "");
    const checkOut = status === "absent" ? "" : draft.checkOut;
    void saveAttendance(employee, status, checkIn, checkOut);
  };

  const checkOutEmployee = (employee: StaffEmployee) => {
    const draft = attendanceDraftFor(employee);
    if (!draft.checkIn) {
      toast.error(
        copy(
          isArabic,
          "Record a check-in before checking out.",
          "سجّلي وقت الحضور قبل الانصراف.",
        ),
      );
      return;
    }
    void saveAttendance(
      employee,
      attendanceByEmployee.get(employee.id)?.status ?? "present",
      draft.checkIn,
      currentTimeValue(),
    );
  };

  const saveAttendanceTimes = (employee: StaffEmployee) => {
    const draft = attendanceDraftFor(employee);
    const currentStatus = attendanceByEmployee.get(employee.id)?.status;
    const status = currentStatus === "late" ? "late" : "present";
    void saveAttendance(employee, status, draft.checkIn, draft.checkOut);
  };

  const submitLeave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !leaveDraft.employee_id ||
      !leaveDraft.start_date ||
      !leaveDraft.end_date ||
      leaveDraft.start_date > leaveDraft.end_date
    ) {
      toast.error(
        copy(
          isArabic,
          "Choose an employee and a valid leave date range.",
          "اختاري الموظف وفترة إجازة صحيحة.",
        ),
      );
      return;
    }
    setLeaveSaving(true);
    const { data, error } = await client
      .from("staff_leaves")
      .insert({
        store_id: STORE_ID,
        employee_id: leaveDraft.employee_id,
        leave_type: leaveDraft.leave_type,
        start_date: leaveDraft.start_date,
        end_date: leaveDraft.end_date,
        is_paid: leaveDraft.is_paid,
        reason: leaveDraft.reason.trim(),
        status: "pending",
      })
      .select("*")
      .single();
    setLeaveSaving(false);
    if (error || !data) {
      console.error(
        "[Taj Menna] Leave request save failed:",
        error?.message ?? "No leave returned",
      );
      toast.error(
        copy(
          isArabic,
          "Could not create this leave request.",
          "تعذر إنشاء طلب الإجازة.",
        ),
      );
      return;
    }
    setLeaves((current) => [data as StaffLeave, ...current]);
    setLeaveDraft((current) => ({ ...current, reason: "" }));
    toast.success(
      copy(isArabic, "Leave request created.", "تم إنشاء طلب الإجازة."),
    );
  };

  const reviewLeave = async (
    leave: StaffLeave,
    status: Exclude<LeaveStatus, "pending">,
  ) => {
    setLeaveReviewingId(leave.id);
    const {
      data: { user },
    } = await client.auth.getUser();
    const { data: updated, error: updateError } = await client
      .from("staff_leaves")
      .update({ status, reviewed_by: user?.id ?? null })
      .eq("store_id", STORE_ID)
      .eq("id", leave.id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();
    if (updateError || !updated) {
      setLeaveReviewingId(null);
      console.error(
        "[Taj Menna] Leave review failed:",
        updateError?.message ?? "Leave request was not pending",
      );
      toast.error(
        copy(
          isArabic,
          "Could not update this leave request.",
          "تعذر تحديث طلب الإجازة.",
        ),
      );
      return;
    }

    if (status === "approved") {
      const { data: existingRows, error: existingError } = await client
        .from("staff_attendance")
        .select(
          "work_date,shift_id,check_in_at,check_out_at,worked_minutes,late_minutes,overtime_minutes,notes",
        )
        .eq("store_id", STORE_ID)
        .eq("employee_id", leave.employee_id)
        .gte("work_date", leave.start_date)
        .lte("work_date", leave.end_date);
      if (existingError) {
        console.error(
          "[Taj Menna] Approved leave attendance lookup failed:",
          existingError.message,
        );
        const { error: rollbackError } = await client
          .from("staff_leaves")
          .update({ status: "pending", reviewed_by: null })
          .eq("id", leave.id)
          .eq("store_id", STORE_ID);
        if (rollbackError)
          console.error(
            "[Taj Menna] Leave approval rollback failed:",
            rollbackError.message,
          );
        setLeaveReviewingId(null);
        toast.error(
          copy(
            isArabic,
            "Could not prepare attendance for the approved leave.",
            "تعذر تجهيز سجل الحضور للإجازة المعتمدة.",
          ),
        );
        return;
      }
      const previousByDate = new Map<string, ExistingAttendanceRecord>(
        ((existingRows ?? []) as ExistingAttendanceRecord[]).map((row) => [
          row.work_date,
          row,
        ]),
      );
      const employee = employeeById.get(leave.employee_id);
      const attendanceRows = dateRange(leave.start_date, leave.end_date).map(
        (workDate) => {
          const previous = previousByDate.get(workDate);
          return {
            store_id: STORE_ID,
            employee_id: leave.employee_id,
            work_date: workDate,
            shift_id: previous?.shift_id ?? employee?.shift_id ?? null,
            status: "on_leave" as const,
            check_in_at: previous?.check_in_at ?? null,
            check_out_at: previous?.check_out_at ?? null,
            worked_minutes: previous?.worked_minutes ?? 0,
            late_minutes: previous?.late_minutes ?? 0,
            overtime_minutes: previous?.overtime_minutes ?? 0,
            notes: previous?.notes ?? "",
          };
        },
      );
      if (attendanceRows.length) {
        const { error: attendanceError } = await client
          .from("staff_attendance")
          .upsert(attendanceRows, { onConflict: "employee_id,work_date" });
        if (attendanceError) {
          console.error(
            "[Taj Menna] Approved leave attendance upsert failed:",
            attendanceError.message,
          );
          const { error: rollbackError } = await client
            .from("staff_leaves")
            .update({ status: "pending", reviewed_by: null })
            .eq("id", leave.id)
            .eq("store_id", STORE_ID);
          if (rollbackError)
            console.error(
              "[Taj Menna] Leave approval rollback failed:",
              rollbackError.message,
            );
          setLeaveReviewingId(null);
          toast.error(
            copy(
              isArabic,
              "Could not create attendance rows for this leave.",
              "تعذر إنشاء سجلات الحضور للإجازة.",
            ),
          );
          return;
        }
        if (
          dateRange(leave.start_date, leave.end_date).includes(selectedDate)
        ) {
          const { data: refreshedAttendance } = await client
            .from("staff_attendance")
            .select("*")
            .eq("store_id", STORE_ID)
            .eq("work_date", selectedDate);
          if (refreshedAttendance)
            setAttendance(refreshedAttendance as StaffAttendance[]);
        }
      }
    }
    setLeaves((current) =>
      current.map((value) =>
        value.id === leave.id
          ? { ...value, status, reviewed_by: user?.id ?? null }
          : value,
      ),
    );
    setLeaveReviewingId(null);
    toast.success(
      copy(
        isArabic,
        `Leave ${status}.`,
        status === "approved" ? "تمت الموافقة على الإجازة." : "تم رفض الإجازة.",
      ),
    );
  };

  const updateAdjustmentDraft = (
    employeeId: string,
    key: keyof AdjustmentDraft,
    value: string,
  ) => {
    setPayrollDrafts((current) => ({
      ...current,
      [employeeId]: {
        ...(current[employeeId] ??
          payrollDraft(
            adjustments.find((row) => row.employee_id === employeeId),
          )),
        [key]: value,
      },
    }));
  };

  const savePayrollAdjustment = async (
    employee: StaffEmployee,
    paidState?: boolean,
  ) => {
    const existing =
      adjustments.find((row) => row.employee_id === employee.id) ?? null;
    const draft = payrollDrafts[employee.id] ?? payrollDraft(existing);
    const bonuses = Number(draft.bonuses);
    const advances = Number(draft.advances);
    const manualDeductions = Number(draft.manual_deductions);
    if (
      ![bonuses, advances, manualDeductions].every(
        (value) => Number.isFinite(value) && value >= 0,
      )
    ) {
      toast.error(
        copy(
          isArabic,
          "Payroll adjustments must be valid non-negative amounts.",
          "يجب أن تكون تعديلات المرتب أرقاماً صحيحة غير سالبة.",
        ),
      );
      return;
    }
    setPayrollSavingId(employee.id);
    const isPaid = paidState ?? existing?.is_paid ?? false;
    const { data, error } = await client
      .from("staff_payroll_adjustments")
      .upsert(
        {
          store_id: STORE_ID,
          employee_id: employee.id,
          month_key: monthKey,
          bonuses,
          advances,
          manual_deductions: manualDeductions,
          notes: existing?.notes ?? "",
          is_paid: isPaid,
          paid_at:
            paidState === undefined
              ? (existing?.paid_at ?? null)
              : isPaid
                ? new Date().toISOString()
                : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "employee_id,month_key" },
      )
      .select("*")
      .single();
    setPayrollSavingId(null);
    if (error || !data) {
      console.error(
        "[Taj Menna] Payroll adjustment save failed:",
        error?.message ?? "No payroll adjustment returned",
      );
      toast.error(
        copy(
          isArabic,
          "Could not save payroll adjustments.",
          "تعذر حفظ تعديلات المرتب.",
        ),
      );
      return;
    }
    const saved = data as PayrollAdjustment;
    setAdjustments((current) => [
      ...current.filter((row) => row.employee_id !== employee.id),
      saved,
    ]);
    setPayrollDrafts((current) => ({
      ...current,
      [employee.id]: payrollDraft(saved),
    }));
    toast.success(
      isPaid
        ? copy(isArabic, "Payroll marked as paid.", "تم تسجيل المرتب كمدفوع.")
        : copy(
            isArabic,
            "Payroll adjustments saved.",
            "تم حفظ تعديلات المرتب.",
          ),
    );
  };

  const weekdayLabel = (day: string) => {
    const index = WEEKDAYS.indexOf(day);
    if (index < 0) return day;
    const arabicDays = [
      "الأحد",
      "الإثنين",
      "الثلاثاء",
      "الأربعاء",
      "الخميس",
      "الجمعة",
      "السبت",
    ];
    return isArabic ? arabicDays[index] : day;
  };

  const money = (amount: number) => formatCurrency(amount, isArabic);
  const employeeRatePreview = (
    draft: Pick<
      EmployeeDraft,
      "monthly_salary" | "working_days_per_month" | "shift_hours_per_day"
    >,
  ) => {
    const salary = Math.max(0, numberValue(draft.monthly_salary));
    const days = Math.max(1, numberValue(draft.working_days_per_month));
    const hoursPerDay = Math.max(0, numberValue(draft.shift_hours_per_day));
    const totalHours = days * hoursPerDay;
    return {
      daily: salary / days,
      hourly: totalHours > 0 ? salary / totalHours : 0,
      totalHours,
    };
  };

  const submitEmployee = (event: FormEvent<HTMLFormElement>) => {
    void saveEmployee(event);
  };

  return (
    <div className="staff-module" dir={isArabic ? "rtl" : "ltr"}>
      <header className="staff-module-heading">
        <div>
          <span className="eyebrow">
            {copy(isArabic, "TAJ MENNA / PEOPLE", "تاج منة / فريق العمل")}
          </span>
          <h2>{copy(isArabic, "Staff management", "إدارة الموظفين")}</h2>
          <p>
            {copy(
              isArabic,
              "Attendance, schedules, leave, and monthly payroll in one place.",
              "الحضور والجداول والإجازات والمرتبات الشهرية في مكان واحد.",
            )}
          </p>
        </div>
        <div className="staff-heading-mark" aria-hidden="true">
          <UsersRound size={23} />
        </div>
      </header>

      <section
        className="staff-overview"
        aria-label={copy(isArabic, "Staff overview", "ملخص الموظفين")}
      >
        {(
          [
            [
              "active",
              copy(isArabic, "Active staff", "الموظفون النشطون"),
              staffOverview.active,
            ],
            [
              "present",
              copy(isArabic, "Present today", "الحاضرون اليوم"),
              staffOverview.presentToday,
            ],
            [
              "pending",
              copy(isArabic, "Pending leaves", "إجازات قيد المراجعة"),
              staffOverview.pendingLeaves,
            ],
            [
              "payroll",
              copy(
                isArabic,
                "Estimated monthly payroll",
                "الرواتب الشهرية التقديرية",
              ),
              money(staffOverview.payroll),
            ],
          ] as const
        ).map(([key, label, value]) => (
          <div className={`staff-overview-card ${key}`} key={key}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>
              {key === "payroll"
                ? copy(
                    isArabic,
                    "Active staff estimate",
                    "تقدير الموظفين النشطين",
                  )
                : copy(isArabic, "Loaded records", "البيانات المحملة")}
            </small>
          </div>
        ))}
      </section>

      <nav
        className="staff-subtabs"
        aria-label={copy(isArabic, "Staff sections", "أقسام الموظفين")}
      >
        {(
          [
            ["attendance", "Daily attendance", "الحضور والانصراف"],
            ["employees", "Employees & shifts", "الموظفون والشفتات"],
            ["leaves", "Leaves", "الإجازات والأذونات"],
            ["payroll", "Payroll", "المرتبات وشيك المرتب"],
          ] as const
        ).map(([id, english, arabic]) => (
          <button
            type="button"
            className={activeTab === id ? "active" : ""}
            aria-current={activeTab === id ? "page" : undefined}
            key={id}
            onClick={() => setActiveTab(id)}
          >
            {copy(isArabic, english, arabic)}
          </button>
        ))}
      </nav>

      {(errorMessage || directoryLoading || viewLoading) && (
        <div
          className={`staff-state ${errorMessage ? "error" : ""}`}
          role={errorMessage ? "alert" : "status"}
          aria-live="polite"
        >
          {errorMessage ||
            copy(
              isArabic,
              "Loading staff records…",
              "جارٍ تحميل بيانات الموظفين…",
            )}
          {errorMessage && (
            <button
              type="button"
              onClick={() => {
                void loadDirectory();
                setReloadToken((current) => current + 1);
              }}
            >
              {copy(isArabic, "Retry", "إعادة المحاولة")}
            </button>
          )}
        </div>
      )}

      {activeTab === "attendance" && (
        <>
          <form
            className="admin-card staff-form"
            autoComplete="off"
            onSubmit={createKioskAccount}
          >
            <div className="staff-section-heading">
              <div>
                <span className="eyebrow">STORE KIOSK</span>
                <h3>{isArabic ? "حساب جهاز الحضور" : "Store Kiosk Account"}</h3>
              </div>
              <a
                className="staff-secondary-action"
                href="/kiosk"
                target="_blank"
                rel="noreferrer"
              >
                {isArabic ? "فتح" : "Open"}
              </a>
            </div>
            <div className="staff-form-grid">
              <label>
                {copy(isArabic, "Email", "البريد الإلكتروني")}
                <input
                  required
                  autoComplete="off"
                  type="email"
                  value={kioskDraft.email}
                  onChange={(event) =>
                    setKioskDraft({ ...kioskDraft, email: event.target.value })
                  }
                />
              </label>
              <label>
                {copy(isArabic, "Password", "كلمة المرور")}
                <input
                  required
                  autoComplete="new-password"
                  minLength={8}
                  type="password"
                  value={kioskDraft.password}
                  onChange={(event) =>
                    setKioskDraft({
                      ...kioskDraft,
                      password: event.target.value,
                    })
                  }
                />
              </label>
              <label>
                Label
                <input
                  value={kioskDraft.label}
                  onChange={(event) =>
                    setKioskDraft({ ...kioskDraft, label: event.target.value })
                  }
                />
              </label>
            </div>
            <div className="staff-form-actions">
              <button className="dark-button" disabled={kioskSaving}>
                {kioskSaving
                  ? copy(isArabic, "Creating…", "جارٍ الإنشاء…")
                  : copy(isArabic, "Create kiosk account", "إنشاء حساب الجهاز")}
              </button>
              {kioskMessage && <span>{kioskMessage}</span>}
            </div>
          </form>
          <section className="admin-card staff-attendance-card">
            <div className="staff-section-heading">
              <div>
                <span className="eyebrow">
                  {copy(isArabic, "DAILY OPERATIONS", "العمليات اليومية")}
                </span>
                <h3>
                  {copy(isArabic, "Daily attendance", "الحضور والانصراف")}
                </h3>
              </div>
              <div className="staff-toolbar">
                <button
                  type="button"
                  className="dark-button"
                  onClick={() => setPinKioskOpen(true)}
                >
                  Staff PIN Kiosk / حضور الموظفين
                </button>
                <label className="staff-date-control">
                  <CalendarDays size={16} />
                  <span>{copy(isArabic, "Work date", "تاريخ العمل")}</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(event) => setSelectedDate(event.target.value)}
                    aria-label={copy(
                      isArabic,
                      "Attendance date",
                      "تاريخ الحضور",
                    )}
                  />
                </label>
              </div>
            </div>
            <div className="staff-kpi-grid">
              {(
                [
                  [
                    "present",
                    attendance.filter((row) => row.status === "present").length,
                    "Present",
                    "حاضر",
                  ],
                  [
                    "late",
                    attendance.filter((row) => row.status === "late").length,
                    "Late",
                    "متأخر",
                  ],
                  [
                    "absent",
                    attendance.filter((row) => row.status === "absent").length,
                    "Absent",
                    "غائب",
                  ],
                  [
                    "on_leave",
                    attendance.filter((row) => row.status === "on_leave")
                      .length,
                    "On leave",
                    "في إجازة",
                  ],
                ] as const
              ).map(([key, value, english, arabic]) => (
                <div className={`staff-kpi ${key}`} key={key}>
                  <span>{copy(isArabic, english, arabic)}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            {directoryLoading || viewLoading ? (
              <p className="staff-empty">
                {copy(isArabic, "Loading attendance…", "جارٍ تحميل الحضور…")}
              </p>
            ) : activeEmployees.length === 0 ? (
              <p className="staff-empty">
                {copy(
                  isArabic,
                  "Add an active employee to start recording attendance.",
                  "أضيفي موظفاً نشطاً لبدء تسجيل الحضور.",
                )}
              </p>
            ) : (
              <div
                className="staff-table-scroll"
                role="region"
                aria-label={copy(
                  isArabic,
                  "Daily staff attendance",
                  "سجل حضور الموظفين اليومي",
                )}
                tabIndex={0}
              >
                <table className="staff-table attendance-table">
                  <thead>
                    <tr>
                      <th>{copy(isArabic, "Employee", "الموظف")}</th>
                      <th>{copy(isArabic, "Assigned shift", "الوردية")}</th>
                      <th>{copy(isArabic, "Status", "الحالة")}</th>
                      <th>{copy(isArabic, "Check-in", "الحضور")}</th>
                      <th>{copy(isArabic, "Check-out", "الانصراف")}</th>
                      <th>
                        {copy(isArabic, "Late / worked", "التأخير / العمل")}
                      </th>
                      <th>
                        {copy(isArabic, "Quick actions", "إجراءات سريعة")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeEmployees.map((employee) => {
                      const row = attendanceByEmployee.get(employee.id);
                      const shift = employee.shift_id
                        ? shiftById.get(employee.shift_id)
                        : undefined;
                      const status =
                        row?.status ??
                        (isShiftOffDay(selectedDate, shift)
                          ? "off_day"
                          : "unmarked");
                      const rowBusy = attendanceSavingId === employee.id;
                      return (
                        <tr key={employee.id}>
                          <td>
                            <strong>{employee.full_name}</strong>
                            <small>{employee.job_title}</small>
                          </td>
                          <td>
                            {shift ? (
                              <>
                                <strong>{shift.name}</strong>
                                <small>
                                  {shift.start_time.slice(0, 5)}–
                                  {shift.end_time.slice(0, 5)}
                                </small>
                              </>
                            ) : (
                              <span className="staff-muted">
                                {copy(isArabic, "Unassigned", "غير محددة")}
                              </span>
                            )}
                          </td>
                          <td>
                            <span className={`staff-status ${status}`}>
                              {attendanceStatusLabel(status, isArabic)}
                            </span>
                            {row?.late_minutes ? (
                              <small>
                                {row.late_minutes}{" "}
                                {copy(isArabic, "min late", "دقيقة تأخير")}
                              </small>
                            ) : null}
                          </td>
                          <td>
                            {row?.check_in_at ? (
                              new Date(row.check_in_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            ) : (
                              <span className="staff-muted">—</span>
                            )}
                          </td>
                          <td>
                            {row?.check_out_at ? (
                              new Date(row.check_out_at).toLocaleTimeString(
                                [],
                                { hour: "2-digit", minute: "2-digit" },
                              )
                            ) : (
                              <span className="staff-muted">—</span>
                            )}
                          </td>
                          <td>
                            {row ? (
                              <span>
                                {row.worked_minutes}{" "}
                                {copy(isArabic, "min", "د")}
                              </span>
                            ) : (
                              <span className="staff-muted">—</span>
                            )}
                          </td>
                          <td>
                            <div className="staff-row-actions">
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() =>
                                  markAttendance(employee, "present")
                                }
                              >
                                {copy(isArabic, "Mark present", "تسجيل حضور")}
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => markAttendance(employee, "late")}
                              >
                                {copy(isArabic, "Mark late", "تسجيل تأخير")}
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() =>
                                  markAttendance(employee, "absent")
                                }
                              >
                                {copy(isArabic, "Mark absent", "تسجيل غياب")}
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => checkOutEmployee(employee)}
                              >
                                {copy(isArabic, "Check out", "تسجيل انصراف")}
                              </button>
                              <button
                                type="button"
                                className="staff-secondary-action"
                                disabled={rowBusy}
                                onClick={() => saveAttendanceTimes(employee)}
                              >
                                {copy(isArabic, "Save times", "حفظ الأوقات")}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {activeTab === "employees" && (
        <>
          <section className="admin-card staff-employee-card staff-employees-card">
            <div className="staff-section-heading">
              <div>
                <span className="eyebrow">
                  {copy(isArabic, "TEAM DIRECTORY", "دليل الفريق")}
                </span>
                <h3>{copy(isArabic, "Employees", "الموظفون")}</h3>
              </div>
              <div className="staff-toolbar">
                <button
                  type="button"
                  className="staff-secondary-action"
                  onClick={() => setShiftsPanelOpen((value) => !value)}
                >
                  <Clock3 size={15} />
                  {shiftsPanelOpen
                    ? copy(isArabic, "Hide shifts", "إخفاء الورديات")
                    : copy(isArabic, "Manage shifts", "إدارة الورديات")}
                </button>
                <button
                  type="button"
                  className="dark-button"
                  onClick={openNewEmployeeForm}
                >
                  <Plus size={15} />
                  {copy(isArabic, "Add employee", "إضافة موظف")}
                </button>
              </div>
            </div>
            <div className="staff-module-links">
              <span>{copy(isArabic, "Connected tools", "أدوات متصلة")}</span>
              <a href="/admin?tab=Fulfillment">
                {copy(
                  isArabic,
                  "Fulfillment / order assignment",
                  "التجهيز / توزيع الطلبات",
                )}
              </a>
              <a href="/admin?tab=Support%20%26%20Automation#permissions">
                {copy(
                  isArabic,
                  "Support & Automation / Permissions",
                  "الدعم والأتمتة / الصلاحيات",
                )}
              </a>
            </div>
            {employeeFormOpen && (
              <form
                className="staff-form employee-form"
                onSubmit={submitEmployee}
              >
                <div className="staff-form-heading">
                  <h4>
                    {copy(
                      isArabic,
                      editingEmployeeId ? "Edit employee" : "New employee",
                      editingEmployeeId ? "تعديل موظف" : "موظف جديد",
                    )}
                  </h4>
                  <button
                    type="button"
                    className="staff-icon-button"
                    aria-label={copy(
                      isArabic,
                      "Close employee form",
                      "إغلاق نموذج الموظف",
                    )}
                    onClick={() => setEmployeeFormOpen(false)}
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="staff-form-grid">
                  <label>
                    {copy(isArabic, "Email", "البريد الإلكتروني")}
                    <input
                      required={!editingEmployeeId}
                      type="email"
                      value={employeeDraft.email}
                      onChange={(event) =>
                        updateEmployeeDraft("email", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {copy(isArabic, "Password", "كلمة المرور")}
                    <input
                      required={!editingEmployeeId}
                      minLength={8}
                      type="password"
                      value={employeeDraft.password}
                      onChange={(event) =>
                        updateEmployeeDraft("password", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {copy(isArabic, "Job role", "الدور الوظيفي")}
                    <select
                      value={employeeDraft.job_title}
                      onChange={(event) =>
                        updateEmployeeDraft("job_title", event.target.value)
                      }
                    >
                      {[
                        "Cashier",
                        "Sales Associate",
                        "Store Supervisor",
                        "Store Manager",
                        "Inventory Staff",
                      ].map((role) => (
                        <option key={role}>{role}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {copy(isArabic, "Full name", "الاسم الكامل")}
                    <input
                      required
                      maxLength={120}
                      value={employeeDraft.full_name}
                      onChange={(event) =>
                        updateEmployeeDraft("full_name", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {copy(isArabic, "Phone", "رقم الهاتف")}
                    <input
                      type="tel"
                      maxLength={40}
                      value={employeeDraft.phone}
                      onChange={(event) =>
                        updateEmployeeDraft("phone", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {copy(isArabic, "Job title", "المسمى الوظيفي")}
                    <input
                      maxLength={100}
                      value={employeeDraft.job_title}
                      onChange={(event) =>
                        updateEmployeeDraft("job_title", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {copy(isArabic, "Branch name", "اسم الفرع")}
                    <input
                      maxLength={120}
                      value={employeeDraft.branch_name}
                      onChange={(event) =>
                        updateEmployeeDraft("branch_name", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {copy(isArabic, "Assigned shift", "الوردية المحددة")}
                    <select
                      value={employeeDraft.shift_id}
                      onChange={(event) =>
                        updateEmployeeDraft("shift_id", event.target.value)
                      }
                    >
                      <option value="">
                        {copy(isArabic, "No shift assigned", "بدون وردية")}
                      </option>
                      {shifts
                        .filter((shift) => shift.is_active)
                        .map((shift) => (
                          <option value={shift.id} key={shift.id}>
                            {shift.name} ({shift.start_time.slice(0, 5)}–
                            {shift.end_time.slice(0, 5)})
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    {copy(
                      isArabic,
                      "Monthly salary (EGP)",
                      "الراتب الشهري (ج.م)",
                    )}
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={employeeDraft.monthly_salary}
                      onChange={(event) =>
                        updateEmployeeDraft(
                          "monthly_salary",
                          event.target.value,
                        )
                      }
                    />
                  </label>
                  <label>
                    {copy(
                      isArabic,
                      "Working days per month",
                      "أيام العمل شهرياً",
                    )}
                    <input
                      type="number"
                      min="1"
                      max="31"
                      step="1"
                      value={employeeDraft.working_days_per_month}
                      onChange={(event) =>
                        updateEmployeeDraft(
                          "working_days_per_month",
                          event.target.value,
                        )
                      }
                    />
                  </label>
                  <label>
                    {copy(
                      isArabic,
                      "Shift hours per day",
                      "ساعات الوردية يومياً",
                    )}
                    <input
                      type="number"
                      min="0.25"
                      max="24"
                      step="0.25"
                      value={employeeDraft.shift_hours_per_day}
                      onChange={(event) =>
                        updateEmployeeDraft(
                          "shift_hours_per_day",
                          event.target.value,
                        )
                      }
                    />
                  </label>
                  <label>
                    {copy(isArabic, "Hire date", "تاريخ التعيين")}
                    <input
                      type="date"
                      required
                      value={employeeDraft.hired_at}
                      onChange={(event) =>
                        updateEmployeeDraft("hired_at", event.target.value)
                      }
                    />
                  </label>
                  <label className="staff-switch-row">
                    <span>{copy(isArabic, "Active employee", "موظف نشط")}</span>
                    <input
                      type="checkbox"
                      checked={employeeDraft.is_active}
                      onChange={(event) =>
                        updateEmployeeDraft("is_active", event.target.checked)
                      }
                    />
                  </label>
                </div>
                {(() => {
                  const rate = employeeRatePreview(employeeDraft);
                  return (
                    <div className="staff-salary-preview" aria-live="polite">
                      <strong>
                        {copy(
                          isArabic,
                          "Live salary rate preview",
                          "معاينة معدل الراتب",
                        )}
                      </strong>
                      <span>
                        {money(rate.daily)} / {copy(isArabic, "day", "يوم")}
                      </span>
                      <span>
                        {money(rate.hourly)} / {copy(isArabic, "hour", "ساعة")}
                      </span>
                      <small>
                        {money(numberValue(employeeDraft.monthly_salary))} ÷ (
                        {numberValue(employeeDraft.working_days_per_month)} ×{" "}
                        {numberValue(employeeDraft.shift_hours_per_day)}h ={" "}
                        {rate.totalHours}h) = {money(rate.hourly)} /{" "}
                        {copy(isArabic, "hour", "ساعة")}
                      </small>
                    </div>
                  );
                })()}
                <div className="staff-form-actions">
                  <button
                    type="button"
                    className="staff-secondary-action"
                    onClick={() => setEmployeeFormOpen(false)}
                  >
                    {copy(isArabic, "Cancel", "إلغاء")}
                  </button>
                  <button
                    className="dark-button"
                    type="submit"
                    disabled={employeeSaving}
                  >
                    {employeeSaving
                      ? copy(isArabic, "Saving…", "جارٍ الحفظ…")
                      : copy(isArabic, "Save employee", "حفظ الموظف")}
                  </button>
                </div>
              </form>
            )}
            {directoryLoading ? (
              <p className="staff-empty">
                {copy(isArabic, "Loading employees…", "جارٍ تحميل الموظفين…")}
              </p>
            ) : employees.length === 0 ? (
              <p className="staff-empty">
                {copy(
                  isArabic,
                  "No employees yet. Add your first team member.",
                  "لا يوجد موظفون بعد. أضيفي أول عضو في الفريق.",
                )}
              </p>
            ) : (
              <div
                className="staff-table-scroll"
                role="region"
                aria-label={copy(
                  isArabic,
                  "Employee directory",
                  "دليل الموظفين",
                )}
                tabIndex={0}
              >
                <table className="staff-table employee-table">
                  <thead>
                    <tr>
                      <th>{copy(isArabic, "Employee", "الموظف")}</th>
                      <th>
                        {copy(isArabic, "Branch / shift", "الفرع / الوردية")}
                      </th>
                      <th>
                        {copy(
                          isArabic,
                          "Monthly salary & rates",
                          "الراتب والمعدلات",
                        )}
                      </th>
                      <th>{copy(isArabic, "Hired", "تاريخ التعيين")}</th>
                      <th>{copy(isArabic, "Status", "الحالة")}</th>
                      <th>{copy(isArabic, "Actions", "إجراءات")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map((employee) => {
                      const rate = employeeRatePreview({
                        monthly_salary: String(employee.monthly_salary),
                        working_days_per_month: String(
                          employee.working_days_per_month,
                        ),
                        shift_hours_per_day: String(
                          employee.shift_hours_per_day,
                        ),
                      });
                      const shift = employee.shift_id
                        ? shiftById.get(employee.shift_id)
                        : undefined;
                      return (
                        <tr key={employee.id}>
                          <td>
                            <strong>{employee.full_name}</strong>
                            <small>
                              {employee.job_title} ·{" "}
                              {employee.phone ||
                                copy(isArabic, "No phone", "بدون هاتف")}
                            </small>
                            <span className="employee-status-badge">
                              Dynamic 1-min OTP
                            </span>
                            <div className="staff-employee-links">
                              <a href="/admin?tab=Fulfillment">
                                {copy(isArabic, "Fulfillment", "التجهيز")}
                              </a>
                              <a href="/admin?tab=Support%20%26%20Automation#permissions">
                                {copy(isArabic, "Permissions", "الصلاحيات")}
                              </a>
                            </div>
                          </td>
                          <td>
                            <strong>{employee.branch_name}</strong>
                            <small>
                              {shift?.name ??
                                copy(isArabic, "No shift", "بدون وردية")}
                            </small>
                          </td>
                          <td>
                            <strong>
                              {money(numberValue(employee.monthly_salary))}
                            </strong>
                            <small>
                              {money(rate.daily)} /{" "}
                              {copy(isArabic, "day", "يوم")} ·{" "}
                              {money(rate.hourly)} /{" "}
                              {copy(isArabic, "hour", "ساعة")}
                            </small>
                          </td>
                          <td>{employee.hired_at}</td>
                          <td>
                            <span
                              className={`staff-status ${employee.is_active ? "present" : "inactive"}`}
                            >
                              {employee.is_active
                                ? copy(isArabic, "Active", "نشط")
                                : copy(isArabic, "Inactive", "غير نشط")}
                            </span>
                          </td>
                          <td>
                            <div className="staff-row-actions compact">
                              <button
                                type="button"
                                className="staff-secondary-action"
                                onClick={() => openEmployeeForm(employee)}
                              >
                                <Pencil size={14} />
                                {copy(isArabic, "Edit", "تعديل")}
                              </button>
                              <button
                                type="button"
                                className="staff-secondary-action"
                                onClick={() =>
                                  void toggleEmployeeActive(employee)
                                }
                              >
                                {employee.is_active
                                  ? copy(isArabic, "Deactivate", "إيقاف")
                                  : copy(isArabic, "Activate", "تفعيل")}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {shiftsPanelOpen && (
            <section className="admin-card staff-shifts-panel">
              <div className="staff-section-heading">
                <div>
                  <span className="eyebrow">
                    {copy(isArabic, "SCHEDULES", "الجداول")}
                  </span>
                  <h3>{copy(isArabic, "Shift manager", "إدارة الورديات")}</h3>
                </div>
                <button
                  type="button"
                  className="dark-button"
                  onClick={openNewShiftForm}
                >
                  <Plus size={15} />
                  {copy(isArabic, "Add shift", "إضافة وردية")}
                </button>
              </div>
              {shiftFormOpen && (
                <form
                  className="staff-form shift-form"
                  onSubmit={(event) => void saveShift(event)}
                >
                  <div className="staff-form-heading">
                    <h4>
                      {copy(
                        isArabic,
                        editingShiftId ? "Edit shift" : "New shift",
                        editingShiftId ? "تعديل وردية" : "وردية جديدة",
                      )}
                    </h4>
                    <button
                      type="button"
                      className="staff-icon-button"
                      aria-label={copy(
                        isArabic,
                        "Close shift form",
                        "إغلاق نموذج الوردية",
                      )}
                      onClick={() => setShiftFormOpen(false)}
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="staff-form-grid">
                    <label>
                      {copy(isArabic, "Shift name", "اسم الوردية")}
                      <input
                        required
                        maxLength={80}
                        value={shiftDraft.name}
                        onChange={(event) =>
                          setShiftDraft((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      {copy(isArabic, "Start time", "وقت البداية")}
                      <input
                        type="time"
                        required
                        value={shiftDraft.start_time}
                        onChange={(event) =>
                          setShiftDraft((current) => ({
                            ...current,
                            start_time: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      {copy(isArabic, "End time", "وقت النهاية")}
                      <input
                        type="time"
                        required
                        value={shiftDraft.end_time}
                        onChange={(event) =>
                          setShiftDraft((current) => ({
                            ...current,
                            end_time: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      {copy(isArabic, "Shift hours", "ساعات الوردية")}
                      <input
                        type="number"
                        min="0.25"
                        max="24"
                        step="0.25"
                        value={shiftDraft.shift_hours}
                        onChange={(event) =>
                          setShiftDraft((current) => ({
                            ...current,
                            shift_hours: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      {copy(isArabic, "Grace minutes", "دقائق السماح")}
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={shiftDraft.grace_minutes}
                        onChange={(event) =>
                          setShiftDraft((current) => ({
                            ...current,
                            grace_minutes: event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>
                  <fieldset className="staff-weekdays">
                    <legend>
                      {copy(
                        isArabic,
                        "Weekly days off",
                        "أيام العطلة الأسبوعية",
                      )}
                    </legend>
                    {WEEKDAYS.map((day) => (
                      <label key={day}>
                        <input
                          type="checkbox"
                          checked={shiftDraft.weekly_off_days.includes(day)}
                          onChange={(event) =>
                            setShiftDraft((current) => ({
                              ...current,
                              weekly_off_days: event.target.checked
                                ? [...current.weekly_off_days, day]
                                : current.weekly_off_days.filter(
                                    (value) => value !== day,
                                  ),
                            }))
                          }
                        />
                        {weekdayLabel(day)}
                      </label>
                    ))}
                  </fieldset>
                  <label className="staff-switch-row">
                    <span>{copy(isArabic, "Active shift", "وردية نشطة")}</span>
                    <input
                      type="checkbox"
                      checked={shiftDraft.is_active}
                      onChange={(event) =>
                        setShiftDraft((current) => ({
                          ...current,
                          is_active: event.target.checked,
                        }))
                      }
                    />
                  </label>
                  <div className="staff-form-actions">
                    <button
                      type="button"
                      className="staff-secondary-action"
                      onClick={() => setShiftFormOpen(false)}
                    >
                      {copy(isArabic, "Cancel", "إلغاء")}
                    </button>
                    <button className="dark-button" disabled={shiftSaving}>
                      {shiftSaving
                        ? copy(isArabic, "Saving…", "جارٍ الحفظ…")
                        : copy(isArabic, "Save shift", "حفظ الوردية")}
                    </button>
                  </div>
                </form>
              )}
              {shifts.length === 0 ? (
                <p className="staff-empty">
                  {copy(
                    isArabic,
                    "Create a shift to assign schedules to employees.",
                    "أنشئي وردية لتحديد جداول الموظفين.",
                  )}
                </p>
              ) : (
                <div className="staff-shift-grid">
                  {shifts.map((shift) => (
                    <article className="staff-shift-card" key={shift.id}>
                      <div>
                        <strong>{shift.name}</strong>
                        <span>
                          {shift.start_time.slice(0, 5)}–
                          {shift.end_time.slice(0, 5)} · {shift.shift_hours}h
                        </span>
                        <small>
                          {copy(isArabic, "Grace", "سماح")}:{" "}
                          {shift.grace_minutes} {copy(isArabic, "min", "د")} ·{" "}
                          {shift.weekly_off_days.map(weekdayLabel).join("، ") ||
                            copy(isArabic, "No days off", "بدون عطلة")}
                        </small>
                      </div>
                      <div className="staff-row-actions compact">
                        <span
                          className={`staff-status ${shift.is_active ? "present" : "inactive"}`}
                        >
                          {shift.is_active
                            ? copy(isArabic, "Active", "نشطة")
                            : copy(isArabic, "Inactive", "غير نشطة")}
                        </span>
                        <button
                          type="button"
                          className="staff-icon-button"
                          onClick={() => openShiftForm(shift)}
                          aria-label={`${copy(isArabic, "Edit shift", "تعديل الوردية")} ${shift.name}`}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="staff-secondary-action"
                          onClick={() => void toggleShiftActive(shift)}
                        >
                          {shift.is_active
                            ? copy(isArabic, "Deactivate", "إيقاف")
                            : copy(isArabic, "Activate", "تفعيل")}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {activeTab === "leaves" && (
        <section className="admin-card staff-leaves-card">
          <div className="staff-section-heading">
            <div>
              <span className="eyebrow">
                {copy(isArabic, "TIME AWAY", "الإجازات")}
              </span>
              <h3>{copy(isArabic, "Leave requests", "طلبات الإجازة")}</h3>
            </div>
          </div>
          <form
            className="staff-form leave-form"
            onSubmit={(event) => void submitLeave(event)}
          >
            <div className="staff-form-grid">
              <label>
                {copy(isArabic, "Employee", "الموظف")}
                <select
                  required
                  value={leaveDraft.employee_id}
                  onChange={(event) =>
                    setLeaveDraft((current) => ({
                      ...current,
                      employee_id: event.target.value,
                    }))
                  }
                >
                  <option value="">
                    {copy(isArabic, "Choose employee", "اختاري الموظف")}
                  </option>
                  {employees.map((employee) => (
                    <option value={employee.id} key={employee.id}>
                      {employee.full_name}
                      {employee.is_active
                        ? ""
                        : ` · ${copy(isArabic, "Inactive", "غير نشط")}`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {copy(isArabic, "Leave type", "نوع الإجازة")}
                <select
                  value={leaveDraft.leave_type}
                  onChange={(event) => {
                    const type = event.target.value as LeaveType;
                    setLeaveDraft((current) => ({
                      ...current,
                      leave_type: type,
                      is_paid: type !== "unpaid",
                    }));
                  }}
                >
                  {LEAVE_TYPES.map((type) => (
                    <option value={type} key={type}>
                      {leaveTypeLabel(type, isArabic)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {copy(isArabic, "Start date", "من تاريخ")}
                <input
                  type="date"
                  required
                  value={leaveDraft.start_date}
                  onChange={(event) =>
                    setLeaveDraft((current) => ({
                      ...current,
                      start_date: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                {copy(isArabic, "End date", "إلى تاريخ")}
                <input
                  type="date"
                  required
                  min={leaveDraft.start_date}
                  value={leaveDraft.end_date}
                  onChange={(event) =>
                    setLeaveDraft((current) => ({
                      ...current,
                      end_date: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                {copy(isArabic, "Reason", "السبب")}
                <input
                  maxLength={500}
                  value={leaveDraft.reason}
                  onChange={(event) =>
                    setLeaveDraft((current) => ({
                      ...current,
                      reason: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="staff-switch-row">
                <span>{copy(isArabic, "Paid leave", "إجازة مدفوعة")}</span>
                <input
                  type="checkbox"
                  checked={leaveDraft.is_paid}
                  onChange={(event) =>
                    setLeaveDraft((current) => ({
                      ...current,
                      is_paid: event.target.checked,
                    }))
                  }
                />
              </label>
            </div>
            <div className="staff-form-actions">
              <button
                className="dark-button"
                disabled={leaveSaving || activeEmployees.length === 0}
              >
                {leaveSaving ? (
                  copy(isArabic, "Saving…", "جارٍ الحفظ…")
                ) : (
                  <>
                    <Plus size={15} />
                    {copy(isArabic, "Create request", "إنشاء الطلب")}
                  </>
                )}
              </button>
            </div>
          </form>
          {viewLoading ? (
            <p className="staff-empty">
              {copy(isArabic, "Loading requests…", "جارٍ تحميل الطلبات…")}
            </p>
          ) : leaves.length === 0 ? (
            <p className="staff-empty">
              {copy(
                isArabic,
                "No leave requests yet.",
                "لا توجد طلبات إجازة بعد.",
              )}
            </p>
          ) : (
            <div className="staff-leave-list">
              {leaves.map((leave) => {
                const employee = employeeById.get(leave.employee_id);
                return (
                  <article className="staff-leave-row" key={leave.id}>
                    <div className="staff-leave-main">
                      <strong>
                        {employee?.full_name ??
                          copy(isArabic, "Unknown employee", "موظف غير معروف")}
                      </strong>
                      <span>
                        {leaveTypeLabel(leave.leave_type, isArabic)} ·{" "}
                        {leave.start_date} – {leave.end_date}
                      </span>
                      <small>
                        {leave.reason ||
                          copy(isArabic, "No reason provided", "لم يُذكر سبب")}
                      </small>
                    </div>
                    <div className="staff-leave-meta">
                      <span className={`staff-status ${leave.status}`}>
                        {copy(
                          isArabic,
                          leave.status,
                          leave.status === "pending"
                            ? "قيد المراجعة"
                            : leave.status === "approved"
                              ? "معتمدة"
                              : "مرفوضة",
                        )}
                      </span>
                      <span>
                        {leave.is_paid
                          ? copy(isArabic, "Paid", "مدفوعة")
                          : copy(isArabic, "Unpaid", "بدون أجر")}
                      </span>
                    </div>
                    {leave.status === "pending" && (
                      <div className="staff-row-actions compact">
                        <button
                          type="button"
                          className="dark-button"
                          disabled={leaveReviewingId === leave.id}
                          onClick={() => void reviewLeave(leave, "approved")}
                        >
                          <Check size={14} />
                          {copy(isArabic, "Approve", "موافقة")}
                        </button>
                        <button
                          type="button"
                          className="staff-secondary-action"
                          disabled={leaveReviewingId === leave.id}
                          onClick={() => void reviewLeave(leave, "rejected")}
                        >
                          {copy(isArabic, "Reject", "رفض")}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === "payroll" && (
        <section className="admin-card staff-payroll-card">
          <div className="staff-section-heading">
            <div>
              <span className="eyebrow">
                {copy(isArabic, "MONTHLY COMPENSATION", "التعويضات الشهرية")}
              </span>
              <h3>{copy(isArabic, "Payroll", "المرتبات")}</h3>
            </div>
            <label className="staff-date-control">
              <CalendarDays size={16} />
              <span>{copy(isArabic, "Pay period", "فترة المرتب")}</span>
              <input
                type="month"
                value={monthKey}
                onChange={(event) => setMonthKey(event.target.value)}
                aria-label={copy(isArabic, "Payroll month", "شهر المرتب")}
              />
            </label>
          </div>
          <p className="staff-payroll-note">
            {copy(
              isArabic,
              "Net salary reflects base pay, attendance, overtime, approved unpaid leave, and saved adjustments.",
              "صافي المرتب يشمل الراتب الأساسي والحضور والعمل الإضافي والإجازات غير المدفوعة والتعديلات المحفوظة.",
            )}
          </p>
          {viewLoading ? (
            <p className="staff-empty">
              {copy(isArabic, "Loading payroll…", "جارٍ تحميل المرتبات…")}
            </p>
          ) : payrollSummaries.length === 0 ? (
            <p className="staff-empty">
              {copy(
                isArabic,
                "No active employees to pay.",
                "لا يوجد موظفون نشطون لصرف المرتبات.",
              )}
            </p>
          ) : (
            <div
              className="staff-table-scroll"
              role="region"
              aria-label={copy(isArabic, "Monthly payroll", "المرتبات الشهرية")}
              tabIndex={0}
            >
              <table className="staff-table payroll-table">
                <thead>
                  <tr>
                    <th>{copy(isArabic, "Employee", "الموظف")}</th>
                    <th>{copy(isArabic, "Attendance", "الحضور")}</th>
                    <th>{copy(isArabic, "Bonuses", "المكافآت")}</th>
                    <th>{copy(isArabic, "Advances", "السلف")}</th>
                    <th>
                      {copy(isArabic, "Manual deductions", "خصومات أخرى")}
                    </th>
                    <th>{copy(isArabic, "Net salary", "صافي المرتب")}</th>
                    <th>{copy(isArabic, "Payment", "الدفع")}</th>
                    <th>{copy(isArabic, "Payslip", "شيك المرتب")}</th>
                  </tr>
                </thead>
                <tbody>
                  {payrollSummaries.map((summary) => {
                    const draft =
                      payrollDrafts[summary.employee.id] ??
                      payrollDraft(summary.adjustment);
                    const busy = payrollSavingId === summary.employee.id;
                    return (
                      <tr key={summary.employee.id}>
                        <td>
                          <strong>{summary.employee.full_name}</strong>
                          <small>
                            {summary.employee.job_title} ·{" "}
                            {summary.employee.branch_name}
                          </small>
                        </td>
                        <td>
                          <span>
                            {summary.presentDays}{" "}
                            {copy(isArabic, "present", "حضور")} ·{" "}
                            {summary.absentDays}{" "}
                            {copy(isArabic, "absent", "غياب")}
                          </span>
                          <small>
                            {summary.lateMinutes}{" "}
                            {copy(isArabic, "late min", "د تأخير")} ·{" "}
                            {summary.leaveDays}{" "}
                            {copy(isArabic, "leave days", "أيام إجازة")}
                          </small>
                        </td>
                        <td>
                          <input
                            className="staff-money-input"
                            aria-label={`${copy(isArabic, "Bonus for", "مكافأة")} ${summary.employee.full_name}`}
                            type="number"
                            min="0"
                            step="0.01"
                            value={draft.bonuses}
                            onChange={(event) =>
                              updateAdjustmentDraft(
                                summary.employee.id,
                                "bonuses",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            className="staff-money-input"
                            aria-label={`${copy(isArabic, "Advance for", "سلفة")} ${summary.employee.full_name}`}
                            type="number"
                            min="0"
                            step="0.01"
                            value={draft.advances}
                            onChange={(event) =>
                              updateAdjustmentDraft(
                                summary.employee.id,
                                "advances",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            className="staff-money-input"
                            aria-label={`${copy(isArabic, "Manual deduction for", "خصومات")} ${summary.employee.full_name}`}
                            type="number"
                            min="0"
                            step="0.01"
                            value={draft.manual_deductions}
                            onChange={(event) =>
                              updateAdjustmentDraft(
                                summary.employee.id,
                                "manual_deductions",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td>
                          <strong className="staff-net-salary">
                            {money(summary.netSalary)}
                          </strong>
                          <small>
                            {copy(isArabic, "Base", "أساسي")}:{" "}
                            {money(summary.baseSalary)} ·{" "}
                            {summary.expectedMonthlyHours}h
                          </small>
                        </td>
                        <td>
                          <div className="staff-payment-actions">
                            <span
                              className={`staff-status ${summary.adjustment?.is_paid ? "approved" : "pending"}`}
                            >
                              {summary.adjustment?.is_paid
                                ? copy(isArabic, "Paid", "مدفوع")
                                : copy(isArabic, "Unpaid", "غير مدفوع")}
                            </span>
                            <button
                              type="button"
                              className="staff-secondary-action"
                              disabled={busy}
                              onClick={() =>
                                void savePayrollAdjustment(
                                  summary.employee,
                                  summary.adjustment?.is_paid ?? false,
                                )
                              }
                            >
                              {copy(isArabic, "Save", "حفظ")}
                            </button>
                            <button
                              type="button"
                              className="staff-secondary-action"
                              disabled={busy}
                              onClick={() =>
                                void savePayrollAdjustment(
                                  summary.employee,
                                  !summary.adjustment?.is_paid,
                                )
                              }
                            >
                              {summary.adjustment?.is_paid
                                ? copy(isArabic, "Reopen", "إعادة فتح")
                                : copy(isArabic, "Mark paid", "تسجيل الدفع")}
                            </button>
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="staff-payslip-button"
                            onClick={() => setActivePayslip(summary)}
                          >
                            <Printer size={15} />
                            {copy(isArabic, "Print", "طباعة")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activePayslip &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="overlay payslip-overlay"
            onClick={() => setActivePayslip(null)}
          >
            <article
              className="payslip-print"
              role="dialog"
              aria-modal="true"
              aria-labelledby="payslip-title"
              onClick={(event) => event.stopPropagation()}
            >
              <header className="payslip-header">
                <div>
                  <span className="eyebrow">TAJ MENNA / PAYROLL</span>
                  <h2 id="payslip-title">
                    {copy(isArabic, "Salary payslip", "شيك المرتب")}
                  </h2>
                  <p>
                    {copy(isArabic, "Pay period", "فترة المرتب")}: {monthKey}
                  </p>
                </div>
                <button
                  type="button"
                  className="payslip-close"
                  aria-label={copy(
                    isArabic,
                    "Close payslip",
                    "إغلاق شيك المرتب",
                  )}
                  onClick={() => setActivePayslip(null)}
                >
                  <X size={19} />
                </button>
              </header>
              <section className="payslip-employee">
                <div>
                  <span>{copy(isArabic, "Employee", "الموظف")}</span>
                  <strong>{activePayslip.employee.full_name}</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Job title", "المسمى الوظيفي")}</span>
                  <strong>{activePayslip.employee.job_title}</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Branch", "الفرع")}</span>
                  <strong>{activePayslip.employee.branch_name}</strong>
                </div>
              </section>
              <section className="payslip-period">
                <div>
                  <span>{copy(isArabic, "Base salary", "الراتب الأساسي")}</span>
                  <strong>{money(activePayslip.baseSalary)}</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Working days", "أيام العمل")}</span>
                  <strong>
                    {activePayslip.employee.working_days_per_month}
                  </strong>
                </div>
                <div>
                  <span>
                    {copy(isArabic, "Shift hours / day", "ساعات الوردية / يوم")}
                  </span>
                  <strong>{activePayslip.employee.shift_hours_per_day}h</strong>
                </div>
                <div>
                  <span>
                    {copy(
                      isArabic,
                      "Expected monthly hours",
                      "ساعات العمل الشهرية",
                    )}
                  </span>
                  <strong>{activePayslip.expectedMonthlyHours}h</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Hourly rate", "معدل الساعة")}</span>
                  <strong>{money(activePayslip.hourlyRate)}</strong>
                </div>
              </section>
              <section className="payslip-attendance">
                <h3>{copy(isArabic, "Attendance summary", "ملخص الحضور")}</h3>
                <div>
                  <span>{copy(isArabic, "Present days", "أيام الحضور")}</span>
                  <strong>{activePayslip.presentDays}</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Late minutes", "دقائق التأخير")}</span>
                  <strong>{activePayslip.lateMinutes}</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Absent days", "أيام الغياب")}</span>
                  <strong>{activePayslip.absentDays}</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Leave days", "أيام الإجازة")}</span>
                  <strong>{activePayslip.leaveDays}</strong>
                </div>
                <div>
                  <span>
                    {copy(isArabic, "Overtime minutes", "دقائق العمل الإضافي")}
                  </span>
                  <strong>{activePayslip.overtimeMinutes}</strong>
                </div>
              </section>
              <section className="payslip-breakdown">
                <h3>
                  {copy(
                    isArabic,
                    "Earnings & deductions",
                    "الإيرادات والخصومات",
                  )}
                </h3>
                <div>
                  <span>{copy(isArabic, "Base salary", "الراتب الأساسي")}</span>
                  <strong>{money(activePayslip.baseSalary)}</strong>
                </div>
                <div>
                  <span>{copy(isArabic, "Bonuses", "المكافآت")}</span>
                  <strong>{money(activePayslip.bonuses)}</strong>
                </div>
                <div>
                  <span>
                    {copy(isArabic, "Overtime pay", "أجر العمل الإضافي")}
                  </span>
                  <strong>{money(activePayslip.overtimePay)}</strong>
                </div>
                <div className="deduction">
                  <span>{copy(isArabic, "Late deduction", "خصم التأخير")}</span>
                  <strong>−{money(activePayslip.lateDeduction)}</strong>
                </div>
                <div className="deduction">
                  <span>
                    {copy(isArabic, "Absence deduction", "خصم الغياب")}
                  </span>
                  <strong>
                    −{money(activePayslip.absentDays * activePayslip.dailyRate)}
                  </strong>
                </div>
                <div className="deduction">
                  <span>
                    {copy(
                      isArabic,
                      "Unpaid leave deduction",
                      "خصم الإجازة غير المدفوعة",
                    )}{" "}
                    ({activePayslip.unpaidLeaveDays})
                  </span>
                  <strong>
                    −
                    {money(
                      activePayslip.unpaidLeaveDays * activePayslip.dailyRate,
                    )}
                  </strong>
                </div>
                <div className="deduction">
                  <span>{copy(isArabic, "Advances", "السلف")}</span>
                  <strong>−{money(activePayslip.advances)}</strong>
                </div>
                <div className="deduction">
                  <span>
                    {copy(isArabic, "Manual deductions", "خصومات أخرى")}
                  </span>
                  <strong>−{money(activePayslip.manualDeductions)}</strong>
                </div>
                <div className="payslip-net">
                  <span>{copy(isArabic, "Net salary", "صافي المرتب")}</span>
                  <strong>{money(activePayslip.netSalary)}</strong>
                </div>
              </section>
              <footer className="payslip-signatures">
                <div>
                  <span>
                    {copy(isArabic, "Employee signature", "توقيع الموظف")}
                  </span>
                </div>
                <div>
                  <span>
                    {copy(isArabic, "Manager signature", "توقيع المدير")}
                  </span>
                </div>
              </footer>
              <div className="payslip-actions">
                <button
                  type="button"
                  className="staff-secondary-action"
                  onClick={() => setActivePayslip(null)}
                >
                  {copy(isArabic, "Close", "إغلاق")}
                </button>
                <button
                  type="button"
                  className="dark-button"
                  onClick={() => {
                    document.body.setAttribute("data-staff-payslip", "true");
                    const cleanUpPrintState = () =>
                      document.body.removeAttribute("data-staff-payslip");
                    window.addEventListener("afterprint", cleanUpPrintState, {
                      once: true,
                    });
                    window.print();
                  }}
                >
                  <Printer size={15} />
                  {copy(isArabic, "Print Payslip", "طباعة شيك المرتب")}
                </button>
              </div>
            </article>
          </div>,
          document.body,
        )}
      {pinKioskOpen && (
        <StaffPinKioskModal onClose={() => setPinKioskOpen(false)} />
      )}
    </div>
  );
}
