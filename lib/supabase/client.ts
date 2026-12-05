import { createBrowserClient } from '@supabase/ssr'
import { loggingFetch, supabaseAnonKey, supabaseUrl } from './config'

let client: ReturnType<typeof createBrowserClient> | undefined

const BROWSER_SESSION_MARKER = 'tajmenna-browser-session-active'

function clearStaffRoleCookie() {
  if (typeof document === 'undefined') return
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `tajmenna_staff_role=; Path=/; SameSite=Lax${secure}; Max-Age=0`
}

export function createClient() {
  if (!client) {
    client = createBrowserClient(supabaseUrl, supabaseAnonKey, {
      global: { fetch: loggingFetch },
      auth: {
        // Keep the admin session only for this browser tab/session.
        // sessionStorage is cleared when the browser session ends, unlike persistent cookies.
        storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })

    if (typeof window !== 'undefined' && !window.sessionStorage.getItem(BROWSER_SESSION_MARKER)) {
      // Supabase SSR also writes auth cookies. Clear those once on a fresh
      // browser session so a closed browser cannot restore a previous login.
      window.sessionStorage.setItem(BROWSER_SESSION_MARKER, 'active')
      clearStaffRoleCookie()
      void client.auth.signOut({ scope: 'local' }).catch(() => undefined)
    }
  }
  return client
}
