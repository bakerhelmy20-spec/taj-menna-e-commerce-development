const FALLBACK_SUPABASE_URL = 'https://rbbvpnoawqlpghksoqmc.supabase.co'
const FALLBACK_SUPABASE_ANON_KEY = 'sb_publishable_4dexJDA_LahH7h-vOkKsBQ_emDLvOJE'

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_SUPABASE_URL

// `process.env.Key` is only readable on the server; browsers fall through to the literal publishable key.
export const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.Key ||
  FALLBACK_SUPABASE_ANON_KEY

export const NEXT_PUBLIC_SUPABASE_URL = supabaseUrl
export const NEXT_PUBLIC_SUPABASE_ANON_KEY = supabaseAnonKey

const isDev = process.env.NODE_ENV !== 'production'

export const loggingFetch: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, init)
    if (isDev && !response.ok) {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const body = await response.clone().text().catch(() => '')
      console.error(`[v0] Supabase ${response.status} ${response.statusText} on ${init?.method ?? 'GET'} ${url.replace(supabaseUrl, '')}: ${body.slice(0, 500)}`)
    }
    return response
  } catch (error) {
    if (isDev) console.error('[v0] Supabase connection failed:', error instanceof Error ? error.message : String(error))
    throw error
  }
}
