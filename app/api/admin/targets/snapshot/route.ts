import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'
import { buyerIdentifier, isValidBuyerOrderStatus, normalizeBuyerPhone } from '@/lib/customer-identity'

type Row = Record<string, unknown>

async function readAllRows(
  table: 'orders' | 'order_items' | 'products' | 'profiles' | 'coupons' | 'reviews' | 'wishlist_items' | 'cart_items' | 'store_settings',
  readPage: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { code?: string; message: string; hint?: string } | null }>,
) {
  const rows: Row[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await readPage(from, from + 999)
    if (error) {
      console.error(`[admin-targets] ${table} read failed`, { code: error.code, message: error.message, hint: error.hint })
      throw new AdminApiError(500, `Could not read ${table} for the store intelligence snapshot.`)
    }
    const page = (data ?? []) as Row[]
    rows.push(...page)
    if (page.length < 1000) break
  }
  return rows
}

const number = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const key = (value: unknown) => text(value).toLowerCase()
const isCancelled = (status: string) => ['cancelled', 'canceled'].includes(status)
const productRevenue = (order: Row) => {
  const subtotal = Number(order.subtotal_amount)
  const gross = order.subtotal_amount != null && Number.isFinite(subtotal) ? subtotal : number(order.total_amount) - number(order.shipping_fee)
  return Math.max(0, gross - number(order.discount_amount))
}
const productName = (product: Row) => text(product.title) || text(product.name) || `Product ${String(product.id ?? '')}`

