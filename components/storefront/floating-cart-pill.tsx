'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { FreeShippingProgress } from '@/components/free-shipping-progress'

type FloatingCartItem = {
  id: number | string
  name: string
  image?: string
  price: number
  quantity: number
  selectedColor?: string
  selected_color?: string
}

type FloatingCartPillProps = {
  cart: FloatingCartItem[]
  cartCount: number
  subtotal: number
  money: (value: number) => string
  isArabic: boolean
  onRemove: (item: FloatingCartItem) => void
  onOpenFullCart: () => void
  onCheckout: () => void
  targetRef: RefObject<HTMLButtonElement | null>
}

export function FloatingCartPill({ cart, cartCount, subtotal, money, isArabic, onRemove, onOpenFullCart, onCheckout, targetRef }: FloatingCartPillProps) {
  const [expanded, setExpanded] = useState(false)
  const [receiving, setReceiving] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!expanded) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setExpanded(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false) }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [expanded])

  useEffect(() => {
    if (!receiving) return
    const timeout = window.setTimeout(() => setReceiving(false), 500)
    return () => window.clearTimeout(timeout)
  }, [receiving])

  useEffect(() => {
    const node = targetRef.current
    if (!node) return
    const handleReceive = () => setReceiving(true)
    node.addEventListener('floating-cart-receive', handleReceive)
    return () => node.removeEventListener('floating-cart-receive', handleReceive)
  }, [targetRef])

  const label = isArabic ? 'عرض السلة' : 'View cart'
  const itemLabel = isArabic ? `${cartCount} منتج` : `${cartCount} ${cartCount === 1 ? 'item' : 'items'}`

  return <div className={`floating-cart-wrap${expanded ? ' is-expanded' : ''}`} ref={wrapRef} dir={isArabic ? 'rtl' : 'ltr'}>
    {expanded && <div className="floating-cart-panel" role="dialog" aria-label={isArabic ? 'سلة التسوق' : 'Your Cart'}>
      <div className="floating-cart-panel-head"><div><strong>{isArabic ? 'سلة التسوق' : 'Your Cart'}</strong><span>{cartCount}</span></div><button type="button" onClick={() => setExpanded(false)} aria-label={isArabic ? 'إغلاق السلة' : 'Close cart'}>×</button></div>
      <div className="floating-cart-items">{cart.map(item => <div className="floating-cart-item" key={`${item.id}-${item.selectedColor || item.selected_color || ''}`}><img src={item.image || '/taj-menna-hero.png'} alt=""/><div><strong>{item.name}</strong><small>{item.selectedColor || item.selected_color || (isArabic ? 'اللون الافتراضي' : 'Default color')}</small><b>{money(item.price)} · {item.quantity}</b></div><button type="button" onClick={() => onRemove(item)} aria-label={isArabic ? `حذف ${item.name}` : `Remove ${item.name}`}>×</button></div>)}</div>
      <FreeShippingProgress amount={subtotal} isArabic={isArabic}/>
      <div className="floating-cart-footer"><div><span>{isArabic ? 'الإجمالي الفرعي' : 'Subtotal'}</span><strong>{money(subtotal)}</strong></div><button type="button" className="floating-cart-open-full" onClick={() => { setExpanded(false); onOpenFullCart() }}>{isArabic ? 'السلة الكاملة' : 'Full cart'}</button><button type="button" className="dark-button" onClick={() => { setExpanded(false); onCheckout() }}>{isArabic ? 'إتمام الطلب' : 'Proceed to Checkout'}</button></div>
    </div>}
    <button type="button" ref={targetRef} className={`floating-cart-pill${cartCount === 0 ? ' is-empty' : ''}${receiving ? ' is-receiving floating-cart-pulse' : ''}`} onClick={() => expanded ? setExpanded(false) : setExpanded(true)} aria-expanded={expanded} aria-label={label}>
      <span className="floating-cart-thumbs">{cart.slice(-3).map(item => <img key={`${item.id}-${item.selectedColor || item.selected_color || ''}`} src={item.image || '/taj-menna-hero.png'} alt=""/>)}</span><span className="floating-cart-copy"><strong>{label}</strong><small>{itemLabel}</small></span>
    </button>
  </div>
}
