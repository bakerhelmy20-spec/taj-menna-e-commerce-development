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
  const nestedProduct = record.product
  const product = nestedProduct && typeof nestedProduct === 'object'
    ? nestedProduct as Record<string, unknown>
    : null

  // image_url is the canonical products and order_items column: a plain text URL.
  const directUrl = resolveImageUrl(record.image_url) ||
    resolveImageUrl(product?.image_url) ||
    resolveImageUrl(record.image)
  if (directUrl) return directUrl

  // Keep compatibility with older rows that may still expose image arrays.
  for (const value of [record.images, record.image_urls, product?.images, product?.image_urls]) {
    if (Array.isArray(value)) {
      const firstUrl = resolveImageUrl(value[0])
      if (firstUrl) return firstUrl
    }
  }

  return ''
}

export type ProductImageFields = { image_url?: unknown; product?: unknown }

export function getProductThumbnail(product: ProductImageFields | null | undefined): string {
  return getImageUrl(product) || PRODUCT_IMAGE_FALLBACK
}

export function getProductImage(product: ProductImageFields | null | undefined): string {
  return getProductThumbnail(product)
}
