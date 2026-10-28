import { createClient } from './supabase/client'
import { NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_SUPABASE_URL, supabaseAnonKey, supabaseUrl } from './supabase/config'

export const supabase = createClient()

export const isSupabaseConfigured = true

export { createClient, supabaseUrl, supabaseAnonKey, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY }
