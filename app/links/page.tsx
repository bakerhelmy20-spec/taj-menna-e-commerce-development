import Image from 'next/image'
import { ArrowUpRight, Globe, MessageCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import styles from './links.module.css'

export const dynamic = 'force-dynamic'

type LinkSettings = {
  whatsapp_phone?: string | null
  whatsapp_number?: string | null
  facebook_url?: string | null
  instagram_url?: string | null
  tiktok_url?: string | null
  logo_url?: string | null
}

const fallbackSettings: LinkSettings = { logo_url: '/taj-menna-logo.png' }

function formatWhatsAppUrl(value: string | null | undefined) {
  const digits = String(value ?? '').replace(/\D/g, '')
  if (!digits) return ''
  const egyptian = digits.startsWith('01') ? `20${digits.slice(1)}` : digits
  return `https://wa.me/${egyptian}`
}

function SocialIcon({ name }: { name: 'facebook' | 'instagram' | 'tiktok' }) {
  if (name === 'facebook') return <svg className={styles.socialIcon} viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V4h-3c-3.3 0-5 2-5 5v3H6v4h3v8h4v-8h3.2l.8-4H13V9c0-.7.3-1 1-1Z" /></svg>
  if (name === 'instagram') return <svg className={styles.socialIcon} viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" className={styles.iconDot} /></svg>
  return <svg className={styles.socialIcon} viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h3.2c.3 2.2 1.5 3.5 3.8 3.8V10c-1.4-.1-2.7-.5-3.8-1.2v6.1a6.1 6.1 0 1 1-5.3-6v3.3a2.8 2.8 0 1 0 2.1 2.7V3Z" /></svg>
}

function ActionLink({ href, label, arabic, icon, external = true }: { href: string; label: string; arabic: string; icon: React.ReactNode; external?: boolean }) {
  return <a className={styles.action} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}><span className={styles.actionIcon}>{icon}</span><span className={styles.actionText}><strong className={styles.actionLabel}>{label}</strong><span className={styles.actionArabic} dir="rtl">{arabic}</span></span><ArrowUpRight className={styles.arrow} size={18} aria-hidden="true" /></a>
}

export default async function LinksPage() {
  const supabase = await createClient()
  const { data } = await supabase.from('store_settings').select('whatsapp_phone, whatsapp_number, facebook_url, instagram_url, tiktok_url, logo_url').eq('id', 1).maybeSingle()
  const settings = { ...fallbackSettings, ...(data ?? {}) } as LinkSettings
  const whatsapp = formatWhatsAppUrl(settings.whatsapp_phone || settings.whatsapp_number)
  const logo = settings.logo_url || '/taj-menna-logo.png'

  return <main className={styles.page}><div className={styles.shell}>
    <div className={styles.brandMark}><Image className={styles.logoImage} src={logo} alt="Taj Menna" width={112} height={112} priority unoptimized /></div>
    <p className={styles.kicker}>TAJ MENNA</p>
    <h1 className={styles.title}>TAJ MENNA <span className={styles.titleArabic}>· تاج منة</span></h1>
    <p className={styles.subtitle}>Quietly confident modest elegance.<br /><span className={styles.subtitleArabic} dir="rtl">أناقة محتشمة بثقة هادئة.</span></p>
    <nav className={styles.actions} aria-label="Taj Menna links">
      <ActionLink href="/" label="Website" arabic="تصفح المتجر الإلكتروني" icon={<Globe size={20} />} external={false} />
      {whatsapp && <ActionLink href={whatsapp} label="WhatsApp" arabic="واتساب" icon={<MessageCircle size={20} />} />}
      {settings.facebook_url && <ActionLink href={settings.facebook_url} label="Facebook" arabic="فيسبوك" icon={<SocialIcon name="facebook" />} />}
      {settings.instagram_url && <ActionLink href={settings.instagram_url} label="Instagram" arabic="انستجرام" icon={<SocialIcon name="instagram" />} />}
      {settings.tiktok_url && <ActionLink href={settings.tiktok_url} label="TikTok" arabic="تيك توك" icon={<SocialIcon name="tiktok" />} />}
    </nav>
    <p className={styles.footer}>TAJ MENNA <span className={styles.footerDot}>·</span> تاج منة</p>
  </div></main>
}
