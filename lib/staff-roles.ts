import type { SupabaseClient } from '@supabase/supabase-js'

export type StaffRole = 'admin' | 'staff' | 'courier' | 'cashier' | 'employee' | 'kiosk'

export type StaffUser = { id: string; email?: string; role: StaffRole }

function configuredAdminEmails() {
  return new Set(
    [process.env.ADMIN_EMAIL, process.env.NEXT_PUBLIC_ADMIN_EMAIL]
      .filter((value): value is string => Boolean(value))
      .map(value => value.trim().toLowerCase())
      .filter(Boolean),
  )
}

export const ADMIN_HOME_PATH = '/admin'
export const COURIER_HOME_PATH = '/admin/orders'
export const CASHIER_HOME_PATH = '/admin/pos'
export const EMPLOYEE_HOME_PATH = '/admin/attendance'
export const KIOSK_HOME_PATH = '/kiosk'

export const COURIER_ORDER_STATUSES = ['Pending', 'Shipped', 'Delivered'] as const

const ADMIN_SECTION_TABS: Record<string, string> = {
  overview: 'Overview',
  products: 'Products',
  orders: 'Orders',
  confirmations: 'Confirmations',
  fulfillment: 'Fulfillment',
  supply: 'Supply & Stock',
  returns: 'Returns & Exchanges',
  'shipping-finance': 'Shipping & Finance',
  'operations-hub': 'Support & Automation',
  customers: 'Customers',
  coupons: 'Coupons',
  reviews: 'Reviews',
  targets: 'Growth & Sales Advisor',
  analytics: 'Analytics',
  staff: 'Staff',
  settings: 'Settings',
  guide: 'User Guide',
  attendance: 'Attendance',
}

export function isStaffRole(value: unknown): value is StaffRole {
  return value === 'admin' || value === 'staff' || value === 'courier' || value === 'cashier' || value === 'employee' || value === 'kiosk'
}

export const COURIER_DEACTIVATED_MESSAGE = 'Your account has been deactivated. Please contact the administrator.'

export function syncStaffRoleCookie(role: StaffRole | null) {
  if (typeof document === 'undefined') return
  const value = role && ['admin', 'staff', 'courier', 'cashier', 'employee', 'kiosk'].includes(role) ? role : ''
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `tajmenna_staff_role=${value}; Path=/; SameSite=Lax${secure}${value ? '' : '; Max-Age=0'}`
}

export async function fetchCourierIsActive(client: SupabaseClient, userId: string): Promise<boolean | null> {
  const { data: roleData, error: roleError } = await client
    .from('user_roles')
    .select('is_active')
    .eq('user_id', userId)
    .maybeSingle()
  if (!roleError && roleData) {
    return (roleData as { is_active?: boolean | null }).is_active === true
  }

  const { data: profileData, error: profileError } = await client
    .from('profiles')
    .select('is_active')
    .eq('id', userId)
    .maybeSingle()
  if (profileError) {
    console.warn('[v0] Courier activation status lookup failed:', profileError.message)
    return null
  }
  return (profileData as { is_active?: boolean | null } | null)?.is_active ?? null
}

export async function fetchStaffRole(
  client: SupabaseClient,
  userId: string,
  email?: string | null,
  _metadata?: Record<string, unknown> | null,
): Promise<StaffRole | null> {
  void _metadata
  const { data: roleData, error: roleError } = await client.from('user_roles').select('role, is_active').eq('user_id', userId).maybeSingle()
  if (roleError) {
    console.warn('[v0] Staff role lookup failed:', roleError.message)
  } else if (roleData) {
    const roleRow = roleData as { role?: unknown; is_active?: boolean | null }
    if (roleRow.is_active !== true) return null
    const databaseRole = roleRow.role
    if (databaseRole === 'delivery') return 'courier'
    if (isStaffRole(databaseRole)) return (roleData as { role: StaffRole }).role
  }
  const { data, error } = await client.from('profiles').select('role, email, is_active').eq('id', userId).maybeSingle()
  if (error) {
    console.warn('[v0] Staff role lookup failed:', error.message)
    throw new Error('Staff role lookup failed.')
  }

  const profile = data as { role?: unknown; email?: string | null; is_active?: boolean | null } | null
  if (!profile || profile.is_active !== true) return null
  const normalizedEmail = (email ?? profile.email)?.trim().toLowerCase()
  if (profile.role === 'admin' && normalizedEmail && configuredAdminEmails().has(normalizedEmail)) return 'admin'
  return isStaffRole(profile?.role) ? profile.role : null
}

export async function fetchRolePermissions(client: SupabaseClient, roleName: StaffRole): Promise<string[]> {
  const { data, error } = await client.from('role_permissions').select('permission_key,is_allowed').eq('role', roleName).eq('is_allowed', true)
  if (error) {
    const fallback = await client.from('role_permissions').select('module,can_view').eq('role', roleName).eq('can_view', true)
    if (fallback.error) return []
    return (fallback.data ?? []).map(row => typeof row.module === 'string' ? row.module : '').filter(Boolean)
  }
  return (data ?? []).map(row => typeof row.permission_key === 'string' ? row.permission_key : '').filter(Boolean)
}

export function staffHomePath(role: StaffRole) {
  if (role === 'courier') return COURIER_HOME_PATH
  if (role === 'cashier') return CASHIER_HOME_PATH
  if (role === 'employee') return EMPLOYEE_HOME_PATH
  if (role === 'kiosk') return KIOSK_HOME_PATH
  return ADMIN_HOME_PATH
}

export function isAdminPath(pathname: string, search: string) {
  return pathname === '/admin' || (pathname.startsWith('/admin/') && pathname !== '/admin/login') || new URLSearchParams(search).get('admin') === '1'
}

export function adminTabFromPath(pathname: string) {
  const slug = pathname.replace(/^\/admin\/?/, '').split('/')[0]?.toLowerCase() ?? ''
  return ADMIN_SECTION_TABS[slug] ?? 'Overview'
}

export function adminPathForTab(tab: string) {
  if (tab === 'Overview') return ADMIN_HOME_PATH
  const slug = Object.entries(ADMIN_SECTION_TABS).find(([, label]) => label === tab)?.[0]
  return `/admin/${slug ?? tab.toLowerCase()}`
}
