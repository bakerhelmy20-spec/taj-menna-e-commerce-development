import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (pathname === '/admin-login' || pathname !== '/admin') return NextResponse.next()

  const response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: cookies => cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
    },
  })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/admin-login'
    loginUrl.search = ''
    return NextResponse.redirect(loginUrl, response)
  }

  const destination = request.nextUrl.clone()
  destination.pathname = '/'
  destination.searchParams.set('admin', '1')
  return NextResponse.rewrite(destination, response)
}

export const config = { matcher: ['/admin', '/admin-login'] }
