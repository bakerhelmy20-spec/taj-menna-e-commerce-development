import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ProductDetail from '@/components/product-detail'
import { createClient } from '@/lib/supabase/server'

type ProductRow = {
  id: number | string
  title?: string | null
  name?: string | null
  description?: string | null
  category?: string | null
  price?: number | null
  offer_active?: boolean | null
  discount_percent?: number | null
  image_url?: string | null
  image_urls?: unknown
  images?: unknown
  stock?: number | null
  colors?: unknown
}

type ProductData = ProductRow & { reviews: Array<{ id: string; customer_name: string; rating: number; comment: string; created_at: string }>; settings: { whatsapp_number?: string | null; shipping_cost?: number | null; free_shipping_threshold?: number | null } | null }

function productName(product: ProductRow) { return product.title?.trim() || product.name?.trim() || 'Taj Menna product' }
function strings(value: unknown) { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [] }
function images(product: ProductRow) { return [...new Set([product.image_url, ...strings(product.image_urls), ...strings(product.images)].filter((item): item is string => Boolean(item)))] }
function description(product: ProductRow) { return product.description?.trim() || `Discover ${productName(product)} from Taj Menna's thoughtfully crafted modest fashion collection.` }

async function getProduct(productId: number): Promise<ProductData | null> {
  try {
    const supabase = await createClient()
    const { data: product, error } = await supabase.from('products').select('id,title,name,description,category,price,offer_active,discount_percent,image_url,image_urls,images,stock,colors').eq('id', productId).eq('is_published', true).maybeSingle()
    if (error) {
      console.error('[Taj Menna] Product query failed:', { productId, error })
      return null
    }
    if (!product) return null
    const [{ data: reviews }, { data: settings }] = await Promise.all([
      supabase.from('reviews').select('id,customer_name,rating,comment,created_at').eq('product_id', product.id).eq('is_approved', true).order('created_at', { ascending: false }),
      supabase.from('store_settings').select('whatsapp_number,shipping_cost,free_shipping_threshold').eq('id', 1).maybeSingle(),
    ])
    return { ...(product as ProductRow), reviews: reviews ?? [], settings }
  } catch (error) {
    console.warn('[Taj Menna] Product page query failed:', error)
    return null
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const productId = Number(id)
  if (!Number.isFinite(productId)) return { title: 'Product not found | Taj Menna' }
  const product = await getProduct(productId)
  if (!product) return { title: 'Product not found | Taj Menna' }
  const name = productName(product)
  const image = images(product)[0]
  return {
    title: `${name} | Taj Menna`,
    description: description(product),
    openGraph: { title: name, description: description(product), type: 'website', ...(image ? { images: [{ url: image, alt: name }] } : {}) },
    twitter: { card: 'summary_large_image', title: name, description: description(product), ...(image ? { images: [image] } : {}) },
  }
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const productId = Number(id)
  if (!Number.isFinite(productId)) notFound()
  const product = await getProduct(productId)
  if (!product) notFound()
  return <ProductDetail product={product} productImages={images(product)} productName={productName(product)} productDescription={description(product)} />
}
