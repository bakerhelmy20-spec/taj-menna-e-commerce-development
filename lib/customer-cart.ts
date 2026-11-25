'use client'

import { supabase } from '@/lib/supabase'

export const CART_STORAGE_KEY = 'tajmenna-cart'

export type GuestCartItem = { id: number; quantity: number; selectedColor?: string }

export type CartItemRow = {
  id: number
  user_id: string
  product_id: number
  quantity: number
  selected_variant?: string | null
  created_at: string
  updated_at: string
}

export function readGuestCartItems(): GuestCartItem[] {
  if (typeof window === 'undefined') return []
  try {
    const stored = window.localStorage.getItem(CART_STORAGE_KEY)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (value): value is GuestCartItem =>
          Boolean(value) &&
          typeof value === 'object' &&
          typeof (value as GuestCartItem).id === 'number' &&
          typeof (value as GuestCartItem).quantity === 'number' &&
          (value as GuestCartItem).quantity >= 1 &&
          (typeof (value as GuestCartItem).selectedColor === 'string' ||
            (value as GuestCartItem).selectedColor === undefined),
      )
      .map(item => ({
        id: item.id,
        quantity: Math.max(1, Math.floor(item.quantity)),
        selectedColor: item.selectedColor || '',
      }))
  } catch (error) {
    console.warn('[Taj Menna] Could not read the guest cart:', error)
    return []
  }
}

export function writeGuestCartItems(items: GuestCartItem[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items))
  } catch (error) {
    console.warn('[Taj Menna] Could not persist the guest cart:', error)
  }
}

export function clearGuestCart() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(CART_STORAGE_KEY)
  } catch (error) {
    console.warn('[Taj Menna] Could not clear the guest cart:', error)
  }
}

async function fetchCustomerCartRows(userId: string): Promise<CartItemRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase
    .from('cart_items')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as CartItemRow[]
}

export async function loadCustomerCart(userId: string): Promise<CartItemRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const guestItems = readGuestCartItems()
  const existing = await fetchCustomerCartRows(userId)
  const existingByKey = new Map(
    existing.map(row => [`${row.product_id}::${row.selected_variant ?? ''}`, row]),
  )
  const toInsert: Array<{ user_id: string; product_id: number; quantity: number; selected_variant: string | null }> = []
  const toUpdate: Array<{ product_id: number; quantity: number; selected_variant: string | null }> = []
  for (const guest of guestItems) {
    const key = `${guest.id}::${guest.selectedColor ?? ''}`
    const existingRow = existingByKey.get(key)
    const quantity = Number(existingRow?.quantity ?? 0) + guest.quantity
    if (existingRow) {
      toUpdate.push({ product_id: guest.id, quantity, selected_variant: guest.selectedColor ?? null })
    } else {
      toInsert.push({ user_id: userId, product_id: guest.id, quantity, selected_variant: guest.selectedColor ?? null })
    }
  }
  for (const update of toUpdate) {
    const { error } = await supabase
      .from('cart_items')
      .update({ quantity: update.quantity })
      .eq('user_id', userId)
      .eq('product_id', update.product_id)
      .eq('selected_variant', update.selected_variant)
    if (error) throw error
  }
  if (toInsert.length > 0) {
    const { error } = await supabase
      .from('cart_items')
      .insert(toInsert.map(item => ({ user_id: item.user_id, product_id: item.product_id, quantity: item.quantity, selected_variant: item.selected_variant })))
    if (error) throw error
  }
  if (guestItems.length > 0) clearGuestCart()
  return fetchCustomerCartRows(userId)
}

export async function saveCustomerCartItem(
  userId: string,
  productId: number,
  quantity: number,
  selectedColor: string,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const selected_variant = selectedColor || null
  const { data: existing } = await supabase
    .from('cart_items')
    .select('id')
    .eq('user_id', userId)
    .eq('product_id', productId)
    .eq('selected_variant', selected_variant)
    .maybeSingle()
  if (existing?.id) {
    const { error } = await supabase.from('cart_items').update({ quantity }).eq('id', existing.id)
    if (error) throw error
  } else {
    const { error } = await supabase.from('cart_items').insert({
      user_id: userId,
      product_id: productId,
      quantity,
      selected_variant,
    })
    if (error) throw error
  }
}

export async function removeCustomerCartItem(
  userId: string,
  productId: number,
  selectedColor: string,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  let query = supabase
    .from('cart_items')
    .delete()
    .eq('user_id', userId)
    .eq('product_id', productId)
  query = selectedColor
    ? query.eq('selected_variant', selectedColor)
    : query.or('selected_variant.is.null,selected_variant.eq.""')
  const { error } = await query
  if (error) throw error
}

export async function clearCustomerCart(userId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.from('cart_items').delete().eq('user_id', userId)
  if (error) throw error
}
