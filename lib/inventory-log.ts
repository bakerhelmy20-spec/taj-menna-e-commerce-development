import { supabase } from '@/lib/supabase'

export type InventoryLogReason = 'online_order' | 'order_cancelled' | 'pos_sale' | 'return' | 'admin_edit' | 'restock'

export type InventoryLogInput = {
  product_id: number
  product_title: string
  change_amount: number
  stock_before: number
  stock_after: number
  reason: InventoryLogReason
  reference_id?: string | null
  actor_email?: string | null
  notes?: string | null
}

/** Inventory logging must never block checkout, POS, or restocking. */
export function logInventoryMovement(input: InventoryLogInput): void {
  if (!supabase || !Number.isFinite(input.product_id) || !Number.isFinite(input.change_amount)) return
  void supabase.from('inventory_logs').insert(input).then(({ error }: { error: { message?: string } | null }) => {
    if (error) console.warn('[inventory-log] Could not record movement:', error)
  }).catch((error: unknown) => console.warn('[inventory-log] Could not record movement:', error))
}
