export type PixelItem = { id: number | string; name?: string; category?: string; value: number; currency: string; quantity?: number }
export type PurchaseContent = PixelItem

type Fbq = ((...args: unknown[]) => void) & { loaded?: boolean }
type Ttq = { track?: (event: string, properties?: Record<string, unknown>) => void }
declare global {
  interface Window { fbq?: Fbq; ttq?: Ttq }
}

const itemParams = (item: PixelItem) => ({ content_ids: [String(item.id)], content_name: item.name, content_category: item.category, value: item.value, currency: item.currency, quantity: item.quantity ?? 1 })

export function trackViewContent(item: PixelItem) {
  if (typeof window === 'undefined') return
  try { window.fbq?.('track', 'ViewContent', itemParams(item)); window.ttq?.track?.('ViewContent', itemParams(item)) } catch { /* ad blockers may replace or interrupt pixel APIs */ }
}
export function trackAddToCart(item: PixelItem) {
  if (typeof window === 'undefined') return
  try { window.fbq?.('track', 'AddToCart', itemParams(item)); window.ttq?.track?.('AddToCart', itemParams(item)) } catch { /* ignore blocked pixels */ }
}
export function trackInitiateCheckout({ value, currency, numItems, contentIds }: { value: number; currency: string; numItems: number; contentIds: Array<number | string> }) {
  if (typeof window === 'undefined') return
  const params = { value, currency, num_items: numItems, content_ids: contentIds.map(String) }
  try { window.fbq?.('track', 'InitiateCheckout', params); window.ttq?.track?.('InitiateCheckout', params) } catch { /* ignore blocked pixels */ }
}
export function trackPurchase({ orderId, value, currency, contents }: { orderId: string; value: number; currency: string; contents: PurchaseContent[] }) {
  if (typeof window === 'undefined') return
  const params = { value, currency, order_id: orderId, content_ids: contents.map(item => String(item.id)), contents: contents.map(item => ({ content_id: String(item.id), content_name: item.name, content_category: item.category, quantity: item.quantity ?? 1, price: item.value })) }
  try { window.fbq?.('track', 'Purchase', params); window.ttq?.track?.('CompletePayment', params) } catch { /* ignore blocked pixels */ }
}
