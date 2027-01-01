export type PosProduct = {
  id: number
  name: string
  category: string
  price: number
  stock: number
  barcode: string
  image_url?: string
  image: string
}

export type CartLine = PosProduct & { quantity: number }
export type Receipt = {
  number: string
  createdAt: string
  lines: CartLine[]
  total: number
  payment: string
  cashierEmail: string
  storeLabel: string
  footer: string
  notes?: string
}
export type PosDraft = { cart: Array<{ id: number; quantity: number }>; payment: string; notes: string; proofUrl: string }
export type PendingStockLine = Pick<CartLine, 'id' | 'name' | 'quantity' | 'stock'>
export type PendingStockReconciliation = { receipt: Receipt; lines: PendingStockLine[] }
export type ReportPeriod = 'day' | 'week' | 'month' | 'year'
export type SalesReportReturn = { id: string; returnNumber: string; refundAmount: number; itemCount: number; quantity: number }
export type SalesReportOrder = {
  id: string
  order_number: string | null
  receipt_number: string | null
  created_at: string
  payment_method: string
  total_amount: number
  status: string
  returns: SalesReportReturn[]
}
export type SalesReport = {
  period: ReportPeriod
  start: Date
  end: Date
  orders: SalesReportOrder[]
  returnedTotal: number
  cancelledTotal: number
  printedAt: Date
}
export type ReturnOrder = {
  id: string
  order_number: string
  receipt_number: string | null
  customer_name: string | null
  created_at: string
  status: string
  subtotal_amount: number
  shipping_fee: number
  discount_amount: number
  total_amount: number
  payment_method: string
}
export type ReturnableOrderLine = {
  id: number
  productId: number
  quantity: number
  unitPrice: number
  color: string
  remainingQuantity: number
}
export type ReturnItemPayload = {
  id: string
  return_id: string
  product_id: number
  order_item_id: number | null
  quantity: number
  unit_price: number
  subtotal: number
}
export type ReturnAttempt = {
  id: string
  returnNumber: string
  orderId: string
  refundAmount: number
  refundMethod: string
  reason: string | null
  restock: boolean
  restocked: boolean
  restockedItemIds: string[]
  fullyReturned: boolean
  items: ReturnItemPayload[]
}

export type DetectedBarcode = { rawValue: string }
export type BarcodeDetectorLike = { detect: (video: HTMLVideoElement) => Promise<DetectedBarcode[]> }
export type BarcodeDetectorConstructor = {
  new (options: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats?: () => Promise<string[]>
}
