'use client'

import Image from 'next/image'
import { Globe, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { WhatsAppButton } from '@/components/whatsapp-button'
import { sanitizeWhatsappNumber } from '@/lib/whatsapp'
import { supabase } from '@/lib/supabase'
import { defaultStoreContactSettings, type StoreContactSettings } from '@/lib/store-settings'

function SocialIcon({ name, size = 19 }: { name: 'instagram' | 'facebook' | 'tiktok' | 'whatsapp'; size?: number }) {
  const paths = {
    instagram: <><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></>,
    facebook: <path d="M14 8h3V4h-3c-3.3 0-5 2-5 5v3H6v4h3v8h4v-8h3.2l.8-4H13V9c0-.7.3-1 1-1Z" fill="currentColor" stroke="none"/>,
    tiktok: <path d="M15 3h3.2c.3 2.2 1.5 3.5 3.8 3.8V10c-1.4-.1-2.7-.5-3.8-1.2v6.1a6.1 6.1 0 1 1-5.3-6v3.3a2.8 2.8 0 1 0 2.1 2.7V3Z" fill="currentColor" stroke="none"/>,
    whatsapp: <path d="M12 3a8.9 8.9 0 0 0-7.7 13.4L3 21l4.8-1.3A9 9 0 1 0 12 3Zm0 16.3a7.2 7.2 0 0 1-3.7-1l-.3-.2-2.8.8.8-2.7-.2-.3A7.2 7.2 0 1 1 12 19.3Zm4-5.3c-.2-.1-1.2-.6-1.4-.7-.2-.1-.3-.1-.5.1l-.6.8c-.2.2-.3.2-.5.1-1.7-.8-2.8-2.4-3-2.6-.2-.3 0-.4.1-.5l.4-.5c.1-.1.1-.3.2-.4 0-.1 0-.3-.1-.4l-.6-1.4c-.2-.4-.3-.4-.5-.4h-.4c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 3.8 3.4 1.4.6 1.9.7 2.6.6.4-.1 1.2-.5 1.4-1 .2-.5.2-.9.1-1-.1-.2-.2-.2-.5-.3Z" fill="currentColor" stroke="none"/>
  }[name]
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>
}
import { useLanguage } from '@/components/language-provider'

const logo = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/logo-3aXy9PelN5zaxp2luF2jiWCpn1gpOk.jpg'
const whatsappMessage = 'مرحباً، أريد الاستفسار عن منتجاتكم'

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
      setWhatsappNumber(sanitizeWhatsappNumber(data?.whatsapp_number))
    })
  }, [])
  const labels = isArabic ? { tagline: 'ثقة هادئة. جمالك كما هو.', care: 'خدمة العملاء', contact: 'تواصل معنا', faqs: 'الأسئلة الشائعة', delivery: 'التوصيل والاسترجاع', links: 'التسوق والروابط', collection: 'تشكيلتنا', story: 'قصتنا', shipping: 'سياسة الشحن', instagram: 'Taj Menna على إنستغرام', language: 'English', copyright: '© 2026 Taj Menna. جميع الحقوق محفوظة.' } : { tagline: 'Quietly confident. Beautifully you.', care: 'Customer care', contact: 'Contact us', faqs: 'FAQs', delivery: 'Delivery & returns', links: 'Shop & links', collection: 'Shop collection', story: 'Our story', shipping: 'Shipping policy', instagram: 'Taj Menna on Instagram', language: 'العربية', copyright: '© 2026 Taj Menna. All rights reserved.' }
  return <footer dir={isArabic ? 'rtl' : 'ltr'}><div className="footer-brand"><Logo/><p>{labels.tagline}</p><div className="footer-socials" aria-label="Social media links">{contact.instagram_url && <a className="footer-social-link" href={contact.instagram_url} target="_blank" rel="noopener noreferrer" aria-label={labels.instagram}><SocialIcon name="instagram" /></a>}{contact.facebook_url && <a className="footer-social-link" href={contact.facebook_url} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><SocialIcon name="facebook" /></a>}{contact.tiktok_url && <a className="footer-social-link" href={contact.tiktok_url} target="_blank" rel="noopener noreferrer" aria-label="TikTok"><SocialIcon name="tiktok" /></a>}<WhatsAppButton className="footer-social-link" phone={whatsappNumber} message={whatsappMessage} ariaLabel="WhatsApp"><SocialIcon name="whatsapp" /></WhatsAppButton></div></div><div className="footer-column"><strong>{labels.care}</strong><a href="/contact">{labels.contact}</a><a href="/faqs">{labels.faqs}</a><a href="/delivery-and-returns">{labels.delivery}</a></div><div className="footer-column"><strong>{labels.links}</strong><a href="/#collection">{labels.collection}</a><a href="/our-story">{labels.story}</a><a href="/delivery-and-returns">{labels.shipping}</a></div><div className="footer-bottom"><span>{labels.copyright}</span><button className="language-switcher" onClick={toggleLanguage} aria-label={isArabic ? 'Switch to English' : 'التبديل إلى العربية'}><Globe size={14}/><span>{isArabic ? 'العربية' : 'EN'}</span><span aria-hidden="true">|</span><span>{isArabic ? 'EN' : 'العربية'}</span></button></div><WhatsAppButton className="whatsapp-float" phone={whatsappNumber} message={whatsappMessage} ariaLabel="Contact Taj Menna on WhatsApp"><MessageCircle size={22}/></WhatsAppButton></footer>
}
