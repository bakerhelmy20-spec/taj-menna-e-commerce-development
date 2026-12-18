import type { SupabaseClient } from '@supabase/supabase-js'

export type StaffRole = 'admin' | 'staff' | 'courier' | 'cashier' | 'employee' | 'kiosk'

export type StaffUser = { id: string; email?: string; role: StaffRole }

const STAFF_EMAIL = 'admin@tajmenna.com'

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
  const value = role === 'courier' ? 'courier' : role === 'cashier' ? 'cashier' : role === 'employee' ? 'employee' : role === 'kiosk' ? 'kiosk' : ''
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `tajmenna_staff_role=${value}; Path=/; SameSite=Lax${secure}${value ? '' : '; Max-Age=0'}`
}

export async function fetchCourierIsActive(client: SupabaseClient, userId: string): Promise<boolean | null> {
  const { data, error } = await client.from('profiles').select('is_active').eq('id', userId).maybeSingle()
  if (error) {
    console.warn('[v0] Courier activation status lookup failed:', error.message)
    return null
  }
  return (data as { is_active?: boolean | null } | null)?.is_active ?? null
}

export async function fetchStaffRole(
  client: SupabaseClient,
  userId: string,
  email?: string | null,
  metadata?: Record<string, unknown> | null,
): Promise<StaffRole | null> {
  if (email?.trim().toLowerCase() === STAFF_EMAIL) return 'admin'

  const { data: roleData, error: roleError } = await client.from('user_roles').select('role, is_active').eq('user_id', userId).maybeSingle()
  if (!roleError && roleData) {
    const roleRow = roleData as { role?: unknown; is_active?: boolean | null }
    const databaseRole = roleRow.role
    if (databaseRole === 'cashier') return roleRow.is_active === true ? 'cashier' : null
    if (roleRow.is_active !== true) return null
    if (databaseRole === 'delivery') return 'courier'
    if (databaseRole === 'employee') return roleRow.is_active === true ? 'employee' : null
    if (databaseRole === 'kiosk') return roleRow.is_active === true ? 'kiosk' : null
    if (isStaffRole(databaseRole)) return (roleData as { role: StaffRole }).role
  }
  const { data, error } = await client.from('profiles').select('role, email, is_active').eq('id', userId).maybeSingle()
  if (error) {
    console.warn('[v0] Staff role lookup failed:', error.message)
    return null
  }

  const profile = data as { role?: unknown; email?: string | null; is_active?: boolean | null } | null
  if (profile?.email?.trim().toLowerCase() === STAFF_EMAIL) return 'admin'
  if (profile?.role === 'cashier') return profile.is_active === true ? 'cashier' : null
  if (profile?.role === 'employee') return profile.is_active === true ? 'employee' : null
  if (profile?.role === 'kiosk') return profile.is_active === true ? 'kiosk' : null
  const metadataRole = metadata?.role
  if (metadataRole === 'cashier') return null
  if (isStaffRole(metadataRole)) return metadataRole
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
