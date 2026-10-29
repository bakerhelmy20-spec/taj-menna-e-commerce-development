import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { preconnect } from 'react-dom'
import './globals.css'
import { AppToaster } from '@/components/app-toaster'
import { DeploymentRefreshProvider } from '@/components/deployment-refresh'
import { Footer } from '@/components/footer'
import { LanguageProvider } from '@/components/language-provider'
import { getDeploymentVersion } from '@/lib/deployment-version'

export const metadata: Metadata = {
  title: 'تاج منة — Taj Menna',
  description: 'أوشحة مصممة بعناية للمرأة التي ترى الجمال في كل تفصيلة.',
  openGraph: { locale: 'ar_EG', alternateLocale: ['en_US'] },
  icons: {
    icon: '/logo.jpg',
    shortcut: '/logo.jpg',
    apple: '/logo.jpg',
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
  preconnect('https://fonts.googleapis.com')
  preconnect('https://fonts.gstatic.com', { crossOrigin: 'anonymous' })
  preconnect('https://hebbkx1anhila5yf.public.blob.vercel-storage.com')
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    preconnect(process.env.NEXT_PUBLIC_SUPABASE_URL, { crossOrigin: 'anonymous' })
  }

  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className="antialiased">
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
