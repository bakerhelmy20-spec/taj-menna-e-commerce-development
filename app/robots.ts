import type { MetadataRoute } from 'next'

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://v0-taj-meenna.vercel.app').replace(/\/+$/, '')

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/admin-dashboard',
        '/admin-login',
        '/account',
        '/api',
        '/auth',
        '/login',
        '/register',
        '/checkout',
        '/cart',
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
