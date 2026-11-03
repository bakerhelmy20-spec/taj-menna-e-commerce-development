'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { Eye, MapPin, Menu, MessageCircle, Phone, RefreshCw, Search, ShoppingCart, Truck, X } from 'lucide-react'
import { notify } from '@/lib/notifications'
import { supabase } from '@/lib/supabase'
import { COURIER_ORDER_STATUSES } from '@/lib/staff-roles'

type CourierOrderItem = { name: string; quantity: number; color?: string }

type CourierOrder = {
  dbId: string
  orderNumber: string
  customer: string
  phone: string
  address: string
  locationUrl: string | null
  city: string
  notes: string
  payment: string
  cashToCollect: number | null
  status: string
  createdAt: string
  items: CourierOrderItem[]
}

type OrderRow = {
  id: string
  order_number: string
  customer_name: string | null
  customer_phone: string | null
  delivery_address: string | null
  city: string | null
  governorate: string | null
  location_url: string | null
  notes: string | null
  payment_method: string | null
  total_amount: number | string | null
  status: string | null
  created_at: string
}

type ItemRow = { order_id: string; quantity: number; color: string | null; products: { title?: string } | { title?: string }[] | null }

const COURIER_ORDER_COLUMNS = 'id,order_number,customer_name,customer_phone,delivery_address,city,governorate,location_url,notes,payment_method,total_amount,status,created_at'
const COURIER_ITEM_COLUMNS = 'order_id,quantity,color,products(title)'

const STATUS_LABELS: Record<string, { en: string; ar: string }> = {
  Pending: { en: 'Pending', ar: 'قيد الانتظار' },
  Processing: { en: 'Processing', ar: 'قيد التجهيز' },
  Shipped: { en: 'In Transit', ar: 'قيد التوصيل' },
  Delivered: { en: 'Delivered', ar: 'تم التوصيل' },
  Cancelled: { en: 'Cancelled', ar: 'ملغي' },
}

const FILTERS = ['All', ...COURIER_ORDER_STATUSES] as const
type Filter = (typeof FILTERS)[number]

function CourierOrderCard({
  order,
  isArabic,
  label,
  statusOptions,
  onStatusChange,
  onView,
}: {
  order: CourierOrder
  isArabic: boolean
  label: (status: string) => string
  statusOptions: (current: string) => readonly string[]
  onStatusChange: (order: CourierOrder, status: string) => void
  onView: (order: CourierOrder) => void
}) {
  return (
    <article className="courier-mobile-card bg-white rounded-xl p-4 shadow-sm space-y-3 mb-3 border">
      <div className="courier-card-heading">
        <h3>{order.orderNumber}</h3>
      </div>
      <dl className="courier-card-fields">
        <div>
          <dt>{isArabic ? 'العميل' : 'Customer'}</dt>
          <dd>{order.customer}</dd>
        </div>
        <div>
          <dt>{isArabic ? 'الهاتف' : 'Phone'}</dt>
          <dd>{order.phone ? <a href={`tel:${order.phone}`}>{order.phone}</a> : '—'}</dd>
        </div>
        <div>
          <dt>{isArabic ? 'منطقة التوصيل' : 'Delivery area'}</dt>
          <dd>{order.city || '—'}</dd>
        </div>
        <div>
          <dt>{isArabic ? 'التاريخ' : 'Date'}</dt>
          <dd><time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString()}</time></dd>
        </div>
      </dl>
      <div className="courier-card-controls">
        <label className="courier-status-field">
          {isArabic ? 'الحالة' : 'Status'}
          <select
            className={`status-select status-${order.status.toLowerCase()}`}
            aria-label={`${isArabic ? 'حالة الطلب' : 'Order status'} ${order.orderNumber}`}
            value={order.status}
            onChange={(event) => onStatusChange(order, event.target.value)}
          >
            {statusOptions(order.status).map((status) => (
              <option key={status} value={status} disabled={!(COURIER_ORDER_STATUSES as readonly string[]).includes(status)}>{label(status)}</option>
            ))}
          </select>
        </label>
        <button type="button" className="row-action courier-card-view" onClick={() => onView(order)} aria-label={`${isArabic ? 'عرض الطلب' : 'View order'} ${order.orderNumber}`}>
          <Eye size={16} />
          <span>{isArabic ? 'التفاصيل' : 'View details'}</span>
        </button>
      </div>
    </article>
  )
}

const isCashOnDelivery = (payment: string) => !payment || /cash|cod|delivery|الدفع/i.test(payment)

