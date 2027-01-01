import { Analytics } from '@vercel/analytics/next'
import { Cairo, Oswald, Poppins } from 'next/font/google'
import type { Metadata, Viewport } from 'next'
import { preconnect } from 'react-dom'
import Script from 'next/script'

const cairo = Cairo({ subsets: ['arabic'], variable: '--font-cairo', display: 'swap', preload: true })
const oswald = Oswald({ subsets: ['latin'], variable: '--font-oswald', display: 'swap', preload: false })
const poppins = Poppins({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-poppins', display: 'swap', preload: false })
import './globals.css'
import './customer-account.css'
import './styles/theme.css'
import './styles/rtl.css'
import { AppToaster } from '@/components/app-toaster'
import { DeploymentRefreshProvider } from '@/components/deployment-refresh'
import { Footer } from '@/components/footer'
import { LanguageProvider } from '@/components/language-provider'
import { getDeploymentVersion } from '@/lib/deployment-version'

const fallbackSiteUrl = 'https://v0-taj-meenna.vercel.app'
const configuredSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_ENV === 'production'
    ? fallbackSiteUrl
    : process.env.VERCEL_URL?.trim()) ||
  fallbackSiteUrl

function getMetadataBase() {
  if (!configuredSiteUrl) return new URL(fallbackSiteUrl)

  try {
    const siteUrl = new URL(
      /^https?:\/\//i.test(configuredSiteUrl) ? configuredSiteUrl : `https://${configuredSiteUrl}`,
    )
    siteUrl.protocol = 'https:'
    siteUrl.pathname = '/'
    siteUrl.search = ''
    siteUrl.hash = ''
    return siteUrl
  } catch {
    return new URL(fallbackSiteUrl)
  }
}

const metadataBase = getMetadataBase()

export const metadata: Metadata = {
  metadataBase,
  title: 'Taj Menna — Modest Fashion',
  description: 'Thoughtfully crafted scarves and modest accessories, made for everyday elegance.',
  openGraph: {
    type: 'website',
    siteName: 'Taj Menna',
    title: 'Taj Menna — Modest Fashion',
    description: 'Thoughtfully crafted scarves and modest accessories, made for everyday elegance.',
    locale: 'en_US',
    alternateLocale: ['ar_EG'],
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        type: 'image/jpeg',
        alt: 'Taj Menna modest fashion and scarves',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Taj Menna — Modest Fashion',
    description: 'Thoughtfully crafted scarves and modest accessories, made for everyday elegance.',
    images: ['/og-image.jpg'],
  },
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/icon-192.png',
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  preconnect('https://hebbkx1anhila5yf.public.blob.vercel-storage.com')
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    preconnect(process.env.NEXT_PUBLIC_SUPABASE_URL, { crossOrigin: 'anonymous' })
  }

  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://i.ibb.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://i.ibb.co" />
      </head>
      <body className={`${cairo.variable} ${oswald.variable} ${poppins.variable} antialiased`}>
        {process.env.NEXT_PUBLIC_META_PIXEL_ID && (
          <>
            <Script id="meta-pixel" strategy="afterInteractive">
              {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${process.env.NEXT_PUBLIC_META_PIXEL_ID}');fbq('track','PageView');`}
            </Script>
            <noscript><img height="1" width="1" style={{ display: 'none' }} src={`https://www.facebook.com/tr?id=${process.env.NEXT_PUBLIC_META_PIXEL_ID}&ev=PageView&noscript=1`} alt="" /></noscript>
          </>
        )}
        {process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID && (
          <Script id="tiktok-pixel" strategy="afterInteractive">
            {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie'];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i='https://analytics.tiktok.com/i18n/pixel/events.js';ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=d.createElement('script');o.type='text/javascript';o.async=!0;o.src=i+'?sdkid='+e+'&lib='+t;var a=d.getElementsByTagName('script')[0];a.parentNode.insertBefore(o,a)};ttq.load('${process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID}');ttq.page()}(window,document,'ttq');`}
          </Script>
        )}
        <DeploymentRefreshProvider currentVersion={getDeploymentVersion()}>
          <LanguageProvider>
            {children}
            <Footer />
            <AppToaster />
          </LanguageProvider>
        </DeploymentRefreshProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
