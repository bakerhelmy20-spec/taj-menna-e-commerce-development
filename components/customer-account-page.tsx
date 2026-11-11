'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowRight, Eye, Package, RefreshCw, UserRound } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useCustomerAuthUser } from '@/lib/customer-auth'
import { CustomerOrderDetailsDialog, type CustomerOrder } from '@/components/customer-order-details-dialog'

type CustomerProfile = { full_name?: string | null; phone?: string | null; email?: string | null }

const statusLabel = (value: string | null) => (value || 'Pending').replace(/[_-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase())

export function CustomerAccountPage() {
  const router = useRouter()
  const { user, isLoading: authLoading } = useCustomerAuthUser()
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null)
  const closeOrderDetails = useCallback(() => setSelectedOrder(null), [])
  const { data: profile } = useSWR<CustomerProfile | null>(user && supabase ? ['customer-profile', user.id] : null, async () => {
    const { data, error } = await supabase!.from('profiles').select('full_name,phone,email').eq('id', user!.id).maybeSingle()
    return error ? null : data
  })
  const { data: orders, error: orderError, isLoading: ordersLoading, mutate } = useSWR<CustomerOrder[]>(user && supabase ? ['customer-orders', user.id] : null, async () => {
    const { data, error } = await supabase!.from('orders')
      .select('id,order_number,status,created_at,payment_method,total_amount,final_total,subtotal_amount,shipping_fee,shipping_cost,discount_amount,coupon_code,delivery_address,city,customer_name,customer_email,customer_phone')
      .eq('user_id', user!.id)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as CustomerOrder[]
  })

  const signOut = async () => {
    await supabase?.auth.signOut()
    router.replace('/')
    router.refresh()
  }

  if (authLoading) return <main className="admin-login-page"><p role="status">Loading your account…</p></main>
  if (!user) return <main className="admin-login-page"><section className="admin-login-card"><span className="eyebrow">TAJ MENNA · YOUR ACCOUNT</span><h1>Sign in to continue</h1><p>Your account is required to view your order history.</p><Link className="dark-button full" href="/login">Sign in <ArrowRight aria-hidden="true" /></Link></section></main>

  const name = profile?.full_name || String(user.user_metadata?.full_name ?? '') || user.email || 'Customer'
  const phone = profile?.phone || String(user.user_metadata?.phone ?? '')

  return (
    <main className="info-page customer-account-page">
      <header className="info-header"><Link href="/" className="info-back">TAJ MENNA</Link><button className="text-link" type="button" onClick={() => void signOut()}>Sign out</button></header>
      <section className="customer-account-intro">
        <span className="eyebrow">TAJ MENNA · YOUR ACCOUNT</span>
        <h1>Welcome back, {name.split(' ')[0]}</h1>
        <p>Manage your details and follow your orders from dispatch to delivery.</p>
      </section>
      <div className="customer-account-grid">
        <section className="customer-account-card" aria-labelledby="account-profile-title">
          <div className="customer-account-card-heading"><UserRound aria-hidden="true" /><div><span className="eyebrow">ACCOUNT DETAILS</span><h2 id="account-profile-title">Your profile</h2></div></div>
          <dl className="customer-profile-list">
            <div><dt>Name</dt><dd>{name}</dd></div>
            <div><dt>Email</dt><dd>{profile?.email || user.email || '—'}</dd></div>
            <div><dt>Phone</dt><dd>{phone || 'Add your phone at checkout'}</dd></div>
          </dl>
        </section>
        <section className="customer-account-card customer-orders-card" aria-labelledby="customer-orders-title">
          <div className="customer-account-card-heading"><Package aria-hidden="true" /><div><span className="eyebrow">ORDER HISTORY</span><h2 id="customer-orders-title">Your orders</h2></div><button className="customer-refresh" type="button" onClick={() => void mutate()} aria-label="Refresh orders"><RefreshCw aria-hidden="true" /></button></div>
          {ordersLoading && <p className="customer-order-state" role="status">Loading your orders…</p>}
          {orderError && <p className="customer-order-state" role="alert">We couldn&apos;t load your orders. Please try again.</p>}
          {!ordersLoading && !orderError && (!orders || orders.length === 0) && <div className="customer-empty-orders"><Package aria-hidden="true" /><p>Your order history will appear here after checkout.</p><Link href="/" className="text-link">Explore the collection <ArrowRight aria-hidden="true" /></Link></div>}
          {!!orders?.length && <ol className="customer-order-list">{orders.map(order => <li key={order.id} className="customer-order-item">
            <div className="customer-order-top"><div><div className="customer-order-number-row"><span className="customer-order-number">{order.order_number}</span><button className="customer-order-view" type="button" onClick={() => setSelectedOrder(order)} aria-label={`View details for order ${order.order_number}`}><Eye aria-hidden="true" /></button></div><time dateTime={order.created_at}>{new Date(order.created_at).toLocaleDateString('en-EG', { day: 'numeric', month: 'long', year: 'numeric' })}</time></div><span className={`customer-order-status customer-order-status-${(order.status || 'pending').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{statusLabel(order.status)}</span></div>
            <div className="customer-order-bottom"><span>{order.payment_method || 'Cash on delivery'}</span><strong>{Number(order.total_amount).toLocaleString('en-EG')} EGP</strong></div>
          </li>)}</ol>}
        </section>
      </div>
      <Link className="customer-account-back" href="/">Continue shopping <ArrowRight aria-hidden="true" /></Link>
      <CustomerOrderDetailsDialog order={selectedOrder} onClose={closeOrderDetails} />
    </main>
  )
}
