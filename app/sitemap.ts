import type { MetadataRoute } from 'next'

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://v0-taj-meenna.vercel.app').replace(/\/+$/, '')

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date()
  let productEntries: MetadataRoute.Sitemap = []
  try {
    const { supabase } = await import('@/lib/supabase')
    if (supabase) {
      const { data } = await supabase.from('products').select('id, created_at').eq('is_published', true)
      productEntries = (data ?? []).map((product: { id: number; created_at: string | null }) => ({
        url: `${siteUrl}/product/${product.id}`,
        lastModified: product.created_at ? new Date(product.created_at) : lastModified,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }))
    }
  } catch (error) {
    console.warn('[Taj Menna] Product sitemap entries could not be loaded:', error)
  }

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${siteUrl}/our-story`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/faqs`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/delivery-and-returns`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
  ]

  return [...staticEntries, ...productEntries]
}
