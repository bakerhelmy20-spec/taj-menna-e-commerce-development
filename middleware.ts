import { NextResponse, type NextRequest } from 'next/server'

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname !== '/admin') return NextResponse.next()
  const destination = request.nextUrl.clone()
  destination.pathname = '/'
  destination.searchParams.set('admin', '1')
  return NextResponse.rewrite(destination)
}

export const config = { matcher: ['/admin'] }
