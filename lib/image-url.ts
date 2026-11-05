export const PRODUCT_IMAGE_FALLBACK = 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=150'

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

export function cleanImageUrl(imgData: ImageData): string {
  return resolveImageUrl(imgData) || PRODUCT_IMAGE_FALLBACK
}

export function getProductImage(product: { image_url?: unknown; images?: unknown; image_urls?: unknown } | null | undefined): string {
  if (!product) return PRODUCT_IMAGE_FALLBACK
  return resolveImageUrl(product.image_url) || resolveImageUrl(product.images) || resolveImageUrl(product.image_urls) || PRODUCT_IMAGE_FALLBACK
}
