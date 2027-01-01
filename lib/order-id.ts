import type { SupabaseClient } from '@supabase/supabase-js'
export const formatOrderNumber = (value: string | null | undefined) => { const clean = String(value ?? '').replace(/^#+/, ''); return clean ? `#${clean}` : '' }
export const isUuid = (value: string | null | undefined) => Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
export async function resolveOrderByAnyKey(client: SupabaseClient, key: string) {
  const clean = key.trim()
  if (isUuid(clean)) return clean
  const orderNumber = clean.replace(/^#+/, '')
  const candidates = [...new Set([clean, orderNumber, `#${orderNumber}`])]
  for (const candidate of candidates) {
    const { data, error } = await client.from('orders').select('id').ilike('order_number', candidate).maybeSingle()
    if (error) continue
    if (typeof data?.id === 'string' && isUuid(data.id)) return data.id
  }
  const { data, error } = await client.from('orders').select('id').ilike('receipt_number', orderNumber).maybeSingle()
  if (!error && typeof data?.id === 'string' && isUuid(data.id)) return data.id
  return null
}
export async function resolveOrderUuid(client: SupabaseClient, value: string) {
  return resolveOrderByAnyKey(client, value)
}
