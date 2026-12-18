'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, Check, ChevronDown, LoaderCircle, Phone, Save } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

type Order = { id: string; customer: string; phone: string; total: number; status: string; receiptNumber?: string | null }
type Log = { id: string; order_id: string; outcome: string; assigned_to_email: string | null; next_followup_at: string | null; notes: string; created_at: string }
type Props = { orders: Order[]; money: (value: number) => string; isArabic: boolean; onStatusChange: (orderNumber: string, status: string) => void }
type Outcome = 'confirmed' | 'no_answer' | 'postponed' | 'cancelled'

const outcomeLabels: Record<Outcome, [string, string]> = { confirmed: ['Confirmed', 'تم التأكيد'], no_answer: ['No answer', 'لم يرد'], postponed: ['Postponed / Follow-up', 'تأجيل / متابعة'], cancelled: ['Cancelled', 'ملغي'] }

export function OrderConfirmationManager({ orders, money, isArabic, onStatusChange }: Props) {
  const [logs, setLogs] = useState<Log[]>([])
  const [filter, setFilter] = useState<'all' | 'pending' | 'followup' | 'confirmed'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [form, setForm] = useState<{ outcome: Outcome; owner: string; date: string; notes: string }>({ outcome: 'confirmed', owner: '', date: '', notes: '' })

  useEffect(() => {
    let active = true
    void supabase.from('order_confirmation_logs').select('id,order_id,outcome,assigned_to_email,next_followup_at,notes,created_at').in('order_id', orders.map(order => order.id)).order('created_at', { ascending: false }).then(({ data, error }) => {
      if (active && !error) setLogs((data ?? []) as Log[])
    })
    return () => { active = false }
  }, [orders])

  const latest = useMemo(() => {
    const result = new Map<string, Log>()
    logs.forEach(log => { if (!result.has(log.order_id)) result.set(log.order_id, log) })
    return result
  }, [logs])
  const visibleOrders = useMemo(() => orders.filter(order => {
    const log = latest.get(order.id)
    if (filter === 'pending') return order.status === 'Pending'
    if (filter === 'followup') return Boolean(log?.next_followup_at)
    if (filter === 'confirmed') return ['Processing', 'Shipped', 'Delivered'].includes(order.status)
    return !['Cancelled', 'Delivered'].includes(order.status)
  }), [filter, latest, orders])

  const save = async (order: Order) => {
    setSavingId(order.id)
    const { data, error } = await supabase.from('order_confirmation_logs').insert({ order_id: order.id, outcome: form.outcome, assigned_to_email: form.owner.trim() || null, next_followup_at: form.date ? new Date(form.date).toISOString() : null, notes: form.notes.trim(), created_at: new Date().toISOString() }).select('id,order_id,outcome,assigned_to_email,next_followup_at,notes,created_at').single()
    if (error) {
      const missing = error.code === '42P01' || /order_confirmation_logs|relation.*does not exist/i.test(error.message)
      toast.error(isArabic ? (missing ? 'جدول المتابعات غير موجود. شغّل ملف ترحيل Supabase أولاً.' : 'تعذر حفظ سجل المكالمة.') : (missing ? 'The follow-up table is not migrated yet. Run the Supabase migration first.' : 'Could not save the call log.'))
      setSavingId(null)
      return
    }
    if (data) setLogs(current => [data as Log, ...current])
    if (form.outcome === 'confirmed') onStatusChange(order.id, 'Processing')
    if (form.outcome === 'cancelled') onStatusChange(order.id, 'Cancelled')
    toast.success(isArabic ? 'تم حفظ متابعة الطلب.' : 'Order follow-up saved.')
    setOpenId(null)
    setForm({ outcome: 'confirmed', owner: '', date: '', notes: '' })
    setSavingId(null)
  }

  const labels = isArabic ? ['كل الطلبات النشطة', 'تحتاج تأكيد', 'متابعات مجدولة', 'تم التأكيد'] : ['All active orders', 'Needs confirmation', 'Scheduled follow-ups', 'Confirmed']
  const keys: Array<typeof filter> = ['all', 'pending', 'followup', 'confirmed']
  return <div className="admin-card orders-card" dir={isArabic ? 'rtl' : 'ltr'}><div className="card-head"><div><span className="eyebrow">ORDER CARE</span><h2>{isArabic ? 'تأكيد ومتابعات الطلبات' : 'Order Confirmation & Follow-ups'}</h2></div><span className="admin-count">{visibleOrders.length}</span></div>
    <div className="admin-tabs" role="tablist">{keys.map((key, index) => <button type="button" key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{labels[index]}</button>)}</div>
    <div className="table-scroll"><table><thead><tr><th>{isArabic ? 'الطلب / العميل' : 'Order / customer'}</th><th>{isArabic ? 'الهاتف' : 'Phone'}</th><th>{isArabic ? 'الإجمالي' : 'Total'}</th><th>{isArabic ? 'الحالة' : 'Status'}</th><th>{isArabic ? 'المتابعة' : 'Follow-up'}</th><th>{isArabic ? 'آخر مكالمة' : 'Latest call'}</th><th /></tr></thead><tbody>{visibleOrders.length === 0 ? <tr><td colSpan={7} className="empty-table">{isArabic ? 'لا توجد طلبات في هذا التصنيف.' : 'No orders in this queue.'}</td></tr> : visibleOrders.map(order => { const log = latest.get(order.id); const isOpen = openId === order.id; return <tr key={order.id}><td><strong>{order.receiptNumber || order.id}</strong><small style={{ display: 'block' }}>{order.customer}</small></td><td><a href={`tel:${order.phone}`}><Phone size={13} /> {order.phone}</a></td><td><strong>{money(order.total)}</strong></td><td><span className={`status-badge status-${order.status.toLowerCase()}`}>{order.status}</span></td><td>{log?.assigned_to_email || '—'}<small style={{ display: 'block' }}>{log?.next_followup_at ? new Date(log.next_followup_at).toLocaleString(isArabic ? 'ar-EG' : 'en-EG') : '—'}</small></td><td title={log?.notes || undefined}>{log ? `${outcomeLabels[log.outcome as Outcome]?.[0] || log.outcome}${log.notes ? ` · ${log.notes}` : ''}` : '—'}</td><td><button type="button" className="light-button" onClick={() => setOpenId(isOpen ? null : order.id)}><ChevronDown size={14} /> {isArabic ? 'تسجيل' : 'Log call'}</button>{isOpen && <div className="inline-form"><label>{isArabic ? 'النتيجة' : 'Outcome'}<select value={form.outcome} onChange={event => setForm({ ...form, outcome: event.target.value as Outcome })}>{Object.entries(outcomeLabels).map(([value, text]) => <option key={value} value={value}>{isArabic ? text[1] : text[0]}</option>)}</select></label><label>{isArabic ? 'المسؤول' : 'Follow-up owner'}<input value={form.owner} onChange={event => setForm({ ...form, owner: event.target.value })} placeholder="email or name" /></label><label><CalendarClock size={14} /> {isArabic ? 'موعد المتابعة' : 'Next follow-up'}<input type="datetime-local" value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label><label>{isArabic ? 'ملاحظات' : 'Call notes'}<textarea rows={2} value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label><button type="button" className="dark-button" disabled={savingId === order.id} onClick={() => void save(order)}>{savingId === order.id ? <LoaderCircle size={14} /> : <><Save size={14} /> {isArabic ? 'حفظ' : 'Save log'}</>}</button></div>}</td></tr> })}</tbody></table></div></div>
}
