'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, CircleDollarSign, RefreshCw, ShoppingBag, Target, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

type PeriodType = 'weekly' | 'monthly' | 'custom'
type Step = { id: string; title: string; detail: string; reason: string; href: string; completed: boolean; source: 'advisor' | 'manual' }
type TargetRow = { id: string; title: string; target_revenue: number; target_orders: number | null; period_type: PeriodType; start_date: string; end_date: string; status: 'active' | 'completed' | 'archived'; action_steps: unknown }
type OrderRow = { id: string; total_amount?: number | null; final_total?: number | null; status: string; created_at: string; customer_email?: string | null; customer_phone?: string | null }
type ProductRow = { id: number | string; title?: string | null; name?: string | null; stock?: number | null; is_published?: boolean | null }
type ItemRow = { order_id: string; product_id: number | string | null; quantity: number; unit_price: number; products?: { title?: string | null; name?: string | null } | { title?: string | null; name?: string | null }[] | null }
type ReviewRow = { product_id: number | string; is_approved: boolean }
type AdvisorData = { orders: OrderRow[]; items: ItemRow[]; products: ProductRow[]; reviews: ReviewRow[]; activeCoupons: number }

const statusIsValid = (status: string) => !['cancelled', 'canceled', 'refunded', 'failed', 'void'].includes(status.trim().toLowerCase())
const moneyNumber = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0
const dateInput = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dayMs = 86_400_000
const asSteps = (value: unknown): Step[] => Array.isArray(value) ? value.filter((step): step is Step => Boolean(step && typeof step === 'object' && typeof (step as Step).id === 'string' && typeof (step as Step).title === 'string')).map(step => ({ ...step, completed: step.completed === true })) : []

function periodBounds(type: PeriodType) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const end = new Date(start)
  if (type === 'weekly') {
    const offset = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - offset)
    end.setTime(start.getTime())
    end.setDate(end.getDate() + 6)
  } else if (type === 'monthly') {
    start.setDate(1)
    end.setMonth(end.getMonth() + 1, 0)
  }
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

