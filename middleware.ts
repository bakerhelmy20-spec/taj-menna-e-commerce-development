import { NextResponse, type NextRequest } from 'next/server'

// Render admin URLs through a wrapper that marks the client dashboard before hydration.
// Sessions live in sessionStorage (not cookies), so role enforcement happens client-side for UI
// and in Supabase RLS (scripts/courier-access.sql) for data.
export function middleware(request: NextRequest) {
  const destination = request.nextUrl.clone()
  destination.pathname = '/admin-dashboard'
  destination.searchParams.set('admin', '1')
  return NextResponse.rewrite(destination)
}

export const config = {
  matcher: ['/admin', '/admin/:section(overview|products|orders|customers|coupons|reviews|analytics|settings)'],
}
