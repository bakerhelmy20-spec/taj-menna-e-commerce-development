import type { SupabaseClient } from '@supabase/supabase-js'

export type StaffRole = 'admin' | 'courier'

export type StaffUser = { id: string; email?: string; role: StaffRole }

export const ADMIN_HOME_PATH = '/admin'
export const COURIER_HOME_PATH = '/courier'

export const COURIER_ORDER_STATUSES = ['Pending', 'Shipped', 'Delivered'] as const

const ADMIN_SECTION_TABS: Record<string, string> = {
  overview: 'Overview',
  products: 'Products',
  orders: 'Orders',
  customers: 'Customers',
  coupons: 'Coupons',
  reviews: 'Reviews',
  analytics: 'Analytics',
  settings: 'Settings',
}

export const ADMIN_SECTION_SLUGS = Object.keys(ADMIN_SECTION_TABS)

export function isStaffRole(value: unknown): value is StaffRole {
  return value === 'admin' || value === 'courier'
}

export async function fetchStaffRole(client: SupabaseClient, userId: string): Promise<StaffRole | null> {
  const { data, error } = await client.schema('public').from('profiles').select('role').eq('id', userId).maybeSingle()
  if (error) {
    console.warn('[v0] Staff role lookup failed:', error.message)
    return null
  }
  const role = (data as { role?: unknown } | null)?.role
  return isStaffRole(role) ? role : null
}

export function staffHomePath(role: StaffRole) {
  return role === 'courier' ? COURIER_HOME_PATH : ADMIN_HOME_PATH
}

export function isAdminPath(pathname: string, search: string) {
  const searchParams = new URLSearchParams(search)
  return pathname === '/admin' || pathname === '/courier' || (pathname.startsWith('/admin/') && pathname !== '/admin/login') || searchParams.get('admin') === '1' || searchParams.get('staff') === 'courier'
}

export function adminTabFromPath(pathname: string) {
  const slug = pathname.replace(/^\/admin\/?/, '').split('/')[0]?.toLowerCase() ?? ''
  return ADMIN_SECTION_TABS[slug] ?? 'Overview'
}

export function adminPathForTab(tab: string) {
  return tab === 'Overview' ? ADMIN_HOME_PATH : `/admin/${tab.toLowerCase()}`
}
