import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Footer } from '@/components/footer'
import { LanguageProvider } from '@/components/language-provider'

export const metadata: Metadata = {
  title: 'Taj Menna — Modestly Yours',
  description: 'Thoughtfully crafted scarves for the woman who finds beauty in every detail.',
  icons: {
    icon: [
      {
        url: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Gemini_Generated_Image_apba3capba3capba-jVQLWHgc1hxNHoKWHHMl8FvZPDeKTn.jpg',
        type: 'image/jpeg',
      },
    ],
    shortcut: [
      {
        url: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Gemini_Generated_Image_apba3capba3capba-jVQLWHgc1hxNHoKWHHMl8FvZPDeKTn.jpg',
        type: 'image/jpeg',
      },
    ],
    apple: [
      {
        url: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Gemini_Generated_Image_apba3capba3capba-jVQLWHgc1hxNHoKWHHMl8FvZPDeKTn.jpg',
        type: 'image/jpeg',
      },
    ],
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
