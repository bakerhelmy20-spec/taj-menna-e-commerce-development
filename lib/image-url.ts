type ImageData = unknown

export function resolveImageUrl(imgData: ImageData): string {
  if (typeof imgData !== 'string') return ''
  const value = imgData.trim()
  if (!value) return ''
  // image_url is stored as a plain URL string. Keep absolute HTTP(S) URLs
  // unchanged so they can be rendered immediately without JSON parsing.
  if (/^https?:\/\//i.test(value)) return value
  return value.startsWith('/') && !value.startsWith('//') ? value : ''
}

export function cleanImageUrl(imgData: ImageData): string {
  return resolveImageUrl(imgData)
}

export function getImageUrl(item: unknown): string {
  if (!item) return ''
  if (typeof item === 'string') return resolveImageUrl(item)
  if (typeof item !== 'object') return ''

  const record = item as Record<string, unknown>
  const product = record.product && typeof record.product === 'object' ? record.product as Record<string, unknown> : null
  const products = record.products && typeof record.products === 'object' && !Array.isArray(record.products)
    ? record.products as Record<string, unknown>
    : Array.isArray(record.products) && record.products[0] && typeof record.products[0] === 'object'
      ? record.products[0] as Record<string, unknown>
      : null
  const imageUrls = product?.image_urls ?? products?.image_urls
  const firstGalleryImage = Array.isArray(imageUrls) ? imageUrls[0] : undefined
  return resolveImageUrl(record.image_url) || resolveImageUrl(product?.image_url) || resolveImageUrl(products?.image_url) || resolveImageUrl(firstGalleryImage)
}

export type ProductImageFields = { image_url?: unknown; image_urls?: unknown }

export function getProductThumbnail(product: ProductImageFields | null | undefined): string {
  return getImageUrl(product)
}

export function getProductImage(product: ProductImageFields | null | undefined): string {
  return getImageUrl(product)
}
