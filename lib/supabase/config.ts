const APP_PROJECT_REF = 'rbbvpnoawqlpghksoqmc'
const APP_SUPABASE_URL = `https://${APP_PROJECT_REF}.supabase.co`
const APP_PUBLISHABLE_KEY = 'sb_publishable_4dexJDA_LahH7h-vOkKsBQ_emDLvOJE'

function isAppProjectUrl(value: string | undefined): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === `${APP_PROJECT_REF}.supabase.co`
  } catch {
    return false
  }
}

function isAppProjectPublicKey(value: string | undefined) {
  const key = value?.trim()
  if (!key) return false
  if (key.startsWith('sb_publishable_')) {
    return key === APP_PUBLISHABLE_KEY || isAppProjectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim())
  }

  const [, encodedPayload, signature] = key.split('.')
  if (!encodedPayload || !signature) return false

  try {
    const base64 = encodedPayload.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as { role?: unknown; ref?: unknown }
    return claims.role === 'anon' && claims.ref === APP_PROJECT_REF
  } catch {
    return false
  }
}

const environmentSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const publicKeyCandidates = [
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  process.env.SUPABASE_ANON_KEY,
  process.env.SUPABASE_PUBLISHABLE_KEY,
  process.env.Key_2,
]

// Only accept environment values that belong to the app project; this prevents the empty connected project from receiving app traffic.
export const supabaseUrl = isAppProjectUrl(environmentSupabaseUrl) ? new URL(environmentSupabaseUrl).origin : APP_SUPABASE_URL
export const supabaseAnonKey = publicKeyCandidates.find(isAppProjectPublicKey)?.trim() ?? APP_PUBLISHABLE_KEY

if (environmentSupabaseUrl && !isAppProjectUrl(environmentSupabaseUrl) && process.env.NODE_ENV !== 'production') {
  console.warn('[v0] Ignoring a Supabase URL that does not match the app project.')
}

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase environment variables.')
}

export const NEXT_PUBLIC_SUPABASE_URL = supabaseUrl
export const NEXT_PUBLIC_SUPABASE_ANON_KEY = supabaseAnonKey

const isDev = process.env.NODE_ENV !== 'production'

export const loggingFetch: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, { ...init, cache: 'no-store' })
    if (isDev && !response.ok) {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const body = await response.clone().text().catch(() => '')
      const optionalProductColorsMismatch = response.status === 400 && url.includes('/rest/v1/products') && body.includes('"code":"42703"') && body.includes('column products.colors does not exist')
      if (optionalProductColorsMismatch) {
        console.warn('[v0] Product table has no optional colors column; retrying the catalog request without it.')
      } else {
        console.error(`[v0] Supabase ${response.status} ${response.statusText} on ${init?.method ?? 'GET'} ${url.replace(supabaseUrl, '')}: ${body.slice(0, 500)}`)
      }
    }
    return response
  } catch (error) {
    if (isDev) console.error('[v0] Supabase connection failed:', error instanceof Error ? error.message : String(error))
    throw error
  }
}
