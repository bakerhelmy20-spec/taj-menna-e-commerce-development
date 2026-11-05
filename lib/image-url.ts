export const PRODUCT_IMAGE_FALLBACK = 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=150'
export const DEFAULT_FALLBACK_IMAGE = PRODUCT_IMAGE_FALLBACK

type ImageData = unknown

export function resolveImageUrl(imgData: ImageData): string {
  if (!imgData) return ''

  if (typeof imgData === 'object' && imgData !== null) {
    const record = imgData as Record<string, unknown>
    const candidate = record.url ?? record.display_url ?? record.secure_url ?? record.link
    return typeof candidate === 'string' ? resolveImageUrl(candidate) : ''
  }

  if (typeof imgData !== 'string') return ''
  const value = imgData.trim()
  if (!value) return ''

  if (value.startsWith('{') || value.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value)
      return resolveImageUrl(Array.isArray(parsed) ? parsed[0] : parsed)
    } catch {
      return ''
    }
  }

  const clean = value.split(',')[0].trim()
  return /^https?:\/\//i.test(clean) ? clean.replace(/^http:\/\//i, 'https://') : ''
}

export function getValidImageUrl(item: unknown): string {
  if (!item) return DEFAULT_FALLBACK_IMAGE
  if (typeof item === 'string') return resolveImageUrl(item) || DEFAULT_FALLBACK_IMAGE
  if (typeof item !== 'object') return DEFAULT_FALLBACK_IMAGE

  const record = item as Record<string, unknown>
  const nested = record.products && typeof record.products === 'object'
    ? (Array.isArray(record.products) ? record.products[0] : record.products) as Record<string, unknown>
    : null
  const directUrl = record.image_url ?? nested?.image_url
  const direct = resolveImageUrl(directUrl)
  if (direct) return direct

  for (const value of [record.images, record.image_urls, nested?.images, nested?.image_urls]) {
    const image = resolveImageUrl(value)
    if (image) return image
  }

  return DEFAULT_FALLBACK_IMAGE
}

export function cleanImageUrl(imgData: ImageData): string {
  return getValidImageUrl(imgData)
}

export function getProductImage(product: { image_url?: unknown; images?: unknown; image_urls?: unknown; products?: unknown } | null | undefined): string {
  return getValidImageUrl(product)
}
