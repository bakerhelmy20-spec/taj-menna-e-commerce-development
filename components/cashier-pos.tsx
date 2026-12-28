'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import JsBarcode from 'jsbarcode'
import { ArrowDown, Camera, Check, ImagePlus, LoaderCircle, Printer, RefreshCw, Search, ShoppingCart, X } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { logInventoryMovement } from '@/lib/inventory-log'
import type { StaffUser } from '@/lib/staff-roles'
import { StaffPinKioskModal } from './staff-pin-kiosk-modal'
import { shareInvoice } from '@/lib/share-invoice'
import { useLanguage } from '@/components/language-provider'

type PosProduct = { id: number; name: string; category: string; price: number; stock: number; barcode: string; image_url?: string; image: string }
type CartLine = PosProduct & { quantity: number }
type Receipt = { number: string; createdAt: string; lines: CartLine[]; total: number; payment: string; cashierEmail: string; storeLabel: string; footer: string; notes?: string }
type PosDraft = { cart: Array<{ id: number; quantity: number }>; payment: string; notes: string; proofUrl: string }
type PendingStockLine = Pick<CartLine, 'id' | 'name' | 'quantity' | 'stock'>
type PendingStockReconciliation = { receipt: Receipt; lines: PendingStockLine[] }
type ReportPeriod = 'day' | 'week' | 'month' | 'year'
type SalesReportReturn = { id: string; returnNumber: string; refundAmount: number; itemCount: number; quantity: number }
type SalesReportOrder = { id: string; order_number: string | null; receipt_number: string | null; created_at: string; payment_method: string; total_amount: number; status: string; returns: SalesReportReturn[] }
type SalesReport = { period: ReportPeriod; start: Date; end: Date; orders: SalesReportOrder[]; returnedTotal: number; cancelledTotal: number; printedAt: Date }
type ReturnOrder = { id: string; order_number: string; receipt_number: string | null; customer_name: string | null; created_at: string; status: string; subtotal_amount: number; shipping_fee: number; discount_amount: number; total_amount: number; payment_method: string }
type ReturnableOrderLine = { id: number; productId: number; quantity: number; unitPrice: number; color: string; remainingQuantity: number }
type ReturnItemPayload = { id: string; return_id: string; product_id: number; order_item_id: number | null; quantity: number; unit_price: number; subtotal: number }
type ReturnAttempt = { id: string; returnNumber: string; orderId: string; refundAmount: number; refundMethod: string; reason: string | null; restock: boolean; restocked: boolean; restockedItemIds: string[]; fullyReturned: boolean; items: ReturnItemPayload[] }
const productScannerFormats = ['code_128']
const receiptScannerFormats = ['code_128', 'qr_code']
const calculateReturnRefund = (order: ReturnOrder, lines: ReturnableOrderLine[], quantities: Record<number, number>) => {
  const merchandiseTotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
  const orderSubtotal = Number(order.subtotal_amount) || merchandiseTotal
  const shippingFee = Math.max(0, Number(order.shipping_fee) || 0)
  const discountAmount = Math.max(0, Number(order.discount_amount) || 0)
  const merchandiseDiscount = Math.min(orderSubtotal, Math.max(0, discountAmount - shippingFee))
  const refundableMerchandiseTotal = Math.min(merchandiseTotal, Math.max(0, orderSubtotal - merchandiseDiscount))
  const selectedGrossTotal = lines.reduce((sum, line) => sum + line.unitPrice * (quantities[line.id] ?? 0), 0)
  const calculatedRefund = merchandiseTotal > 0
    ? Math.round(selectedGrossTotal * (refundableMerchandiseTotal / merchandiseTotal) * 100) / 100
    : 0
  const orderTotal = Number(order.total_amount)
  return Math.min(calculatedRefund, Number.isFinite(orderTotal) ? Math.max(0, orderTotal) : calculatedRefund)
}
const reportPeriods: Array<{ id: ReportPeriod; label: string; range: string }> = [
  { id: 'day', label: 'مبيعات اليوم', range: 'اليوم' },
  { id: 'week', label: 'مبيعات الأسبوع', range: 'هذا الأسبوع' },
  { id: 'month', label: 'مبيعات الشهر', range: 'هذا الشهر' },
  { id: 'year', label: 'مبيعات السنة', range: 'هذه السنة' },
]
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
const reportBounds = (period: ReportPeriod) => {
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
const money = (value: number) => `${value.toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`
const paymentMethods = ['Cash', 'InstaPay', 'Wallet', 'Card'] as const
const paymentLabel = (method: string) => paymentMethods.find(item => item.toLowerCase() === method.toLowerCase()) ?? method
const mergeCartLines = (lines: CartLine[]) => {
  const merged = new Map<number, CartLine>()
  for (const line of lines) {
    const existing = merged.get(line.id)
    if (existing) existing.quantity += line.quantity
    else merged.set(line.id, { ...line })
  }
  return [...merged.values()]
}
const describeCashierError = (failure: unknown) => {
  if (failure instanceof Error) return failure.message
  if (failure && typeof failure === 'object') {
    const fields = failure as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown }
    const message = [fields.message, fields.details, fields.hint, fields.code && `code ${String(fields.code)}`]
      .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
      .join(' · ')
    if (message) {
      if (/schema cache|column .*does not exist|could not find the .*column/i.test(message)) {
        return `${message}. Verify the deployed database schema includes the required field and that its API schema cache is current.`
      }
      if (/row-level security|permission denied/i.test(message)) {
        return `${message}. Confirm this signed-in cashier account is active and authorized for POS sales.`
      }
      return message
    }
    try { return JSON.stringify(failure) } catch { return String(failure) }
  }
  return String(failure)
}
const isPendingStockReconciliation = (value: unknown): value is PendingStockReconciliation => {
  if (!value || typeof value !== 'object') return false
  const candidate = value as { receipt?: unknown; lines?: unknown }
  if (!candidate.receipt || typeof candidate.receipt !== 'object' || !Array.isArray(candidate.lines)) return false
  const receipt = candidate.receipt as Partial<Receipt>
  const validReceipt = typeof receipt.number === 'string' &&
    typeof receipt.createdAt === 'string' &&
    Array.isArray(receipt.lines) &&
    typeof receipt.total === 'number' &&
    typeof receipt.payment === 'string' &&
    typeof receipt.cashierEmail === 'string' &&
    typeof receipt.storeLabel === 'string' &&
    typeof receipt.footer === 'string'
  return validReceipt && candidate.lines.every(line => {
    if (!line || typeof line !== 'object') return false
    const stockLine = line as Partial<PendingStockLine>
    return Number.isSafeInteger(stockLine.id) &&
      typeof stockLine.name === 'string' &&
      Number.isSafeInteger(stockLine.quantity) &&
      Number.isSafeInteger(stockLine.stock)
  })
}
const isMissingReceiptNumberColumn = (failure: unknown) =>
  /receipt_number/i.test(describeCashierError(failure)) &&
  /column|schema cache|does not exist|could not find/i.test(describeCashierError(failure))
const isMissingOrderItemColorColumn = (failure: unknown) =>
  /\bcolor\b/i.test(describeCashierError(failure)) &&
  /column|schema cache|does not exist|could not find/i.test(describeCashierError(failure))
const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)

