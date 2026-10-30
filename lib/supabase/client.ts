import { createBrowserClient } from '@supabase/ssr'
import { loggingFetch, supabaseAnonKey, supabaseUrl } from './config'

let client: ReturnType<typeof createBrowserClient> | undefined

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
  }
  return client
}
