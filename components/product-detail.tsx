'use client'

import Image from 'next/image'
import Link from 'next/link'
import { MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/components/language-provider'
import { ProductReviews } from '@/components/product-reviews'
import { trackAddToCart, trackViewContent } from '@/lib/tracking-pixels'
import { readGuestCartItems, writeGuestCartItems } from '@/lib/customer-cart'
import { buildWebWhatsappUrl, sanitizeWhatsappNumber } from '@/lib/whatsapp'

type Product = { id: number | string; category?: string | null; price?: number | null; offer_active?: boolean | null; discount_percent?: number | null; stock?: number | null; colors?: unknown; reviews: unknown[]; settings: { whatsapp_phone?: string | null; whatsapp_number?: string | null; shipping_cost?: number | null; free_shipping_threshold?: number | null } | null }
const values = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

export default function ProductDetail({ product, productImages, productName, productDescription }: { product: Product; productImages: string[]; productName: string; productDescription: string }) {
  const { isArabic } = useLanguage()
  const [active, setActive] = useState(0)
  const [color, setColor] = useState('')
  const [currency, setCurrency] = useState<'EGP' | 'USD'>('EGP')
  const productColors = values(product.colors)
  const discount = product.offer_active ? Number(product.discount_percent ?? 0) : 0
  const price = Math.max(0, Number(product.price ?? 0) * (1 - discount / 100))
  const money = (amount: number) => currency === 'USD' ? `$${(amount / 48).toFixed(2)}` : `${amount.toLocaleString()} EGP`
  useEffect(() => { trackViewContent({ id: product.id, name: productName, category: product.category ?? '', value: price, currency }) }, [product.id])
  const addToBag = () => {
    if (Number(product.stock ?? 0) <= 0 || (productColors.length > 0 && !color)) return
    const items = readGuestCartItems()
    const existing = items.find(item => item.id === Number(product.id) && (item.selectedColor ?? '') === color)
    writeGuestCartItems(existing ? items.map(item => item === existing ? { ...item, quantity: item.quantity + 1 } : item) : [...items, { id: Number(product.id), quantity: 1, selectedColor: color }])
    trackAddToCart({ id: product.id, name: productName, category: product.category ?? '', value: price, currency, quantity: 1 })
    window.location.href = '/'
  }
  const rawWhatsapp = product.settings?.whatsapp_phone || product.settings?.whatsapp_number
  const whatsapp = sanitizeWhatsappNumber(rawWhatsapp)
  const currentUrl = typeof window === 'undefined' ? `/product/${product.id}` : window.location.href
  const whatsappUrl = buildWebWhatsappUrl(whatsapp, `Hello Taj Menna, I am interested in ${productName}: ${currentUrl}`)
  return <main className="page-shell" dir={isArabic ? 'rtl' : 'ltr'}><div className="product-detail-page"><Link className="text-button" href="/">← {isArabic ? 'العودة للتسوق' : 'Back to shop'}</Link><div className="product-detail-grid"><div className="product-detail-gallery"><div className="product-detail-main-image">{productImages[active] && <Image src={productImages[active]} alt={`${productName} view ${active + 1}`} fill sizes="(max-width: 760px) 100vw, 55vw" priority className="object-cover" unoptimized />}</div>{productImages.length > 1 && <div className="gallery-thumbs">{productImages.map((src, index) => <button type="button" className={active === index ? 'active' : ''} key={src} onClick={() => setActive(index)}><Image src={src} alt={`${productName} thumbnail ${index + 1}`} width={72} height={88} unoptimized /></button>)}</div>}</div><section className="product-detail-copy"><span className="eyebrow">{product.category || 'TAJ MENNA COLLECTION'}</span><h1>{productName}</h1><div className="product-detail-price"><strong>{money(price)}</strong>{discount > 0 && <del>{money(Number(product.price ?? 0))}</del>}</div><p>{productDescription}</p><label className="currency-control">Currency<select value={currency} onChange={event => setCurrency(event.target.value as 'EGP' | 'USD')}><option>EGP</option><option>USD</option></select></label>{productColors.length > 0 && <div className="quick-colors"><span className="form-section-label">{isArabic ? 'اختاري اللون' : 'Select a color'}</span><div className="color-options">{productColors.map(item => <button type="button" className={color === item ? 'active color-pill' : 'color-pill'} key={item} onClick={() => setColor(item)}>{item}</button>)}</div></div>}<p className="stock-status">{Number(product.stock ?? 0) > 0 ? `${product.stock} available` : 'Out of stock'}</p><button type="button" className="dark-button full" disabled={Number(product.stock ?? 0) <= 0 || (productColors.length > 0 && !color)} onClick={addToBag}>{isArabic ? 'إضافة إلى الحقيبة' : 'Add to Bag'}</button><a className="product-whatsapp-button" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={17} strokeWidth={2.2} aria-hidden="true" />{isArabic ? 'اسألي على واتساب' : 'Ask on WhatsApp'}</a><small>Shipping calculated at checkout{product.settings?.free_shipping_threshold ? ` · Free delivery over ${product.settings.free_shipping_threshold} EGP` : ''}</small></section></div><ProductReviews productId={Number(product.id)} productName={productName} productCategory={product.category ?? undefined} /></div></main>
}
