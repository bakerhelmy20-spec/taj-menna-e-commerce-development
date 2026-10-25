'use client'

import { Globe } from 'lucide-react'

function InstagramIcon({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>
}
import { useLanguage } from '@/components/language-provider'

const instagram = 'https://www.instagram.com/taj_menna?srtk=dDk3aWVqb3FseTJs'
const logo = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/10101010-CCyyZSLgpFrIKri7cWYOoMysCHP786.jpeg'

function Logo() {
  return <div className="logo"><img className="brand-logo" src={logo} alt="Taj Menna" /><span className="brand-name">Taj Menna</span></div>
}

export function Footer() {
  const { isArabic, toggleLanguage } = useLanguage()
  const labels = isArabic ? { tagline: 'ثقة هادئة. جمالك كما هو.', care: 'خدمة العملاء', contact: 'تواصل معنا', faqs: 'الأسئلة الشائعة', delivery: 'التوصيل والاسترجاع', links: 'التسوق والروابط', collection: 'تشكيلتنا', story: 'قصتنا', shipping: 'سياسة الشحن', instagram: 'Taj Menna على إنستغرام', language: 'English', copyright: '© 2026 Taj Menna. جميع الحقوق محفوظة.' } : { tagline: 'Quietly confident. Beautifully you.', care: 'Customer care', contact: 'Contact us', faqs: 'FAQs', delivery: 'Delivery & returns', links: 'Shop & links', collection: 'Shop collection', story: 'Our story', shipping: 'Shipping policy', instagram: 'Taj Menna on Instagram', language: 'العربية', copyright: '© 2026 Taj Menna. All rights reserved.' }
  return <footer dir={isArabic ? 'rtl' : 'ltr'}><div className="footer-brand"><Logo/><p>{labels.tagline}</p><a className="footer-instagram" href={instagram} target="_blank" rel="noopener noreferrer" aria-label={labels.instagram}><InstagramIcon /><span>Instagram</span></a></div><div className="footer-column"><strong>{labels.care}</strong><a href="/contact">{labels.contact}</a><a href="/faqs">{labels.faqs}</a><a href="/delivery-and-returns">{labels.delivery}</a></div><div className="footer-column"><strong>{labels.links}</strong><a href="/#collection">{labels.collection}</a><a href="/our-story">{labels.story}</a><a href="/shipping-policy">{labels.shipping}</a></div><div className="footer-bottom"><span>{labels.copyright}</span><button className="language-switcher" onClick={toggleLanguage} aria-label={isArabic ? 'Switch to English' : 'التبديل إلى العربية'}><Globe size={14}/><span>{isArabic ? 'العربية' : 'EN'}</span><span aria-hidden="true">|</span><span>{isArabic ? 'EN' : 'العربية'}</span></button></div></footer>
}
