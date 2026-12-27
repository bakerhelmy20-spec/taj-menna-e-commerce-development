import { AdminApiError, errorResponse, requireAdmin } from '@/lib/supabase/admin'
import { buyerIdentifier, isValidBuyerOrderStatus, normalizeBuyerPhone } from '@/lib/customer-identity'

type Row = Record<string, unknown>

async function readAllRows(
  table: 'orders' | 'order_items' | 'order_returns' | 'products' | 'profiles' | 'coupons' | 'reviews' | 'wishlist_items' | 'cart_items' | 'store_settings' | 'admin_targets',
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
const isPartiallyReturned = (status: string) => ['partially returned', 'partially_returned', 'partially refunded', 'partially_refunded'].includes(status)
const isReturned = (status: string) => ['returned', 'refunded', 'refund'].includes(status)
const statusGroup = (status: string, returnedAmount = 0) => {
  if (isCancelled(status) || isReturned(status) || ['failed', 'void'].includes(status)) return 'cancelledReturned'
  if (returnedAmount > 0 || isPartiallyReturned(status)) return 'partiallyReturned'
  if (['delivered', 'completed'].includes(status)) return 'delivered'
  if (['shipped', 'shipping', 'in_transit', 'in transit', 'out_for_delivery', 'out for delivery', 'dispatching', 'dispatched', 'on_the_way', 'on the way', 'delivering', 'assigned'].includes(status)) return 'inDelivery'
  return 'pendingNew'
}
const orderValue = (order: Row) => number(order.final_total ?? order.total_amount)
const isPaid = (order: Row) => ['paid', 'settled', 'succeeded', 'completed'].includes(key(order.payment_status)) || ['delivered', 'completed', 'paid'].includes(key(order.status))
const grossProductRevenue = (order: Row) => {
  const subtotal = Number(order.subtotal_amount)
  const gross = order.subtotal_amount != null && Number.isFinite(subtotal) ? subtotal : number(order.total_amount) - number(order.shipping_fee)
  return Math.max(0, gross - number(order.discount_amount))
}
const productRevenue = (order: Row) => Math.max(0, grossProductRevenue(order) - number(order.returned_amount))
const netOrderValue = (order: Row) => Math.max(0, orderValue(order) - number(order.returned_amount))
const productName = (product: Row) => text(product.title) || text(product.name) || `Product ${String(product.id ?? '')}`

export async function GET(request: Request) {
  try {
    const { admin } = await requireAdmin(request)
    const url = new URL(request.url)
    const startTime = new Date(url.searchParams.get('start') || '').getTime()
    const endTime = new Date(url.searchParams.get('end') || '').getTime()
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime) throw new AdminApiError(400, 'A valid target date range is required.')

    const [rawOrders, returns, items, products, profiles, coupons, reviews, wishlist, cart, settings, targets] = await Promise.all([
      readAllRows('orders', (from, to) => admin.from('orders').select('*').range(from, to)),
      readAllRows('order_returns', (from, to) => admin.from('order_returns').select('order_id,refund_amount').order('id', { ascending: true }).range(from, to)),
      readAllRows('order_items', (from, to) => admin.from('order_items').select('*').range(from, to)),
      readAllRows('products', (from, to) => admin.from('products').select('*').range(from, to)),
      readAllRows('profiles', (from, to) => admin.from('profiles').select('*').range(from, to)),
      readAllRows('coupons', (from, to) => admin.from('coupons').select('*').range(from, to)),
      readAllRows('reviews', (from, to) => admin.from('reviews').select('*').range(from, to)),
      readAllRows('wishlist_items', (from, to) => admin.from('wishlist_items').select('*').range(from, to)),
      readAllRows('cart_items', (from, to) => admin.from('cart_items').select('*').range(from, to)),
      readAllRows('store_settings', (from, to) => admin.from('store_settings').select('*').range(from, to)),
      readAllRows('admin_targets', (from, to) => admin.from('admin_targets').select('*').range(from, to)),
    ])

    const returnedCentsByOrder = new Map<string, number>()
    for (const row of returns) {
      const orderId = text(row.order_id)
      const refundAmount = Number(row.refund_amount)
      if (!orderId || row.refund_amount == null || !Number.isFinite(refundAmount) || refundAmount < 0) {
        throw new AdminApiError(500, 'A recorded return has invalid order or refund data.')
      }
      returnedCentsByOrder.set(orderId, (returnedCentsByOrder.get(orderId) ?? 0) + Math.round(refundAmount * 100))
    }
    const orders: Row[] = rawOrders.map((order): Row => ({
      ...order,
      returned_amount: (returnedCentsByOrder.get(String(order.id)) ?? 0) / 100,
    }))
    const orderState = new Map(orders.map(order => [String(order.id), key(order.status)]))
    const cancelled = orders.filter(order => isCancelled(key(order.status))).length
    const validOrders = orders.filter(order => statusGroup(key(order.status), number(order.returned_amount)) !== 'cancelledReturned' && isValidBuyerOrderStatus(order.status))
    const validOrderIds = new Set(validOrders.map(order => String(order.id)))
    const periodOrders = validOrders.filter(order => {
      const created = new Date(String(order.created_at ?? '')).getTime()
      return created >= startTime && created <= endTime
    })
    const netProductRevenue = validOrders.reduce((sum, order) => sum + productRevenue(order), 0)
    const orderGroups = { pendingNew: [] as Row[], inDelivery: [] as Row[], delivered: [] as Row[], partiallyReturned: [] as Row[], cancelledReturned: [] as Row[] }
    for (const order of orders) orderGroups[statusGroup(key(order.status), number(order.returned_amount))].push(order)
    const summarizeOrders = (group: Row[], cancelledGroup = false) => ({
      count: group.length,
      netMerchandiseValue: group.reduce((sum, order) => sum + (cancelledGroup ? grossProductRevenue(order) : productRevenue(order)), 0),
      totalOrderValue: group.reduce((sum, order) => sum + (cancelledGroup ? orderValue(order) : netOrderValue(order)), 0),
    })
    const confirmedNonCancelled = orders.filter(order => statusGroup(key(order.status), number(order.returned_amount)) !== 'cancelledReturned')
    const collectedOrders = confirmedNonCancelled.filter(isPaid)
    const uncollectedOrders = confirmedNonCancelled.filter(order => !isPaid(order))
    const discountTotal = validOrders.reduce((sum, order) => sum + number(order.discount_amount), 0)
    const activeTarget = targets.filter(target => key(target.status) === 'active').sort((a, b) => new Date(String(b.created_at ?? '')).getTime() - new Date(String(a.created_at ?? '')).getTime())[0] ?? null
    const planningRecord = Array.isArray(activeTarget?.action_steps) ? activeTarget.action_steps.find(step => step && typeof step === 'object' && (step as Row).kind === 'planning_settings') as Row | undefined : undefined
    const cogsPercent = typeof planningRecord?.cogsPercent === 'number' && Number.isFinite(planningRecord.cogsPercent) ? planningRecord.cogsPercent : null
    const averageOrderCost = typeof planningRecord?.averageOrderCost === 'number' && Number.isFinite(planningRecord.averageOrderCost) ? planningRecord.averageOrderCost : null
    const estimateCostByPercent = planningRecord?.costMode !== 'per_order' && cogsPercent != null
    const hasStoredCostEstimate = estimateCostByPercent || (planningRecord?.costMode === 'per_order' && averageOrderCost != null)
    const estimatedCost = !hasStoredCostEstimate ? null : estimateCostByPercent ? netProductRevenue * (cogsPercent ?? 0) / 100 : validOrders.length * (averageOrderCost ?? 0)
    const estimatedNetProfit = estimatedCost == null ? null : netProductRevenue - estimatedCost
    const confirmedDelivered = validOrders.filter(order => ['confirmed', 'delivered', 'completed', 'paid'].includes(key(order.status)) || number(order.returned_amount) > 0 || isPartiallyReturned(key(order.status)))
    const inTransitPending = validOrders.filter(order => ['pending', 'processing', 'shipped', 'in transit', 'out for delivery'].includes(key(order.status)))
    const confirmedDeliveredRevenue = confirmedDelivered.reduce((sum, order) => sum + productRevenue(order), 0)
    const inTransitPendingRevenue = inTransitPending.reduce((sum, order) => sum + productRevenue(order), 0)
    const periodNetRevenue = periodOrders.reduce((sum, order) => sum + productRevenue(order), 0)
    const periodAov = periodOrders.length ? periodNetRevenue / periodOrders.length : 0
    const cancellationRate = orders.length ? cancelled / orders.length : 0
    const now = Date.now()
    const ordersById = new Map(orders.map(order => [String(order.id), order]))
    const geoMap = new Map<string, { city: string; governorate: string; validOrders: number; cancelledOrders: number; netRevenue: number }>()
    for (const order of orders) {
      const status = key(order.status)
      if (!isValidBuyerOrderStatus(status) && !isCancelled(status)) continue
      const city = text(order.shipping_city) || text(order.city) || 'Unspecified'
      const governorate = text(order.governorate)
      const id = `${city.toLowerCase()}|${governorate.toLowerCase()}`
      const row = geoMap.get(id) ?? { city, governorate, validOrders: 0, cancelledOrders: 0, netRevenue: 0 }
      if (isCancelled(status)) row.cancelledOrders += 1
      else { row.validOrders += 1; row.netRevenue += productRevenue(order) }
      geoMap.set(id, row)
    }
    const geoOrders = [...geoMap.values()].reduce((sum, row) => sum + row.validOrders + row.cancelledOrders, 0)
    const geographic = [...geoMap.values()].map(row => {
      const total = row.validOrders + row.cancelledOrders
      const rate = total ? row.cancelledOrders / total : 0
      const share = validOrders.length ? row.validOrders / validOrders.length : 0
      const unusualCancellation = total >= 3 && rate >= 0.3 && (rate >= cancellationRate + 0.15 || rate >= 0.5)
      return { ...row, cancellationRate: rate, orderShare: share, unusualCancellation }
    }).sort((a, b) => b.netRevenue - a.netRevenue || b.validOrders - a.validOrders).slice(0, 8)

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
    const buyerGroups = new Map<string, { orders: number; registered: boolean; dates: number[] }>()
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
      const current = buyerGroups.get(identifier) ?? { orders: 0, registered: false, dates: [] }
      current.orders += 1
      current.registered ||= Boolean(profile)
      const createdAt = new Date(String(order.created_at ?? '')).getTime()
      if (Number.isFinite(createdAt)) current.dates.push(createdAt)
      buyerGroups.set(identifier, current)
    }
    const buyers = [...buyerGroups.values()]
    const registeredNonBuyers = customers.filter(customer => !(profileOrderCounts.get(text(customer.id)) ?? 0)).length
    const repeatIntervals = buyers.filter(buyer => buyer.orders >= 2).map(buyer => buyer.dates.sort((a, b) => a - b)[1] - buyer.dates[0]).filter(interval => interval >= 0)
    const averageRepeatWindowDays = repeatIntervals.length ? repeatIntervals.reduce((sum, interval) => sum + interval / 86_400_000, 0) / repeatIntervals.length : null
    const oneTimePastReorderWindow = averageRepeatWindowDays == null || averageRepeatWindowDays <= 0 ? 0 : buyers.filter(buyer => buyer.orders === 1 && buyer.dates[0] != null && (now - buyer.dates[0]) / 86_400_000 >= averageRepeatWindowDays).length

    const couponRows = coupons.map(coupon => {
      const uses = number(coupon.uses_count)
      const maximum = coupon.max_uses == null ? null : number(coupon.max_uses)
      const expires = coupon.expires_at ? new Date(String(coupon.expires_at)).getTime() : null
      const exhausted = maximum != null && uses >= maximum
      const expired = expires != null && Number.isFinite(expires) && expires < now
      const active = coupon.is_active === true && !exhausted && !expired
      return { code: text(coupon.code) || 'Unnamed coupon', uses, maximum, expiresAt: coupon.expires_at ?? null, isActive: coupon.is_active === true, usable: active, exhausted, expired, minimumOrder: number(coupon.min_order_amount) }
    })
    const productsById = new Map(products.map(product => [String(product.id), product]))
    const productDemand = new Map<string, { purchasedUnits: number; purchasedUnits7d: number; purchasedUnits30d: number; wishlists: number; cartQuantity: number; cartValue: number; wishlistValue: number; approvedReviews: number; pendingReviews: number }>()
    const demandFor = (id: string) => {
      const found = productDemand.get(id) ?? { purchasedUnits: 0, purchasedUnits7d: 0, purchasedUnits30d: 0, wishlists: 0, cartQuantity: 0, cartValue: 0, wishlistValue: 0, approvedReviews: 0, pendingReviews: 0 }
      productDemand.set(id, found)
      return found
    }
    const sevenDaysAgo = now - 7 * 86_400_000
    const thirtyDaysAgo = now - 30 * 86_400_000
    for (const item of items) if (validOrderIds.has(String(item.order_id)) && item.product_id != null) {
      const quantity = Math.max(0, number(item.quantity))
      const demand = demandFor(String(item.product_id))
      demand.purchasedUnits += quantity
      const orderTime = new Date(String(ordersById.get(String(item.order_id))?.created_at ?? '')).getTime()
      if (orderTime >= sevenDaysAgo && orderTime <= now) demand.purchasedUnits7d += quantity
      if (orderTime >= thirtyDaysAgo && orderTime <= now) demand.purchasedUnits30d += quantity
    }
    for (const item of wishlist) if (item.product_id != null) {
      const demand = demandFor(String(item.product_id))
      demand.wishlists += 1
      demand.wishlistValue += number(productsById.get(String(item.product_id))?.price)
    }
    for (const item of cart) if (item.product_id != null) {
      const demand = demandFor(String(item.product_id))
      const quantity = Math.max(0, number(item.quantity))
      demand.cartQuantity += quantity
      demand.cartValue += number(productsById.get(String(item.product_id))?.price) * quantity
    }
    for (const review of reviews) if (review.product_id != null) {
      const demand = demandFor(String(review.product_id))
      if (review.is_approved === true) demand.approvedReviews += 1
      else demand.pendingReviews += 1
    }
    const catalogProducts = products.map(product => {
      const id = String(product.id)
      const demand = demandFor(id)
      const price = number(product.price)
      const discountPercent = number(product.discount_percent)
      const effectivePrice = product.offer_active === true && discountPercent > 0 ? Math.round(price * (1 - discountPercent / 100)) : price
      return { id, name: productName(product), category: text(product.category) || 'Uncategorized', price, effectivePrice, stock: number(product.stock), published: product.is_published !== false, ...demand }
    })
    const interestProducts = catalogProducts.filter(product => product.wishlists > 0 || product.cartQuantity > 0)
      .sort((a, b) => (b.wishlistValue + b.cartValue) - (a.wishlistValue + a.cartValue) || (b.wishlists + b.cartQuantity) - (a.wishlists + a.cartQuantity) || a.name.localeCompare(b.name))
      .slice(0, 5)
    const inventoryValue = catalogProducts.reduce((sum, product) => sum + product.effectivePrice * Math.max(0, product.stock), 0)
    const categoryMap = new Map<string, { category: string; products: number; units: number; retailValue: number }>()
    for (const product of catalogProducts) {
      const current = categoryMap.get(product.category) ?? { category: product.category, products: 0, units: 0, retailValue: 0 }
      current.products += 1
      current.units += Math.max(0, product.stock)
      current.retailValue += product.effectivePrice * Math.max(0, product.stock)
      categoryMap.set(product.category, current)
    }
    const categories = [...categoryMap.values()].sort((a, b) => b.retailValue - a.retailValue)
    const totalStockUnits = catalogProducts.reduce((sum, product) => sum + Math.max(0, product.stock), 0)
    const lowStockThreshold = Math.max(1, Number((settings[0] ?? {}).low_stock_threshold) || 10)
    const restockProducts = catalogProducts.filter(product => product.published && product.stock <= lowStockThreshold).sort((a, b) => b.purchasedUnits - a.purchasedUnits).slice(0, 10)
    const topSellingProducts = [...catalogProducts].filter(product => product.purchasedUnits > 0).sort((a, b) => b.purchasedUnits - a.purchasedUnits).slice(0, 8)
    const cartValue = catalogProducts.reduce((sum, product) => sum + product.cartValue, 0)
    const wishlistValue = catalogProducts.reduce((sum, product) => sum + product.wishlistValue, 0)
    const slowStock = catalogProducts.filter(product => product.stock > 0 && product.purchasedUnits30d === 0).map(product => ({ id: product.id, name: product.name, stock: product.stock, price: product.effectivePrice, capital: product.stock * product.effectivePrice })).sort((a, b) => b.capital - a.capital)
    const slowStockValue = slowStock.reduce((sum, product) => sum + product.capital, 0)
    const stockoutRunway = catalogProducts.filter(product => product.stock > 0 && product.purchasedUnits7d > 0).map(product => ({ id: product.id, name: product.name, stock: product.stock, unitsSold7d: product.purchasedUnits7d, daysToStockout: product.stock / (product.purchasedUnits7d / 7), runsOutBeforeTarget: product.stock / (product.purchasedUnits7d / 7) < Math.max(0, (endTime - now) / 86_400_000) })).sort((a, b) => a.daysToStockout - b.daysToStockout).slice(0, 8)
    const orderItemsByOrder = new Map<string, string[]>()
    for (const item of items) if (validOrderIds.has(String(item.order_id)) && item.product_id != null) {
      const list = orderItemsByOrder.get(String(item.order_id)) ?? []
      const productId = String(item.product_id)
      if (!list.includes(productId)) list.push(productId)
      orderItemsByOrder.set(String(item.order_id), list)
    }
    const pairCounts = new Map<string, number>()
    for (const productIds of orderItemsByOrder.values()) {
      const sortedIds = [...productIds].sort()
      for (let first = 0; first < sortedIds.length; first += 1) for (let second = first + 1; second < sortedIds.length; second += 1) {
        const pairKey = `${sortedIds[first]}|${sortedIds[second]}`
        pairCounts.set(pairKey, (pairCounts.get(pairKey) ?? 0) + 1)
      }
    }
    const boughtTogether = [...pairCounts.entries()].map(([pair, orderCount]) => {
      const [first, second] = pair.split('|')
      return { first: { id: first, name: productName(productsById.get(first) ?? {}) }, second: { id: second, name: productName(productsById.get(second) ?? {}) }, orderCount }
    }).filter(pair => pair.orderCount >= 2).sort((a, b) => b.orderCount - a.orderCount).slice(0, 5)
    const approvedReviews = reviews.filter(review => review.is_approved === true).length
    const pendingReviews = reviews.length - approvedReviews
    const topCoupon = [...couponRows].sort((a, b) => b.uses - a.uses)[0] ?? null
    const underperformingCoupon = [...couponRows].filter(coupon => coupon.usable && coupon.uses <= 2).sort((a, b) => a.uses - b.uses)[0] ?? null
    const storeSettings = settings[0] ?? {}
      const activeCatalogProducts = catalogProducts.filter(product => product.published)

    return Response.json({
      customers: { registered: customers.length, totalBuyers: buyers.length, registeredBuyers: buyers.filter(buyer => buyer.registered).length, guestBuyers: buyers.filter(buyer => !buyer.registered).length, nonBuyers: registeredNonBuyers, oneTimeBuyers: buyers.filter(buyer => buyer.orders === 1).length, repeatBuyers: buyers.filter(buyer => buyer.orders >= 2).length, averageRepeatWindowDays, oneTimePastReorderWindow },
      promotions: { activeCount: couponRows.filter(coupon => coupon.usable).length, expiredExhaustedCount: couponRows.filter(coupon => coupon.expired || coupon.exhausted).length, redemptions: couponRows.reduce((sum, coupon) => sum + coupon.uses, 0), topCoupon, underperformingCoupon, coupons: couponRows },
        catalog: { productCount: catalogProducts.length, activeProducts: activeCatalogProducts.length, totalStockUnits, outOfStock: activeCatalogProducts.filter(product => product.stock <= 0).length, lowStock: activeCatalogProducts.filter(product => product.stock > 0 && product.stock <= lowStockThreshold).length, inventoryValue, categories, restockProducts, topSellingProducts, cartValue, wishlistValue, interestProducts, slowStock, slowStockValue, stockoutRunway, boughtTogether, products: catalogProducts, lowStockThreshold },
      geography: { orderCount: geoOrders, cities: geographic },
      reviews: { approved: approvedReviews, pending: pendingReviews },
      revenue: { validOrders: validOrders.length, cancelledOrders: cancelled, cancellationRate, netProductRevenue, confirmedDeliveredRevenue, inTransitPendingRevenue, otherRevenue: Math.max(0, netProductRevenue - confirmedDeliveredRevenue - inTransitPendingRevenue), period: { orders: periodOrders.length, netRevenue: periodNetRevenue, aov: periodAov }, shippingCost: number(storeSettings.shipping_cost) },
      orders: { total: orders.length, statusCounts: [...orderState.values()].reduce<Record<string, number>>((counts, status) => { counts[status || 'unknown'] = (counts[status || 'unknown'] ?? 0) + 1; return counts }, {}), breakdown: { pendingNew: summarizeOrders(orderGroups.pendingNew), inDelivery: summarizeOrders(orderGroups.inDelivery), delivered: summarizeOrders(orderGroups.delivered), partiallyReturned: summarizeOrders(orderGroups.partiallyReturned), cancelledReturned: summarizeOrders(orderGroups.cancelledReturned, true), confirmedNonCancelled: summarizeOrders(confirmedNonCancelled), collection: { collectedCount: collectedOrders.length, collectedAmount: collectedOrders.reduce((sum, order) => sum + netOrderValue(order), 0), uncollectedCount: uncollectedOrders.length, uncollectedAmount: uncollectedOrders.reduce((sum, order) => sum + netOrderValue(order), 0) }, discountsApplied: discountTotal, estimatedCost, estimatedNetProfit, activeTargets: targets.filter(target => key(target.status) === 'active').length } },
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
