export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? ''
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? ''

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase environment variables.')
}

export const NEXT_PUBLIC_SUPABASE_URL = supabaseUrl
export const NEXT_PUBLIC_SUPABASE_ANON_KEY = supabaseAnonKey

const isDev = process.env.NODE_ENV !== 'production'

export const loggingFetch: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, init)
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
