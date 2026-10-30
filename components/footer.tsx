'use client'

import Image from 'next/image'
import { Globe, Music2, MessageCircle } from 'lucide-react'
import { useEffect, useState, type MouseEvent } from 'react'
import { supabase } from '@/lib/supabase'
import { defaultStoreContactSettings, type StoreContactSettings } from '@/lib/store-settings'

function InstagramIcon({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>
}
import { useLanguage } from '@/components/language-provider'

const logo = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/logo-3aXy9PelN5zaxp2luF2jiWCpn1gpOk.jpg'
const whatsappMessage = 'مرحباً، أريد الاستفسار عن منتجاتكم'

function normalizeWhatsappNumber(phone: unknown) {
  const digits = phone?.toString().replace(/\D/g, '') ?? ''
  return digits.replace(/^00+/, '')
}

function Logo() {
  return <div className="logo"><Image className="brand-logo" src={logo} alt="Taj Menna" width={48} height={48} sizes="48px" loading="lazy" /><span className="brand-name">TAJ MENNA</span></div>
}

export function Footer() {
  const { isArabic, toggleLanguage } = useLanguage()
  const [contact, setContact] = useState<StoreContactSettings>(defaultStoreContactSettings)
  const [whatsappNumber, setWhatsappNumber] = useState('')
  useEffect(() => {
    if (!supabase) return
    void supabase.from('store_settings').select('whatsapp_number, instagram_url, facebook_url, tiktok_url').eq('id', 1).maybeSingle().then((result: { data: { whatsapp_number?: unknown; instagram_url?: unknown; facebook_url?: unknown; tiktok_url?: unknown } | null; error: unknown }) => { const { data, error } = result
      if (error) {
        console.warn('[v0] Contact settings load failed:', error)
        return
      }
      if (data) setContact({ whatsapp_number: String(data.whatsapp_number ?? ''), instagram_url: String(data.instagram_url ?? ''), facebook_url: String(data.facebook_url ?? ''), tiktok_url: String(data.tiktok_url ?? ''), shipping_cost: contact.shipping_cost })
      setWhatsappNumber(normalizeWhatsappNumber(data?.whatsapp_number))
    })
  }, [])
  const encodedMessage = encodeURIComponent(whatsappMessage)
  const handleWhatsappClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    if (!whatsappNumber) return

    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent)
    if (isIOS) {
      window.location.href = `whatsapp://send?phone=${whatsappNumber}&text=${encodedMessage}`
      return
    }

    window.open(`https://wa.me/${whatsappNumber}?text=${encodedMessage}`, '_blank', 'noopener,noreferrer')
  }
  const labels = isArabic ? { tagline: 'ثقة هادئة. جمالك كما هو.', care: 'خدمة العملاء', contact: 'تواصل معنا', faqs: 'الأسئلة الشائعة', delivery: 'التوصيل والاسترجاع', links: 'التسوق والروابط', collection: 'تشكيلتنا', story: 'قصتنا', shipping: 'سياسة الشحن', instagram: 'Taj Menna على إنستغرام', language: 'English', copyright: '© 2026 Taj Menna. جميع الحقوق محفوظة.' } : { tagline: 'Quietly confident. Beautifully you.', care: 'Customer care', contact: 'Contact us', faqs: 'FAQs', delivery: 'Delivery & returns', links: 'Shop & links', collection: 'Shop collection', story: 'Our story', shipping: 'Shipping policy', instagram: 'Taj Menna on Instagram', language: 'العربية', copyright: '© 2026 Taj Menna. All rights reserved.' }
  return <footer dir={isArabic ? 'rtl' : 'ltr'}><div className="footer-brand"><Logo/><p>{labels.tagline}</p>{contact.instagram_url && <a className="footer-instagram" href={contact.instagram_url} target="_blank" rel="noopener noreferrer" aria-label={labels.instagram}><InstagramIcon /><span>Instagram</span></a>}{contact.facebook_url && <a className="footer-instagram" href={contact.facebook_url} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><Globe size={16}/><span>Facebook</span></a>}{contact.tiktok_url && <a className="footer-instagram" href={contact.tiktok_url} target="_blank" rel="noopener noreferrer" aria-label="TikTok"><Music2 size={16}/><span>TikTok</span></a>}{whatsappNumber && <a className="footer-instagram" href="#whatsapp" onClick={handleWhatsappClick} aria-label="WhatsApp"><MessageCircle size={16}/><span>WhatsApp</span></a>}</div><div className="footer-column"><strong>{labels.care}</strong><a href="/contact">{labels.contact}</a><a href="/faqs">{labels.faqs}</a><a href="/delivery-and-returns">{labels.delivery}</a></div><div className="footer-column"><strong>{labels.links}</strong><a href="/#collection">{labels.collection}</a><a href="/our-story">{labels.story}</a><a href="/shipping-policy">{labels.shipping}</a></div><div className="footer-bottom"><span>{labels.copyright}</span><button className="language-switcher" onClick={toggleLanguage} aria-label={isArabic ? 'Switch to English' : 'التبديل إلى العربية'}><Globe size={14}/><span>{isArabic ? 'العربية' : 'EN'}</span><span aria-hidden="true">|</span><span>{isArabic ? 'EN' : 'العربية'}</span></button></div>{whatsappNumber && <a className="whatsapp-float" href="#whatsapp" onClick={handleWhatsappClick} aria-label="Contact Taj Menna on WhatsApp"><MessageCircle size={22}/></a>}</footer>
}