function validateReturnItemPayload(items: ReturnItemPayload[]) {
  for (const [index, item] of items.entries()) {
    const row = `order_return_items[${index}]`
    if (!isUuid(item.id)) throw new Error(`${row}.id must be a UUID.`)
    if (!isUuid(item.return_id)) throw new Error(`${row}.return_id must be a UUID.`)
    if (!Number.isSafeInteger(item.product_id) || item.product_id <= 0) throw new Error(`${row}.product_id must be a positive bigint-compatible integer.`)
    if (item.order_item_id !== null && (!Number.isSafeInteger(item.order_item_id) || item.order_item_id <= 0)) {
      throw new Error(`${row}.order_item_id must be a positive bigint-compatible integer or null.`)
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw new Error(`${row}.quantity must be a positive integer.`)
    if (!Number.isFinite(item.unit_price) || item.unit_price < 0) throw new Error(`${row}.unit_price must be a non-negative number.`)
    if (!Number.isFinite(item.subtotal) || item.subtotal < 0) throw new Error(`${row}.subtotal must be a non-negative number.`)
  }
}

function describeReturnItemInsertError(failure: unknown, items: ReturnItemPayload[]) {
  const detail = describeCashierError(failure)
  const uuidValue = detail.match(/invalid input syntax for type uuid:\s*["']([^"']+)["']/i)?.[1]
  const matchingFields = uuidValue
    ? items.flatMap((item, index) => Object.entries(item)
      .filter(([, value]) => value !== null && String(value) === uuidValue)
      .map(([field]) => `order_return_items[${index}].${field}`))
    : []
  const matchContext = matchingFields.length
    ? ` The rejected UUID value ${JSON.stringify(uuidValue)} matches payload field(s): ${matchingFields.join(', ')}.`
    : ''
  return `${detail}. order_return_items payload field values: ${JSON.stringify(items)}.${matchContext}`
}

async function resolveReturnOrderUuid(orderNumber: string): Promise<string> {
  if (!supabase) throw new Error('The database connection is unavailable.')

  const { data, error } = await supabase
    .from('orders')
    .select('id')
    .eq('order_number', orderNumber)
    .maybeSingle()
  if (error) throw new Error(`Could not verify the order UUID: ${describeCashierError(error)}`)
  if (!data || !isUuid(data.id)) {
    throw new Error('The matching order does not have a valid UUID in orders.id; no return was created.')
  }
  return data.id
}

async function loadReturnableOrderLines(orderId: string): Promise<ReturnableOrderLine[]> {
  if (!supabase) throw new Error('The database connection is unavailable.')

  let { data: itemData, error: itemError } = await supabase
    .from('order_items')
    .select('id,product_id,quantity,unit_price,color')
    .eq('order_id', orderId)
    .order('id', { ascending: true })
  if (itemError && isMissingOrderItemColorColumn(itemError)) {
    const legacyResult = await supabase
      .from('order_items')
      .select('id,product_id,quantity,unit_price')
      .eq('order_id', orderId)
      .order('id', { ascending: true })
    itemData = legacyResult.data
    itemError = legacyResult.error
  }
  if (itemError) throw new Error(`Could not load the saved order items: ${describeCashierError(itemError)}`)

  const itemRows = (itemData ?? []) as Array<{ id: unknown; product_id: unknown; quantity: unknown; unit_price: unknown; color: unknown }>
  const purchasedItems = itemRows.map(row => ({
    id: Number(row.id),
    productId: Number(row.product_id),
    quantity: Number(row.quantity),
    unitPrice: Number(row.unit_price),
    color: typeof row.color === 'string' ? row.color : '',
  }))
  if (!purchasedItems.length) throw new Error('This order has no saved items to return.')
  const invalidItem = purchasedItems.find(item =>
    !Number.isSafeInteger(item.id) || item.id <= 0 ||
    !Number.isSafeInteger(item.productId) || item.productId <= 0 ||
    !Number.isSafeInteger(item.quantity) || item.quantity <= 0 ||
    !Number.isFinite(item.unitPrice) || item.unitPrice < 0,
  )
  if (invalidItem) throw new Error('This order contains invalid item IDs, quantities, or prices; contact an administrator before recording a return.')

  const { data: returnData, error: returnError } = await supabase
    .from('order_returns')
    .select('id,return_number')
    .eq('order_id', orderId)
  if (returnError) throw new Error(`Could not verify previous returns: ${describeCashierError(returnError)}`)

  const returnRows = (returnData ?? []) as Array<{ id: unknown }>
  const returnIds = returnRows.map(row => String(row.id)).filter(Boolean)
  if (!returnIds.length) return purchasedItems.map(item => ({ ...item, remainingQuantity: item.quantity }))

  const { data: returnItemData, error: returnItemError } = await supabase
    .from('order_return_items')
    .select('return_id,product_id,order_item_id,quantity')
    .in('return_id', returnIds)
  if (returnItemError) throw new Error(`Could not verify returned quantities: ${describeCashierError(returnItemError)}`)

  const returnedItemRows = (returnItemData ?? []) as Array<{ return_id: unknown; product_id: unknown; order_item_id: unknown; quantity: unknown }>
  const returnedRows = returnedItemRows.map(row => ({
    returnId: String(row.return_id),
    productId: Number(row.product_id),
    orderItemId: row.order_item_id === null ? null : Number(row.order_item_id),
    quantity: Number(row.quantity),
  }))
  const itemCountByReturn = new Map<string, number>()
  for (const row of returnedRows) itemCountByReturn.set(row.returnId, (itemCountByReturn.get(row.returnId) ?? 0) + 1)
  const incompleteReturn = returnIds.find(id => !itemCountByReturn.has(id))
  if (incompleteReturn) throw new Error('An earlier return record has no saved line items. Do not create another return for this order; ask an administrator to review it.')

  const returnedByOrderItem = new Map<number, number>()
  const legacyReturnedByProduct = new Map<number, number>()
  const purchasedById = new Map<number, typeof purchasedItems[number]>(purchasedItems.map(item => [item.id, item]))
  for (const row of returnedRows) {
    if (!Number.isSafeInteger(row.productId) || row.productId <= 0 || !Number.isSafeInteger(row.quantity) || row.quantity <= 0) {
      throw new Error('Previous return history contains an invalid product ID or quantity; contact an administrator.')
    }
    if (row.orderItemId !== null && Number.isSafeInteger(row.orderItemId)) {
      const purchasedItem = purchasedById.get(row.orderItemId)
      if (purchasedItem && purchasedItem.productId === row.productId) {
        returnedByOrderItem.set(row.orderItemId, (returnedByOrderItem.get(row.orderItemId) ?? 0) + row.quantity)
        continue
      }
    }
    legacyReturnedByProduct.set(row.productId, (legacyReturnedByProduct.get(row.productId) ?? 0) + row.quantity)
  }

  const remaining = purchasedItems.map(item => ({
    ...item,
    remainingQuantity: item.quantity - (returnedByOrderItem.get(item.id) ?? 0),
  }))
  if (remaining.some(item => item.remainingQuantity < 0)) {
    throw new Error('Previous returns exceed an item’s purchased quantity. Do not record another return until the order history is reviewed.')
  }
  for (const [productId, returnedQuantity] of legacyReturnedByProduct) {
    let unallocated = returnedQuantity
    for (const item of remaining.filter(candidate => candidate.productId === productId)) {
      const applied = Math.min(item.remainingQuantity, unallocated)
      item.remainingQuantity -= applied
      unallocated -= applied
      if (!unallocated) break
    }
    if (unallocated > 0) throw new Error('Previous return history exceeds the purchased quantity for a product. Contact an administrator before continuing.')
  }
  return remaining
}

async function incrementReturnedProductStock(productId: number, quantity: number) {
  if (!supabase) throw new Error('The database connection is unavailable.')
  const { data: beforeRow, error: beforeError } = await supabase.from('products').select('stock').eq('id', productId).maybeSingle()
  if (beforeError) throw new Error(`Could not read stock before restocking: ${describeCashierError(beforeError)}`)
  if (!beforeRow) throw new Error('The product no longer exists or is not available to this cashier.')
  const stockBefore = Number(beforeRow.stock)
  if (!Number.isSafeInteger(stockBefore) || stockBefore < 0) throw new Error('The current product stock value is invalid.')
  const { data: rpcData, error } = await supabase.rpc('increment_product_stock', {
    p_product_id: Number(productId),
    p_quantity: Number(quantity),
  })
  console.info('[cashier-pos] increment_product_stock response:', { productId, quantity, data: rpcData, error })
  if (error) throw new Error(describeCashierError(error))
  const rpcRows = Array.isArray(rpcData) ? rpcData.length : typeof rpcData === 'number' ? rpcData : null
  if (rpcRows === 0) throw new Error('increment_product_stock reported 0 updated rows; inventory was not changed.')

  const { data, error: stockReadError } = await supabase.from('products').select('stock').eq('id', productId).maybeSingle()
  if (stockReadError) throw new Error(describeCashierError(stockReadError))
  if (!data) throw new Error('The product no longer exists or is not available to this cashier.')
  const stock = Number(data.stock)
  if (!Number.isSafeInteger(stock) || stock < 0) throw new Error('The updated product stock value is invalid.')
  if (stock !== stockBefore + Number(quantity)) throw new Error(`Stock update was not exact: expected ${stockBefore + Number(quantity)} but database returned ${stock}.`)
  logInventoryMovement({ product_id: productId, product_title: `Product ${productId}`, change_amount: Number(quantity), stock_before: stockBefore, stock_after: stock, reason: 'return' })
  return stock
}

function SalesReportModal({ onClose, onSelect }: { onClose: () => void; onSelect: (period: ReportPeriod) => void }) {
  return (
    <div className="overlay sales-report-overlay" onClick={onClose}>
      <section className="sales-report-period-modal" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="sales-report-period-title" onClick={event => event.stopPropagation()}>
        <button className="modal-close" type="button" onClick={onClose} aria-label="إغلاق"><X /></button>
        <span className="eyebrow">TAJ MENNA / REPORTS</span>
        <h2 id="sales-report-period-title">طباعة تقرير المبيعات</h2>
        <p>اختر الفترة التي تريد طباعتها</p>
        <div className="sales-report-period-options">
          {reportPeriods.map(item => (
            <button type="button" key={item.id} onClick={() => onSelect(item.id)}>
              <span>{item.label}</span>
              <small>{item.range}</small>
              <Printer size={18} />
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

export function CashierPOS({ user, products, onSignOut }: { user: StaffUser; products: PosProduct[]; onSignOut: () => void }) {
  const [periodOpen, setPeriodOpen] = useState(false)
  const [reportLoading, setReportLoading] = useState(false)
  const [salesReport, setSalesReport] = useState<SalesReport | null>(null)

  useEffect(() => {
    if (!salesReport) return
    document.body.dataset.cashierSalesReport = 'true'
    document.documentElement.dataset.cashierSalesReport = 'true'
    return () => {
      delete document.body.dataset.cashierSalesReport
      delete document.documentElement.dataset.cashierSalesReport
    }
  }, [salesReport])

  const printSalesReport = async (period: ReportPeriod) => {
    setPeriodOpen(false)
    setReportLoading(true)
    const { start, end } = reportBounds(period)
    try {
      if (!supabase) {
        toast.error('تعذر الاتصال بقاعدة البيانات', { position: 'top-center' })
        return
      }
      const { data, error: reportError } = await supabase
        .from('orders')
        .select('id,order_number,receipt_number,created_at,payment_method,total_amount,status')
        .eq('order_source', 'pos')
        .gte('created_at', start.toISOString())
        .lt('created_at', end.toISOString())
        .order('created_at', { ascending: false })
      if (reportError) throw new Error(`Could not load POS sales: ${describeCashierError(reportError)}`)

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
          const row = value as unknown as Record<string, unknown>
          const id = typeof row.id === 'string' ? row.id : ''
          const orderId = typeof row.order_id === 'string' ? row.order_id : ''
          const rawRefundAmount = Number(row.refund_amount)
          if (!id || !orderId || row.refund_amount == null || !Number.isFinite(rawRefundAmount) || rawRefundAmount < 0) {
            throw new Error('A recorded return has an invalid ID, order link, or refund amount.')
          }
          const refundAmount = Math.round(rawRefundAmount * 100) / 100
          return {
            id,
            orderId,
            returnNumber: typeof row.return_number === 'string' ? row.return_number : id,
            refundAmount,
          }
        })
        const returnIds = returnRows.map((item: { id: string }) => item.id)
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
              const row = value as unknown as Record<string, unknown>
              const returnId = typeof row.return_id === 'string' ? row.return_id : ''
              const quantity = Number(row.quantity)
              if (!returnId || !Number.isSafeInteger(quantity) || quantity <= 0) {
                throw new Error('A recorded return item has an invalid return ID or quantity.')
              }
              const current = itemCounts.get(returnId) ?? { itemCount: 0, quantity: 0 }
              itemCounts.set(returnId, { itemCount: current.itemCount + 1, quantity: current.quantity + quantity })
            }
            if (page.length < 1000) break
          }
        }

        for (const row of returnRows) {
          const current = itemCounts.get(row.id) ?? { itemCount: 0, quantity: 0 }
          const returns = returnIdsByOrder.get(row.orderId) ?? []
          returns.push({
            id: row.id,
            returnNumber: row.returnNumber,
            refundAmount: row.refundAmount,
            itemCount: current.itemCount,
            quantity: current.quantity,
          })
          returnIdsByOrder.set(row.orderId, returns)
          returnedTotalCents += Math.round(row.refundAmount * 100)
        }
      }

      const orders: SalesReportOrder[] = salesOrders.map(order => ({
        ...order,
        returns: returnIdsByOrder.get(order.id) ?? [],
      }))
      const returnedTotal = returnedTotalCents / 100
      const cancelledTotal = orders.reduce((sum, order) =>
        ['cancelled', 'canceled', 'void', 'voided'].includes(String(order.status ?? '').toLowerCase())
          ? sum + Math.round(Number(order.total_amount || 0) * 100)
          : sum, 0) / 100
      const report = { period, start, end, orders, returnedTotal, cancelledTotal, printedAt: new Date() }
      setSalesReport(report)
      if (!orders.length) toast.info('لا توجد مبيعات في الفترة المحددة', { position: 'top-center' })
      else window.setTimeout(() => window.print(), 120)
    } catch (reportFailure) {
      console.error('[cashier-pos] Sales report fetch failed:', reportFailure)
      toast.error(`تعذر تحميل تقرير المبيعات: ${describeCashierError(reportFailure)}`, { position: 'top-center' })
    } finally {
      setReportLoading(false)
    }
  }

  return (
    <>
      <CashierPOSCore
        user={user}
        products={products}
        onSignOut={onSignOut}
        onOpenReport={() => setPeriodOpen(true)}
        reportLoading={reportLoading}
      />
      {periodOpen && <SalesReportModal onClose={() => setPeriodOpen(false)} onSelect={period => void printSalesReport(period)} />}
      {salesReport && <SalesReportView report={salesReport} onClose={() => setSalesReport(null)} />}
    </>
  )
}
function SalesReportView({ report, onClose }: { report: SalesReport; onClose: () => void }) {
  const printReport = () => window.print()
  const period = reportPeriods.find(item => item.id === report.period)?.label ?? ''
  const cancelledStatuses = ['cancelled', 'canceled', 'void', 'voided']
  const isCancelledOrder = (order: SalesReportOrder) => cancelledStatuses.includes(String(order.status ?? '').toLowerCase())
  const grossSalesCents = report.orders.reduce((sum, order) =>
    !isCancelledOrder(order) || order.returns.length
      ? sum + Math.round(Number(order.total_amount || 0) * 100)
      : sum, 0)
  const grossSales = grossSalesCents / 100
  const netSalesCents = report.orders.reduce((sum, order) => {
    if (isCancelledOrder(order)) return sum
    const orderReturnsCents = order.returns.reduce((returns, item) => returns + Math.round(item.refundAmount * 100), 0)
    return sum + Math.max(0, Math.round(Number(order.total_amount || 0) * 100) - orderReturnsCents)
  }, 0)
  const netSales = netSalesCents / 100
  const reportStatusLabel = (order: SalesReportOrder) => {
    const status = String(order.status ?? '').toLowerCase()
    if (order.returns.length && isCancelledOrder(order)) return 'ملغي / مرتجع بالكامل'
    if (order.returns.length || status === 'partially returned') return 'مرتجع جزئياً'
    if (status === 'cancelled' || status === 'canceled') return 'ملغي'
    if (status === 'void' || status === 'voided') return 'ملغي / غير نشط'
    return order.status || '—'
  }
  const paymentTotals = report.orders.filter(order => !isCancelledOrder(order) || order.returns.length).reduce<Record<string, { count: number; total: number }>>((result, order) => {
    const method = paymentLabel(order.payment_method || 'غير محدد')
    result[method] = result[method] || { count: 0, total: 0 }
    result[method].count++
    result[method].total += Number(order.total_amount || 0)
    return result
  }, {})
  const payments = [
    ...paymentMethods.map(method => [method, paymentTotals[method] ?? { count: 0, total: 0 }] as const),
    ...Object.entries(paymentTotals).filter(([method]) => !paymentMethods.some(knownMethod => knownMethod === method)),
  ]
  const dateOptions: Intl.DateTimeFormatOptions = { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }

  return (
    <div className="overlay sales-report-overlay sales-report-result-overlay">
      <article className="sales-report-print" dir="rtl">
        <header>
          <div>
            <span className="eyebrow">TAJ MENNA / SALES REPORT</span>
            <h1>تاج مننا / Taj Menna</h1>
            <p>تقرير المبيعات — {period}</p>
          </div>
          <div className="sales-report-actions">
            <button className="dark-button sales-report-print-action" type="button" onClick={printReport}><Printer size={16} /> طباعة التقرير</button>
            <button className="light-button sales-report-close" type="button" onClick={onClose}>إغلاق</button>
          </div>
        </header>
        <div className="sales-report-meta">
          <span>الفترة: {report.start.toLocaleString('ar-EG', dateOptions)} — {new Date(report.end.getTime() - 1).toLocaleString('ar-EG', dateOptions)}</span>
          <span>وقت الطباعة: {report.printedAt.toLocaleString('ar-EG', dateOptions)}</span>
        </div>
        <div className="sales-report-summary">
          <div><small>عدد الطلبات</small><strong>{report.orders.length}</strong></div>
          <div><small>إجمالي المبيعات المسجلة</small><strong>{money(grossSales)}</strong></div>
          <div><small>إجمالي المرتجعات</small><strong>{money(report.returnedTotal)}</strong></div>
          <div><small>الملغي / غير النشط</small><strong>{money(report.cancelledTotal)}</strong></div>
          <div><small>صافي المبيعات النشطة بعد المرتجعات</small><strong>{money(netSales)}</strong></div>
        </div>
        <h2>طرق الدفع</h2>
        <table className="sales-report-payment-table">
          <thead><tr><th>الطريقة</th><th>عدد الطلبات</th><th>الإجمالي</th></tr></thead>
          <tbody>{payments.map(([method, value]) => <tr key={method}><td data-label="الطريقة">{method}</td><td data-label="عدد الطلبات">{value.count}</td><td data-label="الإجمالي">{money(value.total)}</td></tr>)}</tbody>
        </table>
        <h2>الطلبات المشمولة</h2>
        <table className="sales-report-orders-table">
          <thead><tr><th>رقم الطلب</th><th>التاريخ والوقت</th><th>طريقة الدفع</th><th>الإجمالي</th><th>الحالة</th><th>المرتجعات</th></tr></thead>
          <tbody>
            {report.orders.length ? report.orders.map(order => (
              <tr key={order.id}>
                <td data-label="رقم الطلب">{order.receipt_number || order.order_number || order.id}</td>
                <td data-label="التاريخ والوقت">{new Date(order.created_at).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}</td>
                <td data-label="طريقة الدفع">{paymentLabel(order.payment_method)}</td>
                <td data-label="الإجمالي">{money(Number(order.total_amount || 0))}</td>
                <td data-label="الحالة">{reportStatusLabel(order)}</td>
                <td data-label="المرتجعات">
                  {order.returns.length
                    ? <div className="sales-report-return-list">{order.returns.map(item => (
                      <span className="sales-report-return-badge" key={item.id}>
                        <strong>مرتجع</strong>
                        <small>{item.returnNumber} · {money(item.refundAmount)}</small>
                        <small>{item.quantity} قطعة · {item.itemCount} صنف</small>
                      </span>
                    ))}</div>
                    : '—'}
                </td>
              </tr>
            )) : <tr><td data-label="الحالة" colSpan={6}>لا توجد مبيعات في هذه الفترة</td></tr>}
          </tbody>
        </table>
        <footer>تقرير مُنشأ من نظام الكاشير — Taj Menna</footer>
      </article>
    </div>
  )
}

