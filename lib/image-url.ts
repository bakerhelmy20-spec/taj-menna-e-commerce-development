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

export function getValidImageUrl(item: unknown): string {
  if (!item) return PRODUCT_IMAGE_FALLBACK

  if (typeof item === 'string' || Array.isArray(item)) {
    return resolveImageUrl(item) || PRODUCT_IMAGE_FALLBACK
  }

  if (typeof item === 'object') {
    const record = item as Record<string, unknown>
    const nestedProduct = record.product ?? record.products
    const directUrl = record.image_url ?? record.image
    const imageList = record.images ?? record.image_urls
    return resolveImageUrl(directUrl) || resolveImageUrl(imageList) || getValidImageUrl(nestedProduct)
  }

  return PRODUCT_IMAGE_FALLBACK
}

export const getImageUrl = (item: unknown): string => getValidImageUrl(item)

export type ProductImageFields = {
  image?: unknown
  image_url?: unknown
  image_urls?: unknown
  images?: unknown
  products?: unknown
}

export function getProductThumbnail(product: ProductImageFields | null | undefined): string {
  if (!product) return PRODUCT_IMAGE_FALLBACK

  const candidates = [product.image_url, product.image, product.images, product.image_urls]
  for (const candidate of candidates) {
    const resolved = resolveImageUrl(candidate)
    if (resolved) return resolved
  }

  return getValidImageUrl(product.products)
}

export function getProductImage(product: ProductImageFields | null | undefined): string {
  return getProductThumbnail(product)
}
