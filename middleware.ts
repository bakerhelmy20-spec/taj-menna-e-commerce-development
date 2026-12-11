import { NextResponse, type NextRequest } from 'next/server'

// Staff sessions are identified client-side after Supabase verifies the user. The role cookie
// is only a navigation guard; data access remains enforced by Supabase RLS.
export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const role = request.cookies.get('tajmenna_staff_role')?.value
  if (role === 'kiosk' && pathname !== '/kiosk') return NextResponse.redirect(new URL('/kiosk', request.url))
  if (role === 'courier' && pathname !== '/admin/orders') return NextResponse.redirect(new URL('/admin/orders', request.url))
  if (role === 'cashier' && pathname !== '/admin/pos') {
    return NextResponse.redirect(new URL('/admin/pos', request.url))
  }
  if (role === 'employee' && pathname.startsWith('/admin') && pathname !== '/admin/attendance') return NextResponse.redirect(new URL('/admin/attendance', request.url))

  const isAdminSection = pathname === '/admin' || /^\/admin\/(overview|products|orders|customers|coupons|reviews|targets|analytics|staff|settings|guide|pos|attendance)$/.test(pathname)
  if (!isAdminSection) return NextResponse.next()

  const destination = request.nextUrl.clone()
  destination.pathname = '/admin-dashboard'
  destination.searchParams.set('admin', '1')
  return NextResponse.rewrite(destination)
}

export const config = {
  matcher: ['/', '/kiosk', '/kiosk/:path*', '/admin/:path*', '/admin-dashboard'],
}
