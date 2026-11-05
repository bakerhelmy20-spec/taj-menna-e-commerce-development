'use client'

import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { Eye, MapPin, Menu, MessageCircle, Phone, RefreshCw, Search, ShoppingCart, Truck, X } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { getValidImageUrl } from '@/lib/image-url'
import { COURIER_ORDER_STATUSES } from '@/lib/staff-roles'

type CourierOrderItem = { name: string; quantity: number; price: number; color?: string; image?: string }

type CourierOrder = {
  dbId: string
  orderNumber: string
  customer: string
  phone: string
  address: string
  city: string
  notes: string
  payment: string
  cashToCollect: number | null
  discountAmount: number
  couponCode: string | null
  status: string
  createdAt: string
  items: CourierOrderItem[]
}

type OrderItemRow = { quantity: number; color: string | null; products: { title?: string; price?: number | string; image_url?: unknown; images?: unknown; image_urls?: unknown } | { title?: string; price?: number | string; image_url?: unknown; images?: unknown; image_urls?: unknown }[] | null }

type OrderRow = {
  id: string
  order_number: string
  customer_name: string | null
  customer_phone: string | null
  delivery_address: string | null
  city: string | null
  governorate: string | null
  notes: string | null
  payment_method: string | null
  total_amount: number | string | null
  final_total: number | string | null
  discount_amount: number | string | null
  coupon_code: string | null
  status: string | null
  created_at: string
  order_items?: OrderItemRow[] | null
}

const COURIER_ORDER_COLUMNS = 'id,order_number,customer_name,customer_phone,delivery_address,city,governorate,notes,payment_method,total_amount,discount_amount,coupon_code,status,created_at,courier_id,order_items(quantity,color,products(image_url,images,image_urls,title,price))'

const STATUS_LABELS: Record<string, { en: string; ar: string }> = {
  Pending: { en: 'Pending', ar: 'قيد الانتظار' },
  Processing: { en: 'Processing', ar: 'قيد التجهيز' },
  Shipped: { en: 'Shipped', ar: 'تم الشحن' },
  Delivered: { en: 'Delivered', ar: 'تم التوصيل' },
  Cancelled: { en: 'Cancelled', ar: 'ملغي' },
}

const FILTERS = ['All', ...COURIER_ORDER_STATUSES] as const
type Filter = (typeof FILTERS)[number]

const isCashOnDelivery = (payment: string) => !payment || /cash|cod|delivery|الدفع/i.test(payment)

async function fetchCourierOrders(courierId: string): Promise<CourierOrder[]> {
  const ordersResult = await supabase.from('orders').select(COURIER_ORDER_COLUMNS).eq('courier_id', courierId).order('created_at', { ascending: false })
  if (ordersResult.error) throw new Error(ordersResult.error.message)
  return ((ordersResult.data ?? []) as unknown as OrderRow[]).map((row) => {
    const payment = row.payment_method ?? ''
    return {
      dbId: row.id,
      orderNumber: row.order_number,
      customer: row.customer_name ?? '—',
      phone: row.customer_phone ?? '',
      address: row.delivery_address ?? '',
      city: [row.city, row.governorate].filter(Boolean).join(', '),
      notes: row.notes ?? '',
      payment,
      cashToCollect: isCashOnDelivery(payment) && (row.final_total ?? row.total_amount) != null ? Number(row.final_total ?? row.total_amount) : null,
      discountAmount: Number(row.discount_amount ?? 0),
      couponCode: row.coupon_code ?? null,
      status: row.status ?? 'Pending',
      createdAt: row.created_at,
      items: (row.order_items ?? []).map((item) => {
        const product = Array.isArray(item.products) ? item.products[0] : item.products
        const imageUrl = getValidImageUrl(product)
        return { name: product?.title ?? 'Product', quantity: Number(item.quantity), price: Number(product?.price ?? 0), color: item.color ?? undefined, image: imageUrl }
      }),
    }
  })
}

