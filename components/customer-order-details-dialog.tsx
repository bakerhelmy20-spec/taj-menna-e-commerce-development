'use client'

import { useEffect, useRef } from 'react'
import useSWR from 'swr'
import { Check, MapPin, Package, Tag, Truck, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/components/language-provider'

type NumericValue = number | string | null

export type CustomerOrder = {
  id: string
  order_number: string
  status: string | null
  created_at: string
  payment_method: string | null
  total_amount: NumericValue
  final_total?: NumericValue
  subtotal_amount?: NumericValue
  shipping_fee?: NumericValue
  shipping_cost?: NumericValue
  discount_amount?: NumericValue
  coupon_code?: string | null
  delivery_address?: string | null
  city?: string | null
  customer_name: string | null
  customer_email: string | null
  customer_phone: string | null
}

type OrderLine = {
  id: number | string
  order_id: string
  product_id: number | string
  quantity: number
  unit_price: NumericValue
  image_url: string | null
  color: string | null
  selected_color: string | null
  product_name: string
  product_image: string | null
}

type ProductInfo = {
  id: number | string
  name: string | null
  title: string | null
  image_url: string | null
}

const money = (value: NumericValue | undefined) => `${Number(value ?? 0).toLocaleString('en-EG')} EGP`
const statusLabel = (value: string | null) => (value || 'Pending').replace(/[_-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase())

function getTrackerStep(status: string | null) {
  const normalized = (status || 'pending').toLowerCase().replace(/[^a-z0-9]+/g, '_')
  if (['delivered', 'complete', 'completed'].includes(normalized) || normalized.includes('delivered')) return 2
  if (['shipped', 'shipping', 'in_transit', 'out_for_delivery', 'dispatching', 'dispatched', 'on_the_way', 'delivering', 'assigned'].includes(normalized)) return 1
  return 0
}

export function CustomerOrderDetailsDialog({ order, onClose }: { order: CustomerOrder | null; onClose: () => void }) {
  const { isArabic } = useLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { data: items, error, isLoading } = useSWR<OrderLine[]>(order && supabase ? ['customer-order-lines', order.id] : null, async () => {
    const { data, error: itemsError } = await supabase!.from('order_items')
      .select('id,order_id,product_id,quantity,unit_price,image_url,color,selected_color')
      .eq('order_id', order!.id)
      .order('id', { ascending: true })

    if (itemsError) throw itemsError

    const lines = (data ?? []) as Omit<OrderLine, 'product_name' | 'product_image'>[]
    const productIds = [...new Set(lines.map(line => String(line.product_id)))]
    let products: ProductInfo[] = []

    if (productIds.length > 0) {
      const { data: productRows, error: productsError } = await supabase!.from('products')
        .select('id,name,title,image_url')
        .in('id', productIds)
      if (productsError) throw productsError
      products = (productRows ?? []) as ProductInfo[]
    }

    const productsById = new Map(products.map(product => [String(product.id), product]))
    return lines.map(line => {
      const product = productsById.get(String(line.product_id))
      return {
        ...line,
        product_name: product?.title || product?.name || `Product ${line.product_id}`,
        product_image: line.image_url || product?.image_url || null,
      }
    })
  })

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || !order) return
    if (!dialog.open) dialog.showModal()
    const handleClose = () => onClose()
    dialog.addEventListener('close', handleClose)
    return () => {
      dialog.removeEventListener('close', handleClose)
      if (dialog.open) dialog.close()
    }
  }, [onClose, order])

  if (!order) return null

  const currentStep = getTrackerStep(order.status)
  const subtotal = Number(order.subtotal_amount ?? 0)
  const shipping = Number(order.shipping_fee ?? order.shipping_cost ?? 0)
  const discount = Number(order.discount_amount ?? 0)
  const total = Number(order.final_total ?? order.total_amount ?? subtotal + shipping - discount)
  const steps = [
    { title: 'Pending', arabic: 'تم استلام الطلب' },
    { title: 'Shipped', arabic: 'جاري الشحن' },
    { title: 'Delivered', arabic: 'تم التوصيل' },
  ]

  return (
    <dialog
      ref={dialogRef}
      className="customer-order-dialog"
      dir={isArabic ? 'rtl' : 'ltr'}
      aria-labelledby="customer-order-dialog-title"
      aria-describedby="customer-order-dialog-summary"
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === dialogRef.current) onClose() }}
    >
      <header className="customer-order-dialog-header">
        <div>
          <span className="eyebrow">TAJ MENNA · ORDER DETAILS</span>
          <h2 id="customer-order-dialog-title">Order {order.order_number}</h2>
        </div>
        <button type="button" className="customer-order-dialog-close" onClick={onClose} aria-label="Close order details"><X aria-hidden="true" /></button>
      </header>
      <div className="customer-order-dialog-body">
        <section id="customer-order-dialog-summary" className="customer-order-summary" aria-label="Order summary">
          <div><span>Created</span><strong>{new Date(order.created_at).toLocaleDateString('en-EG', { day: 'numeric', month: 'long', year: 'numeric' })}</strong></div>
          <div><span>Status</span><strong className={`customer-order-status customer-order-status-${(order.status || 'pending').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{statusLabel(order.status)}</strong></div>
          <div><span>Payment</span><strong>{order.payment_method || 'Cash on delivery'}</strong></div>
        </section>

        <section className="customer-order-tracker" aria-labelledby="customer-tracker-heading">
          <div className="customer-order-section-heading"><Truck aria-hidden="true" /><h3 id="customer-tracker-heading">Shipping tracker</h3></div>
          <ol className="customer-tracker-steps" aria-label="Shipping progress">
            {steps.map((step, index) => (
              <li key={step.title} className={`customer-tracker-step${index <= currentStep ? ' is-complete' : ''}${index === currentStep ? ' is-current' : ''}`} aria-current={index === currentStep ? 'step' : undefined}>
                <span className="customer-tracker-marker" aria-hidden="true">{index < currentStep ? <Check /> : index + 1}</span>
                <span className="customer-tracker-title">{isArabic ? step.arabic : step.title}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="customer-order-products" aria-labelledby="customer-order-products-heading">
          <div className="customer-order-section-heading"><Package aria-hidden="true" /><h3 id="customer-order-products-heading">Products</h3></div>
          {isLoading && <p className="customer-order-detail-state" role="status">Loading order items…</p>}
          {error && <p className="customer-order-detail-error" role="alert">We couldn&apos;t load the products for this order.</p>}
          {!isLoading && !error && items?.length === 0 && <p className="customer-order-detail-state">No product details are available for this order.</p>}
          {!!items?.length && <ul className="customer-order-products-list">
            {items.map(item => (
              <li key={`${order.id}-${item.id}`} className="customer-order-product">
                {item.product_image ? <img src={item.product_image} alt={item.product_name} loading="lazy" /> : <span className="customer-order-product-placeholder" aria-hidden="true"><Package /></span>}
                <div className="customer-order-product-info"><strong>{item.product_name}</strong>{(item.selected_color || item.color) && <span>Color: {item.selected_color || item.color}</span>}<span>Qty {item.quantity}</span></div>
                <strong className="customer-order-unit-price">{money(item.unit_price)}</strong>
              </li>
            ))}
          </ul>}
        </section>

        <div className="customer-order-detail-grid">
          <section className="customer-order-info" aria-labelledby="customer-delivery-heading">
            <div className="customer-order-section-heading"><MapPin aria-hidden="true" /><h3 id="customer-delivery-heading">Delivery details</h3></div>
            <dl className="customer-order-info-list">
              <div><dt>Address</dt><dd>{order.delivery_address || '—'}</dd></div>
              <div><dt>City</dt><dd>{order.city || '—'}</dd></div>
              <div><dt>Phone</dt><dd>{order.customer_phone || '—'}</dd></div>
            </dl>
          </section>
          <section className="customer-order-financials" aria-labelledby="customer-financials-heading">
            <div className="customer-order-section-heading"><Tag aria-hidden="true" /><h3 id="customer-financials-heading">Payment summary</h3></div>
            <dl className="customer-order-info-list">
              <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
              <div><dt>Shipping fee</dt><dd>{money(shipping)}</dd></div>
              <div><dt>Discount{order.coupon_code ? ` · ${order.coupon_code}` : ''}</dt><dd>−{money(discount)}</dd></div>
              <div className="customer-order-total"><dt>Final total</dt><dd>{money(total)}</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </dialog>
  )
}
