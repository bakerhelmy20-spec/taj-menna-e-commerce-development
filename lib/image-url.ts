export const PRODUCT_IMAGE_FALLBACK = '/placeholder.png'

type ImageData = unknown

export function resolveImageUrl(imgData: ImageData): string {
  if (typeof imgData !== 'string') return ''
  const value = imgData.trim()
  if (!value) return ''
  if (value.startsWith('/') && !value.startsWith('//')) return value
  return /^https?:\/\//i.test(value) ? value.replace(/^http:\/\//i, 'https://') : ''
}

export function cleanImageUrl(imgData: ImageData): string {
  return resolveImageUrl(imgData) || PRODUCT_IMAGE_FALLBACK
}

export function getImageUrl(item: unknown): string {
  if (!item) return ''
  if (typeof item === 'string') return resolveImageUrl(item)
  if (typeof item !== 'object') return ''
  const record = item as Record<string, unknown>
  const product = record.product
  const direct = resolveImageUrl(record.image_url)
  if (direct) return direct
  if (product && typeof product === 'object') return resolveImageUrl((product as Record<string, unknown>).image_url)
  return ''
}

export type ProductImageFields = { image_url?: unknown; product?: unknown }

export function getProductThumbnail(product: ProductImageFields | null | undefined): string {
  return getImageUrl(product) || PRODUCT_IMAGE_FALLBACK
}

export function getProductImage(product: ProductImageFields | null | undefined): string {
  return getProductThumbnail(product)
}
