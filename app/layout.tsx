import { Analytics } from '@vercel/analytics/next'
import { Cairo, Oswald, Poppins } from 'next/font/google'
import type { Metadata, Viewport } from 'next'
import { preconnect } from 'react-dom'

const cairo = Cairo({ subsets: ['arabic'], variable: '--font-cairo', display: 'swap', preload: true })
const oswald = Oswald({ subsets: ['latin'], variable: '--font-oswald', display: 'swap', preload: false })
const poppins = Poppins({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-poppins', display: 'swap', preload: false })
import './globals.css'
import './customer-account.css'
import { AppToaster } from '@/components/app-toaster'
import { DeploymentRefreshProvider } from '@/components/deployment-refresh'
import { Footer } from '@/components/footer'
import { LanguageProvider } from '@/components/language-provider'
import { getDeploymentVersion } from '@/lib/deployment-version'

export const metadata: Metadata = {
  title: 'Taj Menna — Modest Fashion',
  description: 'Thoughtfully crafted scarves and modest accessories, made for everyday elegance.',
  openGraph: { locale: 'en_US', alternateLocale: ['ar_EG'] },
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
