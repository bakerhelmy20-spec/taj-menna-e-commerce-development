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

export function CashierPOS({ user, products, onSignOut: signOut }: { user: StaffUser; products: PosProduct[]; onSignOut: () => void }) {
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
      setCart(restoredCart)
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
    if (!supabase || !cart.length || busy) return
    setBusy(true); setError('')
    const id = crypto.randomUUID(); const receiptNumber = `POS-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${id.slice(0, 6).toUpperCase()}`; const createdAt = new Date().toISOString()
    try {
      const { data: settings } = await supabase.from('store_settings').select('pos_enabled,pos_store_label,pos_receipt_footer').eq('id', 1).maybeSingle()
      if (settings?.pos_enabled === false) throw new Error('Cashier POS is currently disabled by an administrator.')
      if (payment !== 'Cash' && (!proofUrl || proofUploading)) throw new Error('Upload payment proof before completing this sale.')
      const { error: orderError } = await supabase.from('orders').insert({ id, order_number: `#${receiptNumber}`, customer_name: 'In-store customer', customer_email: user.email ?? null, customer_phone: 'POS', delivery_address: 'In-store sale', city: 'In-store', notes: notes.trim() || null, subtotal_amount: total, shipping_fee: 0, total_amount: total, payment_method: payment, payment_receipt_url: payment === 'Cash' ? null : proofUrl, status: 'Delivered', order_source: 'pos', cashier_id: user.id, cashier_email: user.email ?? null, pos_notes: notes.trim() || null, receipt_number: receiptNumber })
      if (orderError) throw orderError
      const { error: itemError } = await supabase.from('order_items').insert(cart.map(line => ({ order_id: id, product_id: line.id, quantity: line.quantity, unit_price: line.price, color: '', image_url: line.image_url || line.image })))
      if (itemError) throw itemError
      for (const line of cart) { const { error: stockError } = await supabase.from('products').update({ stock: Math.max(0, line.stock - line.quantity) }).eq('id', line.id).gte('stock', line.quantity); if (stockError) throw stockError }
      toast.success(`Sale ${receiptNumber} completed successfully`); clearDraft(); setReceipt({ number: receiptNumber, createdAt, lines: cart, total, payment, cashierEmail: user.email ?? '', storeLabel: settings?.pos_store_label || 'Taj Menna', footer: settings?.pos_receipt_footer || 'Thank you for shopping with Taj Menna.' }); setCart([]); setNotes(''); removeProof()
    } catch (saveError) { const message = saveError instanceof Error ? saveError.message : 'Could not complete this sale. Please try again.'; setError(message); toast.error(message) } finally { setBusy(false) }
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
  return <section className="cashier-pos"><header><div><span className="eyebrow">TAJ MENNA / CASHIER</span><h1>Point of sale</h1><p>{user.email}</p></div><button className="store-link" onClick={onSignOut}>Sign out</button></header><div className="cashier-toolbar"><label><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search products"/></label><form className="cashier-barcode-scanner" onSubmit={submitScan}><label><span>Scan barcode</span><input ref={scanInputRef} value={scannerCode} onChange={event => { setScannerCode(event.target.value); setScannerFeedback('') }} placeholder="Scan or enter barcode" aria-label="Scan or enter product barcode" autoComplete="off"/></label><button type="submit" className="dark-button">Add</button><button type="button" className="light-button" onClick={openCamera}>Camera</button>{scannerFeedback && <p className="scanner-feedback" role="status">{scannerFeedback}</p>}</form><div className="cashier-categories">{categories.map(item => <button className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}</div></div><div className="cashier-grid"> <div className="cashier-products">{visible.map(product => <button className="cashier-product" key={product.id} onClick={() => add(product)}><img src={product.image_url || product.image} alt=""/><span>{product.name}</span><strong>{product.price.toLocaleString('en-EG')} EGP</strong><small>{product.stock} available</small></button>)}</div><aside className="cashier-cart"><h2><ShoppingCart size={18}/> Cart</h2>{cart.length ? cart.map(line => <div className="cashier-cart-line" key={line.id}><div><strong>{line.name}</strong><span>{line.price.toLocaleString('en-EG')} EGP</span></div><div><button onClick={() => change(line.id, line.quantity - 1)} aria-label="Decrease quantity">−</button><b>{line.quantity}</b><button onClick={() => change(line.id, line.quantity + 1)} aria-label="Increase quantity">+</button><button onClick={() => change(line.id, 0)} aria-label="Remove item"><X size={14}/></button></div></div>) : <p className="cashier-empty">Tap a product to begin.</p>}<textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Optional sale note" rows={2}/><select value={payment} onChange={event => setPayment(event.target.value)}><option>Cash</option><option>InstaPay</option><option>Card</option><option>Wallet</option></select>{payment !== 'Cash' && <div className="cashier-proof"><label htmlFor="cashier-proof-file">Payment proof <span aria-hidden="true">*</span></label><div className="cashier-proof-actions"><label className="light-button" htmlFor="cashier-proof-file"><ImagePlus size={15}/> Gallery / Camera</label><input ref={proofInputRef} id="cashier-proof-file" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={event => void handleProofFile(event.target.files?.[0])}/>{proofFile && <button type="button" className="light-button" onClick={removeProof}><X size={14}/> Remove / replace</button>}</div>{proofUploading && <small className="receipt-upload-status"><LoaderCircle size={14} className="receipt-upload-spinner"/> Uploading proof to ImgBB…</small>}{proofError && <small className="receipt-upload-error" role="alert">{proofError}</small>}{proofPreview && <img className="cashier-proof-preview" src={proofPreview} alt="Payment proof preview"/>}</div>}<div className="cashier-total"><span>Total</span><strong>{total.toLocaleString('en-EG')} EGP</strong></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button full" disabled={!cart.length || busy || (payment !== 'Cash' && (!proofUrl || proofUploading))} onClick={() => void complete()}>{busy ? 'Completing sale…' : 'Complete sale'} <Check size={15}/></button></aside></div>{cameraOpen && <BarcodeCamera stream={cameraStream} error={cameraError} onRetry={requestCamera} onScan={barcode => { scanBarcode(barcode); closeCamera() }} onClose={closeCamera}/>}</section>
}
