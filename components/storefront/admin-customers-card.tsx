'use client'

import { useMemo } from 'react'
import { buyerIdentifier, isValidBuyerOrderStatus } from '@/lib/customer-identity'

export type CustomerOrder = { customer: string; phone: string; userId?: string | null; email?: string; address: string; city?: string; date: string; status: string }
type CustomerSummary = { key: string; name: string; phone: string; address: string; governorate: string; orderCount: number; latestOrder: string }

export function AdminCustomersCard({ orders }: { orders: CustomerOrder[] }) {
  const customers = useMemo(() => {
    const grouped = new Map<string, CustomerSummary>()
    orders.filter(order => isValidBuyerOrderStatus(order.status)).forEach(order => {
      const key = buyerIdentifier({ phone: order.phone, userId: order.userId, email: order.email })
      if (!key) return
      const existing = grouped.get(key)
      const governorate = order.city?.split(',').slice(-1)[0]?.trim() ?? ''
      grouped.set(key, { key, name: existing?.name || order.customer || '—', phone: existing?.phone || order.phone || '—', address: existing?.address || order.address || '—', governorate: existing?.governorate || governorate || '—', orderCount: (existing?.orderCount ?? 0) + 1, latestOrder: existing?.latestOrder && new Date(existing.latestOrder).getTime() > new Date(order.date).getTime() ? existing.latestOrder : order.date })
    })
    return [...grouped.values()].sort((a, b) => new Date(b.latestOrder).getTime() - new Date(a.latestOrder).getTime())
  }, [orders])

  return <div className="admin-card customer-card"><div className="admin-card-head"><div><span className="eyebrow">TAJ MENNA / CUSTOMERS</span><h2>Customers</h2></div><span className="admin-count">{customers.length}</span></div><div className="table-scroll customer-table-scroll" role="region" aria-label="Customer list" tabIndex={0}><table className="customer-table"><thead><tr><th>Customer Name</th><th>Phone Number</th><th>Governorate / City</th><th>Full Address</th><th>Total Orders</th></tr></thead><tbody>{customers.length === 0 ? <tr><td colSpan={5} className="empty-table">No customers found yet</td></tr> : customers.map(customer => <tr key={customer.key}><td><strong className="customer-name">{customer.name}</strong></td><td className="customer-phone"><strong>{customer.phone}</strong></td><td><span className="customer-badge">{customer.governorate}</span></td><td className="customer-address" title={customer.address}>{customer.address}</td><td><span className="orders-badge">{customer.orderCount}</span></td></tr>)}</tbody></table></div></div>
}
