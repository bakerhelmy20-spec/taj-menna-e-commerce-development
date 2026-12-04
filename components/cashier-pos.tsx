'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Printer, Search, ShoppingCart, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { StaffUser } from '@/lib/staff-roles'

type PosProduct = { id: number; name: string; category: string; price: number; stock: number; barcode: string; image_url?: string; image: string }
type CartLine = PosProduct & { quantity: number }
type Receipt = { number: string; createdAt: string; lines: CartLine[]; total: number; payment: string; cashierEmail: string; storeLabel: string; footer: string }

type DetectedBarcode = { rawValue: string }
type BarcodeDetectorLike = { detect: (video: HTMLVideoElement) => Promise<DetectedBarcode[]> }
type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike

function BarcodeCamera({ onScan, onClose }: { onScan: (barcode: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onScanRef = useRef(onScan)
  const [error, setError] = useState('')

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    let stopped = false
    let timeoutId: number | undefined
    let stream: MediaStream | null = null
    const start = async () => {
      const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector
      if (!Detector || !navigator.mediaDevices?.getUserMedia) {
        setError('Camera barcode scanning is not supported in this browser. Use a hardware scanner instead.')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        const video = videoRef.current
        if (!video) throw new Error('Camera preview could not be initialized.')
        video.srcObject = stream
        await video.play()
        const detector = new Detector({ formats: ['code_128'] })
        const detect = async () => {
          if (stopped || !videoRef.current) return
          try {
            const result = await detector.detect(videoRef.current)
            const barcode = result.find(item => item.rawValue)?.rawValue
            if (barcode) {
              onScanRef.current(barcode)
              return
            }
          } catch {
            stream?.getTracks().forEach(track => track.stop())
            setError('Could not read a barcode from the camera. Try a hardware scanner.')
            return
          }
          timeoutId = window.setTimeout(() => void detect(), 250)
        }
        void detect()
      } catch (cameraError) {
        stream?.getTracks().forEach(track => track.stop())
        if (!stopped) setError(cameraError instanceof Error ? cameraError.message : 'Camera access failed.')
      }
    }
    void start()
    return () => {
      stopped = true
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [])

  return <div className="overlay barcode-camera-overlay" onClick={onClose}><section className="barcode-camera-modal" role="dialog" aria-modal="true" aria-labelledby="barcode-camera-title" onClick={event => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">CASHIER SCANNER</span><h2 id="barcode-camera-title">Scan with camera</h2></div><button type="button" onClick={onClose} aria-label="Close camera scanner"><X/></button></div><video ref={videoRef} autoPlay muted playsInline aria-label="Camera barcode preview"/>{error && <p className="form-error" role="alert">{error}</p>}<p>Hold a Code128 barcode steady inside the camera frame.</p></section></div>
}

export function CashierPOS({ user, products, onSignOut }: { user: StaffUser; products: PosProduct[]; onSignOut: () => void }) {
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('All'); const [cart, setCart] = useState<CartLine[]>([]); const [payment, setPayment] = useState('Cash'); const [notes, setNotes] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [receipt, setReceipt] = useState<Receipt | null>(null); const [scannerCode, setScannerCode] = useState(''); const [scannerFeedback, setScannerFeedback] = useState(''); const [cameraOpen, setCameraOpen] = useState(false); const scanInputRef = useRef<HTMLInputElement>(null)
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
  const add = (product: PosProduct) => setCart(current => { const line = current.find(item => item.id === product.id); if (line) return current.map(item => item.id === product.id ? { ...item, quantity: Math.min(item.quantity + 1, product.stock) } : item); return [...current, { ...product, quantity: 1 }] })
  const scanBarcode = (rawBarcode: string) => {
    const barcode = rawBarcode.trim().toLocaleUpperCase()
    if (!barcode) return
    const product = products.find(item => item.barcode.trim().toLocaleUpperCase() === barcode)
    if (!product) {
      setScannerFeedback(`No product found for barcode ${barcode}.`)
      setScannerCode('')
      scanInputRef.current?.focus()
      return
    }
    const line = cart.find(item => item.id === product.id)
    if (product.stock <= 0 || (line && line.quantity >= product.stock)) {
      setScannerFeedback(`${product.name} is at its available stock limit (${product.stock}).`)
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
  const change = (id: number, quantity: number) => setCart(current => current.flatMap(line => line.id === id ? quantity > 0 ? [{ ...line, quantity: Math.min(quantity, line.stock) }] : [] : [line]))
  const complete = async () => {
    if (!supabase || !cart.length || busy) return
    setBusy(true); setError('')
    const id = crypto.randomUUID(); const receiptNumber = `POS-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${id.slice(0, 6).toUpperCase()}`; const createdAt = new Date().toISOString()
    try {
      const { data: settings } = await supabase.from('store_settings').select('pos_enabled,pos_store_label,pos_receipt_footer').eq('id', 1).maybeSingle()
      if (settings?.pos_enabled === false) throw new Error('Cashier POS is currently disabled by an administrator.')
      const { error: orderError } = await supabase.from('orders').insert({ id, order_number: `#${receiptNumber}`, customer_name: 'In-store customer', customer_email: user.email ?? null, customer_phone: 'POS', delivery_address: 'In-store sale', city: 'In-store', notes: notes.trim() || null, subtotal_amount: total, shipping_fee: 0, total_amount: total, payment_method: payment, status: 'Delivered', order_source: 'pos', cashier_id: user.id, cashier_email: user.email ?? null, pos_notes: notes.trim() || null, receipt_number: receiptNumber })
      if (orderError) throw orderError
      const { error: itemError } = await supabase.from('order_items').insert(cart.map(line => ({ order_id: id, product_id: line.id, quantity: line.quantity, unit_price: line.price, color: '', image_url: line.image_url || line.image })))
      if (itemError) throw itemError
      for (const line of cart) { const { error: stockError } = await supabase.from('products').update({ stock: Math.max(0, line.stock - line.quantity) }).eq('id', line.id).gte('stock', line.quantity); if (stockError) throw stockError }
      setReceipt({ number: receiptNumber, createdAt, lines: cart, total, payment, cashierEmail: user.email ?? '', storeLabel: settings?.pos_store_label || 'Taj Menna', footer: settings?.pos_receipt_footer || 'Thank you for shopping with Taj Menna.' }); setCart([]); setNotes('')
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Could not complete this sale. Please try again.') } finally { setBusy(false) }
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
        <button className="store-link" onClick={onSignOut}>Sign out</button>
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
  return <section className="cashier-pos"><header><div><span className="eyebrow">TAJ MENNA / CASHIER</span><h1>Point of sale</h1><p>{user.email}</p></div><button className="store-link" onClick={onSignOut}>Sign out</button></header><div className="cashier-toolbar"><label><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search products"/></label><form className="cashier-barcode-scanner" onSubmit={submitScan}><label><span>Scan barcode</span><input ref={scanInputRef} value={scannerCode} onChange={event => { setScannerCode(event.target.value); setScannerFeedback('') }} placeholder="Scan or enter barcode" aria-label="Scan or enter product barcode" autoComplete="off"/></label><button type="submit" className="dark-button">Add</button><button type="button" className="light-button" onClick={() => setCameraOpen(true)}>Camera</button>{scannerFeedback && <p className="scanner-feedback" role="status">{scannerFeedback}</p>}</form><div className="cashier-categories">{categories.map(item => <button className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}</div></div><div className="cashier-grid"> <div className="cashier-products">{visible.map(product => <button className="cashier-product" key={product.id} onClick={() => add(product)}><img src={product.image_url || product.image} alt=""/><span>{product.name}</span><strong>{product.price.toLocaleString('en-EG')} EGP</strong><small>{product.stock} available</small></button>)}</div><aside className="cashier-cart"><h2><ShoppingCart size={18}/> Cart</h2>{cart.length ? cart.map(line => <div className="cashier-cart-line" key={line.id}><div><strong>{line.name}</strong><span>{line.price.toLocaleString('en-EG')} EGP</span></div><div><button onClick={() => change(line.id, line.quantity - 1)} aria-label="Decrease quantity">−</button><b>{line.quantity}</b><button onClick={() => change(line.id, line.quantity + 1)} aria-label="Increase quantity">+</button><button onClick={() => change(line.id, 0)} aria-label="Remove item"><X size={14}/></button></div></div>) : <p className="cashier-empty">Tap a product to begin.</p>}<textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Optional sale note" rows={2}/><select value={payment} onChange={event => setPayment(event.target.value)}><option>Cash</option><option>InstaPay</option><option>Card</option><option>Wallet</option></select><div className="cashier-total"><span>Total</span><strong>{total.toLocaleString('en-EG')} EGP</strong></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button full" disabled={!cart.length || busy} onClick={() => void complete()}>{busy ? 'Completing sale…' : 'Complete sale'} <Check size={15}/></button></aside></div>{cameraOpen && <BarcodeCamera onScan={barcode => { scanBarcode(barcode); setCameraOpen(false) }} onClose={() => setCameraOpen(false)}/>}</section>
}
