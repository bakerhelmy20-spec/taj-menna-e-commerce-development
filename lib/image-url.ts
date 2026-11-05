type ImageData = unknown

export function resolveImageUrl(imgData: ImageData): string {
  if (typeof imgData !== 'string') return ''
  const value = imgData.trim()
  if (!value) return ''
  if (value.startsWith('/') && !value.startsWith('//')) return value
  return /^https?:\/\//i.test(value) ? value.replace(/^http:\/\//i, 'https://') : ''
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
