'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Banknote, ChevronDown, MessageCircle, RefreshCw, Share2, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/language-provider'
import { ProductReviews } from '@/components/product-reviews'
import { trackAddToCart, trackViewContent } from '@/lib/tracking-pixels'
import { readGuestCartItems, writeGuestCartItems } from '@/lib/customer-cart'
import { buildWebWhatsappUrl, sanitizeWhatsappNumber } from '@/lib/whatsapp'

type Product = { id: number | string; category?: string | null; price?: number | null; offer_active?: boolean | null; discount_percent?: number | null; stock?: number | null; colors?: unknown; reviews: unknown[]; settings: { whatsapp_phone?: string | null; whatsapp_number?: string | null; shipping_cost?: number | null; free_shipping_threshold?: number | null; low_stock_threshold?: number | null } | null }
const values = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

export default function ProductDetail({ product, productImages, productName, productDescription }: { product: Product; productImages: string[]; productName: string; productDescription: string }) {
  const { isArabic } = useLanguage()
  const [active, setActive] = useState(0)
  const [color, setColor] = useState('')
  const [currency, setCurrency] = useState<'EGP' | 'USD'>('EGP')
  const [quantity, setQuantity] = useState(1)
  const productColors = values(product.colors)
  const discount = product.offer_active ? Number(product.discount_percent ?? 0) : 0
  const price = Math.max(0, Number(product.price ?? 0) * (1 - discount / 100))
  const stock = Math.max(0, Number(product.stock ?? 0))
  const lowStockThreshold = Math.max(1, Number(product.settings?.low_stock_threshold) || 10)
  const threshold = Number(product.settings?.free_shipping_threshold ?? 0)
  const thresholdLabel = threshold > 0 ? `${threshold.toLocaleString()} EGP` : ''
  const displayDescription = productDescription || (isArabic ? 'قماش ناعم وانسيابي مصمم لراحة تدوم طوال اليوم.' : productDescription)
  const money = (amount: number) => currency === 'USD' ? `$${(amount / 48).toFixed(2)}` : `${amount.toLocaleString()} EGP`
  useEffect(() => { trackViewContent({ id: product.id, name: productName, category: product.category ?? '', value: price, currency }) }, [product.id, productName, product.category, price, currency])
  const addToBag = () => {
    if (stock <= 0 || (productColors.length > 0 && !color)) return
    const items = readGuestCartItems()
    const existing = items.find(item => item.id === Number(product.id) && (item.selectedColor ?? '') === color)
    writeGuestCartItems(existing ? items.map(item => item === existing ? { ...item, quantity: item.quantity + quantity } : item) : [...items, { id: Number(product.id), quantity, selectedColor: color }])
    trackAddToCart({ id: product.id, name: productName, category: product.category ?? '', value: price, currency, quantity })
    window.location.href = '/'
  }
  const shareProduct = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: productName, text: productDescription, url })
      else throw new Error('Web Share unavailable')
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      await navigator.clipboard?.writeText(url)
      toast.success(isArabic ? 'تم نسخ رابط المنتج' : 'Product link copied')
    }
  }
  const rawWhatsapp = product.settings?.whatsapp_phone || product.settings?.whatsapp_number
  const whatsapp = sanitizeWhatsappNumber(rawWhatsapp)
  const currentUrl = typeof window === 'undefined' ? `/product/${product.id}` : window.location.href
  const whatsappUrl = buildWebWhatsappUrl(whatsapp, `Hello Taj Menna, I am interested in ${productName}: ${currentUrl}`)
  return <main className="page-shell" dir={isArabic ? 'rtl' : 'ltr'}>
