import { NextResponse, type NextRequest } from 'next/server'

// Courier sessions are identified client-side after Supabase verifies the user. The role cookie
// is only a navigation guard; data access remains enforced by Supabase RLS.
export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (request.cookies.get('tajmenna_staff_role')?.value === 'courier' && pathname !== '/admin/orders') {
    return NextResponse.redirect(new URL('/admin/orders', request.url))
  }

  const isAdminSection = pathname === '/admin' || /^\/admin\/(overview|products|orders|customers|coupons|reviews|targets|analytics|settings)$/.test(pathname)
  if (!isAdminSection) return NextResponse.next()

  const destination = request.nextUrl.clone()
  destination.pathname = '/admin-dashboard'
  destination.searchParams.set('admin', '1')
  return NextResponse.rewrite(destination)
}

export const config = {
  matcher: ['/', '/admin/:path*', '/admin-dashboard'],
}
