import { supabase } from '@/lib/supabase'
import type { ReportPeriod, SalesReport, SalesReportOrder, SalesReportReturn } from './types'

const egyptDateTime = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

const egyptParts = (date: Date) => Object.fromEntries(
  egyptDateTime.formatToParts(date)
    .filter(part => part.type !== 'literal')
    .map(part => [part.type, Number(part.value)]),
) as Record<string, number>

const cairoMidnight = (year: number, month: number, day: number) => {
  const localMidnight = Date.UTC(year, month - 1, day)
  let timestamp = localMidnight
  for (let attempt = 0; attempt < 3; attempt++) {
    const parts = egyptParts(new Date(timestamp))
    const representedAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
    const adjustment = localMidnight - representedAsUtc
    timestamp += adjustment
    if (!adjustment) break
  }
  return new Date(timestamp)
}

export function reportBounds(period: ReportPeriod) {
  const local = egyptParts(new Date())
  const firstDay = new Date(Date.UTC(local.year, local.month - 1, local.day))
  if (period === 'week') firstDay.setUTCDate(firstDay.getUTCDate() - ((firstDay.getUTCDay() + 6) % 7))
  if (period === 'month') firstDay.setUTCDate(1)
  if (period === 'year') firstDay.setUTCMonth(0, 1)

  const lastDay = new Date(firstDay)
  if (period === 'day') lastDay.setUTCDate(lastDay.getUTCDate() + 1)
  else if (period === 'week') lastDay.setUTCDate(lastDay.getUTCDate() + 7)
  else if (period === 'month') lastDay.setUTCMonth(lastDay.getUTCMonth() + 1)
  else lastDay.setUTCFullYear(lastDay.getUTCFullYear() + 1)

  return {
    start: cairoMidnight(firstDay.getUTCFullYear(), firstDay.getUTCMonth() + 1, firstDay.getUTCDate()),
    end: cairoMidnight(lastDay.getUTCFullYear(), lastDay.getUTCMonth() + 1, lastDay.getUTCDate()),
  }
}

export function describeCashierError(failure: unknown) {
  if (failure instanceof Error) return failure.message
  if (failure && typeof failure === 'object') {
    const fields = failure as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown }
    const message = [fields.message, fields.details, fields.hint, fields.code && `code ${String(fields.code)}`]
      .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
      .join(' · ')
    if (message) return message
    try { return JSON.stringify(failure) } catch { return String(failure) }
  }
  return String(failure)
}

export async function loadSalesReport(period: ReportPeriod): Promise<SalesReport> {
  if (!supabase) throw new Error('تعذر الاتصال بقاعدة البيانات')
  const { start, end } = reportBounds(period)
  const { data, error } = await supabase
    .from('orders')
    .select('id,order_number,receipt_number,created_at,payment_method,total_amount,status')
    .eq('order_source', 'pos')
    .gte('created_at', start.toISOString())
    .lt('created_at', end.toISOString())
    .order('created_at', { ascending: false })
  if (error) throw new Error(`Could not load POS sales: ${describeCashierError(error)}`)

  const salesOrders = (data ?? []) as Array<Omit<SalesReportOrder, 'returns'>>
  const returnIdsByOrder = new Map<string, SalesReportReturn[]>()
  let returnedTotalCents = 0

  if (salesOrders.length) {
    const orderIds = salesOrders.map(order => order.id)
    const rawReturnRows: unknown[] = []
    for (let index = 0; index < orderIds.length; index += 100) {
      const batch = orderIds.slice(index, index + 100)
      for (let from = 0; ; from += 1000) {
        const result = await supabase.from('order_returns')
          .select('id,order_id,return_number,refund_amount')
          .in('order_id', batch)
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (result.error) throw new Error(`Could not load recorded returns: ${describeCashierError(result.error)}`)
        const page = result.data ?? []
        rawReturnRows.push(...page)
        if (page.length < 1000) break
      }
    }

    const returnRows = rawReturnRows.map((value: unknown) => {
      const row = value as Record<string, unknown>
      const id = typeof row.id === 'string' ? row.id : ''
      const orderId = typeof row.order_id === 'string' ? row.order_id : ''
      const rawRefundAmount = Number(row.refund_amount)
      if (!id || !orderId || row.refund_amount == null || !Number.isFinite(rawRefundAmount) || rawRefundAmount < 0) {
        throw new Error('A recorded return has an invalid ID, order link, or refund amount.')
      }
      return { id, orderId, returnNumber: typeof row.return_number === 'string' ? row.return_number : id, refundAmount: Math.round(rawRefundAmount * 100) / 100 }
    })
    const returnIds = returnRows.map(item => item.id)
    const itemCounts = new Map<string, { itemCount: number; quantity: number }>()

    for (let index = 0; index < returnIds.length; index += 100) {
      const batch = returnIds.slice(index, index + 100)
      for (let from = 0; ; from += 1000) {
        const result = await supabase.from('order_return_items')
          .select('return_id,quantity')
          .in('return_id', batch)
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (result.error) throw new Error(`Could not load returned items: ${describeCashierError(result.error)}`)
        const page = result.data ?? []
        for (const value of page) {
          const row = value as Record<string, unknown>
          const returnId = typeof row.return_id === 'string' ? row.return_id : ''
          const quantity = Number(row.quantity)
          if (!returnId || !Number.isSafeInteger(quantity) || quantity <= 0) throw new Error('A recorded return item has an invalid return ID or quantity.')
          const current = itemCounts.get(returnId) ?? { itemCount: 0, quantity: 0 }
          itemCounts.set(returnId, { itemCount: current.itemCount + 1, quantity: current.quantity + quantity })
        }
        if (page.length < 1000) break
      }
    }

    for (const row of returnRows) {
      const current = itemCounts.get(row.id) ?? { itemCount: 0, quantity: 0 }
      const returns = returnIdsByOrder.get(row.orderId) ?? []
      returns.push({ id: row.id, returnNumber: row.returnNumber, refundAmount: row.refundAmount, itemCount: current.itemCount, quantity: current.quantity })
      returnIdsByOrder.set(row.orderId, returns)
      returnedTotalCents += Math.round(row.refundAmount * 100)
    }
  }

  const orders: SalesReportOrder[] = salesOrders.map(order => ({ ...order, returns: returnIdsByOrder.get(order.id) ?? [] }))
  const cancelledTotal = orders.reduce((sum, order) =>
    ['cancelled', 'canceled', 'void', 'voided'].includes(String(order.status ?? '').toLowerCase())
      ? sum + Math.round(Number(order.total_amount || 0) * 100)
      : sum, 0) / 100

  return { period, start, end, orders, returnedTotal: returnedTotalCents / 100, cancelledTotal, printedAt: new Date() }
}