export function AdminTargets({ isArabic, money }: { isArabic: boolean; money: (amount: number) => string }) {
  const [target, setTarget] = useState<TargetRow | null>(null)
  const [data, setData] = useState<AdvisorData>({ orders: [], items: [], products: [], reviews: [], activeCoupons: 0 })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [adviceBusy, setAdviceBusy] = useState(false)
  const [title, setTitle] = useState('')
  const [goal, setGoal] = useState('')
  const [goalOrders, setGoalOrders] = useState('')
  const [period, setPeriod] = useState<PeriodType>('monthly')
  const [customStart, setCustomStart] = useState(dateInput(new Date()))
  const [customEnd, setCustomEnd] = useState(dateInput(new Date(Date.now() + 30 * dayMs)))
  const [manualStep, setManualStep] = useState('')
  const [loadError, setLoadError] = useState('')

  const load = useCallback(async (): Promise<AdvisorData> => {
    if (!supabase) { setLoadError('Supabase is not configured.'); setLoading(false); return { orders: [], items: [], products: [], reviews: [], activeCoupons: 0 } }
    setLoading(true)
    setLoadError('')
    const [targetResult, orderResult, itemResult, productResult, reviewResult, couponResult] = await Promise.all([
      supabase.from('admin_targets').select('id,title,target_revenue,target_orders,period_type,start_date,end_date,status,action_steps').eq('status', 'active').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('orders').select('id,total_amount,status,created_at,customer_email,customer_phone').order('created_at', { ascending: false }),
      supabase.from('order_items').select('order_id,product_id,quantity,unit_price,products(title)'),
      supabase.from('products').select('id,title,stock,is_published'),
      supabase.from('reviews').select('product_id,is_approved').eq('is_approved', true),
      supabase.from('coupons').select('id').eq('is_active', true),
    ])
    const failed = [targetResult, orderResult, itemResult, productResult, reviewResult, couponResult].find(result => result.error)
    if (failed?.error) {
      console.warn('[admin-targets] Store data load failed:', failed.error.message)
      setLoadError('Some store data could not be loaded. Check admin table access and refresh.')
    }
    const row = targetResult.data as TargetRow | null
    setTarget(row)
    if (row) {
      setTitle(row.title)
      setGoal(String(row.target_revenue))
      setGoalOrders(row.target_orders == null ? '' : String(row.target_orders))
      setPeriod(row.period_type)
      setCustomStart(dateInput(new Date(row.start_date)))
      setCustomEnd(dateInput(new Date(row.end_date)))
    }
    const latest: AdvisorData = { orders: (orderResult.data ?? []) as OrderRow[], items: (itemResult.data ?? []) as ItemRow[], products: (productResult.data ?? []) as ProductRow[], reviews: (reviewResult.data ?? []) as ReviewRow[], activeCoupons: couponResult.data?.length ?? 0 }
    setData(latest)
    setLoading(false)
    return latest
  }, [])

  useEffect(() => {
    void load()
    if (!supabase) return
    const channel = supabase.channel('admin-target-progress')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { void load() })
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [load])

  const validOrders = useMemo(() => data.orders.filter(order => statusIsValid(order.status)), [data.orders])
  const bounds = useMemo(() => target ? { start: new Date(target.start_date), end: new Date(target.end_date) } : period === 'custom' ? { start: new Date(`${customStart}T00:00:00`), end: new Date(`${customEnd}T23:59:59.999`) } : periodBounds(period), [target, period, customStart, customEnd])
  const periodOrders = useMemo(() => validOrders.filter(order => { const date = new Date(order.created_at); return date >= bounds.start && date <= bounds.end }), [validOrders, bounds])
  const achieved = periodOrders.reduce((sum, order) => sum + moneyNumber(order.final_total ?? order.total_amount), 0)
  const targetRevenue = Math.max(0, moneyNumber(target?.target_revenue ?? goal))
  const remaining = Math.max(0, targetRevenue - achieved)
  const completion = targetRevenue > 0 ? Math.min(100, achieved / targetRevenue * 100) : 0
  const aov = periodOrders.length ? achieved / periodOrders.length : 0
  const ordersNeeded = aov > 0 ? Math.ceil(remaining / aov) : remaining > 0 ? null : 0
  const totalDays = Math.max(1, Math.ceil((bounds.end.getTime() - bounds.start.getTime() + 1) / dayMs))
  const elapsedDays = Math.max(1, Math.min(totalDays, Math.floor((Date.now() - bounds.start.getTime()) / dayMs) + 1))
  const daysRemaining = Math.max(1, totalDays - elapsedDays + 1)
  const requiredDaily = remaining / Math.max(1, daysRemaining)
  const currentDaily = achieved / elapsedDays
  const onTrack = remaining === 0 || currentDaily >= requiredDaily
  const steps = asSteps(target?.action_steps)

  const updateSteps = async (nextSteps: Step[]) => {
    if (!target || !supabase) return
    const { error } = await supabase.from('admin_targets').update({ action_steps: nextSteps, updated_at: new Date().toISOString() }).eq('id', target.id)
    if (error) { toast.error('Could not save advisor steps.'); return }
    setTarget({ ...target, action_steps: nextSteps })
  }

  const saveTarget = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    const revenue = Number(goal)
    if (!title.trim() || !Number.isFinite(revenue) || revenue <= 0) { toast.error('Enter a title and a revenue target above zero.'); return }
    const selectedBounds = period === 'custom' ? { start: new Date(`${customStart}T00:00:00`), end: new Date(`${customEnd}T23:59:59.999`) } : periodBounds(period)
    if (!Number.isFinite(selectedBounds.start.getTime()) || !Number.isFinite(selectedBounds.end.getTime()) || selectedBounds.end < selectedBounds.start) { toast.error('Choose a valid target date range.'); return }
    setSaving(true)
    const payload = { title: title.trim(), target_revenue: revenue, target_orders: goalOrders.trim() ? Math.max(1, Math.floor(Number(goalOrders))) : null, period_type: period, start_date: selectedBounds.start.toISOString(), end_date: selectedBounds.end.toISOString(), status: 'active' as const, action_steps: target?.action_steps ?? [] }
    const result = target
      ? await supabase.from('admin_targets').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', target.id).select('id,title,target_revenue,target_orders,period_type,start_date,end_date,status,action_steps').single()
      : await supabase.from('admin_targets').insert(payload).select('id,title,target_revenue,target_orders,period_type,start_date,end_date,status,action_steps').single()
    setSaving(false)
    if (result.error) { console.error('[admin-targets] Target save failed:', result.error.message); toast.error('Could not save the target. Check admin table access.'); return }
    setTarget(result.data as TargetRow)
    toast.success(target ? 'Target updated.' : 'Target created.')
  }

  const makeRecommendations = (source: AdvisorData): Step[] => {
    const sourceOrders = source.orders.filter(order => statusIsValid(order.status))
    const sourcePeriodOrders = sourceOrders.filter(order => { const date = new Date(order.created_at); return date >= bounds.start && date <= bounds.end })
    const sourceAchieved = sourcePeriodOrders.reduce((sum, order) => sum + moneyNumber(order.final_total ?? order.total_amount), 0)
    const sourceAov = sourcePeriodOrders.length ? sourceAchieved / sourcePeriodOrders.length : 0
    const sourceRemaining = Math.max(0, targetRevenue - sourceAchieved)
    const sourceOrdersNeeded = sourceAov > 0 ? Math.ceil(sourceRemaining / sourceAov) : 0
    const orderIds = new Set(sourceOrders.map(order => order.id))
    const items = source.items.filter(item => orderIds.has(item.order_id))
    const unitsByProduct = new Map<string, number>()
    const nameByProduct = new Map<string, string>()
    for (const item of items) {
      if (item.product_id == null) continue
      const id = String(item.product_id)
      unitsByProduct.set(id, (unitsByProduct.get(id) ?? 0) + Math.max(0, moneyNumber(item.quantity)))
      const productJoin = Array.isArray(item.products) ? item.products[0] : item.products
      if (productJoin?.title || productJoin?.name) nameByProduct.set(id, productJoin.title || productJoin.name || '')
    }
    const products = source.products.map(product => ({ ...product, id: String(product.id), name: product.title || product.name || nameByProduct.get(String(product.id)) || `Product ${product.id}`, stock: moneyNumber(product.stock), units: unitsByProduct.get(String(product.id)) ?? 0, approvedReviews: source.reviews.filter(review => String(review.product_id) === String(product.id)).length }))
    const recentOrderCount = sourceOrders.length
    const basis = `Based on ${recentOrderCount} valid store orders`
    const generated: Step[] = []
    const top = [...products].sort((a, b) => b.units - a.units).find(product => product.units > 0)
    if (top) generated.push({ id: `top-${top.id}`, title: `Feature ${top.name} in your next story and campaign`, detail: `${top.units} units sold across the store order history. Keep the product visible and confirm stock before promoting it.`, reason: basis, href: '/admin/products', completed: false, source: 'advisor' })
    const lowStock = products.filter(product => product.stock <= 3 && product.units > 0).sort((a, b) => b.units - a.units)[0]
    if (lowStock) generated.push({ id: `stock-${lowStock.id}`, title: `Restock ${lowStock.name} now`, detail: `${lowStock.units} units sold and only ${lowStock.stock} in stock. Replenish before the next campaign to avoid missed orders.`, reason: basis, href: '/admin/products', completed: false, source: 'advisor' })
    if (sourceAov > 0 && sourceRemaining > 0) {
      const bundleAov = sourceAov * 1.15
      const fewer = Math.max(0, sourceOrdersNeeded - Math.ceil(sourceRemaining / bundleAov))
      generated.push({ id: 'aov-bundle-coupon', title: 'Lift basket value with a focused bundle offer', detail: `Your current AOV is ${money(sourceAov)}. A 15% lift to about ${money(bundleAov)} would reduce the estimated orders needed by ${fewer}. Test a multi-item offer or targeted coupon.`, reason: `${sourcePeriodOrders.length} orders in this target period`, href: '/admin/coupons', completed: false, source: 'advisor' })
    }
    const neglected = products.filter(product => product.stock > 0 && (product.units <= 1 || product.approvedReviews === 0)).sort((a, b) => a.units - b.units || a.approvedReviews - b.approvedReviews)[0]
    if (neglected) generated.push({ id: `feature-${neglected.id}`, title: `Feature ${neglected.name} and build social proof`, detail: `${neglected.stock} units available, ${neglected.units} units sold, and ${neglected.approvedReviews} approved reviews. Add it to a collection story and invite buyers to review it.`, reason: 'Product stock and approved review data', href: neglected.approvedReviews === 0 ? '/admin/reviews' : '/admin/products', completed: false, source: 'advisor' })
    const buyers = new Map<string, number>()
    for (const order of sourceOrders) { const key = (order.customer_email || order.customer_phone || '').trim().toLowerCase(); if (key) buyers.set(key, (buyers.get(key) ?? 0) + 1) }
    const repeats = [...buyers.values()].filter(count => count > 1).length
    if (repeats) generated.push({ id: 'repeat-buyers', title: `Send a loyalty offer to ${repeats} repeat customers`, detail: `${repeats} customers have placed more than one valid order. Use a limited returning-customer offer to encourage another purchase.`, reason: `${sourceOrders.length} valid orders matched to customer contact`, href: '/admin/coupons', completed: false, source: 'advisor' })
    if (source.activeCoupons === 0) generated.push({ id: 'create-coupon', title: 'Create a focused offer for the target period', detail: 'There are no active coupons. Create a short, targeted offer tied to a bundle or returning-customer campaign, then track the resulting orders.', reason: '0 active coupons', href: '/admin/coupons', completed: false, source: 'advisor' })
    if (generated.length === 0) generated.push({ id: 'review-orders', title: 'Review recent orders and choose one product to feature', detail: `There are ${recentOrderCount} valid orders and not enough product activity to identify a clear bestseller yet. Review order detail and keep campaign spend focused.`, reason: basis, href: '/admin/orders', completed: false, source: 'advisor' })
    return generated
  }

  const refreshAdvice = async () => {
    if (!target) { toast.error('Save a target before generating advice.'); return }
    setAdviceBusy(true)
    const latest = await load()
    const generated = makeRecommendations(latest)
    const existing = asSteps(target.action_steps)
    const existingById = new Map(existing.map(step => [step.id, step]))
    const merged = [...generated.map(step => ({ ...step, completed: existingById.get(step.id)?.completed ?? false })), ...existing.filter(step => step.source === 'manual' || !generated.some(advice => advice.id === step.id))]
    await updateSteps(merged)
    setAdviceBusy(false)
    toast.success('Advice refreshed from the latest store data.')
  }

  const toggleStep = (id: string) => void updateSteps(steps.map(step => step.id === id ? { ...step, completed: !step.completed } : step))
  const addManualStep = (event: React.FormEvent) => {
    event.preventDefault()
    if (!manualStep.trim()) return
    const step: Step = { id: `manual-${Date.now()}`, title: manualStep.trim(), detail: 'Custom step added by the store owner.', reason: 'Manual action', href: '/admin', completed: false, source: 'manual' }
    setManualStep('')
    void updateSteps([...steps, step])
  }

  const milestone = (value: number) => completion >= value

  return (
    <div className="growth-advisor" dir={isArabic ? 'rtl' : 'ltr'}>
      <section className="target-setup-card">
        <div className="growth-heading"><div><span className="eyebrow">GROWTH / SALES ADVISOR</span><h2>Set a sales target</h2><p>Track revenue pace against valid orders and get recommendations grounded in store activity.</p></div><Target size={24}/></div>
        <form className="target-form" onSubmit={saveTarget}>
          <label>Target title<input value={title} maxLength={100} onChange={event => setTitle(event.target.value)} placeholder="e.g. November revenue goal" required /></label>
          <label>Revenue target (EGP)<input type="number" min="1" step="0.01" value={goal} onChange={event => setGoal(event.target.value)} placeholder="50000" required /></label>
          <label>Optional order target<input type="number" min="1" step="1" value={goalOrders} onChange={event => setGoalOrders(event.target.value)} placeholder="Orders" /></label>
          <label>Period<select value={period} onChange={event => setPeriod(event.target.value as PeriodType)}><option value="weekly">This Week</option><option value="monthly">This Month</option><option value="custom">Custom Dates</option></select></label>
          {period === 'custom' && <><label>Start date<input type="date" value={customStart} onChange={event => setCustomStart(event.target.value)} required /></label><label>End date<input type="date" value={customEnd} onChange={event => setCustomEnd(event.target.value)} required /></label></>}
          <button className="dark-button target-save" type="submit" disabled={saving || loading}>{saving ? 'Saving…' : target ? 'Update Active Target' : 'Create Active Target'}</button>
        </form>
        {loadError && <p className="target-error" role="alert">{loadError}</p>}
      </section>

      {target && <>
        <section className="target-progress-card" aria-labelledby="target-progress-title">
          <div className="growth-heading"><div><span className="eyebrow">LIVE PROGRESS</span><h2 id="target-progress-title">{target.title}</h2><p>{new Date(target.start_date).toLocaleDateString()} – {new Date(target.end_date).toLocaleDateString()}</p></div><span className={`pace-pill ${onTrack ? 'on-track' : 'needs-push'}`}>{onTrack ? 'On Track' : 'Needs Push'}</span></div>
          <div className="target-revenue-row"><strong>{money(achieved)}</strong><span>of {money(targetRevenue)}</span><b>{Math.round(completion)}%</b></div>
          <div className="target-progress-track" role="progressbar" aria-label="Revenue target progress" aria-valuenow={Math.round(completion)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${completion}%` }}/></div>
          <div className="target-milestones" aria-label="Revenue milestones">{[25, 50, 75, 100].map(value => <div key={value} className={milestone(value) ? 'reached' : ''}><i>{milestone(value) ? <Check size={12}/> : null}</i><span>{value}%</span></div>)}</div>
          <div className="target-metrics-grid">
            <div><CircleDollarSign size={16}/><span>Remaining revenue</span><strong>{money(remaining)}</strong></div>
            <div><ShoppingBag size={16}/><span>Average order value</span><strong>{money(aov)}</strong></div>
            <div><TrendingUp size={16}/><span>Orders needed at current AOV</span><strong>{ordersNeeded == null ? '—' : ordersNeeded}</strong></div>
            <div><span>Daily pace</span><strong>{money(requiredDaily)} required / day</strong><small>{money(currentDaily)} current / day · {daysRemaining} days left</small></div>
          </div>
          {target.target_orders != null && <p className="target-order-note">Order target: {periodOrders.length} / {target.target_orders} valid orders</p>}
        </section>

        <section className="advisor-card">
          <div className="growth-heading"><div><span className="eyebrow">WHAT TO DO NEXT</span><h2>Sales advisor</h2><p>Actions use current order, product, stock, review, and coupon data.</p></div><button className="outline-action" type="button" onClick={() => void refreshAdvice()} disabled={adviceBusy || loading}><RefreshCw size={14} className={adviceBusy ? 'spin' : ''}/>{adviceBusy ? 'Refreshing…' : 'Refresh Advice from Latest Data'}</button></div>
          {steps.length === 0 ? <p className="advisor-empty">Refresh advice to build a numbered action plan from the latest store records.</p> : <ol className="advisor-steps">{steps.map((step, index) => <li key={step.id} className={step.completed ? 'completed' : ''}><button type="button" className="step-check" aria-label={`${step.completed ? 'Mark incomplete' : 'Mark complete'}: ${step.title}`} aria-pressed={step.completed} onClick={() => toggleStep(step.id)}>{step.completed && <Check size={15}/>}</button><span className="step-number">{index + 1}</span><div className="step-copy"><h3>{step.title}</h3><p>{step.detail}</p><span className="data-badge">{step.reason}</span></div><Link className="step-link" href={step.href}>Open</Link></li>)}</ol>}
          <form className="manual-step-form" onSubmit={addManualStep}><label htmlFor="manual-advisor-step">Add a custom step</label><div><input id="manual-advisor-step" value={manualStep} onChange={event => setManualStep(event.target.value)} maxLength={180} placeholder="Write an action for your team"/><button className="dark-button" type="submit" disabled={!manualStep.trim()}>Add step</button></div></form>
        </section>
      </>}
      {!loading && !target && !loadError && <section className="advisor-card advisor-empty">No active target yet. Set a goal above to begin tracking and generate tailored sales advice.</section>}
      {loading && <div className="admin-card target-loading" role="status" aria-busy="true">Loading live store data…</div>}
    </div>
  )
}
