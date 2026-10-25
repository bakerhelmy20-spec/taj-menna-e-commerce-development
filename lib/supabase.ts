import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, storage: typeof window !== 'undefined' ? window.sessionStorage : undefined, autoRefreshToken: true, detectSessionInUrl: true } }) : null
export const isSupabaseConfigured = Boolean(supabase)