function CashierReturnsModal({ user, products, onClose, onStockUpdated }: {
  user: StaffUser
  products: PosProduct[]
  onClose: () => void
  onStockUpdated: (productId: number, stock: number) => void
}) {
  const [search, setSearch] = useState('')
  const [orders, setOrders] = useState<ReturnOrder[]>([])
  const [selectedOrder, setSelectedOrder] = useState<ReturnOrder | null>(null)
  const [lines, setLines] = useState<ReturnableOrderLine[]>([])
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [refundMethod, setRefundMethod] = useState<string>('Cash')
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(true)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [attemptLocked, setAttemptLocked] = useState(false)
  const [error, setError] = useState('')
  const [outcome, setOutcome] = useState<{ returnNumber: string; orderStatus: string; restockErrors: string[]; restockWarnings: string[] } | null>(null)
  const [scanCameraOpen, setScanCameraOpen] = useState(false)
  const [scanCameraStream, setScanCameraStream] = useState<MediaStream | null>(null)
  const [scanCameraError, setScanCameraError] = useState('')
  const attemptRef = useRef<ReturnAttempt | null>(null)
  const submissionGuardRef = useRef(false)
  const cameraRequestRef = useRef(0)
  const cameraOpenRef = useRef(false)
  const productNames = useMemo(() => new Map(products.map(product => [product.id, product.name])), [products])

  useEffect(() => () => {
    cameraOpenRef.current = false
    cameraRequestRef.current++
  }, [])

  const close = () => {
    if (!busy && !submissionGuardRef.current) onClose()
  }

  const loadOrderItems = async (order: ReturnOrder) => {
    setLoading(true)
    setError('')
    setSelectedOrder(order)
    setLines([])
    setQuantities({})
    setOutcome(null)
    try {
      if (['cancelled', 'canceled', 'void', 'voided'].includes(order.status.toLowerCase())) {
        throw new Error('Cancelled or voided orders cannot be returned.')
      }
      const returnableLines = await loadReturnableOrderLines(order.id)
      setLines(returnableLines)
      setQuantities({})
    } catch (loadFailure) {
      setError(describeCashierError(loadFailure))
    } finally {
      setLoading(false)
    }
  }

  const searchOrders = async (event?: FormEvent<HTMLFormElement>, scannedValue?: string) => {
    event?.preventDefault()
    if (loading || busy || attemptLocked) return
    const raw = (scannedValue ?? search).trim()
    const normalized = raw.replace(/^#/, '')
    if (!normalized) {
      setError('Enter an order or receipt number to search.')
      return
    }
    if (!supabase) {
      setError('The database connection is unavailable.')
      return
    }
    setLoading(true)
    setError('')
    setOrders([])
    setSelectedOrder(null)
    setLines([])
    setQuantities({})
    try {
      const columns = 'id,order_number,receipt_number,customer_name,created_at,status,subtotal_amount,shipping_fee,discount_amount,total_amount,payment_method'
      const legacyColumns = 'id,order_number,customer_name,created_at,status,subtotal_amount,shipping_fee,discount_amount,total_amount,payment_method'
      const matches: ReturnOrder[] = []
      const receiptResult = await supabase.from('orders').select(columns).eq('receipt_number', normalized).limit(10)
      if (receiptResult.error && !isMissingReceiptNumberColumn(receiptResult.error)) {
        throw new Error(`Could not search receipt numbers: ${describeCashierError(receiptResult.error)}`)
      }
      if (!receiptResult.error) {
        for (const value of receiptResult.data ?? []) {
          const row = value as unknown as Record<string, unknown>
          if (typeof row.id === 'string' && typeof row.order_number === 'string') {
            matches.push({
              id: row.id,
              order_number: row.order_number,
              receipt_number: typeof row.receipt_number === 'string' ? row.receipt_number : null,
              customer_name: typeof row.customer_name === 'string' ? row.customer_name : null,
              created_at: String(row.created_at ?? ''),
              status: String(row.status ?? ''),
              subtotal_amount: Number(row.subtotal_amount ?? 0),
              shipping_fee: Number(row.shipping_fee ?? 0),
              discount_amount: Number(row.discount_amount ?? 0),
              total_amount: Number(row.total_amount ?? 0),
              payment_method: String(row.payment_method ?? ''),
            })
          }
        }
      }

      const orderCandidates = [...new Set([raw, raw.startsWith('#') ? raw : `#${normalized}`])]
      for (const candidate of orderCandidates) {
        const result = await supabase.from('orders').select(receiptResult.error ? legacyColumns : columns).eq('order_number', candidate).limit(10)
        if (result.error) throw new Error(`Could not search order numbers: ${describeCashierError(result.error)}`)
        for (const value of result.data ?? []) {
          const row = value as unknown as Record<string, unknown>
          if (typeof row.id === 'string' && typeof row.order_number === 'string') {
            matches.push({
              id: row.id,
              order_number: row.order_number,
              receipt_number: typeof row.receipt_number === 'string' ? row.receipt_number : null,
              customer_name: typeof row.customer_name === 'string' ? row.customer_name : null,
              created_at: String(row.created_at ?? ''),
              status: String(row.status ?? ''),
              subtotal_amount: Number(row.subtotal_amount ?? 0),
              shipping_fee: Number(row.shipping_fee ?? 0),
              discount_amount: Number(row.discount_amount ?? 0),
              total_amount: Number(row.total_amount ?? 0),
              payment_method: String(row.payment_method ?? ''),
            })
          }
        }
      }
      const uniqueMatches = [...new Map(matches.map(order => [order.id, order])).values()]
      setOrders(uniqueMatches)
      if (!uniqueMatches.length) setError('No saved order matches that exact order or receipt number.')
      else if (scannedValue && uniqueMatches.length === 1) await loadOrderItems(uniqueMatches[0])
    } catch (searchFailure) {
      setError(`Could not search saved orders: ${describeCashierError(searchFailure)}`)
    } finally {
      setLoading(false)
    }
  }

  const selectOrder = async (order: ReturnOrder) => {
    if (loading || busy || attemptLocked) return
    await loadOrderItems(order)
  }

  const requestScanCamera = () => {
    const requestId = ++cameraRequestRef.current
    setScanCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanCameraError('Camera access is not available in this browser. Use a secure HTTPS connection or a hardware scanner. / الكاميرا غير متاحة في هذا المتصفح. استخدم اتصال HTTPS أو ماسحًا خارجيًا.')
      return
    }
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(stream => {
      if (requestId !== cameraRequestRef.current || !cameraOpenRef.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      setScanCameraStream(stream)
    }).catch(cameraFailure => {
      if (requestId === cameraRequestRef.current && cameraOpenRef.current) {
        setScanCameraStream(null)
        setScanCameraError(cameraAccessError(cameraFailure))
      }
    })
  }

  const openScanCamera = () => {
    cameraOpenRef.current = true
    setScanCameraOpen(true)
    setScanCameraStream(null)
    requestScanCamera()
  }

  const closeScanCamera = () => {
    cameraOpenRef.current = false
    cameraRequestRef.current++
    setScanCameraOpen(false)
    setScanCameraStream(null)
  }

  const handleScannedOrder = (orderNumber: string) => {
    setSearch(orderNumber)
    closeScanCamera()
    void searchOrders(undefined, orderNumber)
  }

  const changeQuantity = (line: ReturnableOrderLine, value: string) => {
    const requested = value === '' ? 0 : Number(value)
    if (!Number.isFinite(requested)) return
    const quantity = Math.min(line.remainingQuantity, Math.max(0, Math.trunc(requested)))
    setQuantities(current => ({ ...current, [line.id]: quantity }))
  }
  const selectedLines = lines.filter(line => (quantities[line.id] ?? 0) > 0)
  const refundAmount = selectedOrder ? calculateReturnRefund(selectedOrder, lines, quantities) : 0

  const submitReturn = async () => {
    if (loading || busy || submissionGuardRef.current || outcome) return
    if (!supabase || !selectedOrder) {
      setError('Select a saved order before recording a return.')
      return
    }
    if (!selectedLines.length) {
      setError('Select at least one item and quantity to return.')
      return
    }
    if (!paymentMethods.some(method => method === refundMethod)) {
      setError('Select a supported refund method.')
      return
    }
    submissionGuardRef.current = true
    if (!attemptRef.current) {
      setBusy(true)
      setError('')
      try {
        const orderUuid = await resolveReturnOrderUuid(selectedOrder.order_number)
        const latestLines = await loadReturnableOrderLines(orderUuid)
        const latestById = new Map(latestLines.map(line => [line.id, line]))
        const unavailable = selectedLines.find(line => (quantities[line.id] ?? 0) > (latestById.get(line.id)?.remainingQuantity ?? 0))
        if (unavailable) {
          setLines(latestLines)
          setQuantities(current => Object.fromEntries(Object.entries(current).map(([id, quantity]) => {
            const latest = latestById.get(Number(id))
            return [id, Math.min(quantity, latest?.remainingQuantity ?? 0)]
          })))
          throw new Error(`${productNames.get(unavailable.productId) ?? `Product ${unavailable.productId}`} has fewer returnable units now. Review the refreshed quantities and try again.`)
        }
        const calculatedRefund = calculateReturnRefund(selectedOrder, latestLines, quantities)
        if (!Number.isFinite(calculatedRefund) || calculatedRefund > 9_999_999_999.99) {
          throw new Error('The calculated refund exceeds the supported amount for a return record.')
        }
        const attemptId = crypto.randomUUID()
        const returnNumber = `RET-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${attemptId.slice(0, 8).toUpperCase()}`
        const returnItems = latestLines.filter(line => (quantities[line.id] ?? 0) > 0).map(line => {
          const quantity = quantities[line.id] ?? 0
          const subtotal = Math.round(line.unitPrice * quantity * 100) / 100
          if (!Number.isFinite(subtotal) || subtotal > 9_999_999_999.99) {
            throw new Error('A returned item subtotal exceeds the supported amount for this return record.')
          }
          return {
            id: crypto.randomUUID(),
            return_id: attemptId,
            product_id: line.productId,
            order_item_id: line.id,
            quantity,
            unit_price: Math.round(line.unitPrice * 100) / 100,
            subtotal,
          }
        })
        validateReturnItemPayload(returnItems)
        attemptRef.current = {
          id: attemptId,
          returnNumber,
          orderId: orderUuid,
          refundAmount: calculatedRefund,
          refundMethod,
          reason: reason.trim() || null,
          restock,
          restocked: false,
          restockedItemIds: [],
          fullyReturned: latestLines.every(line => (quantities[line.id] ?? 0) === line.remainingQuantity),
          items: returnItems,
        }
        setAttemptLocked(true)
      } catch (validationFailure) {
        setError(`Could not confirm the latest returnable quantities: ${describeCashierError(validationFailure)}`)
        setBusy(false)
        submissionGuardRef.current = false
        return
      }
      setBusy(false)
    }

    const attempt = attemptRef.current
    if (!attempt) {
      setBusy(false)
      submissionGuardRef.current = false
      return
    }
    setBusy(true)
    setError('')
    let headerSaved = false
    let itemsSaved = false
    try {
      const readHeader = () => supabase.from('order_returns')
        .select('id,order_id,return_number')
        .eq('id', attempt.id)
        .maybeSingle()
      let { data: header, error: headerReadError } = await readHeader()
      if (headerReadError) throw new Error(`Could not check the return record: ${describeCashierError(headerReadError)}`)
      if (!header) {
        const { data: insertedHeader, error: insertHeaderError } = await supabase.from('order_returns')
          .insert({
            id: attempt.id,
            return_number: attempt.returnNumber,
            order_id: attempt.orderId,
            refund_amount: attempt.refundAmount,
            refund_method: attempt.refundMethod,
            reason: attempt.reason,
            restock_items: attempt.restock === true,
            created_by: user.email ?? user.id,
          })
          .select('id,order_id,return_number')
          .single()
        if (insertHeaderError) {
          const recovered = await readHeader()
          if (recovered.error) throw new Error(`The return record could not be confirmed after a save error: ${describeCashierError(insertHeaderError)} · ${describeCashierError(recovered.error)}`)
          if (!recovered.data) throw new Error(`Could not save the return record: ${describeCashierError(insertHeaderError)}`)
          header = recovered.data
        } else {
          header = insertedHeader
        }
      }
      if (!header || header.order_id !== attempt.orderId || header.return_number !== attempt.returnNumber) {
        throw new Error('The saved return ID belongs to a different return. Stop and ask an administrator to review it.')
      }
      headerSaved = true

      const readReturnItems = () => supabase.from('order_return_items')
        .select('id,product_id,order_item_id,quantity,unit_price,subtotal')
        .eq('return_id', attempt.id)
      const matchesAttemptItems = (rows: Array<Record<string, unknown>>) => {
        if (rows.length !== attempt.items.length) return false
        const rowsById = new Map(rows.map(row => [String(row.id), row]))
        return attempt.items.every(item => {
          const row = rowsById.get(item.id)
          return row &&
            Number(row.product_id) === item.product_id &&
            (item.order_item_id === null
              ? row.order_item_id === null
              : Number(row.order_item_id) === item.order_item_id) &&
            Number(row.quantity) === item.quantity &&
            Math.round(Number(row.unit_price) * 100) === Math.round(item.unit_price * 100) &&
            Math.round(Number(row.subtotal) * 100) === Math.round(item.subtotal * 100)
        })
      }
      let { data: savedItems, error: savedItemsReadError } = await readReturnItems()
      if (savedItemsReadError) throw new Error(`Could not verify return line items: ${describeCashierError(savedItemsReadError)}`)
      let insertItemsFailure: unknown = null
      if (!(savedItems ?? []).length) {
        const { error: insertItemsError } = await supabase.from('order_return_items').insert(attempt.items)
        if (insertItemsError) {
          insertItemsFailure = insertItemsError
          const recovered = await readReturnItems()
          if (recovered.error) throw new Error(`Return ${attempt.returnNumber} was saved, but its items could not be confirmed: ${describeReturnItemInsertError(insertItemsError, attempt.items)} · ${describeCashierError(recovered.error)}`)
          savedItems = recovered.data
          if (!(savedItems ?? []).length) throw new Error(`Return ${attempt.returnNumber} was saved, but no item rows were confirmed: ${describeReturnItemInsertError(insertItemsError, attempt.items)}`)
        } else {
          savedItems = attempt.items
        }
      }
      if (!matchesAttemptItems((savedItems ?? []) as Array<Record<string, unknown>>)) {
        const insertFailureDetail = insertItemsFailure
          ? ` Initial insert error: ${describeReturnItemInsertError(insertItemsFailure, attempt.items)}`
          : ''
        throw new Error(`Return ${attempt.returnNumber} has different or incomplete saved items.${insertFailureDetail} No stock was changed; ask an administrator to review it.`)
      }
      itemsSaved = true

      const restockErrors: string[] = []
      const restockWarnings: string[] = []
      console.info(`[cashier-pos] Return ${attempt.returnNumber} restock branch decision:`, {
        entered: attempt.restock,
        restock: attempt.restock,
        items: attempt.items.map(item => ({
          product_id: item.product_id,
          numericProductId: Number(item.product_id),
          quantity: item.quantity,
          restock: attempt.restock,
        })),
      })
      if (attempt.restock) {
        for (const item of attempt.items) {
          if (attempt.restockedItemIds.includes(item.id)) continue
          const productId = Number(item.product_id)
          const quantity = Number(item.quantity)
          const productName = Number.isSafeInteger(productId) && productId > 0
            ? productNames.get(productId) ?? `Product ${productId}`
            : 'Returned item'
          console.info(`[cashier-pos] Return ${attempt.returnNumber} restock item evaluation:`, {
            product_id: item.product_id,
            numericProductId: productId,
            quantity: item.quantity,
            restock: attempt.restock,
          })
          if (!Number.isSafeInteger(productId) || productId <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0) {
            const reasons = []
            if (!Number.isSafeInteger(productId) || productId <= 0) reasons.push('missing or invalid product ID')
            if (!Number.isSafeInteger(quantity) || quantity <= 0) reasons.push('quantity is missing, invalid, or not greater than zero')
            const warning = `${productName}: skipped because ${reasons.join(' and ')}; inventory was not updated.`
            console.warn(`[cashier-pos] Return ${attempt.returnNumber} restock item skipped:`, { product_id: item.product_id, numericProductId: productId, quantity: item.quantity, restock: attempt.restock, reason: warning })
            restockWarnings.push(warning)
            continue
          }
          try {
            const stock = await incrementReturnedProductStock(productId, quantity)
            attempt.restockedItemIds.push(item.id)
            const localStockBefore = products.find(product => product.id === productId)?.stock
            onStockUpdated(productId, stock)
            console.info(`[cashier-pos] Return ${attempt.returnNumber} local POS stock update:`, {
              product_id: item.product_id,
              numericProductId: productId,
              before: localStockBefore,
              after: stock,
            })
          } catch (restockFailure) {
            const detail = describeCashierError(restockFailure)
            console.error(`[cashier-pos] Return ${attempt.returnNumber} stock update failed for product ${productId}:`, restockFailure)
            restockErrors.push(`${productName}: ${detail}`)
          }
        }
        attempt.restocked = attempt.restockedItemIds.length === attempt.items.length
      } else {
        for (const item of attempt.items) {
          const productId = Number(item.product_id)
          const productName = Number.isSafeInteger(productId) && productId > 0
            ? productNames.get(productId) ?? `Product ${productId}`
            : 'Returned item'
          const warning = `${productName}: skipped because restock is disabled; inventory was not updated.`
          console.warn(`[cashier-pos] Return ${attempt.returnNumber} restock item skipped:`, {
            product_id: item.product_id,
            numericProductId: productId,
            quantity: item.quantity,
            restock: attempt.restock,
            reason: warning,
          })
          restockWarnings.push(warning)
        }
      }
      const returnStatus = attempt.fullyReturned ? 'Cancelled' : 'Partially Returned'
      {
        const { data: updatedOrder, error: orderStatusError } = await supabase.from('orders')
          .update({ status: returnStatus })
          .eq('id', attempt.orderId)
          .select('id,status')
          .maybeSingle()
        if (orderStatusError) throw new Error(`The return is saved and restocking is complete, but the order status could not be updated: ${describeCashierError(orderStatusError)}`)
        if (!updatedOrder || String(updatedOrder.status).toLowerCase() !== returnStatus.toLowerCase()) {
          throw new Error(`The return is saved and restocking is complete, but the order status could not be confirmed as ${returnStatus}.`)
        }
      }
      setOutcome({ returnNumber: attempt.returnNumber, orderStatus: returnStatus, restockErrors, restockWarnings })
      if (restockErrors.length) {
        toast.error(`Return ${attempt.returnNumber} is saved, but some inventory could not be restocked. Do not submit the return again.`, { position: 'top-center' })
      } else if (restockWarnings.length) {
        toast.warning(`Return ${attempt.returnNumber} is saved, but inventory was not updated for some items.`, { position: 'top-center' })
      } else {
        toast.success(`Return ${attempt.returnNumber} recorded successfully.`, { position: 'top-center' })
      }
    } catch (saveFailure) {
      const detail = describeCashierError(saveFailure)
      const message = attempt
        ? `Return ${attempt.returnNumber} could not be fully confirmed${headerSaved ? itemsSaved ? '; the return and items are saved' : '; its header may already be saved' : ''}. Retry only this same return attempt; do not start a duplicate. ${detail}`
        : `Return could not be recorded: ${detail}`
      console.error('[cashier-pos] Return submission failed:', saveFailure)
      setError(message)
      toast.error(message, { position: 'top-center' })
    } finally {
      setBusy(false)
      submissionGuardRef.current = false
    }
  }

  return (
    <div className="overlay cashier-return-overlay" onClick={close}>
      <section className="cashier-return-modal" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="cashier-return-title" onClick={event => event.stopPropagation()}>
        <header className="cashier-return-header">
          <div>
            <span className="eyebrow">TAJ MENNA / RETURNS</span>
            <h2 id="cashier-return-title">تسجيل مرتجع / Returns</h2>
            <p>ابحث عن طلب محفوظ، ثم اختر الأصناف والكميات المراد إرجاعها.</p>
          </div>
          <button type="button" className="modal-close" onClick={close} disabled={busy} aria-label="إغلاق"><X size={18}/></button>
        </header>

        <form className="cashier-return-search" onSubmit={event => void searchOrders(event)}>
          <div className="cashier-return-search-heading">
            <label htmlFor="cashier-return-order-search">رقم الطلب أو الإيصال</label>
            <button type="button" className="cashier-return-search-scan" onClick={openScanCamera} disabled={loading || busy || attemptLocked}>
              <Camera size={16}/> سكان
            </button>
          </div>
          <div>
            <input id="cashier-return-order-search" autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="مثال: POS-20270101-ABC123" disabled={loading || busy || attemptLocked}/>
            <button type="submit" className="dark-button" disabled={loading || busy || attemptLocked}>
              {loading ? <LoaderCircle className="receipt-upload-spinner" size={16}/> : <Search size={16}/>}
              بحث
            </button>
          </div>
        </form>

        {orders.length > 0 && !selectedOrder && (
          <div className="cashier-return-order-results" aria-label="نتائج البحث">
            {orders.map(order => (
              <button type="button" key={order.id} onClick={() => void selectOrder(order)} disabled={loading || attemptLocked}>
                <strong>{order.receipt_number || order.order_number}</strong>
                <span>{order.customer_name || '—'} · {order.status || '—'}</span>
                <small>{new Date(order.created_at).toLocaleString('ar-EG')} · {money(Number(order.total_amount || 0))}</small>
              </button>
            ))}
          </div>
        )}

        {selectedOrder && (
          <div className="cashier-return-order">
            <div className="cashier-return-order-heading">
              <div><strong>{selectedOrder.receipt_number || selectedOrder.order_number}</strong><span>{selectedOrder.customer_name || '—'} · {selectedOrder.status || '—'}</span></div>
              {!attemptLocked && <button type="button" className="light-button" onClick={() => { setSelectedOrder(null); setLines([]); setQuantities({}); setError('') }}>اختيار طلب آخر</button>}
            </div>
            {lines.length > 0 && (
              <>
                <div className="cashier-return-line-actions">
                  <button type="button" className="light-button" onClick={() => setQuantities(Object.fromEntries(lines.filter(line => line.remainingQuantity > 0).map(line => [line.id, line.remainingQuantity])))} disabled={loading || busy || attemptLocked}>إرجاع كل الكميات المتبقية</button>
                  <button type="button" className="light-button" onClick={() => setQuantities({})} disabled={loading || busy || attemptLocked}>مسح التحديد</button>
                </div>
                <div className="cashier-return-lines">
                  {lines.map(line => {
                    const quantity = quantities[line.id] ?? 0
                    const productName = productNames.get(line.productId) ?? `Product ${line.productId}`
                    const name = line.color ? `${productName} · ${line.color}` : productName
                    return (
                      <div className="cashier-return-line" key={line.id}>
                        <div><strong>{name}</strong><span>{money(line.unitPrice)} · تم إرجاع {line.quantity - line.remainingQuantity} من {line.quantity}</span></div>
                        <label>الكمية
                          <input type="number" min={0} max={line.remainingQuantity} step={1} value={quantity} onChange={event => changeQuantity(line, event.target.value)} disabled={loading || busy || attemptLocked || line.remainingQuantity === 0} aria-label={`كمية الإرجاع: ${name}`}/>
                        </label>
                      </div>
                    )
                  })}
                </div>
                {selectedLines.length > 0 && (
                  <div className="cashier-return-fields">
                    <label>طريقة رد المبلغ
                      <select value={refundMethod} onChange={event => setRefundMethod(event.target.value)} disabled={loading || busy || attemptLocked}>
                        {paymentMethods.map(method => <option key={method} value={method}>{method}</option>)}
                      </select>
                    </label>
                    <label>السبب (اختياري)
                      <textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={500} rows={2} disabled={loading || busy || attemptLocked}/>
                    </label>
                    <label className="cashier-return-restock">
                      <input type="checkbox" checked={restock} onChange={event => setRestock(event.target.checked)} disabled={loading || busy || attemptLocked}/>
                      إعادة الأصناف إلى المخزون
                    </label>
                    <div className="cashier-return-total"><span>إجمالي المبلغ المسترد</span><strong>{money(refundAmount)}</strong></div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {error && <p className="cashier-return-error" role="alert">{error}</p>}
        {outcome && (
          <div className={`cashier-return-result${outcome.restockErrors.length ? ' has-errors' : outcome.restockWarnings.length ? ' has-warnings' : ''}`} role={outcome.restockErrors.length || outcome.restockWarnings.length ? 'alert' : 'status'}>
            <strong>{outcome.orderStatus === 'Cancelled' ? 'تم إرجاع الطلب بالكامل وإلغاؤه' : 'تم تسجيل مرتجع جزئي'} · {outcome.returnNumber}</strong>
            {outcome.restockErrors.length > 0 && <p>تعذر تأكيد إعادة بعض الأصناف للمخزون. لا تسجل المرتجع مرة أخرى؛ اطلب مراجعة المخزون من المسؤول.</p>}
            {outcome.restockErrors.map(item => <small key={item}>{item}</small>)}
            {outcome.restockWarnings.length > 0 && <p>Inventory was not updated for these items:</p>}
            {outcome.restockWarnings.map(item => <small key={item}>{item}</small>)}
          </div>
        )}
        <footer className="cashier-return-footer">
          {outcome
            ? <button type="button" className="dark-button" onClick={close}>إغلاق</button>
            : <>
              <button type="button" className="dark-button" onClick={() => void submitReturn()} disabled={loading || busy || !selectedOrder || !selectedLines.length}>
                {busy ? <LoaderCircle className="receipt-upload-spinner" size={16}/> : null}
                {attemptLocked ? 'إعادة المحاولة الآمنة' : 'تسجيل المرتجع'}
              </button>
              <button type="button" className="light-button" onClick={close} disabled={busy}>إغلاق</button>
            </>}
        </footer>
      </section>
      {scanCameraOpen && (
        <BarcodeCamera
          stream={scanCameraStream}
          error={scanCameraError}
          onRetry={requestScanCamera}
          onScan={handleScannedOrder}
          onClose={closeScanCamera}
          formats={receiptScannerFormats}
          prompt="Hold the receipt barcode or QR code steady inside the camera frame. / ثبّت باركود أو رمز QR الإيصال داخل إطار الكاميرا."
        />
      )}
    </div>
  )
}
function isImgBBReceiptUrl(value: string) { try { const url = new URL(value); return url.protocol === 'https:' && (url.hostname === 'ibb.co' || url.hostname.endsWith('.ibb.co') || url.hostname === 'imgbb.com' || url.hostname.endsWith('.imgbb.com')) } catch { return false } }

type DetectedBarcode = { rawValue: string }
type BarcodeDetectorLike = { detect: (video: HTMLVideoElement) => Promise<DetectedBarcode[]> }
type BarcodeDetectorConstructor = {
  new (options: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats?: () => Promise<string[]>
}

function cameraAccessError(error: unknown) {
  const name = error instanceof Error ? error.name : ''
  const message = error instanceof Error ? error.message : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission denied|not allowed/i.test(message)) {
    return 'Camera permission is blocked. Allow Camera for this site in your browser settings (Safari: tap aA > Website Settings > Camera > Allow; iPhone: Settings > Safari > Camera), then retry. / إذن الكاميرا محظور. اسمح بالكاميرا لهذا الموقع من إعدادات المتصفح، ثم أعد المحاولة.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device. / لم يتم العثور على كاميرا في هذا الجهاز.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The camera is busy in another app. Close other camera apps and retry. / الكاميرا قيد الاستخدام في تطبيق آخر. أغلق التطبيقات الأخرى ثم أعد المحاولة.'
  }
  return `Camera access failed: ${message || 'Unknown error'}. Check this site’s camera permission and retry. / تعذر فتح الكاميرا. تحقق من إذن الكاميرا لهذا الموقع ثم أعد المحاولة.`
}

function BarcodeCamera({ stream, error, onRetry, onScan, onClose, formats = productScannerFormats, prompt = 'Hold a Code128 barcode steady inside the camera frame. / ثبّت الباركود داخل إطار الكاميرا.' }: { stream: MediaStream | null; error: string; onRetry: () => void; onScan: (barcode: string) => void; onClose: () => void; formats?: string[]; prompt?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onScanRef = useRef(onScan)
  const [scanError, setScanError] = useState('')
  const [previewReady, setPreviewReady] = useState(false)

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    if (!stream) return
    let stopped = false
    let timeoutId: number | undefined
    const video = videoRef.current
    if (!video) return
    setPreviewReady(false)
    setScanError('')
    video.srcObject = stream
    const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector
    let detectors: BarcodeDetectorLike[] = []
    const detect = async () => {
      if (stopped || !videoRef.current || !detectors.length) return
      try {
        for (const detector of detectors) {
          const result = await detector.detect(videoRef.current)
          const barcode = result.find(item => item.rawValue)?.rawValue
          if (barcode) {
            onScanRef.current(barcode)
            return
          }
        }
      } catch {
        setScanError('Could not read a barcode from the camera. Try a hardware scanner. / تعذرت قراءة الباركود. استخدم ماسحًا خارجيًا.')
        return
      }
      timeoutId = window.setTimeout(() => void detect(), 250)
    }
    void video.play().then(async () => {
      if (stopped) return
      if (!Detector) {
        setScanError('Live camera preview is available, but barcode detection is not supported in this browser. Use a hardware scanner. / معاينة الكاميرا متاحة، لكن قراءة الباركود غير مدعومة في هذا المتصفح. استخدم ماسحًا خارجيًا.')
        return
      }
      try {
        let supportedFormats: string[] | undefined
        try {
          supportedFormats = await Detector.getSupportedFormats?.()
        } catch {
          supportedFormats = undefined
        }
        const availableFormats = supportedFormats ? formats.filter(format => supportedFormats.includes(format)) : formats
        detectors = availableFormats.flatMap(format => {
          try {
            return [new Detector({ formats: [format] })]
          } catch {
            return []
          }
        })
      } catch {
        detectors = []
      }
      if (stopped) return
      if (!detectors.length) {
        setScanError('Barcode detection is not available for this camera. Use a hardware scanner or type the order number. / قراءة الباركود غير متاحة لهذه الكاميرا. استخدم ماسحًا خارجيًا أو أدخل رقم الطلب.')
        return
      }
      void detect()
    }).catch(() => {
      if (!stopped) setScanError('Could not start the camera preview. Check this site’s camera permission and retry. / تعذر تشغيل معاينة الكاميرا. تحقق من الإذن ثم أعد المحاولة.')
    })
    return () => {
      stopped = true
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      video.srcObject = null
      stream.getTracks().forEach(track => track.stop())
    }
  }, [stream, formats])

  return <div className="overlay barcode-camera-overlay" onClick={onClose}><section className="barcode-camera-modal" role="dialog" aria-modal="true" aria-labelledby="barcode-camera-title" onClick={event => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">CASHIER SCANNER</span><h2 id="barcode-camera-title">Scan with camera</h2></div><button type="button" onClick={onClose} aria-label="Close camera scanner"><X/></button></div><div className="barcode-camera-preview">{stream ? <><video ref={videoRef} autoPlay muted playsInline aria-label="Camera barcode preview" onCanPlay={() => setPreviewReady(true)} onLoadedData={() => setPreviewReady(true)}/>{!previewReady && <div className="barcode-camera-placeholder" aria-live="polite">Starting camera… / جارٍ تشغيل الكاميرا…</div>}</> : <div className="barcode-camera-placeholder" aria-live="polite">{error ? 'Camera unavailable / الكاميرا غير متاحة' : 'Requesting camera access… / جارٍ طلب إذن الكاميرا…'}</div>}</div>{error && <p className="form-error" role="alert">{error}</p>}{scanError && <p className="form-error" role="alert">{scanError}</p>}{error && <button type="button" className="dark-button barcode-camera-retry" onClick={onRetry}>Try Again / Retry Camera — أعد المحاولة</button>}<p>{prompt}</p></section></div>
}

function ReceiptBarcode({ value }: { value: string }) {
  const barcodeRef = useRef<SVGSVGElement>(null)

  useLayoutEffect(() => {
    if (barcodeRef.current) {
      JsBarcode(barcodeRef.current, value, { format: 'CODE128', displayValue: false, height: 40, margin: 0, width: 1.2, background: '#ffffff', lineColor: '#000000' })
    }
  }, [value])

  return (
    <div className="cashier-receipt-barcode" aria-label={`Receipt barcode ${value}`}>
      <svg ref={barcodeRef} role="img" aria-label={`Barcode for order ${value}`}/>
      <span>{value}</span>
    </div>
  )
}

function CashierPOSCore({ user, products, onSignOut: signOut, onOpenReport, reportLoading }: { user: StaffUser; products: PosProduct[]; onSignOut: () => void; onOpenReport: () => void; reportLoading: boolean }) {
  const { isArabic } = useLanguage()
  const tx = (en: string, ar: string) => isArabic ? ar : en
  const [staffEmployee, setStaffEmployee] = useState<any>(null)
  const [staffShift, setStaffShift] = useState<any>(null)
  const [staffAttendance, setStaffAttendance] = useState<any>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [staffLeaves, setStaffLeaves] = useState<any[]>([])
  const [pinKioskOpen, setPinKioskOpen] = useState(false)
  const [myOtp, setMyOtp] = useState(''); const [otpSeconds, setOtpSeconds] = useState(0)
  const [leaveDraft, setLeaveDraft] = useState({ leave_type: 'annual', start_date: new Date().toISOString().slice(0, 10), end_date: new Date().toISOString().slice(0, 10), reason: '' })
  const staffDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date())
  const loadStaffSelf = async () => {
    if (!supabase) return
    const employeeResult = await supabase.from('staff_employees').select('*').eq('user_id', user.id).maybeSingle()
    if (!employeeResult.data) return
    setStaffEmployee(employeeResult.data)
    if (employeeResult.data.shift_id) { const shiftResult = await supabase.from('staff_shifts').select('*').eq('id', employeeResult.data.shift_id).maybeSingle(); setStaffShift(shiftResult.data) }
    const attendanceResult = await supabase.from('staff_attendance').select('*').eq('employee_id', employeeResult.data.id).eq('work_date', staffDate).maybeSingle(); setStaffAttendance(attendanceResult.data)
    const leavesResult = await supabase.from('staff_leaves').select('*').eq('employee_id', employeeResult.data.id).order('created_at', { ascending: false }).limit(20); setStaffLeaves(leavesResult.data ?? [])
  }
  useEffect(() => { void loadStaffSelf() }, [user.id])
  useEffect(() => { let timer: number | undefined; const loadOtp = async () => { const session = await supabase?.auth.getSession(); const response = await fetch('/api/staff/my-otp', { headers: { Authorization: `Bearer ${session?.data.session?.access_token ?? ''}` } }); if (!response.ok) return; const value = await response.json() as { code: string; expiresInSeconds: number }; setMyOtp(value.code); setOtpSeconds(value.expiresInSeconds); timer = window.setTimeout(() => void loadOtp(), value.expiresInSeconds * 1000) }; if (staffEmployee) void loadOtp(); return () => { if (timer) window.clearTimeout(timer) } }, [staffEmployee])
  useEffect(() => { if (!myOtp) return; const timer = window.setInterval(() => setOtpSeconds(value => value <= 1 ? 0 : value - 1), 1000); return () => window.clearInterval(timer) }, [myOtp])
  const staffCheck = async (checkout = false) => {
    if (!supabase || !staffEmployee) return
    const now = new Date(); const checkIn = staffAttendance?.check_in_at ? new Date(staffAttendance.check_in_at) : now
    const worked = checkout ? Math.max(0, Math.round((now.getTime() - checkIn.getTime()) / 60000)) : 0
    const shiftStart = staffShift ? new Date(`${staffDate}T${String(staffShift.start_time).slice(0, 8)}`) : now
    const late = checkout ? Number(staffAttendance?.late_minutes ?? 0) : Math.max(0, Math.round((now.getTime() - shiftStart.getTime()) / 60000) - Number(staffShift?.grace_minutes ?? 0))
    const shiftMinutes = Number(staffEmployee.shift_hours_per_day ?? staffShift?.shift_hours ?? 8) * 60
    await supabase.from('staff_attendance').upsert({ store_id: 'default', employee_id: staffEmployee.id, shift_id: staffEmployee.shift_id, work_date: staffDate, status: late > 0 ? 'late' : 'present', check_in_at: checkIn.toISOString(), check_out_at: checkout ? now.toISOString() : null, worked_minutes: worked, late_minutes: late, overtime_minutes: Math.max(0, worked - shiftMinutes) }, { onConflict: 'employee_id,work_date' })
    void loadStaffSelf()
  }
  const [posProducts, setPosProducts] = useState(products)
  const productPropStocksRef = useRef(new Map(products.map(product => [product.id, product.stock])))
  const [returnsOpen, setReturnsOpen] = useState(false)
  const [pendingStock, setPendingStock] = useState<PendingStockReconciliation | null>(null)
  const [stockRefreshLoading, setStockRefreshLoading] = useState(false)
  const [stockRecoveryBlocked, setStockRecoveryBlocked] = useState(false)
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('All'); const [cart, setCart] = useState<CartLine[]>([]); const [payment, setPayment] = useState('Cash'); const [notes, setNotes] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [receipt, setReceipt] = useState<Receipt | null>(null); const [scannerCode, setScannerCode] = useState(''); const [scannerFeedback, setScannerFeedback] = useState(''); const [cameraOpen, setCameraOpen] = useState(false); const [cameraStream, setCameraStream] = useState<MediaStream | null>(null); const [cameraError, setCameraError] = useState(''); const [proofFile, setProofFile] = useState<File | null>(null); const [proofPreview, setProofPreview] = useState(''); const [proofUrl, setProofUrl] = useState(''); const [proofUploading, setProofUploading] = useState(false); const [proofError, setProofError] = useState(''); const proofInputRef = useRef<HTMLInputElement>(null); const cameraRequestRef = useRef(0); const cameraOpenRef = useRef(false); const scanInputRef = useRef<HTMLInputElement>(null)
  const draftKey = `tajmenna-pos-draft:${user.id}`
  const pendingStockKey = `tajmenna-pos-pending-stock:${user.id}`
  const draftHydratedRef = useRef(false)
  const draftHydratingRef = useRef(true)
  const clearDraft = () => { try { window.localStorage.removeItem(draftKey) } catch { /* Storage may be unavailable. */ } }
  const handleSignOut = () => { clearDraft(); signOut() }
  const onSignOut = handleSignOut
  const savePendingStock = (pending: PendingStockReconciliation | null) => {
    try {
      if (pending) window.localStorage.setItem(pendingStockKey, JSON.stringify(pending))
      else window.localStorage.removeItem(pendingStockKey)
    } catch (storageError) {
      console.error('[cashier-pos] Pending stock reconciliation could not be persisted:', storageError)
      toast.error('The sale is saved, but its stock-reconciliation status could not be saved in this browser. Keep this page open until inventory is refreshed.', { position: 'top-center' })
    }
  }
  const updateLocalStock = (id: number, stock: number) => {
    setPosProducts(current => current.map(product => product.id === id ? { ...product, stock } : product))
    setCart(current => current.map(line => line.id === id ? { ...line, stock } : line))
  }
  useEffect(() => {
    const previousStocks = productPropStocksRef.current
    productPropStocksRef.current = new Map(products.map(product => [product.id, product.stock]))
    setPosProducts(current => {
      const currentById = new Map(current.map(product => [product.id, product]))
      return products.map(product => {
        const existing = currentById.get(product.id)
        const stockChangedUpstream = previousStocks.has(product.id) && previousStocks.get(product.id) !== product.stock
        return { ...product, stock: !existing || stockChangedUpstream ? product.stock : existing.stock }
      })
    })
  }, [products])
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(pendingStockKey)
      if (!raw) return
      const pending: unknown = JSON.parse(raw)
      if (!isPendingStockReconciliation(pending)) {
        setStockRecoveryBlocked(true)
        draftHydratedRef.current = true
        draftHydratingRef.current = false
        clearDraft()
        setCart([])
        setError('A saved sale needs stock reconciliation, but its local recovery data is invalid. Do not retry the sale; verify the receipt in the order list.')
        return
      }
      draftHydratedRef.current = true
      draftHydratingRef.current = false
      clearDraft()
      setCart([])
      setNotes('')
      setProofFile(null)
      setProofPreview('')
      setProofUrl('')
      if (!pending.lines.length) {
        window.localStorage.removeItem(pendingStockKey)
        setReceipt(pending.receipt)
        return
      }
      setPendingStock(pending)
    } catch (pendingError) {
      console.error('[cashier-pos] Pending stock reconciliation could not be loaded:', pendingError)
      setStockRecoveryBlocked(true)
      draftHydratedRef.current = true
      draftHydratingRef.current = false
      clearDraft()
      setCart([])
      setError('A saved sale needs stock reconciliation, but its local recovery data could not be loaded. Do not retry the sale; verify the receipt in the order list.')
    }
  }, [pendingStockKey])
  useEffect(() => {
    if (draftHydratedRef.current || !posProducts.length) return
    draftHydratedRef.current = true
    try {
      const raw = window.localStorage.getItem(draftKey)
      if (!raw) return
      const draft = JSON.parse(raw) as Partial<PosDraft>
      const restoredCart = Array.isArray(draft.cart) ? draft.cart.flatMap(item => {
        const product = posProducts.find(candidate => candidate.id === item.id)
        const quantity = typeof item.quantity === 'number' && Number.isInteger(item.quantity) ? Math.min(Math.max(item.quantity, 0), product?.stock ?? 0) : 0
        return product && quantity > 0 ? [{ ...product, quantity }] : []
      }) : []
      setCart(mergeCartLines(restoredCart))
      if (draft.payment === 'Cash' || draft.payment === 'InstaPay' || draft.payment === 'Card' || draft.payment === 'Wallet') setPayment(draft.payment)
      if (typeof draft.notes === 'string') setNotes(draft.notes)
      if (typeof draft.proofUrl === 'string' && isImgBBReceiptUrl(draft.proofUrl)) { setProofUrl(draft.proofUrl); setProofPreview(draft.proofUrl) }
    } catch { clearDraft() }
  }, [draftKey, posProducts])
  useEffect(() => {
    if (!draftHydratedRef.current) return
    if (draftHydratingRef.current) { draftHydratingRef.current = false; return }
    try { const draft: PosDraft = { cart: cart.map(line => ({ id: line.id, quantity: line.quantity })), payment, notes, proofUrl }; if (draft.cart.length || payment !== 'Cash' || notes || proofUrl) window.localStorage.setItem(draftKey, JSON.stringify(draft)); else clearDraft() } catch { /* Storage may be unavailable or full. */ }
  }, [cart, payment, notes, proofUrl, draftKey])
  useEffect(() => () => {
    cameraOpenRef.current = false
    cameraRequestRef.current++
  }, [])
  const requestCamera = () => {
    const requestId = ++cameraRequestRef.current
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not available in this browser. Use a secure HTTPS connection or a hardware scanner. / الكاميرا غير متاحة في هذا المتصفح. استخدم اتصال HTTPS أو ماسحًا خارجيًا.')
      return
    }
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(stream => {
      if (requestId !== cameraRequestRef.current || !cameraOpenRef.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      setCameraStream(stream)
    }).catch(cameraFailure => {
      if (requestId === cameraRequestRef.current && cameraOpenRef.current) {
        setCameraStream(null)
        setCameraError(cameraAccessError(cameraFailure))
      }
    })
  }
  const openCamera = () => {
    cameraOpenRef.current = true
    setCameraOpen(true)
    setCameraStream(null)
    requestCamera()
  }
  const closeCamera = () => {
    cameraOpenRef.current = false
    cameraRequestRef.current++
    setCameraOpen(false)
    setCameraStream(null)
  }
  useEffect(() => {
    if (!receipt) return
    document.documentElement.dataset.cashierReceipt = 'true'
    document.body.dataset.cashierReceipt = 'true'
    return () => {
      delete document.documentElement.dataset.cashierReceipt
      delete document.body.dataset.cashierReceipt
    }
  }, [receipt])
  useEffect(() => {
    if (!receipt && !cameraOpen && !returnsOpen) scanInputRef.current?.focus()
  }, [receipt, cameraOpen, returnsOpen])
  const categories = useMemo(() => ['All', ...new Set(posProducts.map(product => product.category).filter(Boolean))], [posProducts])
  const visible = posProducts.filter(product => product.stock > 0 && (category === 'All' || product.category === category) && `${product.name} ${product.category}`.toLowerCase().includes(query.toLowerCase()))
  const total = cart.reduce((sum, line) => sum + line.price * line.quantity, 0)
  const add = (product: PosProduct) => {
    if (busy) return false
    if (pendingStock || stockRecoveryBlocked) {
      toast.error(pendingStock
        ? `Reconcile inventory for sale ${pendingStock.receipt.number} before starting another sale.`
        : 'A saved sale needs review. Verify its order before starting another sale.', { position: 'top-center' })
      return false
    }
    const line = cart.find(item => item.id === product.id)
    if (product.stock <= 0 || (line && line.quantity >= product.stock)) { toast.error(`${product.name} is at its available stock limit.`); return false }
    setCart(current => { const currentLine = current.find(item => item.id === product.id); if (currentLine) return current.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item); return [...current, { ...product, quantity: 1 }] })
    toast.success(`${product.name} added to cart`)
    return true
  }
  const scanBarcode = (rawBarcode: string) => {
    const barcode = rawBarcode.trim().toLocaleUpperCase()
    if (!barcode) return
    if (busy) return
    if (pendingStock || stockRecoveryBlocked) {
      toast.error(pendingStock
        ? `Reconcile inventory for sale ${pendingStock.receipt.number} before scanning another sale.`
        : 'A saved sale needs review. Verify its order before scanning another sale.', { position: 'top-center' })
      return
    }
    const product = posProducts.find(item => item.barcode.trim().toLocaleUpperCase() === barcode)
    if (!product) {
      setScannerFeedback(`No product found for barcode ${barcode}.`); toast.error(`No product found for barcode ${barcode}.`)
      setScannerCode('')
      scanInputRef.current?.focus()
      return
    }
    const line = cart.find(item => item.id === product.id)
    if (product.stock <= 0 || (line && line.quantity >= product.stock)) {
      setScannerFeedback(`${product.name} is at its available stock limit (${product.stock}).`); toast.error(`${product.name} is at its available stock limit.`)
    } else {
      add(product)
      setScannerFeedback(`Added ${product.name} to the cart.`)
    }
    setScannerCode('')
    scanInputRef.current?.focus()
  }
  const submitScan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    scanBarcode(scannerCode)
  }
  const handleProofFile = async (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) { setProofFile(null); setProofUrl(''); setProofPreview(''); setProofError('Choose a JPG, PNG, or WEBP image up to 4 MB.'); return }
    setProofFile(file); setProofPreview(URL.createObjectURL(file)); setProofUrl(''); setProofError(''); setProofUploading(true)
    const formData = new FormData(); formData.append('image', file)
    try { const response = await fetch('/api/upload-receipt', { method: 'POST', body: formData }); const payload = await response.json() as { data?: { url?: unknown }; error?: unknown }; const uploadedUrl = typeof payload.data?.url === 'string' ? payload.data.url : ''; if (!response.ok || !isImgBBReceiptUrl(uploadedUrl)) throw new Error(typeof payload.error === 'string' ? payload.error : 'The payment proof could not be uploaded. Please try again.'); setProofUrl(uploadedUrl); toast.success('Payment proof uploaded successfully') } catch (uploadError) { const message = uploadError instanceof Error ? uploadError.message : 'The payment proof could not be uploaded. Please try again.'; setProofUrl(''); setProofError(message); toast.error(message) } finally { setProofUploading(false) }
  }
  const removeProof = () => { setProofFile(null); setProofUrl(''); setProofPreview(''); setProofError(''); if (proofInputRef.current) proofInputRef.current.value = '' }
  const change = (id: number, quantity: number) => setCart(current => current.flatMap(line => line.id === id ? quantity > 0 ? [{ ...line, quantity: Math.min(quantity, line.stock) }] : [] : [line]))
  const decrementStock = async (line: PendingStockLine) => {
    if (!supabase) throw new Error('The database connection is unavailable.')
    let expectedStock = line.stock
    for (let attempt = 0; attempt < 3; attempt++) {
      if (expectedStock < line.quantity) {
        throw new Error(`Only ${expectedStock} ${line.name} remain for this saved sale; inventory was not decremented.`)
      }
      const { data: updatedProduct, error: stockError } = await supabase
        .from('products')
        .update({ stock: expectedStock - line.quantity })
        .eq('id', line.id)
        .eq('stock', expectedStock)
        .select('stock')
        .maybeSingle()
      if (stockError) throw new Error(describeCashierError(stockError))
      if (updatedProduct) { const stockAfter = Number(updatedProduct.stock); logInventoryMovement({ product_id: line.id, product_title: line.name, change_amount: -line.quantity, stock_before: expectedStock, stock_after: stockAfter, reason: 'pos_sale' }); return stockAfter }

      const { data: latestProduct, error: readError } = await supabase
        .from('products')
        .select('stock')
        .eq('id', line.id)
        .maybeSingle()
      if (readError) throw new Error(describeCashierError(readError))
      if (!latestProduct) throw new Error(`Could not find ${line.name} while reconciling inventory.`)
      const latestStock = Number(latestProduct.stock)
      if (!Number.isSafeInteger(latestStock) || latestStock < 0) throw new Error(`The current stock value for ${line.name} is invalid.`)
      if (latestStock < line.quantity) {
        throw new Error(`Only ${latestStock} ${line.name} remain for this saved sale; inventory was not decremented.`)
      }
      if (latestStock === expectedStock) {
        throw new Error(`The stock value for ${line.name} did not change, but the database did not confirm the update. Verify POS inventory update access before retrying.`)
      }
      expectedStock = latestStock
    }
    throw new Error(`Stock for ${line.name} kept changing. Refresh stock to safely reconcile this saved sale.`)
  }
  const refreshStockAndReconcile = async () => {
    if (!pendingStock || stockRefreshLoading || busy) return
    if (!supabase) {
      const message = 'Could not refresh inventory because the database connection is unavailable.'
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }
    setStockRefreshLoading(true)
    setError('')
    try {
      const productIds = [...new Set([...posProducts.map(product => product.id), ...pendingStock.lines.map(line => line.id)])]
      const { data, error: refreshError } = await supabase.from('products').select('id,stock').in('id', productIds)
      if (refreshError) throw new Error(`Could not refresh product stock: ${describeCashierError(refreshError)}`)
      const latestStocks = new Map<number, number>()
      for (const product of data ?? []) {
        const id = Number(product.id)
        const stock = Number(product.stock)
        if (Number.isSafeInteger(id) && Number.isSafeInteger(stock) && stock >= 0) latestStocks.set(id, stock)
      }
      setPosProducts(current => current.map(product => ({ ...product, stock: latestStocks.get(product.id) ?? product.stock })))
      setCart(current => current.map(line => ({ ...line, stock: latestStocks.get(line.id) ?? line.stock })))

      const missingPendingStock = pendingStock.lines.find(line => !latestStocks.has(line.id))
      if (missingPendingStock) throw new Error(`Could not refresh stock for ${missingPendingStock.name}. Confirm the product is still available to this cashier.`)
      let remainingLines = [...pendingStock.lines]
      for (const line of pendingStock.lines) {
        const stock = latestStocks.get(line.id)
        if (stock === undefined) throw new Error(`Could not refresh stock for ${line.name}.`)
        const updatedStock = await decrementStock({ ...line, stock })
        updateLocalStock(line.id, updatedStock)
        remainingLines = remainingLines.filter(remainingLine => remainingLine.id !== line.id)
        const nextPending = { ...pendingStock, lines: remainingLines }
        savePendingStock(nextPending)
        setPendingStock(nextPending)
      }

      savePendingStock(null)
      setPendingStock(null)
      setReceipt(pendingStock.receipt)
      toast.success(`Inventory reconciled for sale ${pendingStock.receipt.number}.`)
    } catch (refreshFailure) {
      const message = `Sale ${pendingStock.receipt.number} is already saved. Inventory refresh/reconciliation failed: ${describeCashierError(refreshFailure)}`
      console.error('[cashier-pos] Stock reconciliation failed:', refreshFailure)
      setError(message)
      toast.error(message, { position: 'top-center' })
    } finally {
      setStockRefreshLoading(false)
    }
  }
  const complete = async () => {
    if (busy) return
    if (pendingStock || stockRecoveryBlocked) {
      const message = pendingStock
        ? `Reconcile inventory for saved sale ${pendingStock.receipt.number} before starting another sale.`
        : 'A saved sale needs review. Verify its order before starting another sale.'
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }
    if (!supabase) {
      const message = 'Sale could not start because the database connection is unavailable. Check the Supabase connection and retry.'
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }
    if (!cart.length) {
      const message = 'Add at least one product before completing the sale.'
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }

    let saleLines = mergeCartLines(cart)
    const invalidLine = saleLines.find(line =>
      !Number.isSafeInteger(line.id) ||
      line.id <= 0 ||
      !Number.isSafeInteger(line.quantity) ||
      line.quantity <= 0 ||
      !Number.isSafeInteger(line.stock) ||
      line.stock < 0 ||
      !Number.isFinite(line.price) ||
      line.price < 0 ||
      line.price > 9_999_999_999.99,
    )
    if (invalidLine) {
      const message = `${invalidLine.name || 'A cart item'} has invalid price, quantity, or stock data. Refresh products and check the cart before retrying.`
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }
    if (!paymentMethods.some(method => method === payment)) {
      const message = 'Select a supported payment method before completing the sale.'
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }
    if (payment !== 'Cash' && (proofUploading || !isImgBBReceiptUrl(proofUrl))) {
      const message = 'Upload a valid ImgBB payment proof and wait for it to finish before completing the sale.'
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }

    const saleTotal = saleLines.reduce((sum, line) => sum + Math.round(line.price * 100) * line.quantity, 0) / 100
    if (!Number.isFinite(saleTotal) || saleTotal > 9_999_999_999.99) {
      const message = 'The sale total is invalid. Check the cart prices and retry.'
      setError(message)
      toast.error(message, { position: 'top-center' })
      return
    }

    setBusy(true)
    setError('')
    const id = crypto.randomUUID()
    const receiptNumber = `POS-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${id.slice(0, 6).toUpperCase()}`
    const createdAt = new Date().toISOString()
    let orderSaved = false
    let itemsSaved = false
    try {
      const { data: settings } = await supabase.from('store_settings').select('pos_enabled,pos_store_label,pos_receipt_footer').eq('id', 1).maybeSingle()
      if (settings?.pos_enabled === false) throw new Error('Cashier POS is currently disabled by an administrator.')
      const { data: stockRows, error: stockReadError } = await supabase
        .from('products')
        .select('id,stock')
        .in('id', saleLines.map(line => line.id))
      if (stockReadError) throw new Error(`Could not verify current product stock: ${describeCashierError(stockReadError)}`)
      const latestStocks = new Map<number, number>((stockRows ?? []).map((row: { id: number | string; stock: number | string }) => [Number(row.id), Number(row.stock)]))
      saleLines = saleLines.map(line => {
        const stock = latestStocks.get(line.id)
        if (stock === undefined || !Number.isSafeInteger(stock) || stock < 0) throw new Error(`Could not verify a valid current stock value for ${line.name}.`)
        return { ...line, stock }
      })
      setPosProducts(current => current.map(product => ({ ...product, stock: latestStocks.get(product.id) ?? product.stock })))
      setCart(current => current.map(line => ({ ...line, stock: latestStocks.get(line.id) ?? line.stock })))
      const unavailableLine = saleLines.find(line => line.stock < line.quantity)
      if (unavailableLine) throw new Error(`Only ${unavailableLine.stock} ${unavailableLine.name} remain. The sale was not submitted; adjust the cart and retry.`)

      const orderPayload = {
        id,
        order_number: `#${receiptNumber}`,
        customer_name: 'In-store customer',
        customer_email: user.email ?? null,
        customer_phone: 'POS',
        delivery_address: 'In-store sale',
        city: 'In-store',
        notes: notes.trim() || null,
        subtotal_amount: saleTotal,
        shipping_fee: 0,
        total_amount: saleTotal,
        payment_method: payment,
        ...(payment !== 'Cash' ? { payment_receipt_url: proofUrl } : {}),
        status: 'Delivered',
        order_source: 'pos',
        cashier_id: user.id,
        cashier_email: user.email ?? null,
        receipt_number: receiptNumber,
      }
      const { error: orderError } = await supabase.from('orders').insert(orderPayload)
      if (orderError) throw new Error(`Could not save the sale record: ${describeCashierError(orderError)}`)
      orderSaved = true

      const itemPayload = saleLines.map(line => ({
        order_id: id,
        product_id: line.id,
        quantity: line.quantity,
        unit_price: Math.round(line.price * 100) / 100,
        color: '',
      }))
      const { error: itemError } = await supabase.from('order_items').insert(itemPayload)
      if (itemError) throw new Error(`The sale record was saved, but its items could not be saved: ${describeCashierError(itemError)}`)
      itemsSaved = true

      const savedReceipt: Receipt = {
        number: receiptNumber,
        createdAt,
        lines: saleLines,
        total: saleTotal,
        payment,
        cashierEmail: user.email ?? '',
        storeLabel: settings?.pos_store_label || 'Taj Menna',
        footer: settings?.pos_receipt_footer || 'Thank you for shopping with Taj Menna.',
        notes: notes.trim(),
      }
      let remainingLines: PendingStockLine[] = saleLines.map(({ id: productId, name, quantity, stock }) => ({ id: productId, name, quantity, stock }))
      const initialPending = { receipt: savedReceipt, lines: remainingLines }
      savePendingStock(initialPending)
      setPendingStock(initialPending)
      clearDraft()
      setCart([])
      setNotes('')
      removeProof()

      for (const line of saleLines) {
        const stock = await decrementStock(line)
        updateLocalStock(line.id, stock)
        remainingLines = remainingLines.filter(remainingLine => remainingLine.id !== line.id)
        const nextPending = { receipt: savedReceipt, lines: remainingLines }
        savePendingStock(nextPending)
        setPendingStock(nextPending)
      }

      savePendingStock({ receipt: savedReceipt, lines: [] })
      savePendingStock(null)
      setPendingStock(null)
      toast.success(`Sale ${receiptNumber} completed successfully`)
      setReceipt(savedReceipt)
    } catch (saveError) {
      const detail = describeCashierError(saveError)
      const message = itemsSaved
        ? `Sale ${receiptNumber} and its items are saved. Do not resubmit it; use Refresh stock to reconcile inventory. ${detail}`
        : orderSaved
          ? `Sale ${receiptNumber} was only partially saved. Do not retry it; verify the order and stock before continuing. ${detail}`
        : `Sale was not completed: ${detail}`
      console.error('[cashier-pos] Sale completion failed:', saveError)
      setError(message)
      toast.error(message, { position: 'top-center' })
    } finally {
      setBusy(false)
    }
  }
  if (receipt) return (
    <section className="cashier-pos cashier-receipt pos-receipt-print" data-print-receipt>
      <article className="cashier-receipt-card">
        <header className="cashier-receipt-brand receipt-header">
          <strong>{receipt.storeLabel}</strong>
          <span>In-store sale</span>
          <small>Receipt {receipt.number}</small>
          <small>{new Date(receipt.createdAt).toLocaleString()}</small>
        </header>
        <section className="cashier-receipt-meta">
          <div><span>Cashier</span><strong>{receipt.cashierEmail || 'N/A'}</strong></div>
          <div><span>Channel</span><strong>In-store sale</strong></div>
        </section>
        {receipt.lines.map(line => (
          <div className="cashier-receipt-line" key={line.id}>
            <div>
              <strong>{line.name} × {line.quantity}</strong>
              <small>{line.price.toLocaleString('en-EG')} EGP each</small>
            </div>
            <strong>{(line.price * line.quantity).toLocaleString('en-EG')} EGP</strong>
          </div>
        ))}
        <div className="cashier-receipt-subtotal">
          <span>Subtotal</span>
          <strong>{receipt.total.toLocaleString('en-EG')} EGP</strong>
        </div>
        <div className="cashier-receipt-total">
          <span>Total</span>
          <strong>{receipt.total.toLocaleString('en-EG')} EGP</strong>
        </div>
        <p className="cashier-receipt-payment">Payment: {receipt.payment}</p>
        {receipt.notes && <p className="cashier-receipt-notes">Notes: {receipt.notes}</p>}
        <footer className="cashier-receipt-thanks">{receipt.footer}</footer>
        <ReceiptBarcode value={receipt.number}/>
      </article>
      <div className="cashier-receipt-actions print:hidden">
        <button className="dark-button" onClick={() => window.print()}><Printer size={16}/> Print invoice</button>
        <button className="light-button" onClick={() => void shareInvoice({
          store: receipt.storeLabel,
          number: receipt.number,
          date: new Date(receipt.createdAt).toLocaleString(),
          status: 'Completed',
          payment: receipt.payment,
          lines: receipt.lines.map(line => `${line.name} × ${line.quantity} · ${line.price.toLocaleString('en-EG')} EGP each`),
          summary: [`Total: ${receipt.total.toLocaleString('en-EG')} EGP`],
        })}>Share invoice</button>
        <button className="light-button" onClick={() => setReceipt(null)}><ShoppingCart size={16}/> New sale</button>
      </div>
      {returnsOpen && <CashierReturnsModal user={user} products={posProducts} onClose={() => setReturnsOpen(false)} onStockUpdated={updateLocalStock}/>}
    </section>
  )
  return (
    <section className="cashier-pos">
      <header>
        <div>
          <span className="eyebrow">TAJ MENNA / CASHIER</span>
          <h1>{tx('Point of sale', 'نقطة البيع')}</h1>
          <p dir="ltr">{user.email}</p>
        </div>
        <div className="cashier-header-actions">
          {staffEmployee && <button type="button" className="cashier-header-action" onClick={() => setLeaveOpen(true)}>{tx('Request leave', 'طلب إجازة')}</button>}
          <button type="button" className="cashier-header-action" onClick={() => setReturnsOpen(true)} disabled={busy || Boolean(pendingStock) || stockRecoveryBlocked}>{tx('Returns', 'المرتجعات')}</button>
          <button className="cashier-header-action cashier-header-action--signout" onClick={onSignOut} disabled={busy}>{tx('Sign out', 'تسجيل الخروج')}</button>
        </div>
      </header>
      {pinKioskOpen && <StaffPinKioskModal onClose={() => setPinKioskOpen(false)} />}
      {leaveOpen && <div className="overlay" onClick={() => setLeaveOpen(false)}><section className="admin-card" role="dialog" onClick={event => event.stopPropagation()}><h2>Request Leave / طلب إجازة</h2><form className="staff-form" onSubmit={async event => { event.preventDefault(); if (!supabase || !staffEmployee) return; await supabase.from('staff_leaves').insert({ store_id: 'default', employee_id: staffEmployee.id, ...leaveDraft, status: 'pending', is_paid: leaveDraft.leave_type !== 'unpaid' }); setLeaveOpen(false); void loadStaffSelf() }}><select value={leaveDraft.leave_type} onChange={event => setLeaveDraft(current => ({ ...current, leave_type: event.target.value }))}>{['annual', 'sick', 'casual', 'unpaid'].map(type => <option key={type}>{type}</option>)}</select><input type="date" value={leaveDraft.start_date} onChange={event => setLeaveDraft(current => ({ ...current, start_date: event.target.value }))}/><input type="date" value={leaveDraft.end_date} onChange={event => setLeaveDraft(current => ({ ...current, end_date: event.target.value }))}/><textarea placeholder="Reason" value={leaveDraft.reason} onChange={event => setLeaveDraft(current => ({ ...current, reason: event.target.value }))}/><button className="dark-button">Submit pending request</button></form>{staffLeaves.map(leave => <p key={leave.id}>{leave.start_date} – {leave.end_date} · {leave.status}</p>)}</section></div>}
      {pendingStock && (
        <section className="cashier-stock-reconciliation" role="alert">
          <div>
            <strong>Sale {pendingStock.receipt.number} is saved; inventory still needs reconciliation.</strong>
            <p>Refresh stock to finish the inventory update. This will not submit the sale or its items again.</p>
            {pendingStock.lines.length > 0 && <small>Pending: {pendingStock.lines.map(line => line.name).join(', ')}</small>}
          </div>
          <button type="button" className="light-button" onClick={() => void refreshStockAndReconcile()} disabled={busy || stockRefreshLoading} aria-busy={stockRefreshLoading}>
            {stockRefreshLoading ? <LoaderCircle className="receipt-upload-spinner" size={16}/> : <RefreshCw size={16}/>}
            {stockRefreshLoading ? 'Refreshing stock…' : 'Refresh stock & reconcile'}
          </button>
        </section>
      )}
      {stockRecoveryBlocked && !pendingStock && (
        <section className="cashier-stock-reconciliation" role="alert">
          <strong>A saved sale has invalid recovery data. Do not start another sale; verify the order and stock with an administrator.</strong>
        </section>
      )}
      <div className="cashier-toolbar">
        <div className="cashier-kiosk-bar"><button type="button" className="cashier-header-action" onClick={() => setPinKioskOpen(true)}>Staff PIN Kiosk / حضور الموظفين</button>{staffEmployee && myOtp && <span className="staff-status present">My Code: {myOtp.slice(0, 3)} {myOtp.slice(3)} ({otpSeconds}s)</span>}</div><label><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder={tx('Search products', 'ابحث عن منتج')}/></label>
        <form className="cashier-barcode-scanner" onSubmit={submitScan}>
          <label>
            <span>{tx('Scan barcode', 'مسح الباركود')}</span>
            <input ref={scanInputRef} value={scannerCode} onChange={event => { setScannerCode(event.target.value); setScannerFeedback('') }} placeholder={tx('Scan or enter barcode', 'امسح أو أدخل الباركود')} aria-label={tx('Scan or enter product barcode', 'مسح أو إدخال باركود المنتج')} autoComplete="off"/>
          </label>
          <button type="submit" className="dark-button" disabled={busy || Boolean(pendingStock) || stockRecoveryBlocked}>{tx('ADD', 'إضافة')}</button>
          <button type="button" className="light-button" onClick={openCamera} disabled={busy || Boolean(pendingStock) || stockRecoveryBlocked}>{tx('Camera', 'الكاميرا')}</button>
          {scannerFeedback && <p className="scanner-feedback" role="status">{scannerFeedback}</p>}
        </form>
        <div className="cashier-categories">
          {categories.map(item => <button className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
      </div>
      {cart.length > 0 && (
        <div className="cashier-mobile-cart-bar">
          <span>{cart.reduce((count, line) => count + line.quantity, 0)} {tx('items', 'قطع')}</span>
          <strong dir="ltr">{total.toLocaleString('en-EG')} EGP</strong>
          <button type="button" onClick={() => document.getElementById('cashier-cart')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            {tx('Cart', 'السلة')}
          </button>
        </div>
      )}
      {cart.length > 0 && (
        <button
          type="button"
          className="cashier-mobile-cart-jump"
          aria-label={tx('Jump to cart', 'الانتقال إلى السلة')}
          onClick={() => document.getElementById('cashier-cart')?.scrollIntoView({ behavior: 'smooth' })}
        >
          <ArrowDown size={20} aria-hidden="true" />
        </button>
      )}
      <div className="cashier-grid">
        <div className="cashier-products">
          {visible.map(product => (
            <button className="cashier-product" key={product.id} onClick={() => add(product)} disabled={busy || Boolean(pendingStock) || stockRecoveryBlocked}>
              <img src={product.image_url || product.image} alt=""/>
              <span>{product.name}</span>
              <strong>{product.price.toLocaleString('en-EG')} EGP</strong>
            <small><span dir="ltr">{product.stock}</span> {tx('available', 'متاح')}</small>
            </button>
          ))}
        </div>
        <div className="cashier-cart-column">
          <aside className="cashier-cart">
            <h2 id="cashier-cart"><ShoppingCart size={18}/> {tx('Cart', 'السلة')}</h2>
            {cart.length ? cart.map(line => (
              <div className="cashier-cart-line" key={line.id}>
                <div><strong>{line.name}</strong><span>{line.price.toLocaleString('en-EG')} EGP</span></div>
                <div>
                  <button onClick={() => change(line.id, line.quantity - 1)} aria-label="Decrease quantity" disabled={busy}>−</button>
                  <b>{line.quantity}</b>
                  <button onClick={() => change(line.id, line.quantity + 1)} aria-label="Increase quantity" disabled={busy}>+</button>
                  <button onClick={() => change(line.id, 0)} aria-label="Remove item" disabled={busy}><X size={14}/></button>
                </div>
              </div>
            )) : <p className="cashier-empty">{tx('Tap a product to begin.', 'اضغط على منتج للبدء.')}</p>}
            <textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Optional sale note" rows={2} disabled={busy}/>
            <select value={payment} onChange={event => setPayment(event.target.value)} disabled={busy}>
              <option>Cash</option><option>InstaPay</option><option>Card</option><option>Wallet</option>
            </select>
            {payment !== 'Cash' && (
              <div className="cashier-proof">
                <label htmlFor="cashier-proof-file">Payment proof <span aria-hidden="true">*</span></label>
                <div className="cashier-proof-actions">
                  <label className={`light-button${busy ? ' disabled' : ''}`} htmlFor={busy ? undefined : 'cashier-proof-file'}><ImagePlus size={15}/> Gallery / Camera</label>
                  <input ref={proofInputRef} id="cashier-proof-file" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={event => void handleProofFile(event.target.files?.[0])} disabled={busy}/>
                  {proofFile && <button type="button" className="light-button" onClick={removeProof} disabled={busy}><X size={14}/> Remove / replace</button>}
                </div>
                {proofUploading && <small className="receipt-upload-status"><LoaderCircle size={14} className="receipt-upload-spinner"/> Uploading proof to ImgBB…</small>}
                {proofError && <small className="receipt-upload-error" role="alert">{proofError}</small>}
                {proofPreview && <img className="cashier-proof-preview" src={proofPreview} alt="Payment proof preview"/>}
              </div>
            )}
            <div className="cashier-total"><span>Total</span><strong>{total.toLocaleString('en-EG')} EGP</strong></div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="dark-button full" disabled={!cart.length || busy || Boolean(pendingStock) || stockRecoveryBlocked || (payment !== 'Cash' && (!proofUrl || proofUploading))} onClick={() => void complete()}>
              {busy ? tx('Completing sale…', 'جارٍ إتمام البيع…') : tx('COMPLETE SALE', 'إتمام البيع')} <Check size={15}/>
            </button>
          </aside>
          <div className="cashier-report-launcher print:hidden" dir="rtl">
            <button className="dark-button" type="button" onClick={onOpenReport} disabled={reportLoading} aria-busy={reportLoading}>
              {reportLoading ? <LoaderCircle className="receipt-upload-spinner" size={16}/> : <Printer size={16}/>}
              {reportLoading ? 'جارٍ تحميل التقرير…' : 'طباعة تقرير المبيعات'}
            </button>
          </div>
        </div>
      </div>
      {cameraOpen && <BarcodeCamera stream={cameraStream} error={cameraError} onRetry={requestCamera} onScan={barcode => { scanBarcode(barcode); closeCamera() }} onClose={closeCamera}/>}
      {returnsOpen && <CashierReturnsModal user={user} products={posProducts} onClose={() => setReturnsOpen(false)} onStockUpdated={updateLocalStock}/>}
    </section>
  )
}
