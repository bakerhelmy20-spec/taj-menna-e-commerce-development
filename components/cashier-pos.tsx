'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, ImagePlus, LoaderCircle, Printer, Search, ShoppingCart, X } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import type { StaffUser } from '@/lib/staff-roles'

type PosProduct = { id: number; name: string; category: string; price: number; stock: number; barcode: string; image_url?: string; image: string }
type CartLine = PosProduct & { quantity: number }
type Receipt = { number: string; createdAt: string; lines: CartLine[]; total: number; payment: string; cashierEmail: string; storeLabel: string; footer: string }
type PosDraft = { cart: Array<{ id: number; quantity: number }>; payment: string; notes: string; proofUrl: string }
type ReportPeriod = 'day' | 'week' | 'month' | 'year'
type SalesReportOrder = { id: string; order_number: string | null; receipt_number: string | null; created_at: string; payment_method: string; total_amount: number }
type SalesReport = { period: ReportPeriod; start: Date; end: Date; orders: SalesReportOrder[]; printedAt: Date }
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
    return () => { delete document.body.dataset.cashierSalesReport }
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
      if (reportError) {
        toast.error('تعذر تحميل تقرير المبيعات', { position: 'top-center' })
        return
      }

      const excludedStatuses = ['cancelled', 'canceled', 'void', 'voided']
      const orders = (data ?? []).filter((order: { status: unknown }) => !excludedStatuses.includes(String(order.status ?? '').toLowerCase())) as SalesReportOrder[]
      const report = { period, start, end, orders, printedAt: new Date() }
      setSalesReport(report)
      if (!orders.length) toast.info('لا توجد مبيعات في الفترة المحددة', { position: 'top-center' })
      else window.setTimeout(() => window.print(), 120)
    } catch (reportFailure) {
      console.error('[cashier-pos] Sales report fetch failed:', reportFailure)
      toast.error('تعذر تحميل تقرير المبيعات', { position: 'top-center' })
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
  const total = report.orders.reduce((sum, order) => sum + Number(order.total_amount || 0), 0)
  const paymentTotals = report.orders.reduce<Record<string, { count: number; total: number }>>((result, order) => {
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
            <button className="light-button" type="button" onClick={printReport}><Printer size={16} /> طباعة التقرير</button>
            <button className="light-button sales-report-close" type="button" onClick={onClose}>إغلاق</button>
          </div>
        </header>
        <div className="sales-report-meta">
          <span>الفترة: {report.start.toLocaleString('ar-EG', dateOptions)} — {new Date(report.end.getTime() - 1).toLocaleString('ar-EG', dateOptions)}</span>
          <span>وقت الطباعة: {report.printedAt.toLocaleString('ar-EG', dateOptions)}</span>
        </div>
        <div className="sales-report-summary">
          <div><small>عدد الطلبات</small><strong>{report.orders.length}</strong></div>
          <div><small>صافي المبيعات</small><strong>{money(total)}</strong></div>
        </div>
        <h2>طرق الدفع</h2>
        <table>
          <thead><tr><th>الطريقة</th><th>عدد الطلبات</th><th>الإجمالي</th></tr></thead>
          <tbody>{payments.map(([method, value]) => <tr key={method}><td>{method}</td><td>{value.count}</td><td>{money(value.total)}</td></tr>)}</tbody>
        </table>
        <h2>الطلبات المشمولة</h2>
        <table>
          <thead><tr><th>رقم الطلب</th><th>التاريخ والوقت</th><th>طريقة الدفع</th><th>الإجمالي</th></tr></thead>
          <tbody>
            {report.orders.length ? report.orders.map(order => (
              <tr key={order.id}>
                <td>{order.receipt_number || order.order_number || order.id}</td>
                <td>{new Date(order.created_at).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}</td>
                <td>{paymentLabel(order.payment_method)}</td>
                <td>{money(Number(order.total_amount || 0))}</td>
              </tr>
            )) : <tr><td colSpan={4}>لا توجد مبيعات في هذه الفترة</td></tr>}
          </tbody>
        </table>
        <footer>تقرير مُنشأ من نظام الكاشير — Taj Menna</footer>
      </article>
    </div>
  )
}
function isImgBBReceiptUrl(value: string) { try { const url = new URL(value); return url.protocol === 'https:' && (url.hostname === 'ibb.co' || url.hostname.endsWith('.ibb.co') || url.hostname === 'imgbb.com' || url.hostname.endsWith('.imgbb.com')) } catch { return false } }

type DetectedBarcode = { rawValue: string }
type BarcodeDetectorLike = { detect: (video: HTMLVideoElement) => Promise<DetectedBarcode[]> }
type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike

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

function BarcodeCamera({ stream, error, onRetry, onScan, onClose }: { stream: MediaStream | null; error: string; onRetry: () => void; onScan: (barcode: string) => void; onClose: () => void }) {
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
    const detector = Detector ? new Detector({ formats: ['code_128'] }) : null
    const detect = async () => {
      if (stopped || !videoRef.current || !detector) return
      try {
        const result = await detector.detect(videoRef.current)
        const barcode = result.find(item => item.rawValue)?.rawValue
        if (barcode) {
          onScanRef.current(barcode)
          return
        }
      } catch {
        setScanError('Could not read a barcode from the camera. Try a hardware scanner. / تعذرت قراءة الباركود. استخدم ماسحًا خارجيًا.')
        return
      }
      timeoutId = window.setTimeout(() => void detect(), 250)
    }
    void video.play().then(() => {
      if (stopped) return
      if (!detector) {
        setScanError('Live camera preview is available, but barcode detection is not supported in this browser. Use a hardware scanner. / معاينة الكاميرا متاحة، لكن قراءة الباركود غير مدعومة في هذا المتصفح. استخدم ماسحًا خارجيًا.')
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
  }, [stream])

  return <div className="overlay barcode-camera-overlay" onClick={onClose}><section className="barcode-camera-modal" role="dialog" aria-modal="true" aria-labelledby="barcode-camera-title" onClick={event => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">CASHIER SCANNER</span><h2 id="barcode-camera-title">Scan with camera</h2></div><button type="button" onClick={onClose} aria-label="Close camera scanner"><X/></button></div><div className="barcode-camera-preview">{stream ? <><video ref={videoRef} autoPlay muted playsInline aria-label="Camera barcode preview" onCanPlay={() => setPreviewReady(true)} onLoadedData={() => setPreviewReady(true)}/>{!previewReady && <div className="barcode-camera-placeholder" aria-live="polite">Starting camera… / جارٍ تشغيل الكاميرا…</div>}</> : <div className="barcode-camera-placeholder" aria-live="polite">{error ? 'Camera unavailable / الكاميرا غير متاحة' : 'Requesting camera access… / جارٍ طلب إذن الكاميرا…'}</div>}</div>{error && <p className="form-error" role="alert">{error}</p>}{scanError && <p className="form-error" role="alert">{scanError}</p>}{error && <button type="button" className="dark-button barcode-camera-retry" onClick={onRetry}>Try Again / Retry Camera — أعد المحاولة</button>}<p>Hold a Code128 barcode steady inside the camera frame. / ثبّت الباركود داخل إطار الكاميرا.</p></section></div>
}

function CashierPOSCore({ user, products, onSignOut: signOut, onOpenReport, reportLoading }: { user: StaffUser; products: PosProduct[]; onSignOut: () => void; onOpenReport: () => void; reportLoading: boolean }) {
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('All'); const [cart, setCart] = useState<CartLine[]>([]); const [payment, setPayment] = useState('Cash'); const [notes, setNotes] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [receipt, setReceipt] = useState<Receipt | null>(null); const [scannerCode, setScannerCode] = useState(''); const [scannerFeedback, setScannerFeedback] = useState(''); const [cameraOpen, setCameraOpen] = useState(false); const [cameraStream, setCameraStream] = useState<MediaStream | null>(null); const [cameraError, setCameraError] = useState(''); const [proofFile, setProofFile] = useState<File | null>(null); const [proofPreview, setProofPreview] = useState(''); const [proofUrl, setProofUrl] = useState(''); const [proofUploading, setProofUploading] = useState(false); const [proofError, setProofError] = useState(''); const proofInputRef = useRef<HTMLInputElement>(null); const cameraRequestRef = useRef(0); const cameraOpenRef = useRef(false); const scanInputRef = useRef<HTMLInputElement>(null)
  const draftKey = `tajmenna-pos-draft:${user.id}`
  const draftHydratedRef = useRef(false)
  const draftHydratingRef = useRef(true)
  const clearDraft = () => { try { window.localStorage.removeItem(draftKey) } catch { /* Storage may be unavailable. */ } }
  const handleSignOut = () => { clearDraft(); signOut() }
  const onSignOut = handleSignOut
  useEffect(() => {
    if (draftHydratedRef.current || !products.length) return
    draftHydratedRef.current = true
    try {
      const raw = window.localStorage.getItem(draftKey)
      if (!raw) return
      const draft = JSON.parse(raw) as Partial<PosDraft>
      const restoredCart = Array.isArray(draft.cart) ? draft.cart.flatMap(item => {
        const product = products.find(candidate => candidate.id === item.id)
        const quantity = typeof item.quantity === 'number' && Number.isInteger(item.quantity) ? Math.min(Math.max(item.quantity, 0), product?.stock ?? 0) : 0
        return product && quantity > 0 ? [{ ...product, quantity }] : []
      }) : []
      setCart(mergeCartLines(restoredCart))
      if (draft.payment === 'Cash' || draft.payment === 'InstaPay' || draft.payment === 'Card' || draft.payment === 'Wallet') setPayment(draft.payment)
      if (typeof draft.notes === 'string') setNotes(draft.notes)
      if (typeof draft.proofUrl === 'string' && isImgBBReceiptUrl(draft.proofUrl)) { setProofUrl(draft.proofUrl); setProofPreview(draft.proofUrl) }
    } catch { clearDraft() }
  }, [draftKey, products])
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
    document.body.dataset.cashierReceipt = 'true'
    return () => { delete document.body.dataset.cashierReceipt }
  }, [receipt])
  useEffect(() => {
    if (!receipt && !cameraOpen) scanInputRef.current?.focus()
  }, [receipt, cameraOpen])
  const categories = useMemo(() => ['All', ...new Set(products.map(product => product.category).filter(Boolean))], [products])
  const visible = products.filter(product => product.stock > 0 && (category === 'All' || product.category === category) && `${product.name} ${product.category}`.toLowerCase().includes(query.toLowerCase()))
  const total = cart.reduce((sum, line) => sum + line.price * line.quantity, 0)
  const add = (product: PosProduct) => {
    const line = cart.find(item => item.id === product.id)
    if (product.stock <= 0 || (line && line.quantity >= product.stock)) { toast.error(`${product.name} is at its available stock limit.`); return false }
    setCart(current => { const currentLine = current.find(item => item.id === product.id); if (currentLine) return current.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item); return [...current, { ...product, quantity: 1 }] })
    toast.success(`${product.name} added to cart`)
    return true
  }
  const scanBarcode = (rawBarcode: string) => {
    const barcode = rawBarcode.trim().toLocaleUpperCase()
    if (!barcode) return
    const product = products.find(item => item.barcode.trim().toLocaleUpperCase() === barcode)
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
  const complete = async () => {
    if (busy) return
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

    const saleLines = mergeCartLines(cart)
    const invalidLine = saleLines.find(line =>
      !Number.isSafeInteger(line.id) ||
      line.id <= 0 ||
      !Number.isSafeInteger(line.quantity) ||
      line.quantity <= 0 ||
      !Number.isSafeInteger(line.stock) ||
      line.stock < line.quantity ||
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
    try {
      const { data: settings } = await supabase.from('store_settings').select('pos_enabled,pos_store_label,pos_receipt_footer').eq('id', 1).maybeSingle()
      if (settings?.pos_enabled === false) throw new Error('Cashier POS is currently disabled by an administrator.')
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

      for (const line of saleLines) {
        const { data: updatedProduct, error: stockError } = await supabase
          .from('products')
          .update({ stock: line.stock - line.quantity })
          .eq('id', line.id)
          .eq('stock', line.stock)
          .select('id')
          .maybeSingle()
        if (stockError) throw new Error(`The sale and items were saved, but stock could not be updated for ${line.name}: ${describeCashierError(stockError)}`)
        if (!updatedProduct) throw new Error(`The sale and items were saved, but stock for ${line.name} changed while the sale was being completed. Do not retry this sale; refresh stock and reconcile receipt ${receiptNumber}.`)
      }

      toast.success(`Sale ${receiptNumber} completed successfully`)
      clearDraft()
      setReceipt({ number: receiptNumber, createdAt, lines: saleLines, total: saleTotal, payment, cashierEmail: user.email ?? '', storeLabel: settings?.pos_store_label || 'Taj Menna', footer: settings?.pos_receipt_footer || 'Thank you for shopping with Taj Menna.' })
      setCart([])
      setNotes('')
      removeProof()
    } catch (saveError) {
      const detail = describeCashierError(saveError)
      const message = orderSaved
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
      <header>
        <div>
          <span className="eyebrow">TAJ MENNA / CASHIER</span>
          <h1>{receipt.storeLabel}</h1>
          <p>Receipt {receipt.number} · {new Date(receipt.createdAt).toLocaleString()}</p>
          <p>Cashier: {receipt.cashierEmail || 'N/A'} · Channel: In-store sale</p>
        </div>
        <button className="store-link" onClick={handleSignOut}>Sign out</button>
      </header>
      <article className="cashier-receipt-card">
        <div className="cashier-receipt-brand"><span>In-store sale</span></div>
        {receipt.lines.map(line => (
          <div className="cashier-receipt-line" key={line.id}>
            <div>
              <span>{line.name} × {line.quantity}</span>
              <small>{line.price.toLocaleString('en-EG')} EGP each</small>
            </div>
            <strong>{(line.price * line.quantity).toLocaleString('en-EG')} EGP</strong>
          </div>
        ))}
        <div className="cashier-receipt-total">
          <span>Total</span>
          <strong>{receipt.total.toLocaleString('en-EG')} EGP</strong>
        </div>
        <p>Payment: {receipt.payment}</p>
        <footer>{receipt.footer}</footer>
      </article>
      <div className="cashier-receipt-actions">
        <button className="dark-button" onClick={() => window.print()}><Printer size={16}/> Print invoice</button>
        <button className="light-button" onClick={() => setReceipt(null)}><ShoppingCart size={16}/> New sale</button>
      </div>
    </section>
  )
  return (
    <section className="cashier-pos">
      <header>
        <div>
          <span className="eyebrow">TAJ MENNA / CASHIER</span>
          <h1>Point of sale</h1>
          <p>{user.email}</p>
        </div>
        <button className="store-link" onClick={onSignOut}>Sign out</button>
      </header>
      <div className="cashier-toolbar">
        <label><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search products"/></label>
        <form className="cashier-barcode-scanner" onSubmit={submitScan}>
          <label>
            <span>Scan barcode</span>
            <input ref={scanInputRef} value={scannerCode} onChange={event => { setScannerCode(event.target.value); setScannerFeedback('') }} placeholder="Scan or enter barcode" aria-label="Scan or enter product barcode" autoComplete="off"/>
          </label>
          <button type="submit" className="dark-button">Add</button>
          <button type="button" className="light-button" onClick={openCamera}>Camera</button>
          {scannerFeedback && <p className="scanner-feedback" role="status">{scannerFeedback}</p>}
        </form>
        <div className="cashier-categories">
          {categories.map(item => <button className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
      </div>
      <div className="cashier-grid">
        <div className="cashier-products">
          {visible.map(product => (
            <button className="cashier-product" key={product.id} onClick={() => add(product)}>
              <img src={product.image_url || product.image} alt=""/>
              <span>{product.name}</span>
              <strong>{product.price.toLocaleString('en-EG')} EGP</strong>
              <small>{product.stock} available</small>
            </button>
          ))}
        </div>
        <div className="cashier-cart-column">
          <aside className="cashier-cart">
            <h2><ShoppingCart size={18}/> Cart</h2>
            {cart.length ? cart.map(line => (
              <div className="cashier-cart-line" key={line.id}>
                <div><strong>{line.name}</strong><span>{line.price.toLocaleString('en-EG')} EGP</span></div>
                <div>
                  <button onClick={() => change(line.id, line.quantity - 1)} aria-label="Decrease quantity">−</button>
                  <b>{line.quantity}</b>
                  <button onClick={() => change(line.id, line.quantity + 1)} aria-label="Increase quantity">+</button>
                  <button onClick={() => change(line.id, 0)} aria-label="Remove item"><X size={14}/></button>
                </div>
              </div>
            )) : <p className="cashier-empty">Tap a product to begin.</p>}
            <textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Optional sale note" rows={2}/>
            <select value={payment} onChange={event => setPayment(event.target.value)}>
              <option>Cash</option><option>InstaPay</option><option>Card</option><option>Wallet</option>
            </select>
            {payment !== 'Cash' && (
              <div className="cashier-proof">
                <label htmlFor="cashier-proof-file">Payment proof <span aria-hidden="true">*</span></label>
                <div className="cashier-proof-actions">
                  <label className="light-button" htmlFor="cashier-proof-file"><ImagePlus size={15}/> Gallery / Camera</label>
                  <input ref={proofInputRef} id="cashier-proof-file" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={event => void handleProofFile(event.target.files?.[0])}/>
                  {proofFile && <button type="button" className="light-button" onClick={removeProof}><X size={14}/> Remove / replace</button>}
                </div>
                {proofUploading && <small className="receipt-upload-status"><LoaderCircle size={14} className="receipt-upload-spinner"/> Uploading proof to ImgBB…</small>}
                {proofError && <small className="receipt-upload-error" role="alert">{proofError}</small>}
                {proofPreview && <img className="cashier-proof-preview" src={proofPreview} alt="Payment proof preview"/>}
              </div>
            )}
            <div className="cashier-total"><span>Total</span><strong>{total.toLocaleString('en-EG')} EGP</strong></div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="dark-button full" disabled={!cart.length || busy || (payment !== 'Cash' && (!proofUrl || proofUploading))} onClick={() => void complete()}>
              {busy ? 'Completing sale…' : 'Complete sale'} <Check size={15}/>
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
    </section>
  )
}
