'use client'

import { useMemo, useState } from 'react'
import { BarChart3, CalendarDays, CircleDollarSign, Package, ShoppingCart, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type AnalyticsOrder = { orderNumber: string; total: number; status: string; createdAt: string; city?: string | null; governorate?: string | null }
type AnalyticsItem = { product: string; category: string; color?: string; quantity: number; revenue: number; createdAt: string }
export type AnalyticsData = { orders: AnalyticsOrder[]; items: AnalyticsItem[] }
export type AnalyticsRange = 'today' | '7d' | '30d' | 'all'
type Range = AnalyticsRange
type Trend = 'daily' | 'weekly' | 'monthly'

const colors = ['#a98270', '#b59a72', '#6f6259', '#d4c3ac', '#8d7568', '#c5aa8d']
const rangeLabels = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', all: 'All time' }

export function AdminAnalytics({ data, money, isArabic, range = '30d', onRangeChange }: { data: AnalyticsData; money: (value: number) => string; isArabic: boolean; range?: Range; onRangeChange?: (range: Range) => void }) {
  const [trend, setTrend] = useState<Trend>('daily')
  const cutoff = useMemo(() => {
    if (range === 'all') return 0
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    if (range === 'today') return date.getTime()
    date.setDate(date.getDate() - (range === '7d' ? 6 : 29))
    return date.getTime()
  }, [range])

  const orders = useMemo(() => data.orders.filter(order => new Date(order.createdAt).getTime() >= cutoff), [data.orders, cutoff])
  const items = useMemo(() => data.items.filter(item => new Date(item.createdAt).getTime() >= cutoff), [data.items, cutoff])
  const revenueOrders = orders.filter(order => ['completed', 'delivered', 'confirmed', 'paid'].includes(order.status.toLowerCase()))
  const revenue = revenueOrders.reduce((sum, order) => sum + order.total, 0)
  const aov = revenueOrders.length ? revenue / revenueOrders.length : 0
  const itemsSold = items.reduce((sum, item) => sum + item.quantity, 0)

  const statusData = useMemo(() => ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Completed']
    .map(status => ({ name: status, value: orders.filter(order => order.status.toLowerCase() === status.toLowerCase()).length }))
    .filter(item => item.value), [orders])

  const topProducts = useMemo(() => {
    const map = new Map<string, { product: string; category: string; quantity: number; revenue: number }>()
    items.forEach(item => {
      const current = map.get(item.product) ?? { product: item.product, category: item.category, quantity: 0, revenue: 0 }
      current.quantity += item.quantity
      current.revenue += item.revenue
      map.set(item.product, current)
    })
    return [...map.values()].sort((a, b) => b.quantity - a.quantity || a.product.localeCompare(b.product)).slice(0, 6)
  }, [items])

  const trendData = useMemo(() => {
    const grouped = new Map<number, number>()
    revenueOrders.forEach(order => {
      const date = new Date(order.createdAt)
      if (trend === 'weekly') date.setDate(date.getDate() - date.getDay())
      if (trend === 'monthly') date.setDate(1)
      date.setHours(0, 0, 0, 0)
      const timestamp = date.getTime()
      grouped.set(timestamp, (grouped.get(timestamp) ?? 0) + order.total)
    })
    return [...grouped.entries()]
      .sort(([first], [second]) => first - second)
      .map(([timestamp, value]) => ({
        date: new Date(timestamp).toLocaleDateString(undefined, trend === 'monthly' ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' }),
        revenue: value,
      }))
  }, [revenueOrders, trend])

  const topLocations = useMemo(() => {
    const counts = new Map<string, number>()
    orders.forEach(order => {
      const location = [order.governorate?.trim(), order.city?.trim()].filter(Boolean).join(' · ') || (isArabic ? 'غير محدد' : 'Unspecified')
      counts.set(location, (counts.get(location) ?? 0) + 1)
    })
    return [...counts.entries()]
      .map(([location, count]) => ({ location, count }))
      .sort((a, b) => b.count - a.count || a.location.localeCompare(b.location))
      .slice(0, 5)
  }, [orders, isArabic])

  const t = isArabic
    ? { title: 'التحليلات', revenue: 'إجمالي المبيعات', orders: 'إجمالي الطلبات', aov: 'متوسط قيمة الطلب', itemsSold: 'إجمالي القطع المباعة', products: 'الأكثر مبيعاً', trend: 'اتجاه المبيعات', status: 'حالة الطلبات', quantity: 'الكمية', sales: 'المبيعات', noData: 'لا توجد بيانات للفترة المحددة', locations: 'أكثر المحافظات / المدن', orderCount: 'طلب', unitsLabel: 'قطعة', revenueLabel: 'الإيرادات' }
    : { title: 'Analytics', revenue: 'Total revenue', orders: 'Total orders', aov: 'Average order value', itemsSold: 'Items sold', products: 'Top-selling products', trend: 'Revenue trend', status: 'Order status', quantity: 'Units sold', sales: 'Revenue', noData: 'No data for this period', locations: 'Top governorates / cities', orderCount: 'orders', unitsLabel: 'units', revenueLabel: 'revenue' }
  const statusLabel = (status: string) => isArabic
    ? ({ Pending: 'قيد الانتظار', Processing: 'قيد التجهيز', Shipped: 'تم الشحن', Delivered: 'تم التوصيل', Cancelled: 'ملغي', Completed: 'مكتمل' }[status] ?? status)
    : status

  return (
    <section className="analytics-panel" dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="analytics-head">
        <div><span className="eyebrow">{t.title}</span><h2>{t.title}</h2></div>
        <div className="analytics-filters admin-date-range-filter" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(rangeLabels) as Range[]).map(key => (
            <button type="button" key={key} className={range === key ? 'active' : ''} onClick={() => onRangeChange?.(key)}>
              <CalendarDays size={13}/>{isArabic ? ({ today: 'اليوم', '7d': 'آخر ٧ أيام', '30d': 'آخر ٣٠ يوماً', all: 'كل الوقت' }[key]) : rangeLabels[key]}
            </button>
          ))}
        </div>
      </div>

      <div className="analytics-metrics">
        <div><CircleDollarSign size={18}/><span>{t.revenue}</span><strong>{money(revenue)}</strong></div>
        <div><ShoppingCart size={18}/><span>{t.orders}</span><strong>{orders.length}</strong></div>
        <div><TrendingUp size={18}/><span>{t.aov}</span><strong>{money(aov)}</strong></div>
        <div><Package size={18}/><span>{t.itemsSold}</span><strong>{itemsSold}</strong></div>
      </div>

      <div className="analytics-grid">
        <div className="analytics-card analytics-wide">
          <div className="chart-head">
            <h3>{t.trend}</h3>
            <div>{(['daily', 'weekly', 'monthly'] as Trend[]).map(key => (
              <button type="button" key={key} className={trend === key ? 'active' : ''} onClick={() => setTrend(key)}>
                {isArabic ? ({ daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري' }[key]) : key}
              </button>
            ))}</div>
          </div>
          <div className="chart-box">
            {trendData.length ? <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd0"/>
                <XAxis dataKey="date" tick={{ fontSize: 11 }}/><YAxis tick={{ fontSize: 11 }}/>
                <Tooltip formatter={(value) => money(Number(value))}/>
                <Line type="monotone" dataKey="revenue" stroke="#a98270" strokeWidth={2.5} dot={{ r: 3 }}/>
              </LineChart>
            </ResponsiveContainer> : <p className="chart-empty">{t.noData}</p>}
          </div>
        </div>

        <div className="analytics-card">
          <h3>{t.status}</h3>
          {statusData.length ? <>
            <div className="chart-box small status-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={70} paddingAngle={3}>
                    {statusData.map((entry, index) => <Cell key={entry.name} fill={colors[index % colors.length]}/>) }
                  </Pie>
                  <Tooltip formatter={(value, name) => [`${value} ${t.orderCount}`, statusLabel(String(name))]}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="analytics-status-legend">
              {statusData.map((entry, index) => (
                <li key={entry.name}>
                  <span className="analytics-legend-swatch" style={{ backgroundColor: colors[index % colors.length] }} aria-hidden="true"/>
                  <span className="analytics-legend-name">{statusLabel(entry.name)}</span>
                  <strong>{entry.value}</strong>
                  <span className="analytics-legend-percent">{Math.round(entry.value / orders.length * 100)}%</span>
                </li>
              ))}
            </ul>
          </> : <div className="chart-box small"><p className="chart-empty">{t.noData}</p></div>}
        </div>

        <div className="analytics-card">
          <h3>{t.products}</h3>
          {topProducts.length ? <>
            <div className="chart-box small">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts} layout="vertical" margin={{ left: 12, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd0"/>
                  <XAxis type="number" tick={{ fontSize: 10 }}/>
                  <YAxis dataKey="product" type="category" width={80} tick={{ fontSize: 10 }} tickFormatter={value => String(value).slice(0, 12)}/>
                  <Tooltip formatter={(value, name) => name === 'revenue' ? money(Number(value)) : value}/>
                  <Bar dataKey="quantity" fill="#b59a72" radius={[0, 4, 4, 0]}/>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ol className="analytics-product-list">
              {topProducts.map((product, index) => (
                <li key={`${product.product}-${product.category}`}>
                  <span className="analytics-product-rank">{index + 1}</span>
                  <div className="analytics-product-copy">
                    <strong>{product.product}</strong>
                    <span>{product.quantity} {t.unitsLabel} · {money(product.revenue)} {t.revenueLabel}</span>
                  </div>
                </li>
              ))}
            </ol>
          </> : <div className="chart-box small"><p className="chart-empty">{t.noData}</p></div>}
        </div>

        <div className="analytics-card">
          <h3>{t.locations}</h3>
          {topLocations.length ? <ol className="analytics-location-list">
            {topLocations.map((item, index) => (
              <li key={item.location}>
                <span className="analytics-product-rank">{index + 1}</span>
                <strong>{item.location}</strong>
                <span>{item.count} {t.orderCount}</span>
              </li>
            ))}
          </ol> : <div className="chart-box small"><p className="chart-empty">{t.noData}</p></div>}
        </div>
      </div>
    </section>
  )
}
