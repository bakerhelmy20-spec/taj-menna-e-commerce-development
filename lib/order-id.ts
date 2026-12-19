import type { SupabaseClient } from '@supabase/supabase-js'
export const formatOrderNumber = (value: string | null | undefined) => { const clean = String(value ?? '').replace(/^#+/, ''); return clean ? `#${clean}` : '' }
export const isUuid = (value: string | null | undefined) => Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
export async function resolveOrderUuid(client: SupabaseClient, value: string) { if (isUuid(value)) return value; const clean = value.trim().replace(/^#+/, ''); for (const candidate of [value, clean, `#${clean}`]) { const { data, error } = await client.from('orders').select('id').eq('order_number', candidate).maybeSingle(); if (!error && typeof data?.id === 'string' && isUuid(data.id)) return data.id } return null }
