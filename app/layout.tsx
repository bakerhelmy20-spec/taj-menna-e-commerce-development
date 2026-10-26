import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Footer } from '@/components/footer'
import { LanguageProvider } from '@/components/language-provider'

export const metadata: Metadata = {
  title: 'Taj Menna — Modestly Yours',
  description: 'Thoughtfully crafted scarves for the woman who finds beauty in every detail.',
  icons: {
    icon: [{ url: '/taj-menna-icon.svg', type: 'image/svg+xml' }],
    shortcut: [{ url: '/taj-menna-icon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/taj-menna-icon.svg', type: 'image/svg+xml' }],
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
  return (
    <html lang="en">
      <body className="antialiased">
        <LanguageProvider>
          {children}
          <Footer />
        </LanguageProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
