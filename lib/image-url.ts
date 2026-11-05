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
  // The database schema stores one image URL per product/order item.
  // Do not inspect nested relations or array-shaped image fields here.
  return resolveImageUrl(record.image_url)
}

export type ProductImageFields = { image_url?: unknown }

export function getProductThumbnail(product: ProductImageFields | null | undefined): string {
  return getImageUrl(product)
}

export function getProductImage(product: ProductImageFields | null | undefined): string {
  return getImageUrl(product)
}
