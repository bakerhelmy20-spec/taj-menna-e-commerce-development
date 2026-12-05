'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import JsBarcode from 'jsbarcode'
import { LoaderCircle, Printer, Search, X } from 'lucide-react'

export type BarcodeProduct = {
  id: number
  name: string
  price: number
  stock: number
  barcode: string
}

type BarcodeLabel = BarcodeProduct & { labelIndex: number }

export function BarcodePrintManager({
  products,
  onEnsureBarcode,
  onClose,
}: {
  products: BarcodeProduct[]
  onEnsureBarcode: (id: number) => Promise<string>
  onClose: () => void
}) {
  const [mode, setMode] = useState<'all' | 'specific'>('all')
  const [counts, setCounts] = useState<Record<number, number>>({})
  const [search, setSearch] = useState('')
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null)
  const [specificCount, setSpecificCount] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [printLabels, setPrintLabels] = useState<BarcodeLabel[]>([])
  const [printRequested, setPrintRequested] = useState(false)
  const [portalReady, setPortalReady] = useState(false)
  const svgRefs = useRef(new Map<string, SVGSVGElement>())

  useEffect(() => setPortalReady(true), [])

  useEffect(() => {
    if (!printRequested || !printLabels.length) return
    document.body.dataset.barcodePrint = 'true'
    document.documentElement.dataset.barcodePrint = 'true'
    const cleanup = () => {
      delete document.body.dataset.barcodePrint
      delete document.documentElement.dataset.barcodePrint
      setPrintRequested(false)
      setPrintLabels([])
    }
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => window.print())
    })
    window.addEventListener('afterprint', cleanup, { once: true })
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('afterprint', cleanup)
      delete document.body.dataset.barcodePrint
      delete document.documentElement.dataset.barcodePrint
    }
  }, [printRequested, printLabels])

  useEffect(() => {
    for (const label of printLabels) {
      const key = `${label.id}-${label.labelIndex}`
      const svg = svgRefs.current.get(key)
      if (!svg) continue
      try {
        JsBarcode(svg, label.barcode, {
          format: 'CODE128',
          lineColor: '#000',
          width: 1.5,
          height: 36,
          displayValue: false,
          margin: 0,
        })
      } catch (barcodeError) {
        svg.replaceChildren()
        setError(barcodeError instanceof Error ? `Could not render barcode ${label.barcode}: ${barcodeError.message}` : `Could not render barcode ${label.barcode}.`)
        setPrintRequested(false)
      }
    }
  }, [printLabels])

  const inStockProducts = useMemo(() => products.filter(product => product.stock > 0), [products])
  const selectedProduct = products.find(product => product.id === selectedProductId) ?? null
  const matches = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query || selectedProduct) return []
    return products
      .filter(product => `${product.name} ${product.barcode}`.toLocaleLowerCase().includes(query))
      .slice(0, 8)
  }, [products, search, selectedProduct])

  const updateCount = (id: number, value: string) => {
    const parsed = value === '' ? 0 : Number(value)
    setCounts(current => ({ ...current, [id]: parsed }))
  }

  const print = async () => {
    setError('')
    const requested = mode === 'all'
      ? inStockProducts.map(product => ({ product, count: counts[product.id] ?? product.stock }))
      : selectedProduct ? [{ product: selectedProduct, count: specificCount }] : []

    if (!requested.length) {
      setError(mode === 'all' ? 'There are no in-stock products to print.' : 'Search for and select a product first.')
      return
    }
    if (requested.some(item => !Number.isSafeInteger(item.count) || item.count < 0)) {
      setError('Label counts must be whole numbers of zero or more.')
      return
    }
    const positive = requested.filter(item => item.count > 0)
    if (!positive.length) {
      setError('Set at least one product label count above zero.')
      return
    }

    setBusy(true)
    try {
      const labels: BarcodeLabel[] = []
      for (const { product, count } of positive) {
        const barcode = await onEnsureBarcode(product.id)
        if (!/^[\x20-\x7E]+$/.test(barcode)) {
          throw new Error(`Barcode for ${product.name} must contain printable ASCII characters only.`)
        }
        for (let labelIndex = 0; labelIndex < count; labelIndex += 1) {
          labels.push({ ...product, barcode, labelIndex })
        }
      }
      setPrintLabels(labels)
      setPrintRequested(true)
    } catch (printError) {
      setError(printError instanceof Error ? printError.message : 'Could not prepare barcode labels.')
    } finally {
      setBusy(false)
    }
  }

  const printRoot = portalReady && printLabels.length > 0
    ? createPortal(
        <div className="barcode-label-print-root" aria-hidden="true">
          <div className="barcode-label-grid">
            {printLabels.map(label => {
              const key = `${label.id}-${label.labelIndex}`
              return (
                <article className="barcode-label" key={key}>
                  <span className="barcode-label-brand">Taj Menna</span>
                  <strong className="barcode-label-title">{label.name}</strong>
                  <span className="barcode-label-price">{label.price.toLocaleString('en-EG')} EGP</span>
                  <svg
                    ref={element => {
                      if (element) svgRefs.current.set(key, element)
                      else svgRefs.current.delete(key)
                    }}
                    className="barcode-label-svg"
                    role="img"
                    aria-label={`Code128 barcode ${label.barcode}`}
                  />
                  <span className="barcode-label-code">{label.barcode}</span>
                </article>
              )
            })}
          </div>
        </div>,
        document.body,
      )
    : null

  return (
    <>
      <div className="overlay barcode-setup-overlay" onClick={onClose}>
        <section
          className="form-modal barcode-setup-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="barcode-setup-title"
          onClick={event => event.stopPropagation()}
        >
          <div className="drawer-head">
            <div>
              <span className="eyebrow">PRODUCT LABELS</span>
              <h2 id="barcode-setup-title">Print barcodes</h2>
              <p className="form-intro">Choose products and set how many labels to print.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close barcode setup"><X /></button>
          </div>

          <div className="barcode-print-modes" role="group" aria-label="Product selection mode">
            <button type="button" className={mode === 'all' ? 'active' : ''} onClick={() => { setMode('all'); setError('') }}>
              All products <small>{inStockProducts.length} in stock</small>
            </button>
            <button type="button" className={mode === 'specific' ? 'active' : ''} onClick={() => { setMode('specific'); setError('') }}>
              Specific product
            </button>
          </div>

          {mode === 'all' ? (
            <div className="barcode-product-list">
              {inStockProducts.length ? inStockProducts.map(product => (
                <label className="barcode-product-row" key={product.id}>
                  <span><strong>{product.name}</strong><small>{product.barcode} · Stock {product.stock}</small></span>
                  <span className="barcode-count-input"><small>Labels</small><input type="number" min="0" step="1" value={counts[product.id] ?? product.stock} onChange={event => updateCount(product.id, event.target.value)} aria-label={`Label count for ${product.name}`} /></span>
                </label>
              )) : <p className="barcode-empty">No products currently have stock available.</p>}
            </div>
          ) : (
            <div className="barcode-specific-picker">
              <label className="barcode-search-field">
                <span>Search by product name or barcode</span>
                <span className="barcode-search-input"><Search size={16} /><input value={search} onChange={event => { setSearch(event.target.value); setSelectedProductId(null); setError('') }} placeholder="Type a name or barcode" autoComplete="off" /></span>
              </label>
              {matches.length > 0 && (
                <div className="barcode-search-results" role="listbox" aria-label="Matching products">
                  {matches.map(product => (
                    <button type="button" role="option" aria-selected={false} key={product.id} onClick={() => { setSelectedProductId(product.id); setSearch(`${product.name} · ${product.barcode}`); setSpecificCount(product.stock) }}>
                      <span><strong>{product.name}</strong><small>{product.barcode}</small></span><small>Stock {product.stock}</small>
                    </button>
                  ))}
                </div>
              )}
              {selectedProduct && (
                <div className="barcode-selected-product">
                  <div><strong>{selectedProduct.name}</strong><span>{selectedProduct.barcode} · {selectedProduct.price.toLocaleString('en-EG')} EGP · Stock {selectedProduct.stock}</span></div>
                  <label>Labels<input type="number" min="0" step="1" value={specificCount} onChange={event => setSpecificCount(event.target.value === '' ? 0 : Number(event.target.value))} /></label>
                </div>
              )}
            </div>
          )}

          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="barcode-setup-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button type="button" className="dark-button" onClick={() => void print()} disabled={busy || (mode === 'all' && !inStockProducts.length)} aria-busy={busy}>
              {busy ? <LoaderCircle className="barcode-loading-icon" size={16} /> : <Printer size={16} />}
              {busy ? 'Preparing labels…' : 'Print labels'}
            </button>
          </div>
        </section>
      </div>
      {printRoot}
    </>
  )
}
