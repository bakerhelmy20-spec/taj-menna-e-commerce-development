import { createClient } from '@supabase/supabase-js'
import { loggingFetch, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_SUPABASE_URL, supabaseAnonKey, supabaseUrl } from './supabase/config'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  global: { fetch: loggingFetch },
})

export const isSupabaseConfigured = true

export { createClient, supabaseUrl, supabaseAnonKey, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY }
