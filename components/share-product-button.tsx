'use client'

import { Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/language-provider'

export function ShareProductButton({ productId, productName, variant = 'button' }: { productId: number | string; productName: string; variant?: 'button' | 'icon' }) {
  const { isArabic } = useLanguage()
  const share = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const url = `${window.location.origin}/product/${productId}`
    const copyLink = async () => {
      try {
        await navigator.clipboard.writeText(url)
      } catch {
        const textarea = document.createElement('textarea')
        textarea.value = url
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        textarea.remove()
      }
      toast.success(isArabic ? 'تم نسخ رابط المنتج' : 'Product link copied')
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: productName, text: isArabic ? 'شوفي المنتج ده من تاج منة:' : 'Check out this piece from Taj Menna:', url })
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        await copyLink()
      }
      return
    }
    await copyLink()
  }
  return <button type="button" className={`share-product-button share-product-button-${variant}`} onClick={share} aria-label={isArabic ? 'مشاركة المنتج' : 'Share product'} title={isArabic ? 'مشاركة المنتج' : 'Share product'}><Share2 size={variant === 'icon' ? 16 : 15} aria-hidden="true" />{variant === 'button' && <span>{isArabic ? 'مشاركة المنتج' : 'Share'}</span>}</button>
}
