import { supabase } from '@/lib/supabase'
import { mutate as mutateSWR } from 'swr'

export const CUSTOMER_WISHLIST_STORAGE_KEY = 'tajmenna-wishlist'

export function readGuestWishlistIds(): string[] {
  if (typeof window === 'undefined') return []

  try {
    const stored = window.localStorage.getItem(CUSTOMER_WISHLIST_STORAGE_KEY)
    if (!stored) return []

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return []

    return [...new Set(parsed
      .filter((value): value is string | number => typeof value === 'string' || typeof value === 'number')
      .map(String)
      .filter(value => value.length > 0))]
  } catch (error) {
    console.warn('[Taj Menna] Could not read the guest wishlist:', error)
    return []
  }
}

export async function loadCustomerWishlistIds(userId: string): Promise<string[]> {
  if (!supabase) throw new Error('Supabase is not configured.')

  const guestIds = readGuestWishlistIds()
  if (guestIds.length > 0) {
    const { error } = await supabase.from('wishlist_items').upsert(
      guestIds.map(productId => ({ user_id: userId, product_id: productId })),
      { onConflict: 'user_id,product_id', ignoreDuplicates: true },
    )
    if (error) throw error
  }

  const { data, error } = await supabase
    .from('wishlist_items')
    .select('product_id')
    .eq('user_id', userId)
  if (error) throw error

  if (guestIds.length > 0) {
    try {
      window.localStorage.removeItem(CUSTOMER_WISHLIST_STORAGE_KEY)
    } catch (storageError) {
      console.warn('[Taj Menna] Could not clear the synced guest wishlist:', storageError)
    }
    try {
      await mutateSWR('guest-wishlist-ids', [], { revalidate: false })
    } catch (cacheError) {
      console.warn('[Taj Menna] Could not clear the cached guest wishlist:', cacheError)
    }
  }

  const productIds = ((data ?? []) as Array<{ product_id: number | string }>)
    .map(item => String(item.product_id))
    .filter(productId => productId.length > 0)
  return [...new Set(productIds)]
}
