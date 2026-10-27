import { createBrowserClient } from '@supabase/ssr'
import { loggingFetch, supabaseAnonKey, supabaseUrl } from './config'

let client: ReturnType<typeof createBrowserClient> | undefined

export function createClient() {
  if (!client) {
    client = createBrowserClient(supabaseUrl, supabaseAnonKey, { global: { fetch: loggingFetch } })
  }
  return client
}