export function CourierDashboard({ email, courierId, isArabic, onSignOut, onBack }: { email?: string; courierId: string; isArabic: boolean; onSignOut: () => void; onBack: () => void }) {
  const { data: orders = [], error, isLoading, mutate } = useSWR(courierId ? ['courier-orders', courierId] : null, ([, id]: [string, string]) => fetchCourierOrders(id), { revalidateOnFocus: true })
  const [filter, setFilter] = useState<Filter>('All')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<CourierOrder | null>(null)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const channel = supabase
      .channel('courier-orders-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void mutate())
      .subscribe()
    return () => void supabase.removeChannel(channel)
  }, [mutate])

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
          const { data, error: updateError } = await supabase.from('orders').update({ status }).eq('id', order.dbId).select('id').maybeSingle()
          if (updateError) throw new Error(updateError.message)
          if (!data) throw new Error('Not permitted to update this order.')
          return optimistic
        },
        { optimisticData: optimistic, rollbackOnError: true, revalidate: true },
      )
      toast.success(isArabic ? 'تم تحديث حالة الطلب' : `Order ${order.orderNumber} marked ${status}`)
    } catch (updateError) {
      console.error('[v0] Courier status update failed:', updateError)
      setSelected((current) => (current?.dbId === order.dbId ? { ...current, status: order.status } : current))
      toast.error(isArabic ? 'تعذر تحديث حالة الطلب' : 'Could not update order status.')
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
      <button type="button" className="store-link" onClick={onBack}>
        {isArabic ? 'العودة للمتجر' : 'Back to storefront'}
      </button>
      <button type="button" className="store-link" onClick={onSignOut}>
        <X size={16} /> {isArabic ? 'تسجيل الخروج' : 'Sign out securely'}
      </button>
    </>
  )

  return (
    <section className="admin-layout courier-layout w-full min-h-screen bg-neutral-50 px-4 py-6">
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

      <div className="admin-main">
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
          <div className="courier-toolbar flex flex-wrap gap-2 mb-4 w-full">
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

          <div className="courier-mobile-cards grid md:hidden" aria-label={isArabic ? 'طلبات التوصيل' : 'Delivery orders'}>
            {error ? <p className="empty-table" role="alert">{isArabic ? 'تعذر تحميل الطلبات' : 'Could not load orders.'}</p> : isLoading ? <p className="empty-table" role="status">{isArabic ? 'جارٍ التحميل…' : 'Loading orders…'}</p> : visibleOrders.length === 0 ? <p className="empty-table" role="status">{isArabic ? 'لا توجد طلبات' : 'No orders found'}</p> : visibleOrders.map((order) => (
              <article className="courier-order-card rounded-2xl border border-stone-200 bg-white p-4 shadow-sm" key={order.dbId}>
                <div className="courier-order-card-head"><strong>#{order.orderNumber}</strong><span className={`status-badge status-${order.status.toLowerCase()}`}>{label(order.status)}</span></div>
                <div className="courier-order-card-meta"><span>{new Date(order.createdAt).toLocaleDateString()}</span><strong>{order.cashToCollect !== null ? `${order.cashToCollect.toLocaleString()} EGP` : '—'}</strong></div>
                <div className="courier-order-card-section"><strong>{order.customer}</strong>{order.phone && <div className="courier-card-contact flex flex-wrap gap-2"><a href={`tel:${order.phone}`} aria-label={`${isArabic ? 'اتصال بـ' : 'Call'} ${order.customer}`}><Phone size={15} /> {order.phone}</a><a href={`https://wa.me/${order.phone.replace(/\D/g, '').replace(/^0/, '20')}`} target="_blank" rel="noreferrer" aria-label={`${isArabic ? 'واتساب' : 'WhatsApp'} ${order.customer}`}><MessageCircle size={15} /> WhatsApp</a></div>}</div>
                <div className="courier-order-card-section"><span><MapPin size={14} aria-hidden="true" /> {order.city || '—'}</span><p>{order.address || '—'}</p></div>
                <div className="courier-order-card-actions grid grid-cols-1 gap-2 sm:grid-cols-2"><button type="button" className="row-action" onClick={() => setSelected(order)}><Eye size={16} /> {isArabic ? 'التفاصيل' : 'Details'}</button><button type="button" className="courier-deliver-button" onClick={() => void updateStatus(order, 'Delivered')} disabled={order.status === 'Delivered'}>{order.status === 'Delivered' ? (isArabic ? 'تم التوصيل' : 'Delivered') : (isArabic ? 'تم التوصيل' : 'Mark as delivered')}</button></div>
              </article>
            ))}
          </div>

          <div className="table-scroll courier-table hidden md:block">
            <table>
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
                  <tr><td colSpan={7} className="empty-table" role="alert">{isArabic ? 'تعذر تحميل الطلبات' : 'Could not load orders. Check that your courier account has access.'}</td></tr>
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
      </div>

      {selected && (
        <div className="overlay order-overlay items-center justify-center p-4" onClick={() => setSelected(null)}>
          <article className="order-details courier-detail w-[92%] max-w-lg mx-auto p-4 sm:p-6 rounded-2xl bg-white shadow-xl max-h-[85vh] overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="courier-order-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setSelected(null)} aria-label="Close order details"><X /></button>
            <span className="eyebrow">{isArabic ? 'تفاصيل التوصيل' : 'DELIVERY DETAILS'}</span>
            <h2 id="courier-order-title">{selected.orderNumber}</h2>

            <section className="courier-detail-section">
              <h3>{isArabic ? 'العميل' : 'Customer'}</h3>
              <p>{selected.customer}</p>
              {selected.phone && (
                <div className="courier-contact grid grid-cols-2 gap-3 mt-4">
                  <a className="courier-action-button" href={`tel:${selected.phone}`}><Phone size={17} /> {isArabic ? 'اتصال سريع' : 'Call'}<span>{selected.phone}</span></a>
                  <a className="courier-action-button" href={`https://wa.me/${selected.phone.replace(/\D/g, '').replace(/^0/, '20')}`} target="_blank" rel="noreferrer"><MessageCircle size={17} /> WhatsApp</a>
                </div>
              )}
            </section>

            <section className="courier-detail-section">
              <h3>{isArabic ? 'العنوان' : 'Address'}</h3>
              <p><MapPin size={14} aria-hidden="true" /> {selected.city || '—'}</p>
              <p>{selected.address || '—'}</p>
              {selected.address && (
                <a className="admin-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([selected.address, selected.city].filter(Boolean).join(', '))}`} target="_blank" rel="noreferrer">
                  {isArabic ? 'فتح في الخرائط' : 'Open in Maps'}
                </a>
              )}
            </section>

            <section className="courier-detail-section">
              <h3>{isArabic ? 'المنتجات' : 'Items'}</h3>
              <div className="courier-item-cards">
                {selected.items.length === 0 ? <p>—</p> : selected.items.map((item, index) => (
                  <article className="courier-item-card" key={`${item.name}-${index}`}>
                    <strong>{item.name}</strong>
                    {item.color && <span>{item.color}</span>}
                    <span>{isArabic ? 'الكمية' : 'Qty'}: {item.quantity}</span>
                    <b>{(item.price * item.quantity).toLocaleString()} EGP</b>
                    <button type="button" className="courier-image-button" onClick={() => setPreviewImage(item.image ?? null)} disabled={!item.image} aria-label={isArabic ? 'عرض صورة المنتج' : 'View product image'} title={isArabic ? 'عرض صورة المنتج' : 'View product image'}><Eye size={14} /> {isArabic ? 'عرض صورة المنتج' : 'View product image'}</button>
                  </article>
                ))}
              </div>
            </section>

            {selected.notes && (
              <section className="courier-detail-section">
                <h3>{isArabic ? 'ملاحظات' : 'Notes'}</h3>
                <p>{selected.notes}</p>
              </section>
            )}

            <section className="courier-detail-section courier-payment-summary">
              <h3>{isArabic ? 'ملخص الحساب' : 'Order total'}</h3>
              {selected.discountAmount > 0 && <p>{isArabic ? 'الخصم' : 'Discount'}: -{selected.discountAmount.toLocaleString()} EGP{selected.couponCode ? ` (${selected.couponCode})` : ''}</p>}
              <strong>{isArabic ? 'الصافي المطلوب' : 'Net total'}: {selected.cashToCollect !== null ? selected.cashToCollect.toLocaleString() : '—'} EGP</strong>
            </section>

            <section className="courier-detail-section courier-payment-summary">
              <h3>{isArabic ? 'حالة الدفع' : 'Payment status'}</h3>
              <strong>{selected.cashToCollect !== null ? (isArabic ? 'الدفع عند الاستلام' : 'Cash on delivery') : (isArabic ? 'مدفوع مسبقاً' : 'Paid online')}</strong>
            </section>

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
              <div className="courier-status-actions" role="group" aria-label={isArabic ? 'تحديث سريع للحالة' : 'Quick status actions'}>
                {(['Processing', 'Shipped', 'Delivered'] as const).map((status) => (
                  <button type="button" key={status} className={selected.status === status ? 'active' : ''} onClick={() => void updateStatus(selected, status)}>{label(status)}</button>
                ))}
              </div>
            </label>
          </article>
        </div>
      )}

      {previewImage && (
        <div className="overlay product-image-overlay" onClick={() => setPreviewImage(null)}>
          <article className="product-image-lightbox" role="dialog" aria-modal="true" aria-label={isArabic ? 'صورة المنتج' : 'Product image'} onClick={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setPreviewImage(null)} aria-label={isArabic ? 'إغلاق صورة المنتج' : 'Close product image'}><X /></button>
            <img src={previewImage} alt={isArabic ? 'صورة المنتج' : 'Product'} />
          </article>
        </div>
      )}
    </section>
  )
}
