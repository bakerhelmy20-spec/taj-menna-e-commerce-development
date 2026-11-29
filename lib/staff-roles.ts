import type { SupabaseClient } from '@supabase/supabase-js'

export type StaffRole = 'admin' | 'staff' | 'courier'

export type StaffUser = { id: string; email?: string; role: StaffRole }

const STAFF_EMAIL = 'admin@tajmenna.com'

export const ADMIN_HOME_PATH = '/admin'
export const COURIER_HOME_PATH = '/admin/orders'

export const COURIER_ORDER_STATUSES = ['Pending', 'Shipped', 'Delivered'] as const

const ADMIN_SECTION_TABS: Record<string, string> = {
  overview: 'Overview',
  products: 'Products',
  orders: 'Orders',
  customers: 'Customers',
  coupons: 'Coupons',
  reviews: 'Reviews',
  targets: 'Growth & Sales Advisor',
  analytics: 'Analytics',
  settings: 'Settings',
}

export const ADMIN_SECTION_SLUGS = Object.keys(ADMIN_SECTION_TABS)

export function isStaffRole(value: unknown): value is StaffRole {
  return value === 'admin' || value === 'staff' || value === 'courier'
}

export const COURIER_DEACTIVATED_MESSAGE = 'Your account has been deactivated. Please contact the administrator.'

export function syncStaffRoleCookie(role: StaffRole | null) {
  if (typeof document === 'undefined') return
  const value = role === 'courier' ? 'courier' : ''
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

  const metadataRole = metadata?.role
  if (isStaffRole(metadataRole)) return metadataRole

  const { data, error } = await client.from('profiles').select('role, email').eq('id', userId).maybeSingle()
  if (error) {
    console.warn('[v0] Staff role lookup failed:', error.message)
    return null
  }

  const profile = data as { role?: unknown; email?: string | null } | null
  if (profile?.email?.trim().toLowerCase() === STAFF_EMAIL) return 'admin'
  return isStaffRole(profile?.role) ? profile.role : null
}

export function staffHomePath(role: StaffRole) {
  return role === 'courier' ? COURIER_HOME_PATH : ADMIN_HOME_PATH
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