<div className="product-detail-page">
<div className="product-detail-topbar">
<Link className="text-button" href="/">{isArabic ? '→ العودة للتسوق' : '← Back to shop'}</Link>
<button type="button" className="product-detail-share" onClick={() => void shareProduct()} aria-label={isArabic ? 'مشاركة المنتج' : 'Share product'}>
<Share2 size={16}/>
<span>{isArabic ? 'مشاركة' : 'Share'}</span>
</button>
</div>
<div className="product-detail-grid">
<div className="product-detail-gallery">
<div className="product-detail-main-image">{productImages[active] && <Image src={productImages[active]} alt={`${productName} view ${active + 1}`} fill sizes="(max-width: 760px) 100vw, 55vw" priority className="object-cover" unoptimized />}{productImages.length > 1 && <span className="product-detail-counter">{active + 1} / {productImages.length}</span>}</div>{productImages.length > 1 && <div className="gallery-thumbs">{productImages.map((src, index) => <button type="button" className={active === index ? 'active' : ''} key={src} onClick={() => setActive(index)}>
<Image src={src} alt={`${productName} thumbnail ${index + 1}`} width={72} height={88} unoptimized />
</button>)}</div>}</div>
<section className="product-detail-copy">
<span className="eyebrow">{product.category || 'TAJ MENNA COLLECTION'}</span>
<h1>{productName}</h1>
<div className="product-detail-price-row">
<div className="product-detail-price">
<strong>{money(price)}</strong>{discount > 0 && <del>{money(Number(product.price ?? 0))}</del>}</div>
<label className="currency-control">
<span>Currency</span>
<select value={currency} onChange={event => setCurrency(event.target.value as 'EGP' | 'USD')}>
<option>EGP</option>
<option>USD</option>
</select>
</label>
</div>
<p>{productDescription}</p>{productColors.length > 0 && <div className="quick-colors">
<span className="form-section-label">{isArabic ? 'اختاري اللون' : 'Select a color'}</span>
<div className="color-options">{productColors.map(item => <button type="button" className={color === item ? 'active color-pill' : 'color-pill'} key={item} onClick={() => setColor(item)}>{item}</button>)}</div>
</div>}<p className={`product-stock-pill${stock === 0 ? ' is-out' : stock <= lowStockThreshold ? ' is-low' : ''}`}>
<span>●</span>{stock > 0 ? `${isArabic ? 'متوفر' : 'In stock'} · ${stock} ${isArabic ? 'متاح' : 'available'}` : (isArabic ? 'غير متوفر' : 'Out of stock')}</p>
<div className="product-buy-row">
<div className="quantity-stepper">
<button type="button" onClick={() => setQuantity(value => Math.max(1, value - 1))} disabled={quantity <= 1}>−</button>
<span>{quantity}</span>
<button type="button" onClick={() => setQuantity(value => Math.min(stock, value + 1))} disabled={quantity >= stock}>+</button>
</div>
<button type="button" className="dark-button full" disabled={stock <= 0 || (productColors.length > 0 && !color)} onClick={addToBag}>{isArabic ? 'إضافة إلى الحقيبة' : 'Add to Bag'}</button>
</div>
<a className="product-whatsapp-button" href={whatsappUrl} target="_blank" rel="noreferrer">
<MessageCircle size={17} strokeWidth={2.2} aria-hidden="true"/>{isArabic ? 'اسألي على واتساب' : 'Ask on WhatsApp'}</a>
<div className="product-trust-strip">
<span>
<Truck size={16}/>{thresholdLabel ? (isArabic ? `توصيل مجاني فوق ${thresholdLabel}` : `Free delivery over ${thresholdLabel}`) : (isArabic ? 'توصيل سريع' : 'Fast delivery')}</span>
<span>
<RefreshCw size={16}/>{isArabic ? 'استبدال سهل' : 'Easy exchanges'}</span>
<span>
<Banknote size={16}/>{isArabic ? 'الدفع عند الاستلام' : 'Cash on delivery'}</span>
</div>
<div className="product-detail-accordions">
<details>
<summary>{isArabic ? 'المقاس والقصة' : 'Size & Fit'}<ChevronDown size={15}/>
</summary>
<p>{isArabic ? 'قصة مريحة ومصممة لسهولة الحركة.' : 'Designed for a comfortable, considered fit.'}</p>
</details>
<details>
<summary>{isArabic ? 'الخامة والعناية' : 'Fabric & Care'}<ChevronDown size={15}/>
</summary>
<p dir="auto">{productDescription}</p>
</details>
<details>
<summary>{isArabic ? 'الشحن والاستبدال' : 'Shipping & Exchange'}<ChevronDown size={15}/>
</summary>
<p>{isArabic ? 'توصيل سريع واستبدال سهل حسب سياسة المتجر.' : 'Fast delivery and easy exchanges, subject to our store policy.'}</p>
</details>
</div>
<small>
{isArabic ? (
  <>
    يُحسب الشحن عند إتمام الطلب
    {thresholdLabel ? (
      <>
        {' · '}
        <span dir="ltr">توصيل مجاني فوق {thresholdLabel}</span>
      </>
    ) : null}
  </>
) : (
  <>Shipping calculated at checkout{thresholdLabel ? ` · Free delivery over ${thresholdLabel}` : ''}</>
)}
</small>
</section>
</div>
<div className="product-detail-reviews">
<ProductReviews productId={Number(product.id)} productName={productName} productCategory={product.category ?? undefined} />
</div>
</div>
</main>
}