async function fetchCourierOrders(userId: string): Promise<CourierOrder[]> {
  const { data: orderData, error: orderError } = await supabase
    .schema('public')
    .from('orders')
    .select(COURIER_ORDER_COLUMNS)
    .eq('courier_id', userId)
    .order('created_at', { ascending: false })
  if (orderError) throw new Error(orderError.message)

  const rows = (orderData ?? []) as OrderRow[]
  const orderIds = rows.map((row) => row.id)
  const itemsResult = orderIds.length
    ? await supabase.schema('public').from('order_items').select(COURIER_ITEM_COLUMNS).in('order_id', orderIds)
    : { data: [], error: null }
  if (itemsResult.error) throw new Error(itemsResult.error.message)
  const items = (itemsResult.data ?? []) as ItemRow[]

  return rows.map((row) => {
    const payment = row.payment_method ?? ''
    return {
      dbId: row.id,
      orderNumber: row.order_number,
      customer: row.customer_name ?? '—',
      phone: row.customer_phone ?? '',
      address: row.delivery_address ?? '',
      locationUrl: row.location_url ?? null,
      city: [row.city, row.governorate].filter(Boolean).join(', '),
      notes: row.notes ?? '',
      payment,
      cashToCollect: isCashOnDelivery(payment) && row.total_amount != null ? Number(row.total_amount) : null,
      status: row.status ?? 'Pending',
      createdAt: row.created_at,
      items: items
        .filter((item) => item.order_id === row.id)
        .map((item) => {
          const product = Array.isArray(item.products) ? item.products[0] : item.products
          return { name: product?.title ?? 'Product', quantity: Number(item.quantity), color: item.color ?? undefined }
        }),
    }
  })
}

