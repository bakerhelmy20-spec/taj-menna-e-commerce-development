export type PeriodType = 'weekly' | 'monthly' | 'custom'

export type Step = {
  id: string
  title: string
  detail: string
  reason: string
  href: string
  completed: boolean
  source: 'advisor' | 'manual'
}

export type TargetRow = {
  id: string
  title: string
  target_revenue: number
  target_orders: number | null
  period_type: PeriodType
  start_date: string
  end_date: string
  status: 'active' | 'completed' | 'archived'
  action_steps: unknown
}

export type CouponInsight = {
  code: string
  uses: number
  maximum: number | null
  expiresAt: string | null
  isActive: boolean
  usable: boolean
  exhausted: boolean
  expired: boolean
  minimumOrder: number
}

export type ProductInsight = {
  id: string
  name: string
  category: string
  price: number
  effectivePrice: number
  stock: number
  published: boolean
  purchasedUnits: number
  purchasedUnits7d: number
  purchasedUnits30d: number
  wishlists: number
  cartQuantity: number
  cartValue: number
  wishlistValue: number
  approvedReviews: number
  pendingReviews: number
}

export type OrderValueSummary = {
  count: number
  netMerchandiseValue: number
  totalOrderValue: number
}

export type StoreOrdersAudit = {
  total: number
  statusCounts: Record<string, number>
  breakdown: {
    pendingNew: OrderValueSummary
    inDelivery: OrderValueSummary
    delivered: OrderValueSummary
    partiallyReturned: OrderValueSummary
    cancelledReturned: OrderValueSummary
    confirmedNonCancelled: OrderValueSummary
    collection: { collectedCount: number; collectedAmount: number; uncollectedCount: number; uncollectedAmount: number }
    discountsApplied: number
    estimatedCost: number | null
    estimatedNetProfit: number | null
    activeTargets: number
  }
}

export type CategoryInsight = { category: string; products: number; units: number; retailValue: number }
export type PlanningSettings = {
  costMode: 'percent' | 'per_order'
  cogsPercent: number | null
  averageOrderCost: number | null
  desiredProfit: number | null
  minimumMargin: number | null
}
export type GeographicInsight = {
  city: string
  governorate: string
  validOrders: number
  cancelledOrders: number
  netRevenue: number
  cancellationRate: number
  orderShare: number
  unusualCancellation: boolean
}
export type BundleInsight = { first: { id: string; name: string }; second: { id: string; name: string }; orderCount: number }
export type SlowStockInsight = { id: string; name: string; stock: number; price: number; capital: number }
export type StockoutInsight = { id: string; name: string; stock: number; unitsSold7d: number; daysToStockout: number; runsOutBeforeTarget: boolean }

export type AdvisorSnapshot = {
  customers: {
    registered: number
    totalBuyers: number
    registeredBuyers: number
    guestBuyers: number
    nonBuyers: number
    oneTimeBuyers: number
    repeatBuyers: number
    averageRepeatWindowDays: number | null
    oneTimePastReorderWindow: number
  }
  promotions: {
    activeCount: number
    expiredExhaustedCount: number
    redemptions: number
    topCoupon: CouponInsight | null
    underperformingCoupon: CouponInsight | null
    coupons: CouponInsight[]
  }
  catalog: {
    productCount: number
    activeProducts: number
    totalStockUnits: number
    outOfStock: number
    lowStock: number
    lowStockThreshold?: number
    inventoryValue: number
    categories: CategoryInsight[]
    restockProducts: ProductInsight[]
    topSellingProducts: ProductInsight[]
    cartValue: number
    wishlistValue: number
    interestProducts: ProductInsight[]
    slowStock: SlowStockInsight[]
    slowStockValue: number
    stockoutRunway: StockoutInsight[]
    boughtTogether: BundleInsight[]
    products: ProductInsight[]
  }
  reviews: { approved: number; pending: number }
  revenue: {
    validOrders: number
    cancelledOrders: number
    cancellationRate: number
    netProductRevenue: number
    confirmedDeliveredRevenue: number
    inTransitPendingRevenue: number
    otherRevenue: number
    period: { orders: number; netRevenue: number; aov: number }
    shippingCost: number
  }
  orders: StoreOrdersAudit
  geography: { orderCount: number; cities: GeographicInsight[] }
}
