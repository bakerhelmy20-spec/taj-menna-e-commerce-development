import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Taj Menna — Modest Fashion',
    short_name: 'Taj Menna',
    description: 'Thoughtfully crafted scarves and modest accessories, made for everyday elegance.',
    id: '/admin',
    start_url: '/admin',
    scope: '/',
    display: 'standalone',
    background_color: '#f3f0e8',
    theme_color: '#ffffff',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  }
}
