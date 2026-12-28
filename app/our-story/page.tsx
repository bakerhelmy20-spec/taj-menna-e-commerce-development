'use client'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { useLanguage } from '@/components/language-provider'

function StoryVideo({ src, label, poster }: { src: string; label: string; poster?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        void video.play().catch(() => undefined)
      } else {
        video.pause()
      }
    }, { threshold: 0.35 })
    observer.observe(video)
    return () => observer.disconnect()
  }, [])

  return <video ref={videoRef} loop muted playsInline controls poster={poster} className="story-video" aria-label={label}>
    <source src={src} type="video/mp4" />
    Your browser does not support the video player. Please visit the Taj Menna store to experience our story.
  </video>
}

const materials = [['Crepe','Fluid structure with a graceful drape for everyday elegance.'],['Chiffon','Light, airy layers that move beautifully and feel effortless.'],['Satin','A softly luminous finish for considered occasion dressing.']] as const
export default function OurStoryPage() { const { t, isArabic } = useLanguage(); return <main className="story-page" dir={isArabic ? 'rtl' : 'ltr'}><header className="story-header"><Link className="story-logo" href="/">Taj Menna</Link><Link className="story-back" href="/">{t('backToShop')}</Link></header><section className="story-hero" style={{ textAlign: 'start', marginBottom: 'clamp(90px, 12vw, 150px)' }}><span className="eyebrow">{t('storyEyebrow')}</span><h1>{t('story')}</h1><p dir={isArabic ? 'rtl' : 'ltr'}>{t('storyIntro')}</p></section><section className="story-intro"><div className="story-video-frame"><StoryVideo src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Video%202026-10-25%20at%208.40.12%20PM-twE00jUzBA1qarYn031UgUN6IwsZhx.mp4" poster="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Home%20_%20tajmenna-k04sNsqPAw2eEwhQBuYdFpIhoHA2d8.jpg" label="Taj Menna brand story video" /></div><div className="story-copy"><span className="eyebrow">{t('quietView')}</span><h2>{t('designed')}</h2><p>{t('storyIntro')}</p><p>{t('premiumBody')}</p></div></section><section className="story-materials"><div className="story-section-heading"><span className="eyebrow">{t('vision')}</span><h2>{t('materialsHeading')}</h2></div><div className="material-grid">{materials.map(([name, text], index) => <article className="material-card" key={name}><span>0{index + 1}</span><h3>{name}</h3><p>{text}</p></article>)}</div></section><section className="story-essence"><div className="story-video-frame story-video-frame-secondary"><StoryVideo src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/09078686573465-dpkKna2ZauOBrhD3RE8VkREDTAeq2t.mp4" label="Taj Menna collection detail video" /></div><div className="story-copy"><span className="eyebrow">{t('essence')}</span><h2>{t('essenceHeading')}</h2><p>{t('storyIntro')}</p><Link className="story-link" href="/#collection">{t('explore')}</Link></div></section><section className="story-closing"><p>“Wear what feels like you.”</p><span>— Taj Menna</span></section></main> }
