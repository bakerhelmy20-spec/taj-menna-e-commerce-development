import { createClient } from './supabase/client'
import { NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_SUPABASE_URL, supabaseAnonKey, supabaseUrl } from './supabase/config'

let client: ReturnType<typeof createClient> | undefined

function getClient() {
  if (!client) {
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Supabase is not configured')
    }
    client = createClient()
  }
  return client
}

// Delay client construction until a browser interaction or data request needs it.
// This keeps static page generation from failing when optional Supabase env vars are absent.
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

// Callers guard with `if (!supabase)`, so expose null when env vars are missing.
export const supabase: ReturnType<typeof createClient> | null = isSupabaseConfigured
  ? new Proxy({} as ReturnType<typeof createClient>, {
      get(_target, property, receiver) {
        return Reflect.get(getClient(), property, receiver)
      },
    })
  : null

export { createClient, supabaseUrl, supabaseAnonKey, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY }
