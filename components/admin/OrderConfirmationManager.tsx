'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, ChevronDown, LoaderCircle, Phone, Save } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

type Order = { id: string; customer: string; phone: string; total: number; status: string; receiptNumber?: string | null }
type Log = { id: string; order_id: string; outcome: string; assigned_to_email: string | null; next_followup_at: string | null; notes: string; created_at: string }
type Props = { orders: Order[]; money: (value: number) => string; isArabic: boolean; onStatusChange: (orderNumber: string, status: string) => void }
type Outcome = 'confirmed' | 'no_answer' | 'postponed' | 'cancelled'
const outcomeLabels: Record<Outcome, { en: string; ar: string }> = { confirmed: { en: 'Confirmed', ar: 'تم التأكيد' }, no_answer: { en: 'No answer', ar: 'لم يرد' }, postponed: { en: 'Postponed / Follow-up', ar: 'تأجيل / متابعة' }, cancelled: { en: 'Cancelled', ar: 'ملغي' } }

export function OrderConfirmationManager({ orders, money, isArabic, onStatusChange }: Props) {
  const [logs, setLogs] = useState<Log[]>([])
  const [filter, setFilter] = useState<'all' | 'pending' | 'followup' | 'confirmed'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [form, setForm] = useState({ outcome: 'confirmed' as Outcome, owner: '', date: '', notes: '' })
  const text = (en: string, ar: string) => isArabic ? ar : en

  useEffect(() => {
    let active = true
    const orderIds = orders.map(order => order.id)
    if (orderIds.length === 0) { setLogs([]); return () => { active = false } }
    void supabase.from('order_confirmation_logs').select('id,order_id,outcome,assigned_to_email,next_followup_at,notes,created_at').in('order_id', orderIds).order('created_at', { ascending: false }).then(({ data, error }) => { if (active && !error) setLogs((data ?? []) as Log[]) })
    return () => { active = false }
  }, [orders])
  const latest = useMemo(() => { const result = new Map<string, Log>(); logs.forEach(log => { if (!result.has(log.order_id)) result.set(log.order_id, log) }); return result }, [logs])
  const visibleOrders = useMemo(() => orders.filter(order => { const log = latest.get(order.id); if (filter === 'pending') return order.status === 'Pending'; if (filter === 'followup') return Boolean(log?.next_followup_at); if (filter === 'confirmed') return ['Processing', 'Shipped', 'Delivered'].includes(order.status); return !['Cancelled', 'Delivered'].includes(order.status) }), [filter, latest, orders])
  const save = async (order: Order) => {
    setSavingId(order.id)
    const { data, error } = await supabase.from('order_confirmation_logs').insert({ order_id: order.id, outcome: form.outcome, assigned_to_email: form.owner.trim() || null, next_followup_at: form.date ? new Date(form.date).toISOString() : null, notes: form.notes.trim(), created_at: new Date().toISOString() }).select('id,order_id,outcome,assigned_to_email,next_followup_at,notes,created_at').single()
    if (error) { const missing = error.code === '42P01' || /order_confirmation_logs|relation.*does not exist/i.test(error.message); toast.error(isArabic ? (missing ? 'جدول المتابعات غير موجود. شغّل ترحيل Supabase أولاً.' : 'تعذر حفظ سجل المكالمة.') : (missing ? 'The follow-up table is not migrated yet. Run the Supabase migration first.' : 'Could not save the call log.')); setSavingId(null); return }
    if (data) setLogs(current => [data as Log, ...current]); if (form.outcome === 'confirmed') onStatusChange(order.id, 'Processing'); if (form.outcome === 'cancelled') onStatusChange(order.id, 'Cancelled')
    toast.success(isArabic ? 'تم حفظ متابعة الطلب.' : 'Order follow-up saved.'); setOpenId(null); setForm({ outcome: 'confirmed', owner: '', date: '', notes: '' }); setSavingId(null)
  }
  const filters: Array<{ key: typeof filter; en: string; ar: string }> = [{ key: 'all', en: 'All active orders', ar: 'كل الطلبات النشطة' }, { key: 'pending', en: 'Needs confirmation', ar: 'تحتاج تأكيدًا' }, { key: 'followup', en: 'Scheduled follow-ups', ar: 'متابعات مجدولة' }, { key: 'confirmed', en: 'Confirmed', ar: 'تم التأكيد' }]
  return <section className="admin-card orders-card order-confirmation-manager" dir={isArabic ? 'rtl' : 'ltr'}><div className="card-head order-confirmation-header"><div><span className="eyebrow">ORDER CARE</span><h2>{text('Order Confirmation & Follow-ups', 'تأكيد ومتابعات الطلبات')}</h2></div><span className="admin-count">{visibleOrders.length}</span></div>
    <div className="order-confirmation-filters" role="tablist" aria-label={text('Order queues', 'قوائم الطلبات')}>{filters.map(item => <button type="button" role="tab" aria-selected={filter === item.key} key={item.key} className={filter === item.key ? 'active' : ''} onClick={() => setFilter(item.key)}>{text(item.en, item.ar)}</button>)}</div>
    <div className="table-scroll order-confirmation-table-scroll"><table className="order-confirmation-table"><thead><tr><th>{text('Order / customer', 'الطلب / العميل')}</th><th>{text('Phone', 'الهاتف')}</th><th>{text('Total', 'الإجمالي')}</th><th>{text('Status', 'الحالة')}</th><th>{text('Follow-up', 'المتابعة')}</th><th>{text('Latest call', 'آخر مكالمة')}</th><th /></tr></thead><tbody>{visibleOrders.length === 0 ? <tr><td colSpan={7} className="empty-table">{text('No orders in this queue.', 'لا توجد طلبات في هذه القائمة.')}</td></tr> : visibleOrders.map(order => { const log = latest.get(order.id); const isOpen = openId === order.id; return <tr key={order.id}><td><strong><bdi className="order-confirmation-reference">#{order.receiptNumber || order.id}</bdi></strong><small>{order.customer}</small></td><td><a className="order-confirmation-phone" href={`tel:${order.phone}`}><Phone size={13} aria-hidden="true" /> <bdi>{order.phone}</bdi></a></td><td><strong>{money(order.total)}</strong></td><td><span className={`status-badge status-${order.status.toLowerCase()}`}>{order.status}</span></td><td>{log?.assigned_to_email || '—'}<small>{log?.next_followup_at ? new Date(log.next_followup_at).toLocaleString(isArabic ? 'ar-EG' : 'en-EG') : '—'}</small></td><td className="order-confirmation-notes" title={log?.notes || undefined}>{log ? `${outcomeLabels[log.outcome as Outcome]?.[isArabic ? 'ar' : 'en'] || log.outcome}${log.notes ? ` · ${log.notes}` : ''}` : '—'}</td><td className="order-confirmation-action"><button type="button" className="light-button" onClick={() => setOpenId(isOpen ? null : order.id)}><ChevronDown size={14} aria-hidden="true" /> {text('Log call', 'تسجيل المكالمة')}</button>{isOpen && <div className="order-confirmation-form"><label>{text('Outcome', 'النتيجة')}<select value={form.outcome} onChange={event => setForm({ ...form, outcome: event.target.value as Outcome })}>{Object.entries(outcomeLabels).map(([value, label]) => <option key={value} value={value}>{text(label.en, label.ar)}</option>)}</select></label><label>{text('Follow-up owner', 'مسؤول المتابعة')}<input value={form.owner} onChange={event => setForm({ ...form, owner: event.target.value })} placeholder={text('Email or name', 'البريد الإلكتروني أو الاسم')} /></label><label><span className="order-confirmation-label-icon"><CalendarClock size={14} aria-hidden="true" /> {text('Next follow-up', 'موعد المتابعة')}</span><input type="datetime-local" value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label><label className="order-confirmation-notes-field">{text('Call notes', 'ملاحظات المكالمة')}<textarea rows={2} value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label><button type="button" className="dark-button order-confirmation-save" disabled={savingId === order.id} onClick={() => void save(order)}>{savingId === order.id ? <LoaderCircle size={14} aria-hidden="true" /> : <><Save size={14} aria-hidden="true" /> {text('Save log', 'حفظ السجل')}</>}</button></div>}</td></tr> })}</tbody></table></div></section>
}