export function CourierDashboard({ userId, email, isArabic, onSignOut }: { userId: string; email?: string; isArabic: boolean; onSignOut: () => void }) {
  const { data: orders = [], error, isLoading, mutate } = useSWR<CourierOrder[]>(userId ? `courier-orders:${userId}` : null, () => fetchCourierOrders(userId), { revalidateOnFocus: true, refreshInterval: 30_000 })
  const loadErrorNotified = useRef(false)
  useEffect(() => {
    if (!error) {
      loadErrorNotified.current = false
      return
    }
    if (loadErrorNotified.current) return
    loadErrorNotified.current = true
    notify.error(isArabic ? 'تعذر تحميل الطلبات' : 'Could not load orders. Check that your courier account has access.')
  }, [error, isArabic])
  const [filter, setFilter] = useState<Filter>('All')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<CourierOrder | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const channel = supabase
      .channel(`courier-orders-live-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `courier_id=eq.${userId}` }, () => void mutate())
      .subscribe()
    return () => void supabase.removeChannel(channel)
  }, [mutate, userId])

  const label = (status: string) => (isArabic ? STATUS_LABELS[status]?.ar : STATUS_LABELS[status]?.en) ?? status

  const visibleOrders = useMemo(() => {
    const term = query.trim().toLowerCase()
    const digits = term.replace(/\D/g, '')
    return orders.filter((order) => {
      if (filter !== 'All' && order.status !== filter) return false
      if (!term) return true
      if (digits.length >= 3 && order.phone.replace(/\D/g, '').includes(digits)) return true
      return [order.orderNumber, order.customer, order.city, order.address].some((field) => field.toLowerCase().includes(term))
    })
  }, [orders, filter, query])

  const counts = useMemo(() => {
    const result: Record<string, number> = { All: orders.length }
    for (const status of COURIER_ORDER_STATUSES) result[status] = orders.filter((order) => order.status === status).length
    return result
  }, [orders])

  const updateStatus = async (order: CourierOrder, status: string) => {
    if (status === order.status) return
    const optimistic = orders.map((item) => (item.dbId === order.dbId ? { ...item, status } : item))
    setSelected((current) => (current?.dbId === order.dbId ? { ...current, status } : current))
    try {
      await mutate(
        async () => {
          const { data, error: updateError } = await supabase.schema('public').from('orders').update({ status }).eq('id', order.dbId).eq('courier_id', userId).select('id').maybeSingle()
          if (updateError) throw new Error(updateError.message)
          if (!data) throw new Error('Not permitted to update this order.')
          return optimistic
        },
        { optimisticData: optimistic, rollbackOnError: true, revalidate: true },
      )
      notify.success(isArabic ? 'تم تحديث حالة الطلب' : `Order ${order.orderNumber} marked ${status}`)
    } catch (updateError) {
      console.error('[v0] Courier status update failed:', updateError)
      setSelected((current) => (current?.dbId === order.dbId ? { ...current, status: order.status } : current))
      notify.error(isArabic ? 'تعذر تحديث حالة الطلب' : 'Could not update order status.')
    }
  }

  const statusOptions = (current: string) => (COURIER_ORDER_STATUSES as readonly string[]).includes(current) ? COURIER_ORDER_STATUSES : [current, ...COURIER_ORDER_STATUSES]

  const sidebar = (
    <>
      <nav className="admin-nav" aria-label={isArabic ? 'قائمة المندوب' : 'Courier navigation'}>
        <button type="button" className="active" aria-current="page" onClick={() => setMobileOpen(false)}>
          <ShoppingCart size={17} />
          {isArabic ? 'الطلبات' : 'Orders'}
        </button>
      </nav>
      <button type="button" className="store-link" onClick={onSignOut}>
        <X size={16} /> {isArabic ? 'تسجيل الخروج' : 'Sign out securely'}
      </button>
    </>
  )

  return (
    <section className="admin-layout courier-layout w-full overflow-x-hidden">
      <aside className="admin-sidebar">
        <strong className="courier-brand">TAJ MENNA</strong>
        {sidebar}
        <div className="admin-user">
          <div className="avatar" aria-hidden="true"><Truck size={16} /></div>
          <div>
            <strong>{email ?? 'Courier'}</strong>
            <span>{isArabic ? 'مندوب توصيل' : 'Delivery courier'}</span>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div className="mobile-menu-overlay admin-mobile-overlay" onClick={() => setMobileOpen(false)}>
          <aside className="mobile-menu-drawer admin-mobile-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-head">
              <strong className="courier-brand">TAJ MENNA</strong>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close courier navigation"><X /></button>
            </div>
            <div className="mobile-menu-links">{sidebar}</div>
          </aside>
        </div>
      )}

      <main className="admin-main courier-main w-full max-w-4xl mx-auto px-4 py-6 overflow-x-hidden">
        <header className="admin-header">
          <button type="button" className="admin-mobile-menu-button" aria-label="Open courier navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
            <Menu size={18} />
          </button>
          <div>
            <span className="eyebrow">TAJ MENNA / COURIER</span>
            <h1>{isArabic ? 'طلبات التوصيل' : 'Delivery orders'}</h1>
          </div>
          <div className="admin-head-actions">
            <button type="button" className="notification-button" onClick={() => void mutate()} aria-label="Refresh orders">
              <RefreshCw size={18} />
            </button>
          </div>
        </header>

        <div className="admin-card orders-card">
          <div className="courier-toolbar">
            <div className="courier-filters" role="group" aria-label={isArabic ? 'تصفية حسب الحالة' : 'Filter by status'}>
              {FILTERS.map((item) => (
                <button type="button" key={item} className={filter === item ? 'active' : ''} aria-pressed={filter === item} onClick={() => setFilter(item)}>
                  {item === 'All' ? (isArabic ? 'الكل' : 'All') : label(item)} <span>{counts[item] ?? 0}</span>
                </button>
              ))}
            </div>
            <label className="courier-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">{isArabic ? 'بحث في الطلبات' : 'Search orders'}</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? 'رقم الطلب، الاسم، الهاتف…' : 'Order, name, phone, city…'} />
            </label>
          </div>

          <section className="courier-mobile-orders md:hidden" aria-label={isArabic ? 'قائمة الطلبات' : 'Order list'}>
            {error ? (
              <p className="courier-mobile-message" role="status">{isArabic ? 'قائمة الطلبات غير متاحة حالياً.' : 'The order list is temporarily unavailable.'}</p>
            ) : isLoading ? (
              <p className="courier-mobile-message" role="status">{isArabic ? 'جارٍ التحميل…' : 'Loading orders…'}</p>
            ) : visibleOrders.length === 0 ? (
              <p className="courier-mobile-message" role="status">{isArabic ? 'لا توجد طلبات' : 'No orders found'}</p>
            ) : (
              visibleOrders.map((order) => (
                <CourierOrderCard
                  key={order.dbId}
                  order={order}
                  isArabic={isArabic}
                  label={label}
                  statusOptions={statusOptions}
                  onStatusChange={(selectedOrder, status) => void updateStatus(selectedOrder, status)}
                  onView={setSelected}
                />
              ))
            )}
          </section>

          <div className="table-scroll courier-desktop-orders hidden md:block">
            <table className="courier-table">
              <thead>
                <tr>
                  <th>{isArabic ? 'الطلب' : 'Order'}</th>
                  <th>{isArabic ? 'العميل' : 'Customer'}</th>
                  <th>{isArabic ? 'الهاتف' : 'Phone'}</th>
                  <th>{isArabic ? 'العنوان' : 'Delivery area'}</th>
                  <th>{isArabic ? 'التاريخ' : 'Date'}</th>
                  <th>{isArabic ? 'الحالة' : 'Status'}</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {error ? (
                  <tr><td colSpan={7} className="empty-table" role="status">{isArabic ? 'قائمة الطلبات غير متاحة حالياً.' : 'The order list is temporarily unavailable.'}</td></tr>
                ) : isLoading ? (
                  <tr><td colSpan={7} className="empty-table" role="status">{isArabic ? 'جارٍ التحميل…' : 'Loading orders…'}</td></tr>
                ) : visibleOrders.length === 0 ? (
                  <tr><td colSpan={7} className="empty-table" role="status">{isArabic ? 'لا توجد طلبات' : 'No orders found'}</td></tr>
                ) : (
                  visibleOrders.map((order) => (
                    <tr key={order.dbId}>
                      <td><strong>{order.orderNumber}</strong></td>
                      <td>{order.customer}</td>
                      <td>{order.phone ? <a href={`tel:${order.phone}`} className="admin-link">{order.phone}</a> : '—'}</td>
                      <td>{order.city || '—'}</td>
                      <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                      <td>
                        <select className={`status-select status-${order.status.toLowerCase()}`} aria-label={`${isArabic ? 'حالة الطلب' : 'Order status'} ${order.orderNumber}`} value={order.status} onChange={(event) => void updateStatus(order, event.target.value)}>
                          {statusOptions(order.status).map((status) => (
                            <option key={status} value={status} disabled={!(COURIER_ORDER_STATUSES as readonly string[]).includes(status)}>{label(status)}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button type="button" className="row-action" onClick={() => setSelected(order)} aria-label={`View ${order.orderNumber}`}><Eye size={16} /></button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {selected && (
        <div className="overlay order-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto" onClick={() => setSelected(null)}>
          <article className="order-details courier-detail w-full max-w-lg bg-white rounded-2xl p-6 shadow-xl relative" role="dialog" aria-modal="true" aria-labelledby="courier-order-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setSelected(null)} aria-label="Close order details"><X /></button>
            <span className="eyebrow">{isArabic ? 'تفاصيل التوصيل' : 'DELIVERY DETAILS'}</span>
            <h2 id="courier-order-title">{selected.orderNumber}</h2>

            <section className="courier-detail-section">
              <h3>{isArabic ? 'العميل' : 'Customer'}</h3>
              <p>{selected.customer}</p>
              {selected.phone && (
                <p className="courier-contact">
                  <a href={`tel:${selected.phone}`}><Phone size={14} /> {selected.phone}</a>
                  <a className="admin-whatsapp-link" href={`https://wa.me/${selected.phone.replace(/\D/g, '').replace(/^0/, '20')}`} target="_blank" rel="noreferrer"><MessageCircle size={14} /> WhatsApp</a>
                </p>
              )}
            </section>

            <section className="courier-detail-section">
              <h3>{isArabic ? 'العنوان' : 'Address'}</h3>
              <p><MapPin size={14} aria-hidden="true" /> {selected.city || '—'}</p>
              <p>{selected.address || '—'}</p>
              {selected.locationUrl ? (
                <a className="dark-button full location-map-link" href={selected.locationUrl} target="_blank" rel="noopener noreferrer">فتح الموقع على الخريطة 🗺️</a>
              ) : selected.address ? (
                <a className="admin-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([selected.address, selected.city].filter(Boolean).join(', '))}`} target="_blank" rel="noopener noreferrer">
                  {isArabic ? 'فتح في الخرائط' : 'Open in Maps'}
                </a>
              ) : null}
            </section>

            <section className="courier-detail-section">
              <h3>{isArabic ? 'المنتجات' : 'Items'}</h3>
              <ul>
                {selected.items.length === 0 ? <li>—</li> : selected.items.map((item, index) => (
                  <li key={`${item.name}-${index}`}>{item.name}{item.color ? ` · ${item.color}` : ''} × {item.quantity}</li>
                ))}
              </ul>
            </section>

            {selected.notes && (
              <section className="courier-detail-section">
                <h3>{isArabic ? 'ملاحظات' : 'Notes'}</h3>
                <p>{selected.notes}</p>
              </section>
            )}

            {selected.cashToCollect !== null && (
              <section className="courier-detail-section courier-collect">
                <h3>{isArabic ? 'المبلغ المطلوب تحصيله' : 'Cash to collect'}</h3>
                <strong>{selected.cashToCollect.toLocaleString()} EGP</strong>
              </section>
            )}

            <label className="courier-status-field">
              {isArabic ? 'تحديث الحالة' : 'Update status'}
              <select className={`status-select status-${selected.status.toLowerCase()}`} value={selected.status} onChange={(event) => void updateStatus(selected, event.target.value)}>
                {statusOptions(selected.status).map((status) => (
                  <option key={status} value={status} disabled={!(COURIER_ORDER_STATUSES as readonly string[]).includes(status)}>{label(status)}</option>
                ))}
              </select>
            </label>
          </article>
        </div>
      )}
    </section>
  )
}
