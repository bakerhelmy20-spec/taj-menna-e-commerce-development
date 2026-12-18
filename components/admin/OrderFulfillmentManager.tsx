'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, LoaderCircle, PackageCheck, Plus, Save, Users } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

type Order = { id: string; customer: string; total: number; status: string; receiptNumber?: string | null; items: string[]; courierId?: string | null }
type Courier = { id: string; name: string; email?: string }
type Employee = { id: string; full_name: string; email: string | null; job_title: string }
type Rule = { id: string; assignee_label: string; assignee_email: string; max_active_orders: number; active_window: string; is_active: boolean }
type Props = { orders: Order[]; couriers: Courier[]; money: (value: number) => string; isArabic: boolean; onStatusChange: (orderNumber: string, status: string) => void; onAssignCourier: (orderNumber: string, courierId: string | null) => void; isEmployee?: boolean; employeeEmail?: string }
type SubTab = 'assignment' | 'packing'

export function OrderFulfillmentManager({ orders, couriers, money, isArabic, onStatusChange, onAssignCourier, isEmployee = false, employeeEmail }: Props) {
  const [subTab, setSubTab] = useState<SubTab>('assignment')
  const [rules, setRules] = useState<Rule[]>([])
  const [packingFilter, setPackingFilter] = useState<'Processing' | 'Pending' | 'Shipped'>('Processing')
  const [packed, setPacked] = useState<Record<string, boolean[]>>({})
  const [saving, setSaving] = useState(false)
  const [autoAssigning, setAutoAssigning] = useState(false)
  const [draft, setDraft] = useState({ assignee_label: '', assignee_email: '', max_active_orders: '10', active_window: 'all', is_active: true })
  const [employees, setEmployees] = useState<Employee[]>([])
  const text = (en: string, ar: string) => isArabic ? ar : en

  useEffect(() => {
    void supabase.from('order_assignment_rules').select('id,assignee_label,assignee_email,max_active_orders,active_window,is_active').order('created_at', { ascending: true }).then(({ data }) => { if (data) setRules(data as Rule[]) })
    void supabase.from('staff_employees').select('id,full_name,email,job_title').eq('is_active', true).order('full_name').then(({ data }) => { if (data) setEmployees(data as Employee[]) })
  }, [])

  const activeOrders = useMemo(() => orders.filter(order => !['Cancelled', 'Delivered'].includes(order.status)), [orders])
  const countFor = (rule: Rule) => activeOrders.filter(order => { const courier = couriers.find(item => item.id === order.courierId); return courier?.email?.toLowerCase() === rule.assignee_email.toLowerCase() }).length
  const scopedOrders = isEmployee ? orders.filter(order => order.status === 'Processing' || couriers.find(courier => courier.id === order.courierId)?.email?.toLowerCase() === employeeEmail?.toLowerCase()) : orders
  const packingOrders = scopedOrders.filter(order => order.status === packingFilter)

  const saveRule = async () => {
    if (!draft.assignee_label.trim() || !draft.assignee_email.trim()) return
    setSaving(true)
    const { data, error } = await supabase.from('order_assignment_rules').insert({ ...draft, assignee_label: draft.assignee_label.trim(), assignee_email: draft.assignee_email.trim(), max_active_orders: Number(draft.max_active_orders) || 1 }).select('id,assignee_label,assignee_email,max_active_orders,active_window,is_active').single()
    if (error) { const missing = error.code === '42P01' || /order_assignment_rules|relation.*does not exist/i.test(error.message); toast.error(isArabic ? (missing ? 'جدول قواعد التوزيع غير موجود. شغّل ترحيل Supabase أولاً.' : 'تعذر حفظ قاعدة التوزيع.') : (missing ? 'The assignment rules table is not migrated yet. Run the Supabase migration first.' : 'Could not save the assignment rule.')); setSaving(false); return }
    if (data) setRules(current => [...current, data as Rule])
    setDraft({ assignee_label: '', assignee_email: '', max_active_orders: '10', active_window: 'all', is_active: true }); setSaving(false)
  }

  const autoAssign = async () => {
    setAutoAssigning(true)
    const unassigned = activeOrders.filter(order => !order.courierId)
    let cursor = 0
    rules.filter(rule => rule.is_active).forEach(rule => {
      const courier = couriers.find(item => item.email?.toLowerCase() === rule.assignee_email.toLowerCase())
      const slots = Math.max(0, rule.max_active_orders - countFor(rule))
      if (!courier) return
      unassigned.slice(cursor, cursor + slots).forEach(order => onAssignCourier(order.id, courier.id))
      cursor += slots
    })
    toast.success(text('Unassigned orders were balanced across active rules.', 'تم توزيع الطلبات غير المسندة حسب القواعد النشطة.'))
    setAutoAssigning(false)
  }

  const togglePacked = (order: Order, index: number) => setPacked(current => { const values = [...(current[order.id] ?? order.items.map(() => false))]; values[index] = !values[index]; return { ...current, [order.id]: values } })
  const markShipped = (order: Order) => { onStatusChange(order.id, 'Shipped'); toast.success(text('Order marked shipped and ready.', 'تم تأكيد تجهيز وشحن الطلب.')) }

  return <section className="admin-card orders-card fulfillment-manager" dir={isArabic ? 'rtl' : 'ltr'}><div className="card-head fulfillment-header"><div><span className="eyebrow">FULFILMENT</span><h2>{text('Order assignment & preparation', 'التجهيز وتوزيع الطلبات')}</h2></div></div>
    <div className="fulfillment-tabs" role="tablist"><button type="button" className={subTab === 'assignment' ? 'active' : ''} onClick={() => setSubTab('assignment')}><Users size={15} /> {text('Order Assignment', 'توزيع الطلبات')}</button><button type="button" className={subTab === 'packing' ? 'active' : ''} onClick={() => setSubTab('packing')}><PackageCheck size={15} /> {text('Preparation / Packing', 'التجهيز')}</button></div>
    {subTab === 'assignment' ? <div className="fulfillment-assignment"><div className="fulfillment-toolbar"><h3>{text('Assignment rules', 'قواعد التوزيع')}</h3><button type="button" className="dark-button" disabled={autoAssigning} onClick={() => void autoAssign()}>{autoAssigning ? <LoaderCircle size={14} /> : <Users size={14} />} {text('Auto-assign unassigned orders', 'توزيع تلقائي للطلبات غير المسندة')}</button></div><div className="fulfillment-rule-form"><label>{text('Assignee label', 'اسم المسؤول')}<input value={draft.assignee_label} onChange={event => setDraft({ ...draft, assignee_label: event.target.value })} /></label><label>{text('Staff email', 'بريد الموظف')}<input type="email" value={draft.assignee_email} onChange={event => setDraft({ ...draft, assignee_email: event.target.value })} /></label><label>{text('Maximum active orders', 'الحد الأقصى للطلبات النشطة')}<input type="number" min={1} value={draft.max_active_orders} onChange={event => setDraft({ ...draft, max_active_orders: event.target.value })} /></label><label>{text('Active window', 'فترة النشاط')}<select value={draft.active_window} onChange={event => setDraft({ ...draft, active_window: event.target.value })}><option value="all">{text('All day', 'طوال اليوم')}</option><option value="morning">{text('Morning', 'الصباح')}</option><option value="evening">{text('Evening', 'المساء')}</option></select></label><label className="fulfillment-checkbox"><input type="checkbox" checked={draft.is_active} onChange={event => setDraft({ ...draft, is_active: event.target.checked })} /> {text('Active rule', 'قاعدة نشطة')}</label><button type="button" className="light-button" disabled={saving} onClick={() => void saveRule()}>{saving ? <LoaderCircle size={14} /> : <Plus size={14} />} {text('Add rule', 'إضافة قاعدة')}</button></div><div className="fulfillment-rules-list">{rules.length === 0 ? <p className="empty-table">{text('No assignment rules yet.', 'لا توجد قواعد توزيع بعد.')}</p> : rules.map(rule => <article key={rule.id}><div><strong>{rule.assignee_label}</strong><small>{rule.assignee_email} · {rule.active_window}</small></div><span>{countFor(rule)} / {rule.max_active_orders} {text('active', 'نشطة')}</span></article>)}</div></div> : <div className="fulfillment-packing"><div className="fulfillment-toolbar"><h3>{text('Preparation queue', 'قائمة التجهيز')}</h3><select value={packingFilter} onChange={event => setPackingFilter(event.target.value as typeof packingFilter)}><option value="Processing">{text('Processing', 'قيد التجهيز')}</option><option value="Pending">{text('Pending', 'قيد الانتظار')}</option><option value="Shipped">{text('Shipped', 'تم الشحن')}</option></select></div>{packingOrders.length === 0 ? <p className="empty-table">{text('No orders in this queue.', 'لا توجد طلبات في هذه القائمة.')}</p> : <div className="fulfillment-order-list">{packingOrders.map(order => { const checks = packed[order.id] ?? order.items.map(() => false); return <article key={order.id}><div className="fulfillment-order-heading"><div><strong><bdi>#{order.receiptNumber || order.id}</bdi></strong><small>{order.customer}</small></div><strong>{money(order.total)}</strong></div><label className="fulfillment-courier">{text('Courier', 'المندوب')}<select value={order.courierId || ''} onChange={event => onAssignCourier(order.id, event.target.value || null)}><option value="">{text('Unassigned', 'غير مسند')}</option>{couriers.map(courier => <option key={courier.id} value={courier.id}>{courier.name}</option>)}</select></label><div className="fulfillment-items">{order.items.map((item, index) => <label key={`${order.id}-${index}`}><input type="checkbox" checked={checks[index] || false} onChange={() => togglePacked(order, index)} /> <span>{item}</span></label>)}</div><button type="button" className="dark-button" disabled={order.items.length > 0 && !checks.every(Boolean)} onClick={() => markShipped(order)}><Check size={14} /> {text('Mark shipped & ready', 'تأكيد التجهيز والشحن')}</button></article>})}</div>}</div>}
  </section>
}