export async function GET(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    const url = new URL(request.url)
    const startTime = new Date(url.searchParams.get('start') || '').getTime()
    const endTime = new Date(url.searchParams.get('end') || '').getTime()
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime) throw new AdminApiError(400, 'A valid target date range is required.')

    const [orders, items, products, profiles, coupons, reviews, wishlist, cart, settings] = await Promise.all([
      readAllRows('orders', (from, to) => admin.from('orders').select('*').range(from, to)),
      readAllRows('order_items', (from, to) => admin.from('order_items').select('*').range(from, to)),
      readAllRows('products', (from, to) => admin.from('products').select('*').range(from, to)),
      readAllRows('profiles', (from, to) => admin.from('profiles').select('*').range(from, to)),
      readAllRows('coupons', (from, to) => admin.from('coupons').select('*').range(from, to)),
      readAllRows('reviews', (from, to) => admin.from('reviews').select('*').range(from, to)),
      readAllRows('wishlist_items', (from, to) => admin.from('wishlist_items').select('*').range(from, to)),
      readAllRows('cart_items', (from, to) => admin.from('cart_items').select('*').range(from, to)),
      readAllRows('store_settings', (from, to) => admin.from('store_settings').select('*').range(from, to)),
    ])

    const orderState = new Map(orders.map(order => [String(order.id), key(order.status)]))
    const cancelled = orders.filter(order => isCancelled(key(order.status))).length
    const validOrders = orders.filter(order => isValidBuyerOrderStatus(order.status))
    const validOrderIds = new Set(validOrders.map(order => String(order.id)))
    const periodOrders = validOrders.filter(order => {
      const created = new Date(String(order.created_at ?? '')).getTime()
      return created >= startTime && created <= endTime
    })
    const netProductRevenue = validOrders.reduce((sum, order) => sum + productRevenue(order), 0)
    const confirmedDelivered = validOrders.filter(order => ['confirmed', 'delivered', 'completed', 'paid'].includes(key(order.status)))
    const inTransitPending = validOrders.filter(order => ['pending', 'processing', 'shipped', 'in transit', 'out for delivery'].includes(key(order.status)))
    const confirmedDeliveredRevenue = confirmedDelivered.reduce((sum, order) => sum + productRevenue(order), 0)
    const inTransitPendingRevenue = inTransitPending.reduce((sum, order) => sum + productRevenue(order), 0)
    const periodNetRevenue = periodOrders.reduce((sum, order) => sum + productRevenue(order), 0)
    const periodAov = periodOrders.length ? periodNetRevenue / periodOrders.length : 0
    const cancellationRate = orders.length ? cancelled / orders.length : 0

    const customers = profiles.filter(profile => key(profile.role) === 'customer')
    const customerById = new Map<string, Row>()
    const customerByPhone = new Map<string, Row>()
    const customerByEmail = new Map<string, Row>()
    for (const customer of customers) {
      const id = text(customer.id)
      const phone = normalizeBuyerPhone(customer.phone)
      const email = key(customer.email)
      if (id) customerById.set(id, customer)
      if (phone && !customerByPhone.has(phone)) customerByPhone.set(phone, customer)
      if (email && !customerByEmail.has(email)) customerByEmail.set(email, customer)
    }
    const profileOrderCounts = new Map<string, number>()
    const buyerGroups = new Map<string, { orders: number; registered: boolean }>()
    for (const order of validOrders) {
      const phone = normalizeBuyerPhone(order.customer_phone)
      const email = key(order.customer_email)
      const profile = customerById.get(text(order.user_id)) ?? (phone ? customerByPhone.get(phone) : undefined) ?? (email ? customerByEmail.get(email) : undefined)
      if (profile) {
        const profileId = text(profile.id)
        if (profileId) profileOrderCounts.set(profileId, (profileOrderCounts.get(profileId) ?? 0) + 1)
      }
      const identifier = buyerIdentifier({ phone: order.customer_phone, userId: order.user_id, email: order.customer_email })
      if (!identifier) continue
      const current = buyerGroups.get(identifier) ?? { orders: 0, registered: false }
      current.orders += 1
      current.registered ||= Boolean(profile)
      buyerGroups.set(identifier, current)
    }
    const buyers = [...buyerGroups.values()]
    const registeredNonBuyers = customers.filter(customer => !(profileOrderCounts.get(text(customer.id)) ?? 0)).length

    const now = Date.now()
    const couponRows = coupons.map(coupon => {
      const uses = number(coupon.uses_count)
      const maximum = coupon.max_uses == null ? null : number(coupon.max_uses)
      const expires = coupon.expires_at ? new Date(String(coupon.expires_at)).getTime() : null
      const exhausted = maximum != null && uses >= maximum
      const expired = expires != null && Number.isFinite(expires) && expires < now
      const active = coupon.is_active === true && !exhausted && !expired
      return { code: text(coupon.code) || 'Unnamed coupon', uses, maximum, expiresAt: coupon.expires_at ?? null, isActive: coupon.is_active === true, usable: active, exhausted, expired, minimumOrder: number(coupon.min_order_amount) }
    })
    const productDemand = new Map<string, { purchasedUnits: number; wishlists: number; cartQuantity: number; approvedReviews: number; pendingReviews: number }>()
    const demandFor = (id: string) => {
      const found = productDemand.get(id) ?? { purchasedUnits: 0, wishlists: 0, cartQuantity: 0, approvedReviews: 0, pendingReviews: 0 }
      productDemand.set(id, found)
      return found
    }
    for (const item of items) if (validOrderIds.has(String(item.order_id)) && item.product_id != null) demandFor(String(item.product_id)).purchasedUnits += Math.max(0, number(item.quantity))
    for (const item of wishlist) if (item.product_id != null) demandFor(String(item.product_id)).wishlists += 1
    for (const item of cart) if (item.product_id != null) demandFor(String(item.product_id)).cartQuantity += Math.max(0, number(item.quantity))
    for (const review of reviews) if (review.product_id != null) {
      const demand = demandFor(String(review.product_id))
      if (review.is_approved === true) demand.approvedReviews += 1
      else demand.pendingReviews += 1
    }
    const catalogProducts = products.map(product => {
      const id = String(product.id)
      const demand = demandFor(id)
      return { id, name: productName(product), price: number(product.price), stock: number(product.stock), published: product.is_published !== false, ...demand }
    })
    const interestProducts = catalogProducts.filter(product => product.purchasedUnits === 0 && (product.wishlists > 0 || product.cartQuantity > 0))
      .sort((a, b) => (b.wishlists + b.cartQuantity) - (a.wishlists + a.cartQuantity) || a.name.localeCompare(b.name))
      .slice(0, 5)
    const inventoryValue = catalogProducts.reduce((sum, product) => sum + product.price * Math.max(0, product.stock), 0)
    const approvedReviews = reviews.filter(review => review.is_approved === true).length
    const pendingReviews = reviews.length - approvedReviews
    const topCoupon = [...couponRows].sort((a, b) => b.uses - a.uses)[0] ?? null
    const underperformingCoupon = [...couponRows].filter(coupon => coupon.usable && coupon.uses <= 2).sort((a, b) => a.uses - b.uses)[0] ?? null
    const storeSettings = settings[0] ?? {}

    return Response.json({
      customers: { registered: customers.length, totalBuyers: buyers.length, registeredBuyers: buyers.filter(buyer => buyer.registered).length, guestBuyers: buyers.filter(buyer => !buyer.registered).length, nonBuyers: registeredNonBuyers, oneTimeBuyers: buyers.filter(buyer => buyer.orders === 1).length, repeatBuyers: buyers.filter(buyer => buyer.orders >= 2).length },
      promotions: { activeCount: couponRows.filter(coupon => coupon.usable).length, expiredExhaustedCount: couponRows.filter(coupon => coupon.expired || coupon.exhausted).length, redemptions: couponRows.reduce((sum, coupon) => sum + coupon.uses, 0), topCoupon, underperformingCoupon, coupons: couponRows },
      catalog: { activeProducts: catalogProducts.filter(product => product.published).length, outOfStock: catalogProducts.filter(product => product.stock <= 0).length, lowStock: catalogProducts.filter(product => product.stock > 0 && product.stock <= 3).length, inventoryValue, interestProducts, products: catalogProducts },
      reviews: { approved: approvedReviews, pending: pendingReviews },
      revenue: { validOrders: validOrders.length, cancelledOrders: cancelled, cancellationRate, netProductRevenue, confirmedDeliveredRevenue, inTransitPendingRevenue, otherRevenue: Math.max(0, netProductRevenue - confirmedDeliveredRevenue - inTransitPendingRevenue), period: { orders: periodOrders.length, netRevenue: periodNetRevenue, aov: periodAov }, shippingCost: number(storeSettings.shipping_cost) },
      orders: { total: orders.length, statusCounts: [...orderState.values()].reduce<Record<string, number>>((counts, status) => { counts[status || 'unknown'] = (counts[status || 'unknown'] ?? 0) + 1; return counts }, {}) },
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
