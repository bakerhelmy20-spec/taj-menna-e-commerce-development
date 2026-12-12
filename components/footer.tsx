'use client'

import Image from 'next/image'
import { MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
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

function Logo({ settings, isArabic }: { settings: StoreContactSettings; isArabic: boolean }) {
  const name = isArabic ? settings.brand_name_ar || settings.brand_name : settings.brand_name
  return <div className="logo"><Image className="brand-logo" src={settings.logo_url || '/taj-menna-logo.png'} alt={name || 'Taj Menna'} width={768} height={768} sizes="56px" loading="lazy" unoptimized /><span className="brand-name">{name || 'Taj Menna'}</span></div>
}

export function Footer() {
  const pathname = usePathname()
  const { isArabic } = useLanguage()
  const whatsappMessage = isArabic ? 'مرحباً، أريد الاستفسار عن منتجاتكم' : 'Hello, I have a question about your products.'
  const [contact, setContact] = useState<StoreContactSettings>(defaultStoreContactSettings)
  const [whatsappNumber, setWhatsappNumber] = useState('')
  useEffect(() => {
    if (!supabase) return
    const load = () => void supabase.from('store_settings').select('whatsapp_number, instagram_url, facebook_url, tiktok_url, brand_name, brand_name_ar, logo_url').eq('id', 1).maybeSingle().then((result: { data: Partial<StoreContactSettings> | null; error: unknown }) => { const { data, error } = result
      if (error) {
        console.warn('[v0] Contact settings load failed:', error)
        return
      }
      if (data) setContact(current => ({ ...current, ...data, whatsapp_number: String(data.whatsapp_number ?? current.whatsapp_number), instagram_url: String(data.instagram_url ?? current.instagram_url), facebook_url: String(data.facebook_url ?? current.facebook_url), tiktok_url: String(data.tiktok_url ?? current.tiktok_url), brand_name: String(data.brand_name || current.brand_name), brand_name_ar: String(data.brand_name_ar || current.brand_name_ar), logo_url: String(data.logo_url || current.logo_url) }))
      setWhatsappNumber(sanitizeWhatsappNumber(data?.whatsapp_number))
    })
    load()
    const onUpdate = (event: Event) => { const detail = (event as CustomEvent<Partial<StoreContactSettings>>).detail; if (detail) setContact(current => ({ ...current, ...detail })) }
    window.addEventListener('store-settings-updated', onUpdate)
    return () => window.removeEventListener('store-settings-updated', onUpdate)
  }, [])
  if (pathname?.startsWith('/kiosk') || pathname?.startsWith('/admin')) return null
  const brandName = contact.brand_name || defaultStoreContactSettings.brand_name
  const labels = isArabic ? { tagline: 'ثقة هادئة. جمالك كما هو.', care: 'خدمة العملاء', faqs: 'الأسئلة الشائعة', delivery: 'التوصيل والاسترجاع', links: 'التسوق والروابط', collection: 'تشكيلتنا', story: 'قصتنا', instagram: `${brandName} على إنستغرام`, copyright: `© 2027 ${brandName}. جميع الحقوق محفوظة.` } : { tagline: 'Quietly confident. Beautifully you.', care: 'Customer care', faqs: 'FAQs', delivery: 'Delivery & returns', links: 'Shop & links', collection: 'Shop collection', story: 'Our story', instagram: `${brandName} on Instagram`, copyright: `© 2027 ${brandName}. All rights reserved.` }
  return (
    <footer dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="footer-brand">
        <Logo settings={contact} isArabic={isArabic}/>
        <p>{labels.tagline}</p>
        <div className="footer-socials" aria-label="Social media links">
          {contact.instagram_url && <a className="footer-social-link" href={contact.instagram_url} target="_blank" rel="noopener noreferrer" aria-label={labels.instagram}><SocialIcon name="instagram" /></a>}
          {contact.facebook_url && <a className="footer-social-link" href={contact.facebook_url} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><SocialIcon name="facebook" /></a>}
          {contact.tiktok_url && <a className="footer-social-link" href={contact.tiktok_url} target="_blank" rel="noopener noreferrer" aria-label="TikTok"><SocialIcon name="tiktok" /></a>}
          <WhatsAppButton className="footer-social-link" phone={whatsappNumber} message={whatsappMessage} ariaLabel="WhatsApp"><SocialIcon name="whatsapp" /></WhatsAppButton>
        </div>
      </div>
      <div className="footer-column">
        <strong>{labels.care}</strong>
        <a href="/faqs">{labels.faqs}</a>
        <a href="/delivery-and-returns">{labels.delivery}</a>
      </div>
      <div className="footer-column">
        <strong>{labels.links}</strong>
        <a href="/#collection">{labels.collection}</a>
        <a href="/our-story">{labels.story}</a>
      </div>
      <div className="footer-bottom"><span>{labels.copyright}</span></div>
      <WhatsAppButton className="whatsapp-float" phone={whatsappNumber} message={whatsappMessage} ariaLabel="Contact Taj Menna on WhatsApp"><MessageCircle size={22}/></WhatsAppButton>
    </footer>
  )
}
