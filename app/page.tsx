'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import useSWR from 'swr'
import { supabase } from '@/lib/supabase'
import { defaultStoreContactSettings, type StoreContactSettings } from '@/lib/store-settings'
import { useDeploymentRefreshProtection } from '@/components/deployment-refresh'
import { useLanguage } from '@/components/language-provider'
import { WhatsAppButton } from '@/components/whatsapp-button'
import { AdminReviews, ProductReviews, RatingSummary, useReviewStats } from '@/components/product-reviews'
import { sanitizeWhatsappNumber } from '@/lib/whatsapp'
import type { AnalyticsData, AnalyticsRange } from '@/components/admin-analytics'
import { ArrowRight, Camera, BarChart3, Pencil, Trash2, Bell, Check, ChevronDown, ChevronLeft, CircleUserRound, CreditCard, Heart, LayoutDashboard, MapPin, Package, Plus, Search, Settings, ShoppingBag, ShoppingCart, Star, Truck, Users, X, Eye, Download, SlidersHorizontal, Menu, ToggleLeft, ToggleRight, MessageCircle } from 'lucide-react'
import { notify, type NotificationType } from '@/lib/notifications'
import { CouponManagement } from '@/components/coupon-management'
import { CourierDashboard } from '@/components/courier-dashboard'
import { adminPathForTab, adminTabFromPath, fetchStaffRole, isAdminPath, staffHomePath, type StaffUser } from '@/lib/staff-roles'

const AdminAnalyticsPanel = dynamic(
  () => import('@/components/admin-analytics').then(({ AdminAnalytics }) => AdminAnalytics),
  {
    ssr: false,
    loading: () => <div className="admin-card" role="status" aria-label="Loading analytics" aria-busy="true" />,
  },
)

const AdminSettingsPanel = dynamic(
  () => import('@/components/admin-settings').then(({ AdminSettings }) => AdminSettings),
  {
    ssr: false,
    loading: () => <div className="settings-stack" role="status" aria-label="Loading settings" aria-busy="true" />,
  },
)

type Product = { id: number; name: string; description: string; category: string; price: number; oldPrice?: number; rating: number; image: string; imageUrls: string[]; stock: number; colors: string[]; published: boolean; createdAt: number }

function LazyViewportVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.pause()
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void video.play().catch(() => undefined)
      else video.pause()
    }, { threshold: 0.25 })
    observer.observe(video)
    return () => {
      observer.disconnect()
      video.pause()
    }
  }, [])

  return <video ref={videoRef} muted loop playsInline poster={poster} preload="none" aria-label={label}><source src={src} type="video/mp4" /></video>
}


function parseColors(_value: unknown): string[] { return [] }

const PRODUCT_IMAGE_BUCKET = 'product-images'
const PRODUCT_IMAGE_FALLBACK = '/taj-menna-hero.png'
const PRODUCT_IMAGE_MAX_BYTES = 10 * 1024 * 1024
const PRODUCT_IMAGE_MIME_TYPES = new Set(['image/avif', 'image/gif', 'image/jpeg', 'image/png', 'image/webp'])
const PRODUCT_UPLOAD_CONCURRENCY = 3
const PRODUCT_COLUMNS = 'id,title,description,category,price,image_url,images,image_urls,stock,is_published,created_at'
const PRODUCT_COLUMNS_WITH_COLORS = 'id,title,description,category,price,image_url,images,image_urls,stock,colors,is_published,created_at'
const ADMIN_ORDER_COLUMNS = 'id,order_number,customer_name,customer_email,customer_phone,subtotal_amount,shipping_fee,total_amount,created_at,status,delivery_address,city,governorate,location_url,notes,payment_method,courier_id'
const ADMIN_ORDER_ITEMS_COLUMNS = 'order_id,quantity,unit_price,color,products(title,category)'
const HERO_IMAGE_URL = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/%D9%87%D9%8A%D8%B1%D9%882-ANQgtBdD9Ow6NSq318D2OZZaku93a4.jpeg'

function validateProductImageFile(file: File): string | null {
  if (!PRODUCT_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) return `${file.name || 'Selected file'} is not a supported image. Choose JPEG, PNG, WebP, GIF, or AVIF.`
  if (file.size <= 0) return `${file.name || 'Selected image'} is empty.`
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) return `${file.name || 'Selected image'} is larger than 10 MB.`
  return null
}

function normalizeProductImageUrl(value: string): string | null {
  const candidate = value.trim()
  if (!candidate || /^(?:blob|data):/i.test(candidate)) return null
  if (candidate.startsWith('/') && !candidate.startsWith('//')) return candidate
  try {
    const url = new URL(candidate)
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null
    return url.href
  } catch {
    return null
  }
}

type CartItem = Product & { quantity: number; selectedColor: string; selected_color: string }
type Order = { dbId: string; courierId: string | null; id: string; customer: string; email?: string; phone: string; subtotal?: number; shippingFee: number; total: number; date: string; status: string; address: string; city?: string; locationUrl?: string | null; notes?: string; payment: string; items: string[] }
type OrderItemProduct = { title?: string; category?: string }
type OrderItemRow = { order_id: string; quantity: number; unit_price: number; color?: string | null; products?: OrderItemProduct | OrderItemProduct[] | null }
type ProductRow = { id: number | string; title: string | null; description: unknown; category: string | null; price: number | string | null; image_url: string | null; images?: unknown; image_urls?: unknown; stock: number | string | null; colors?: unknown; is_published: boolean | null; created_at: string | null }
type AdminOrderRow = { id: string; order_number: string; customer_name: string | null; customer_email: string | null; customer_phone: string | null; subtotal_amount: number | string | null; shipping_fee: number | string | null; total_amount: number | string | null; created_at: string; status: string | null; delivery_address: string | null; city: string | null; governorate: string | null; location_url: string | null; notes: string | null; payment_method: string | null; courier_id: string | null; order_items?: OrderItemRow[] }
type AppliedCoupon = { code: string; discountType: 'percentage' | 'fixed' | 'free_shipping'; discountValue: number; discountAmount: number }
const getOrderItemProduct = (products: OrderItemRow['products']) => Array.isArray(products) ? products[0] : products
type DashboardMetrics = { revenue: number; orders: number; products: number; customers: number }

function getAnalyticsCutoff(range: AnalyticsRange) {
  if (range === 'all') return 0
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  if (range === 'today') return date.getTime()
  date.setDate(date.getDate() - (range === '7d' ? 6 : 29))
  return date.getTime()
}

const categories = ['All', 'Chiffon', 'Crepe', 'Jersey', 'Cotton Lycra', 'Silk', 'Accessories']
const productCategories = categories.slice(1)
const getDisplayCategory = (value: string) => value === 'Cotton' ? 'Cotton Lycra' : value

const EGYPTIAN_GOVERNORATES = [
  { name: 'Cairo', arabicName: 'القاهرة' },
  { name: 'Giza', arabicName: 'الجيزة' },
  { name: 'Alexandria', arabicName: 'الإسكندرية' },
  { name: 'Aswan', arabicName: 'أسوان' },
  { name: 'Asyut', arabicName: 'أسيوط' },
  { name: 'Beheira', arabicName: 'البحيرة' },
  { name: 'Beni Suef', arabicName: 'بني سويف' },
  { name: 'Dakahlia', arabicName: 'الدقهلية' },
  { name: 'Damietta', arabicName: 'دمياط' },
  { name: 'Fayoum', arabicName: 'الفيوم' },
  { name: 'Gharbia', arabicName: 'الغربية' },
  { name: 'Ismailia', arabicName: 'الإسماعيلية' },
  { name: 'Kafr El Sheikh', arabicName: 'كفر الشيخ' },
  { name: 'Luxor', arabicName: 'الأقصر' },
  { name: 'Matrouh', arabicName: 'مطروح' },
  { name: 'Minya', arabicName: 'المنيا' },
  { name: 'Monufia', arabicName: 'المن��فية' },
  { name: 'New Valley', arabicName: 'الوادي الجديد' },
  { name: 'North Sinai', arabicName: 'شمال سيناء' },
  { name: 'Port Said', arabicName: 'بورسعيد' },
  { name: 'Qalyubia', arabicName: 'القليوبية' },
  { name: 'Qena', arabicName: 'قنا' },
  { name: 'Red Sea', arabicName: 'البحر الأحمر' },
  { name: 'Sharqia', arabicName: 'الشرقية' },
  { name: 'Sohag', arabicName: 'سوهاج' },
  { name: 'South Sinai', arabicName: 'جنوب سيناء' },
  { name: 'Suez', arabicName: 'السويس' },
] as const

const TAJ_MENNA_LOGO_URL = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/logo-3aXy9PelN5zaxp2luF2jiWCpn1gpOk.jpg'

function OptimizedContentImage({ src, alt, loading = 'lazy', decoding = 'async', className, onClick }: { src: string; alt: string; loading?: 'eager' | 'lazy'; decoding?: 'async' | 'sync' | 'auto'; className?: string; onClick?: React.MouseEventHandler<HTMLImageElement> }) {
  return <Image src={src} alt={alt} width={1200} height={1200} sizes="(max-width: 768px) 100vw, 679px" loading={loading} decoding={decoding} className={className} onClick={onClick} quality={75} />
}

function Logo() { return <div className="logo"><Image className="brand-logo" src={TAJ_MENNA_LOGO_URL} alt="Taj Menna" width={48} height={48} sizes="48px" priority /><span className="brand-name">TAJ MENNA</span></div> }
function Stars({ rating }: { rating: number }) { return <span className="stars" aria-label={`${rating} out of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={12} fill={i <= Math.round(rating) ? 'currentColor' : 'none'} />)}</span> }
function describeError(error: unknown) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object') {
    const details = error as { message?: string; details?: string; hint?: string; code?: string }
    return [details.message, details.details, details.hint, details.code ? `code ${details.code}` : ''].filter(Boolean).join(' · ') || JSON.stringify(error)
  }
  return String(error)
}

function isMissingProductColorsColumn(error: unknown) {
  if (!error || typeof error !== 'object') return false
  const { code, message } = error as { code?: string; message?: string }
  return (code === '42703' || code === 'PGRST204') && typeof message === 'string' && (/products\.colors/i.test(message) || /colors.*schema cache/i.test(message))
}

function isMissingOrderItemColorColumn(error: unknown) {
  if (!error || typeof error !== 'object') return false
  const { code, message } = error as { code?: string; message?: string }
  return (code === '42703' || code === 'PGRST204') && typeof message === 'string' && (/order_items\.color/i.test(message) || /color.*schema cache/i.test(message))
}

export default function Page() {
  const { isArabic, t } = useLanguage()
  const ui = { shop: t('shop'), story: t('story'), search: t('search'), collection: t('collection'), bag: t('yourBag'), selection: t('yourSelection'), emptyBag: t('emptyBag'), checkout: t('checkout'), contact: t('contact') }
  const reviewStats = useReviewStats()
  const [view, setView] = useState<'store' | 'admin'>('store')
  const [adminUser, setAdminUser] = useState<StaffUser | null>(null)
  const [adminLoginOpen, setAdminLoginOpen] = useState(false)
  const [isAdminRoute, setIsAdminRoute] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('featured')
  const [cart, setCart] = useState<CartItem[]>([])
  const [selectedColors, setSelectedColors] = useState<Record<number, string>>({})
  const [colorRequired, setColorRequired] = useState<number | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [removingKeys, setRemovingKeys] = useState<string[]>([])
  const [quickView, setQuickView] = useState<Product | null>(null)
  const [checkout, setCheckout] = useState(false)
  const [confirmation, setConfirmation] = useState<{ id: string; subtotal: number; shippingFee: number; total: number; customer: string; phone: string; address: string; city: string; items: string } | null>(null)
  const [adminTab, setAdminTab] = useState('Overview')
  const [currency, setCurrency] = useState('EGP')
  const [storeSettings, setStoreSettings] = useState<StoreContactSettings>(defaultStoreContactSettings)
  const shippingCost = storeSettings.shipping_cost
  const whatsappNumber = sanitizeWhatsappNumber(storeSettings.whatsapp_number)
  const [search, setSearch] = useState('')
  const [productModal, setProductModal] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [metrics, setMetrics] = useState<DashboardMetrics>({ revenue: 0, orders: 0, products: 0, customers: 0 })
  const [metricsReady, setMetricsReady] = useState(false)
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData>({ orders: [], items: [] })
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('all')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const adminRefreshTimer = useRef<number | null>(null)
  const productColorsSupportedRef = useRef<boolean | null>(null)

  const loadProductRows = async (publishedOnly: boolean) => {
    if (!supabase) return { data: null, error: new Error('Supabase is not configured.') }

    const createQuery = (columns: string) => {
      const query = supabase.from('products').select(columns)
      const filteredQuery = publishedOnly ? query.eq('is_published', true) : query
      return filteredQuery.order('created_at', { ascending: false })
    }

    const includeColors = productColorsSupportedRef.current !== false
    let result = await createQuery(includeColors ? PRODUCT_COLUMNS_WITH_COLORS : PRODUCT_COLUMNS)

    if (includeColors && isMissingProductColorsColumn(result.error)) {
      productColorsSupportedRef.current = false
      result = await createQuery(PRODUCT_COLUMNS)
    } else if (!result.error && includeColors) {
      productColorsSupportedRef.current = true
    }

    return result
  }

  useEffect(() => {
    const handleSettingsUpdate = (event: Event) => { const detail = (event as CustomEvent<StoreContactSettings>).detail; if (detail) setStoreSettings(detail) }
    window.addEventListener('store-settings-updated', handleSettingsUpdate)
    return () => window.removeEventListener('store-settings-updated', handleSettingsUpdate)
  }, [])

  useEffect(() => {
    if (!supabase) return
    void supabase.from('store_settings').select('whatsapp_number, instagram_url, facebook_url, tiktok_url, shipping_cost').eq('id', 1).maybeSingle().then((result: { data: { shipping_cost?: unknown; whatsapp_number?: unknown; instagram_url?: unknown; facebook_url?: unknown; tiktok_url?: unknown } | null; error: unknown }) => { const { data, error } = result
      if (error) {
        console.warn('[v0] Store settings load failed:', describeError(error))
        return
      }
  const value = Number(data?.shipping_cost)
  setStoreSettings(current => ({ ...current, shipping_cost: Number.isFinite(value) && value >= 0 ? value : current.shipping_cost, whatsapp_number: String(data?.whatsapp_number ?? current.whatsapp_number), instagram_url: String(data?.instagram_url ?? current.instagram_url), facebook_url: String(data?.facebook_url ?? current.facebook_url), tiktok_url: String(data?.tiktok_url ?? current.tiktok_url) }))
    })
  }, [])

  const storefrontProductsKey = typeof window !== 'undefined' && supabase && !isAdminPath(window.location.pathname, window.location.search)
    ? 'storefront-products'
    : null

  const { error: storefrontProductsError } = useSWR<Product[]>(
    storefrontProductsKey,
    async () => {
      try {
        const { data, error } = await loadProductRows(true)
        if (error) {
          console.warn('[v0] Storefront products load failed:', describeError(error))
          return []
        }
        return ((data ?? []) as ProductRow[]).map((p) => ({ id: Number(p.id), name: p.title ?? 'Product', description: typeof p.description === 'string' ? p.description : '', category: p.category ?? '', price: Number(p.price ?? 0), rating: 0, image: p.image_url ?? PRODUCT_IMAGE_FALLBACK, imageUrls: Array.isArray(p.images) && p.images.length ? p.images : Array.isArray(p.image_urls) && p.image_urls.length ? p.image_urls : (p.image_url ? [p.image_url] : []), stock: Number(p.stock ?? 0), colors: parseColors(p.colors), published: Boolean(p.is_published), createdAt: new Date(p.created_at ?? Date.now()).getTime() }))
      } catch (error) {
        console.warn('[v0] Storefront products fetch failed:', describeError(error))
        return []
      }
    },
    { onSuccess: (data) => setProducts(data) },
  )

  useDeploymentRefreshProtection(
    cart.length > 0 ||
      cartOpen ||
      checkout ||
      confirmation !== null ||
      quickView !== null ||
      productModal ||
      editingProduct !== null ||
      adminLoginOpen ||
      mobileMenuOpen ||
      (view === 'admin' && adminTab === 'Settings'),
  )

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search)
    const isCourierRoute = window.location.pathname === '/courier' || searchParams.get('staff') === 'courier'
    if (!isCourierRoute) return
    document.body.classList.add('courier-app-route')
    return () => document.body.classList.remove('courier-app-route')
  }, [])

  useEffect(() => {
    const client = supabase
    const adminRoute = isAdminPath(window.location.pathname, window.location.search)
    setIsAdminRoute(adminRoute)
    if (!client) { if (adminRoute) setAdminLoginOpen(true); return }
    void client.auth.getUser().then(async ({ data: { user } }: { data: { user: { id: string; email?: string | null } | null } }) => {
      if (!user) { if (adminRoute) setAdminLoginOpen(true); return }
      const role = await fetchStaffRole(client, user.id)
      if (!role) { if (adminRoute) setAdminLoginOpen(true); return }
      const staffUser: StaffUser = { id: user.id, email: user.email ?? undefined, role }
      setAdminUser(staffUser)
      if (adminRoute) enterStaffView(staffUser)
    })
  }, [])

  const enterStaffView = (staffUser: StaffUser) => {
    setView('admin')
    if (staffUser.role === 'courier') {
      if (window.location.pathname !== staffHomePath('courier')) window.history.replaceState(null, '', staffHomePath('courier'))
      return
    }
    setAdminTab(adminTabFromPath(window.location.pathname))
    void loadAdminData(staffUser)
  }

  const changeAdminTab = (tab: string) => {
    setAdminTab(tab)
    if (isAdminPath(window.location.pathname, window.location.search)) window.history.replaceState(null, '', adminPathForTab(tab))
  }

  const loadAdminData = async (userOverride = adminUser) => {
    if (!supabase || userOverride?.role !== 'admin') return
    if (adminRefreshTimer.current !== null) {
      window.clearTimeout(adminRefreshTimer.current)
      adminRefreshTimer.current = null
    }
    const [productResult, orderResult, orderItemsResult, publishedCount] = await Promise.all([
      loadProductRows(false),
      supabase.schema('public').from('orders').select(ADMIN_ORDER_COLUMNS).order('created_at', { ascending: false }),
      supabase.schema('public').from('order_items').select(ADMIN_ORDER_ITEMS_COLUMNS),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_published', true),
    ])
    const productRows = (productResult.data ?? []) as ProductRow[]
    const orderItems = (orderItemsResult.data ?? []) as OrderItemRow[]
    const orderRows = ((orderResult.data ?? []) as AdminOrderRow[]).map((order) => ({
      ...order,
      order_items: orderItems.filter((item) => item.order_id === order.id),
    }))
    const uniqueCustomers = new Set(orderRows.map((row) => `${row.customer_email ?? ''}|${row.customer_phone ?? ''}`).filter((key) => key !== '|')).size

    setMetrics({
      revenue: orderResult.error ? 0 : orderRows.reduce((sum, row) => sum + Number(row.total_amount ?? 0), 0),
      orders: orderResult.error ? 0 : orderRows.length,
      products: publishedCount.error ? 0 : publishedCount.count ?? 0,
      customers: orderResult.error ? 0 : uniqueCustomers,
    })
    setMetricsReady(!publishedCount.error && !orderResult.error)

    if (!productResult.error && productResult.data) {
      setProducts(productRows.map((p) => ({ id: Number(p.id), name: p.title ?? 'Product', description: typeof p.description === 'string' ? p.description : '', category: p.category ?? '', price: Number(p.price ?? 0), rating: 4.8, image: p.image_url ?? PRODUCT_IMAGE_FALLBACK, imageUrls: Array.isArray(p.images) && p.images.length ? p.images : Array.isArray(p.image_urls) && p.image_urls.length ? p.image_urls : (p.image_url ? [p.image_url] : []), stock: Number(p.stock ?? 0), colors: parseColors(p.colors), published: Boolean(p.is_published), createdAt: new Date(p.created_at ?? Date.now()).getTime() })))
    }

    if (!orderResult.error && orderResult.data) {
      setOrders(orderRows.map((o) => ({ dbId: o.id, courierId: o.courier_id ?? null, id: o.order_number, customer: o.customer_name ?? '', email: o.customer_email ?? undefined, phone: o.customer_phone ?? '', subtotal: Number(o.subtotal_amount ?? Number(o.total_amount) - Number(o.shipping_fee ?? 0)), shippingFee: Number(o.shipping_fee ?? 0), total: Number(o.total_amount ?? 0), date: new Date(o.created_at).toLocaleString(), status: o.status ?? 'Pending', address: o.delivery_address ?? '', city: [o.city, o.governorate].filter(Boolean).join(', '), locationUrl: o.location_url ?? null, notes: o.notes ?? undefined, payment: o.payment_method ?? '', items: (o.order_items ?? []).map((item) => `${getOrderItemProduct(item.products)?.title ?? 'Product'}${item.color ? ` · Color: ${item.color}` : ''} × ${item.quantity} · ${money(Number(item.unit_price))} each · ${money(Number(item.unit_price) * item.quantity)}`) })))
      setAnalyticsData({ orders: orderRows.map((o) => ({ orderNumber: o.order_number, total: Number(o.total_amount ?? 0), status: o.status ?? 'Pending', createdAt: o.created_at })), items: orderRows.flatMap((o) => (o.order_items ?? []).map((item: OrderItemRow) => ({ product: getOrderItemProduct(item.products)?.title ?? 'Product', category: getOrderItemProduct(item.products)?.category ?? 'Other', color: item.color ?? undefined, quantity: Number(item.quantity), revenue: Number(item.unit_price) * Number(item.quantity), createdAt: o.created_at }))) })
    }
  }

  useEffect(() => {
    const client = supabase
    if (!client || adminUser?.role !== 'admin' || view !== 'admin') return
    const scheduleAdminRefresh = () => {
      if (adminRefreshTimer.current !== null) window.clearTimeout(adminRefreshTimer.current)
      adminRefreshTimer.current = window.setTimeout(() => {
        adminRefreshTimer.current = null
        void loadAdminData(adminUser)
      }, 150)
    }
    const channel = client.channel('admin-overview-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, scheduleAdminRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, scheduleAdminRefresh)
      .subscribe()
    return () => {
      if (adminRefreshTimer.current !== null) {
        window.clearTimeout(adminRefreshTimer.current)
        adminRefreshTimer.current = null
      }
      void client.removeChannel(channel)
    }
  }, [adminUser, view])

  const normalizedSearch = search.toLowerCase()
  const filtered = useMemo(() => [...products].filter(p => p.published && (category === 'All' || getDisplayCategory(p.category) === category) && p.name.toLowerCase().includes(normalizedSearch)).sort((a, b) => sort === 'price-low' ? a.price - b.price : sort === 'price-high' ? b.price - a.price : sort === 'newest' ? b.createdAt - a.createdAt : a.id - b.id), [products, category, normalizedSearch, sort])
  const cartCount = cart.reduce((n, item) => n + item.quantity, 0)
  const subtotal = cart.reduce((n, item) => n + item.price * item.quantity, 0)
  const shippingFeeFor = (_city: string, amount: number) => amount >= 1500 ? 0 : shippingCost
  const money = (n: number) => currency === 'USD' ? `$${(n / 48).toFixed(2)}` : `${n.toLocaleString()} EGP`
  const flash = (message: string, type: NotificationType = 'success') => notify[type](message)
  const storefrontErrorNotified = useRef(false)
  useEffect(() => {
    if (!storefrontProductsError) {
      storefrontErrorNotified.current = false
      return
    }
    if (storefrontErrorNotified.current) return
    storefrontErrorNotified.current = true
    flash(isArabic ? 'تعذر تحميل المنتجات حالياً.' : 'The collection could not be loaded. Please try again.', 'error')
  }, [storefrontProductsError, isArabic])
  const addToCart = (product: Product, selectedColor = selectedColors[product.id] ?? '') => { if (parseColors(product.colors).length > 0 && !selectedColor) { setColorRequired(product.id); flash(isArabic ? 'برجاء اختيار المقاس أولاً' : 'Please select a size first', 'warning'); return } setCart(current => { const found = current.find(item => item.id === product.id && item.selectedColor === selectedColor); return found ? current.map(item => item.id === product.id && item.selectedColor === selectedColor ? { ...item, quantity: item.quantity + 1 } : item) : [...current, { ...product, quantity: 1, selectedColor, selected_color: selectedColor }] }); flash(`${product.name} added to your bag`) }
  const cartKey = (item: Pick<CartItem, 'id' | 'selectedColor'>) => `${item.id}::${item.selectedColor}`
  const updateQty = (target: CartItem, delta: number) => {
    if (target.quantity + delta < 1) return
    setCart(items => items.map(item => cartKey(item) === cartKey(target) ? { ...item, quantity: item.quantity + delta } : item))
    notify.info(isArabic ? `تم تحديث كمية ${target.name}` : `${target.name} quantity updated`, { id: `cart-quantity-${cartKey(target)}` })
  }
  const removeFromCart = (target: CartItem) => {
    const key = cartKey(target)
    if (removingKeys.includes(key)) return
    setRemovingKeys(keys => [...keys, key])
    const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(() => {
      setCart(items => items.filter(item => cartKey(item) !== key))
      setRemovingKeys(keys => keys.filter(k => k !== key))
      flash(isArabic ? `تم حذف ${target.name} من الحقيبة` : `${target.name} removed from your bag`, 'info')
    }, reduceMotion ? 0 : 320)
  }
  const signOutAdmin = async () => {
    await supabase?.auth.signOut()
    setAdminUser(null)
    setView('store')
    setAdminLoginOpen(true)
    flash(isArabic ? 'تم تسجيل الخروج' : 'You have been securely logged out')
  }

  const togglePublished = async (id: number) => {
    const current = products.find(item => item.id === id)
    if (!current) return
    if (!supabase) {
      flash(isArabic ? 'إعدادات المتجر غير متاحة حالياً.' : 'Store settings are unavailable right now.', 'error')
      return
    }
    const published = !current.published
    setProducts(items => items.map(item => item.id === id ? { ...item, published } : item))
    try {
      const { error } = await supabase.from('products').update({ is_published: published }).eq('id', id)
      if (error) throw error
      await loadAdminData()
      flash(isArabic ? (published ? 'تم نشر المنتج' : 'تم إلغاء نشر المنتج') : (published ? 'Product published.' : 'Product unpublished.'), 'success')
    } catch (error) {
      console.error('[v0] Product visibility update failed:', error)
      setProducts(items => items.map(item => item.id === id ? { ...item, published: current.published } : item))
      flash(isArabic ? 'تعذر تحديث حالة المنتج.' : 'Could not update product status.', 'error')
    }
  }

  const updateOrderStatus = async (orderNumber: string, status: string) => {
    const previous = orders.find(order => order.id === orderNumber)?.status
    const restoreStatus = () => {
      setOrders(current => current.map(order => order.id === orderNumber ? { ...order, status: previous ?? order.status } : order))
      setAnalyticsData(current => ({ ...current, orders: current.orders.map(order => order.orderNumber === orderNumber ? { ...order, status: previous ?? order.status } : order) }))
    }
    setOrders(current => current.map(order => order.id === orderNumber ? { ...order, status } : order))
    setAnalyticsData(current => ({ ...current, orders: current.orders.map(order => order.orderNumber === orderNumber ? { ...order, status } : order) }))
    if (!supabase) {
      restoreStatus()
      flash(isArabic ? 'تعذر تحديث حالة الطلب.' : 'Could not update order status.', 'error')
      return
    }
    try {
      const { error } = await supabase.schema('public').from('orders').update({ status }).eq('order_number', orderNumber)
      if (error) throw error
      flash(isArabic ? 'تم تحديث حالة الطلب' : 'Order status updated', 'success')
    } catch (error) {
      console.error('[v0] Order status update failed:', error)
      restoreStatus()
      flash(isArabic ? 'تعذر تحديث حالة الطلب.' : 'Could not update order status.', 'error')
    }
  }

  const updateOrderCourier = async (orderId: string, courierId: string | null) => {
    const previousCourierId = orders.find(order => order.dbId === orderId)?.courierId ?? null
    setOrders(current => current.map(order => order.dbId === orderId ? { ...order, courierId } : order))

    try {
      if (!supabase) throw new Error(isArabic ? 'Supabase غير مهيأ.' : 'Supabase is not configured.')
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      const accessToken = sessionData.session?.access_token
      if (sessionError || !accessToken) throw new Error(isArabic ? 'انتهت جلسة الإدارة، سجّل الدخول مجدداً.' : 'Your admin session has expired. Sign in again.')

      const response = await fetch('/api/admin/couriers', {
        method: 'PATCH',
        cache: 'no-store',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assign_order', orderId, courierId }),
      })
      const payload = await response.json().catch(() => null) as { error?: string; order?: { id: string; courier_id: string | null } } | null
      if (!response.ok || !payload?.order) throw new Error(payload?.error ?? (isArabic ? 'تعذر تحديث إسناد المندوب.' : 'Could not update courier assignment.'))

      setOrders(current => current.map(order => order.dbId === orderId ? { ...order, courierId: payload.order?.courier_id ?? null } : order))
      flash(isArabic ? 'تم تحديث إسناد المندوب' : 'Courier assignment updated')
    } catch (error) {
      setOrders(current => current.map(order => order.dbId === orderId ? { ...order, courierId: previousCourierId } : order))
      throw error
    }
  }

  const deleteProduct = async (id: number) => {
    const product = products.find(item => item.id === id)
    if (!product) return
    if (!supabase) {
      flash(isArabic ? 'إعدادات المتجر غير متاحة حالياً.' : 'Store settings are unavailable right now.', 'error')
      return
    }
    if (!window.confirm(`Delete ${product.name}? This cannot be undone.`)) return
    setProducts(items => items.filter(item => item.id !== id))
    try {
      const { error } = await supabase.from('products').delete().eq('id', id)
      if (error) throw error
      flash(isArabic ? 'تم حذف المنتج' : 'Product deleted.', 'success')
    } catch (error) {
      console.error('[v0] Product delete failed:', error)
      await loadAdminData()
      flash(isArabic ? 'تعذر حذف المنتج.' : 'Could not delete the product.', 'error')
    }
  }

  const createOrder = async (details: { name: string; phone: string; address: string; city: string; notes: string; locationUrl?: string; shippingFee: number; acceptedPolicy: boolean; couponCode?: string; discountAmount?: number }) => {
if (!details.acceptedPolicy) { flash(isArabic ? 'يرجى الموافقة على سياسة الشحن والاسترجاع أولاً' : 'Please accept the delivery and returns policy.', 'warning'); return }
  if (!/^01(?:0|1|2|5)\d{8}$/.test(details.phone)) { flash(isArabic ? 'رقم الهاتف يجب أن يكون 11 رقماً ويبدأ بـ 01' : 'Enter a valid 11-digit phone number starting with 01.', 'warning'); return }
  const orderId = crypto.randomUUID()
    const orderNumber = `#TM-${orderId.slice(0, 8).toUpperCase()}`
if (!supabase) { flash(isArabic ? 'خدمة المتجر غير متاحة حالياً.' : 'Store checkout is unavailable right now.', 'error'); return }
  if (!cart.length || cart.some((item) => !Number.isInteger(item.quantity) || item.quantity <= 0)) { flash(isArabic ? 'يرجى مراجعة كميات المنتجات في الحقيبة.' : 'Please check your cart quantities and try again.', 'warning'); return }
    try {
      const subtotalAmount = cart.reduce((total, item) => total + Number(item.price) * item.quantity, 0)
      const shippingFee = Math.max(0, Number(details.shippingFee) || 0)
      const discountAmount = details.discountAmount || 0
      const orderPayload = { id: orderId, order_number: orderNumber, customer_name: details.name.trim(), customer_email: `${details.phone.trim().replace(/\D/g, '') || 'guest'}@tajmenna.local`, customer_phone: details.phone.trim(), delivery_address: details.address.trim(), city: details.city.trim(), location_url: details.locationUrl || null, notes: details.notes.trim() || null, subtotal_amount: subtotalAmount, shipping_fee: shippingFee, coupon_code: details.couponCode || null, discount_amount: discountAmount, total_amount: Math.max(0, subtotalAmount + shippingFee - discountAmount), payment_method: 'Cash on delivery', status: 'Pending' }
      const { error: orderError } = await supabase.schema('public').from('orders').insert(orderPayload)
      if (orderError) {
        const errorMessage = describeError(orderError)
        console.error('SUPABASE ORDER ERROR:', orderError)
        console.error('[v0] Order insert failed:', { error: errorMessage, payloadColumns: Object.keys(orderPayload), orderNumber })
        flash(isArabic ? `تعذر حفظ طلبك: ${errorMessage}` : `We could not save your order: ${errorMessage}`, 'error')
        return
      }
      const itemPayload = cart.map((item) => ({ order_id: orderId, product_id: item.id, quantity: item.quantity, unit_price: Number(item.price), color: item.selected_color || item.selectedColor || '' }))
      let { error: itemsError } = await supabase.schema('public').from('order_items').insert(itemPayload)
      // Older deployed schemas may not have the optional color column yet. Retry the
      // required order fields so checkout remains available while the schema catches up.
      if (itemsError && isMissingOrderItemColorColumn(itemsError)) {
        const legacyItemPayload = itemPayload.map(({ color: _color, ...item }) => item)
        const retry = await supabase.schema('public').from('order_items').insert(legacyItemPayload)
        itemsError = retry.error
      }
      if (itemsError) {
        const errorMessage = describeError(itemsError)
        console.error('SUPABASE ORDER ERROR:', itemsError)
        console.error('[v0] Order items insert failed:', { error: errorMessage, payloadColumns: Object.keys(itemPayload[0] ?? {}), itemCount: itemPayload.length, orderId })
        flash(isArabic ? `تعذر حفظ عناصر طلبك: ${errorMessage}` : `We could not save your order items: ${errorMessage}`, 'error')
        return
      }
      setConfirmation({ id: orderNumber, subtotal: subtotalAmount, shippingFee, total: orderPayload.total_amount, customer: details.name.trim(), phone: details.phone.trim(), address: details.address.trim(), city: details.city.trim(), items: cart.map(item => `${item.name} × ${item.quantity}${item.selectedColor ? ` (${item.selectedColor})` : ''}`).join('\n') }); flash(isArabic ? 'تم استلام طلبك بنجاح' : 'Your order was placed successfully.', 'success'); setCheckout(false); setCartOpen(false); setCart([]); if (adminUser) await loadAdminData()
    } catch (error) {
      console.error('[v0] Unexpected checkout failure:', error)
      flash(isArabic ? 'تعذر إتمام الطلب. حاولي مرة أخرى.' : 'We could not complete checkout. Please try again.', 'error')
    }
  }

  if (adminUser?.role === 'courier') {
    return <CourierDashboard userId={adminUser.id} email={adminUser.email} isArabic={isArabic} onSignOut={() => void signOutAdmin()} />
  }

  return <main className="app-shell">
    <div className="top-note">{isArabic ? 'توصيل مجاني للطلبات فوق ١٬٥٠٠ جنيه' : 'Complimentary delivery on orders over 1,500 EGP'} <span>•</span> {isArabic ? 'ادفعي بأمان عند الاستلام' : 'Pay securely on delivery'}</div>
    <header className="site-header"><Logo/><nav className="main-nav"><button className={view === 'store' ? 'active' : ''} onClick={() => setView('store')}>{ui.shop}</button><a href="/our-story">{ui.story}</a></nav><div className="header-actions"><div className="search-wrap"><Search size={16}/><input aria-label="Search collection" placeholder={ui.search} value={search} onChange={e => setSearch(e.target.value)} /></div><select aria-label="Currency" value={currency} onChange={e => setCurrency(e.target.value)}><option>EGP</option><option>USD</option></select><button className="icon-button" aria-label="Account" onClick={() => flash('Account access is coming soon')}><CircleUserRound size={20}/></button><button className="bag-button" onClick={() => setCartOpen(true)} aria-label={`Shopping cart with ${cartCount} items`}><ShoppingBag size={20}/><span>{cartCount}</span></button><button className="mobile-menu-button" aria-label="Open navigation menu" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}><Menu size={20}/></button></div></header>
    {mobileMenuOpen && <div className="mobile-menu-overlay" onClick={() => setMobileMenuOpen(false)}><aside className="mobile-menu-drawer" onClick={event => event.stopPropagation()}><div className="drawer-head"><Logo/><button onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation menu"><X/></button></div><nav className="mobile-menu-links"><button onClick={() => { setView('store'); setMobileMenuOpen(false) }}>Storefront home</button><button onClick={() => { document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' }); setMobileMenuOpen(false) }}>Shop categories</button><button onClick={() => { setCartOpen(true); setMobileMenuOpen(false) }}>Cart <span>{cartCount}</span></button></nav></aside></div>}
    {isAdminRoute && !adminUser && adminLoginOpen ? <AdminLogin onClose={() => setAdminLoginOpen(false)} onSuccess={(user) => { setAdminUser(user); setAdminLoginOpen(false); enterStaffView(user) }} /> : view === 'store' ? <>
      <section className="hero"><Image className="hero-image" src={HERO_IMAGE_URL} alt="تاج منة — مجموعة خريف 2026" fill priority={true} loading="eager" fetchPriority="high" sizes="100vw" quality={82} /><div className="hero-copy"><span className="eyebrow">THE AUTUMN EDIT · 2026</span><h1>{isArabic ? <>ارتقي بأناقتك.</> : <>Elevate your<br/><em>modest</em> elegance.</>}</h1><p>{t('heroBody')}</p><button className="dark-button" onClick={() => document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })}>{t('shopCollection')} <ArrowRight size={15}/></button></div></section>
      <section className="lookbook" aria-labelledby="lookbook-title"><div className="lookbook-heading"><div><span className="eyebrow">TAJ MENNA · CAMPAIGN</span><h2 id="lookbook-title">A Story to Wear</h2></div><p>Quiet details, unforgettable presence.<br/>Discover a collection designed to accompany you with effortless elegance.</p></div><div className="lookbook-grid"><article className="lookbook-feature"><LazyViewportVideo src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Video%202026-10-25%20at%208.40.12%20PM-qk2XuQ3aGG9amyvpOFnJ9o8x0aboFp.mp4" poster="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Home%20_%20tajmenna-k04sNsqPAw2eEwhQBuYdFpIhoHA2d8.jpg" label="Taj Menna campaign film" /><div className="lookbook-caption"><span>01 / THE QUIET EDIT</span><h3>Elegance in Every Detail</h3></div></article><div className="lookbook-stills"><article><OptimizedContentImage loading="lazy" src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-10-27%20at%2011.10.00%20AM-MFPyL1zDaj4nurUxi6I1Lrv7ozLtHn.jpeg" alt="Model wearing a black hijab and Taj Menna look in front of a bright window"/><div className="lookbook-caption"><span>02 / SOFT LIGHT</span><h3>Light Touches Every Detail</h3></div></article><article><OptimizedContentImage loading="lazy" src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-10-29%20at%209.23.36%20AM-UVJ8tJl1cCHereX9PnaRKFWB0Y5A9B.jpeg" alt="Model wearing a navy hijab and Taj Menna gold scarf in front of an ornate wooden door" decoding="async"/><div className="lookbook-caption"><span>03 / THE SIGNATURE</span><h3>Your Presence, Your Way</h3></div></article><article><OptimizedContentImage loading="lazy" src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Home%20_%20tajmenna2-ZyyNSE9o8a0h3oS99KrK0RxX9GYBx1.jpg" alt="Model wearing a soft gray Taj Menna look"/><div className="lookbook-caption"><span>04 / TIMELESS FORM</span><h3>Simplicity That Leaves a Mark</h3></div></article><article><OptimizedContentImage loading="lazy" src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-10-29%20at%206.42.49%20PM-kzeaxtegZuva7dKk95Qv5Tn3uMPyVF.jpeg" alt="امرأة ترتدي حجاباً بنياً ونظارات شمسية ووشاحاً ذهبياً أمام خلفية من الزخارف الهندسية الملونة" decoding="async"/><div className="lookbook-caption"><span>05 / THE MOSAIC EDIT</span><h3>حكاية من دفء الألوان</h3></div></article></div></div></section>
      <section className="collection" id="collection"><div className="section-heading"><div><span className="eyebrow">CURATED FOR YOU</span><h2>The collection</h2></div><p>Pieces designed to move with you,<br/>from morning light to evening glow.</p></div><div className="catalog-tools"><div className="category-tabs">{categories.map(item => <button key={item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div><label className="sort-control"><SlidersHorizontal size={14}/><span>Sort</span><select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}><option value="featured">Featured</option><option value="newest">Newest arrivals</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label></div><div className="product-grid">{filtered.length === 0 ? <div className="empty-state" role="status"><Package size={28}/><h3>{storefrontProductsError ? 'The collection could not be loaded' : 'No products available yet'}</h3><p>{storefrontProductsError ? 'Please refresh the page and try again.' : 'Published products will appear here once they are added in the admin dashboard.'}</p></div> : filtered.map(product => <article className="product-card" key={product.id}><div className="product-image"><ProductGallery product={product} compact/><button className="heart" aria-label={`Save ${product.name}`} onClick={() => flash(`${product.name} saved to wishlist`)}><Heart size={17}/></button>{product.oldPrice && <span className="sale-badge">SALE</span>}<button className="quick-view" onClick={() => setQuickView(product)}>Quick view</button></div><div className="product-info"><div><span className="product-category">{getDisplayCategory(product.category)}</span><h3>{product.name}</h3>{product.colors.length > 0 && <div className={`product-colors ${colorRequired === product.id ? 'required' : ''}`} aria-label={`Available colors for ${product.name}`}>{parseColors(product.colors).map(color => <button type="button" className={`color-pill ${selectedColors[product.id] === color ? 'active' : ''}`} key={color} onClick={() => { setSelectedColors(current => ({ ...current, [product.id]: color })); setColorRequired(null) }}><span className="color-dot" style={{ backgroundColor: color.toLowerCase().includes('black') || color.includes('أسود') ? '#201c1b' : color.toLowerCase().includes('beige') || color.includes('بيج') ? '#d8c2a8' : color.toLowerCase().includes('rose') || color.includes('وردي') ? '#c89591' : color.toLowerCase().includes('olive') || color.includes('زيتي') ? '#77805a' : '#b79a86' }} aria-hidden="true"/>{color}</button>)}</div>}</div><div className="product-meta"><div><RatingSummary stats={reviewStats[product.id]}/></div><strong>{money(product.price)}</strong></div><button className="add-button" onClick={() => addToCart(product)}>Add to bag <Plus size={15}/></button></div></article>)}</div></section>
      <section className="values"><div className="section-heading centered"><span className="eyebrow">{t('promise')}</span><h2>{t('cherished')}</h2></div><div className="value-grid"><div><Package size={25}/><h3>{t('premium')}</h3><p>{t('premiumBody')}</p></div><div><Truck size={25}/><h3>{t('express')}</h3><p>{t('expressBody')}</p></div></div></section>
          </> : adminUser?.role === 'admin' ? <Admin adminEmail={adminUser.email} metrics={metrics} metricsReady={metricsReady} analyticsData={analyticsData} analyticsRange={analyticsRange} onAnalyticsRangeChange={setAnalyticsRange} isArabic={isArabic} initialSettings={storeSettings} orders={orders} products={products} onTogglePublished={togglePublished} onEdit={(product) => { setEditingProduct(product); setProductModal(true) }} onDelete={(id) => void deleteProduct(id)} onBack={() => setView('store')} onSignOut={() => void signOutAdmin()} tab={adminTab} setTab={changeAdminTab} money={money} onAdd={() => { setEditingProduct(null); setProductModal(true) }} onNotify={(message, type) => flash(message ?? 'You are all caught up', type ?? 'info')} onStatusChange={(orderNumber, status) => void updateOrderStatus(orderNumber, status)} onAssignCourier={updateOrderCourier} /> : null}
    {cartOpen && <div className="overlay" onClick={() => setCartOpen(false)}><aside className="cart-drawer" onClick={e => e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">{ui.selection}</span><h2>{ui.bag} <small>({cartCount})</small></h2></div><button onClick={() => setCartOpen(false)} aria-label="Close cart"><X/></button></div><div className="cart-items">{cart.length === 0 ? <div className="empty-cart"><ShoppingBag size={28}/><p>Your bag is waiting for something beautiful.</p></div> : cart.map(item => { const removing = removingKeys.includes(cartKey(item)); return <div className={`cart-item${removing ? ' removing' : ''}`} key={cartKey(item)} aria-hidden={removing}><OptimizedContentImage src={item.image || '/taj-menna-hero.png'} className="cart-product-image" alt=""/><div className="cart-item-info"><h3>{item.name}</h3><span>{item.selectedColor || 'Default color'}</span><strong>{money(item.price)}</strong><div className="qty"><button disabled={removing} onClick={() => updateQty(item, -1)} aria-label={isArabic ? 'تقليل الكمية' : 'Decrease quantity'}>-</button><span>{item.quantity}</span><button disabled={removing} onClick={() => updateQty(item, 1)} aria-label={isArabic ? 'زيادة الكمية' : 'Increase quantity'}>+</button></div></div><button type="button" className="cart-remove" disabled={removing} onClick={() => removeFromCart(item)} aria-label={isArabic ? `حذف ${item.name} من الحقيبة` : `Remove ${item.name} from bag`} title={isArabic ? 'حذف' : 'Remove'}><Trash2 size={15}/></button></div> })}</div><div className="cart-total"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><small>Delivery calculated at checkout</small><button className="dark-button full" disabled={!cart.length} onClick={() => setCheckout(true)}>Proceed to checkout <ArrowRight size={15}/></button></div></aside></div>}
    {quickView && <div className="overlay" onClick={() => setQuickView(null)}><div className="quick-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setQuickView(null)} aria-label="Close product preview"><X/></button><ProductGallery product={quickView}/><div><span className="eyebrow">{getDisplayCategory(quickView.category)}</span><h2>{quickView.name}</h2><RatingSummary stats={reviewStats[quickView.id]} size={14}/><p>{quickView.description || 'Soft, fluid and made for all-day ease. A considered essential for your wardrobe.'}</p><strong className="modal-price">{money(quickView.price)}</strong>{parseColors(quickView.colors).length > 0 && <div className="quick-colors"><span className="form-section-label">{isArabic ? 'اختاري اللون' : 'Select color'}</span><div className="color-options">{parseColors(quickView.colors).map(color => <button type="button" className={`color-pill ${selectedColors[quickView.id] === color ? 'active' : ''}`} key={color} onClick={() => setSelectedColors(current => ({ ...current, [quickView.id]: color }))}><span className="color-dot" aria-hidden="true"/>{color}</button>)}</div></div>}<button className="dark-button full" disabled={parseColors(quickView.colors).length > 0 && !selectedColors[quickView.id]} onClick={() => { addToCart(quickView, selectedColors[quickView.id] ?? ''); if (!quickView.colors.length || selectedColors[quickView.id]) setQuickView(null) }}>Add to bag <Plus size={15}/></button></div><ProductReviews productId={quickView.id}/></div></div>}
    {checkout && <Checkout cart={cart} subtotal={subtotal} shippingFeeFor={shippingFeeFor} money={money} onClose={() => setCheckout(false)} onDone={(details) => void createOrder(details)} />}
    {confirmation && <div className="overlay" onClick={() => setConfirmation(null)}><div className="confirmation-modal" onClick={e => e.stopPropagation()}><div className="success-mark"><Check size={24}/></div><span className="eyebrow">ORDER CONFIRMED</span><h2>Thank you for your order.</h2><p>Your Cash on Delivery order is on its way to being prepared.</p><div className="confirmation-detail"><span>Order number</span><strong>{confirmation.id}</strong><span>Subtotal</span><strong>{money(confirmation.subtotal)}</strong><span>Shipping</span><strong>{confirmation.shippingFee ? money(confirmation.shippingFee) : 'Free'}</strong><span>Total</span><strong>{money(confirmation.total)}</strong><span>Payment</span><strong>Cash on delivery</strong></div><WhatsAppButton className="whatsapp-button full" phone={whatsappNumber} message={`مرحباً Taj Menna، أريد تأكيد طلبي.\nرقم الطلب: ${confirmation.id}\nالاسم: ${confirmation.customer}\nالهاتف: ${confirmation.phone}\nالمحافظة/المدينة: ${confirmation.city}\nالعنوان: ${confirmation.address}\nالمنتجات:\n${confirmation.items}\nالإجمالي: ${money(confirmation.total)}`}><MessageCircle size={17}/> تأكيد الطلب عبر الواتساب</WhatsAppButton><button className="dark-button full" onClick={() => setConfirmation(null)}>Continue shopping <ArrowRight size={15}/></button></div></div>}
      {productModal && adminUser?.role === 'admin' && <ProductModal initialProduct={editingProduct} onClose={() => { setProductModal(false); setEditingProduct(null) }} onSave={async (product) => { if (!supabase) throw new Error('Supabase is not configured.'); const imageUrls = product.imageUrls.map((url) => { const normalizedUrl = normalizeProductImageUrl(url); if (!normalizedUrl) throw new Error('Every product image must have a valid URL.'); return normalizedUrl }); if (!imageUrls.length) throw new Error('A product must have at least one valid image.'); const formattedColors = parseColors(product.colors)
      if (productColorsSupportedRef.current === false && formattedColors.length > 0) throw new Error('Product color options cannot be saved because the connected products table is missing its colors column.')
      const payload = { title: product.title.trim(), description: product.description.trim(), price: product.price, category: product.category, stock: product.stock, image_url: imageUrls[0], image_urls: imageUrls, images: imageUrls, ...(productColorsSupportedRef.current === false ? {} : { colors: formattedColors }), is_published: editingProduct?.published ?? true }
      if (editingProduct) { const { data, error } = await supabase.from('products').update(payload).eq('id', editingProduct.id).select('id').maybeSingle(); if (error) throw new Error(describeError(error) || 'Supabase rejected the product update.'); if (!data) throw new Error('No product row was updated. Refresh the admin dashboard and try again.') } else { const { error } = await supabase.from('products').insert(payload); if (error) throw new Error(describeError(error) || 'Supabase rejected the product insert.') }
      let refreshFailed = false; try { await loadAdminData() } catch (refreshError) { refreshFailed = true; console.error('[Taj Menna] Product saved but admin refresh failed:', refreshError) } setProductModal(false); setEditingProduct(null); flash(refreshFailed ? 'Product saved, but the admin catalogue could not refresh.' : editingProduct ? 'Product updated' : 'Product added to catalogue', refreshFailed ? 'warning' : 'success') }} />}
  </main>
}

function AdminLogin({ onClose, onSuccess }: { onClose: () => void; onSuccess: (user: StaffUser) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) {
      notify.error('Supabase is not configured.')
      return
    }
    setBusy(true)
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (authError || !data.user) {
        notify.error('Sign-in failed. Check your credentials.')
        return
      }
      const role = await fetchStaffRole(supabase, data.user.id)
      if (!role) {
        await supabase.auth.signOut()
        notify.error('This account is not authorized for the staff portal.')
        return
      }
      onSuccess({ id: data.user.id, email: data.user.email, role })
    } catch (error) {
      console.error('[v0] Staff sign-in failed:', error)
      notify.error(error instanceof Error ? error.message : 'Could not sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return <div className="overlay" onClick={onClose}><div className="form-modal auth-modal" onClick={event => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">RESTRICTED AREA</span><h2>Staff sign in</h2></div><button onClick={onClose} aria-label="Close admin sign in"><X/></button></div><p className="auth-copy">Use an authorized Supabase Auth account to access sales, inventory, and orders.</p><form onSubmit={submit}><label>Email address<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label><button className="dark-button full" disabled={busy}>{busy ? 'Verifying…' : 'Continue securely'} <ArrowRight size={15}/></button></form></div></div> }

function Checkout({ cart, subtotal, shippingFeeFor, money, onClose, onDone }: { cart: CartItem[]; subtotal: number; shippingFeeFor: (city: string, amount: number) => number; money: (amount: number) => string; onClose: () => void; onDone: (details: { name: string; phone: string; address: string; city: string; notes: string; locationUrl?: string; shippingFee: number; acceptedPolicy: boolean; couponCode?: string; discountAmount?: number }) => void }) { const [step, setStep] = useState(1); const [acceptedPolicy, setAcceptedPolicy] = useState(false); const [details, setDetails] = useState({ name: '', phone: '', address: '', city: '', notes: '', locationUrl: '' }); const [couponCode, setCouponCode] = useState(''); const [coupon, setCoupon] = useState<AppliedCoupon | null>(null); const isArabic = useLanguage().isArabic; const [isLocating, setIsLocating] = useState(false); const phoneValid = /^01(?:0|1|2|5)\d{8}$/.test(details.phone); const update = (key: keyof typeof details, value: string) => setDetails(current => ({ ...current, [key]: key === 'phone' ? value.replace(/\D/g, '').slice(0, 11) : value })); const fallbackToManualAddress = (message?: string) => {
    setIsLocating(false)
    notify.warning(message ?? (isArabic ? 'يمكنك كتابة العنوان بالتفصيل في الأسفل.' : 'You can enter your full address manually below.'), {
      icon: <MapPin size={16} aria-hidden="true" />,
    })
  }
  const captureLocation = () => {
    try {
      const isSecureContext = typeof window !== 'undefined' && window.isSecureContext
      const geolocation = typeof navigator !== 'undefined' && 'geolocation' in navigator
        ? navigator.geolocation
        : undefined

      if (!isSecureContext || !geolocation) {
        fallbackToManualAddress()
        return
      }

      setIsLocating(true)
      geolocation.getCurrentPosition(
        position => {
          const lat = position.coords.latitude
          const lng = position.coords.longitude
          const googleMapsUrl = `https://www.google.com/maps?q=${lat},${lng}`
          setDetails(current => ({ ...current, locationUrl: googleMapsUrl }))
          notify.success(isArabic ? 'تم تحديث الموقع بنجاح.' : 'Location updated.')
          setIsLocating(false)
        },
        error => {
          console.error('Geolocation error:', error)
          const manualAddressPrompt = isArabic ? 'يمكنك كتابة العنوان بالتفصيل في الأسفل.' : 'You can enter your full address manually below.'
          if (error.code === error.PERMISSION_DENIED) {
            fallbackToManualAddress(isArabic ? `يرجى السماح بإذن الموقع أو كتابة العنوان يدوياً. ${manualAddressPrompt}` : `Please allow location access or enter the address manually. ${manualAddressPrompt}`)
          } else {
            fallbackToManualAddress(isArabic ? `تعذر تحديد موقعك تلقائياً. ${manualAddressPrompt}` : `Your location could not be determined. ${manualAddressPrompt}`)
          }
        },
        {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 0,
        },
      )
    } catch (error) {
      console.error('Geolocation error:', error)
      fallbackToManualAddress()
    }
  }; const applyCoupon = async () => {
    const code = couponCode.trim().toUpperCase()
    setCoupon(null)
    if (!code) {
      notify.warning(isArabic ? 'أدخلي رمز الخصم أولاً.' : 'Enter a coupon code first.')
      return
    }
    if (!supabase) {
      notify.error(isArabic ? 'خدمة المتجر غير متاحة حالياً.' : 'Coupon validation is unavailable right now.')
      return
    }
    try {
      const { data, error: couponQueryError } = await supabase.from('coupons').select('code,discount_type,discount_value,min_order_amount,max_uses,uses_count,expires_at,is_active').eq('code', code).eq('is_active', true).maybeSingle()
      if (couponQueryError) {
        console.warn('[v0] Coupon validation failed:', couponQueryError)
        notify.error(isArabic ? 'تعذر التحقق من رمز الخصم.' : 'This coupon is unavailable right now.')
        return
      }
      const row = data as { code: string; discount_type: AppliedCoupon['discountType']; discount_value: number; min_order_amount: number; max_uses: number | null; uses_count: number; expires_at: string | null; is_active: boolean } | null
      if (!row || (row.expires_at && new Date(row.expires_at) <= new Date()) || (row.max_uses !== null && row.uses_count >= row.max_uses) || subtotal < Number(row?.min_order_amount ?? 0)) {
        notify.warning(isArabic ? 'رمز الخصم غير صالح أو منتهي الصلاحية.' : 'This coupon is invalid, expired, or does not meet the order requirements.')
        return
      }
      const discountAmount = row.discount_type === 'percentage' ? subtotal * Number(row.discount_value) / 100 : row.discount_type === 'fixed' ? Math.min(subtotal, Number(row.discount_value)) : 0
      setCoupon({ code: row.code, discountType: row.discount_type, discountValue: Number(row.discount_value), discountAmount })
      notify.success(isArabic ? `تم تطبيق الخصم: ${money(discountAmount)}` : `Coupon applied: ${money(discountAmount)} off`)
    } catch (error) {
      console.error('[v0] Coupon validation failed:', error)
      notify.error(isArabic ? 'تعذر التحقق من رمز الخصم.' : 'Could not validate this coupon. Please try again.')
    }
  }; const next = () => {
    if (step === 1 && (!details.name.trim() || !details.city.trim() || !details.address.trim())) {
      notify.warning(isArabic ? 'أكملي الاسم والمحافظة وعنوان الشحن.' : 'Enter your name, governorate, and full shipping address.')
      return
    }
    if (step === 2 && !phoneValid) {
      notify.warning(isArabic ? 'أدخلي رقم هاتف صحيحاً مكوناً من 11 رقماً.' : 'Enter a valid 11-digit phone number.')
      return
    }
    setStep(current => current + 1)
  }; const shippingFee = shippingFeeFor(details.city, subtotal); const discountAmount = coupon?.discountType === 'free_shipping' ? shippingFee : coupon?.discountAmount ?? 0; const grandTotal = Math.max(0, subtotal + shippingFee - discountAmount);
  return <div className="overlay" onClick={onClose}><div className="checkout-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="Close checkout"><X/></button><span className="eyebrow">CHECKOUT · 0{step} / 03</span><h2>{step === 1 ? 'Where shall we deliver?' : step === 2 ? 'How can we reach you?' : 'One last detail.'}</h2><div className="progress"><i className={step >= 1 ? 'on' : ''}/><i className={step >= 2 ? 'on' : ''}/><i className={step >= 3 ? 'on' : ''}/></div>{step === 3 && <div className="checkout-summary"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><div><span>Shipping</span><strong>{shippingFee ? money(shippingFee) : 'Free'}</strong></div><div><span>Total</span><strong>{money(grandTotal)}</strong></div></div>}{step === 1 && <div className="field-grid"><label>Full name<input required value={details.name} onChange={e => update('name', e.target.value)} placeholder="Your full name"/></label><label>Governorate / المحافظة<select required value={details.city} onChange={e => update('city', e.target.value)}><option value="" disabled>Select a governorate / اختر المحافظة</option>{EGYPTIAN_GOVERNORATES.map(({ name, arabicName }) => <option key={name} value={name}>{name} / {arabicName}</option>)}</select></label><label className="wide">Full shipping address<input required value={details.address} onChange={e => update('address', e.target.value)} placeholder="Street, building, apartment"/></label><div className="wide checkout-location-action"><button type="button" className="dark-button full checkout-location-button" onClick={captureLocation} disabled={isLocating} aria-busy={isLocating} dir="rtl">{isLocating ? 'جارٍ تحديد موقعك…' : 'تحديد موقعي الحالي 📍'}</button></div></div>}{step === 2 && <div className="field-grid"><label className="wide">Phone number<input required type="tel" inputMode="numeric" autoComplete="tel" maxLength={11} pattern="01(0|1|2|5)[0-9]{8}" value={details.phone} onChange={e => update('phone', e.target.value)} aria-invalid={details.phone.length > 0 && !phoneValid} aria-describedby="checkout-phone-hint" placeholder="01012345678"/><small id="checkout-phone-hint" className="field-hint">{isArabic ? 'رقم الهاتف يجب أن يكون 11 رقماً ويبدأ بـ 01' : 'Enter an 11-digit phone number starting with 01.'}</small></label></div>}{step === 3 && <><section className="checkout-order-summary" aria-labelledby="checkout-summary-title"><div className="checkout-section-heading"><span className="eyebrow">ORDER SUMMARY</span><h3 id="checkout-summary-title">ملخص الطلب</h3></div><div className="coupon-entry"><label htmlFor="coupon-code">Coupon code</label><div><input id="coupon-code" value={couponCode} onChange={e => setCouponCode(e.target.value.toUpperCase())} placeholder="Enter code"/><button type="button" className="dark-button" onClick={applyCoupon}>Apply</button></div></div><div className="checkout-items">{cart.map(item => <div className="checkout-item" key={`${item.id}-${item.selected_color}`}><div><strong>{item.name}</strong><small>{item.selected_color || 'Default color'} · Qty {item.quantity}</small></div><strong>{money(item.price * item.quantity)}</strong></div>)}</div></section><div className="payment-choice"><CreditCard size={22}/><div><strong>Cash on delivery</strong><p>Pay when your Taj Menna parcel arrives.</p></div><Check size={18}/></div><label className="checkout-notes">Optional notes<textarea value={details.notes} onChange={e => update('notes', e.target.value)} placeholder="Special instructions" rows={3}/></label></>}{step === 3 && <div className="policy-agreement"><label><input type="checkbox" checked={acceptedPolicy} onChange={event => setAcceptedPolicy(event.target.checked)} /> <span>أوافق على <a href="/delivery-and-returns" target="_blank" rel="noreferrer">سياسة الشحن والاسترجاع</a></span></label>{!acceptedPolicy && <p className="field-hint" role="status">{isArabic ? 'يرجى الموافقة على سياسة الشحن والاسترجاع أولاً' : 'Accept the delivery and returns policy to place your order.'}</p>}</div>}<div className="checkout-foot"><span>Total <strong>{money(grandTotal)}</strong></span><button className="dark-button" disabled={step === 3 && !acceptedPolicy} onClick={() => step < 3 ? next() : acceptedPolicy ? onDone({ ...details, shippingFee: shippingFeeFor(details.city, subtotal), acceptedPolicy }) : notify.warning(isArabic ? 'يرجى الموافقة على سياسة الشحن والاسترجاع أولاً' : 'Accept the delivery and returns policy to place your order.')}>{step < 3 ? 'Continue' : 'Place order'} <ArrowRight size={15}/></button></div></div></div> }

const PRODUCT_IMAGE_STORAGE_PREFIX = 'https://rbbvpnoawqlpghksoqmc.supabase.co/storage/v1/object/public/product-images/'

function canOptimizeProductImage(src: string) {
  if (src.startsWith('/') && !src.startsWith('//')) return true

  try {
    const url = new URL(src)
    return url.protocol === 'https:' && url.search === '' && url.hash === '' && url.href.startsWith(PRODUCT_IMAGE_STORAGE_PREFIX)
  } catch {
    return false
  }
}

type ProductGalleryImageProps = {
  alt: string
  fetchPriority: 'high' | 'low' | 'auto'
  height: number
  loading: 'eager' | 'lazy'
  sizes: string
  src: string
  width: number
}

function ProductGalleryImage({ alt, fetchPriority, height, loading, sizes, src, width }: ProductGalleryImageProps) {
  if (!canOptimizeProductImage(src)) {
    return <Image src={src} alt={alt} width={width} height={height} sizes={sizes} loading={loading} decoding="async" fetchPriority={fetchPriority} unoptimized />
  }

  return <Image src={src} alt={alt} width={width} height={height} sizes={sizes} quality={75} loading={loading} decoding="async" fetchPriority={fetchPriority} />
}

const ProductGallery = memo(function ProductGallery({ product, compact = false }: { product: Product; compact?: boolean }) {
  const images = product.imageUrls.length ? product.imageUrls : [product.image || '/taj-menna-hero.png']
  const [active, setActive] = useState(0)
  const move = (direction: number) => setActive(current => (current + direction + images.length) % images.length)

  return (
    <div className={`product-gallery ${compact ? 'compact' : ''}`}>
      <div className="gallery-main">
        <ProductGalleryImage
          src={images[active] || '/taj-menna-hero.png'}
          alt={`${product.name} view ${active + 1}`}
          width={800}
          height={1000}
          sizes={compact ? '(max-width: 600px) 46vw, (max-width: 1100px) 30vw, 24vw' : '(max-width: 760px) 90vw, 42vw'}
          loading={compact ? 'lazy' : 'eager'}
          fetchPriority={compact ? 'low' : 'auto'}
        />
        {images.length > 1 && <>
          <button type="button" className="gallery-arrow previous" onClick={() => move(-1)} aria-label="Previous product image"><ChevronLeft size={16}/></button>
          <button type="button" className="gallery-arrow next" onClick={() => move(1)} aria-label="Next product image"><ChevronLeft size={16}/></button>
        </>}
      </div>
      {images.length > 1 && <div className="gallery-thumbs">{images.map((src, index) => <button type="button" className={active === index ? 'active' : ''} key={`${src}-${index}`} onClick={() => setActive(index)}><ProductGalleryImage src={src} alt={`${product.name} thumbnail ${index + 1}`} width={54} height={54} sizes="54px" loading="lazy" fetchPriority="low" /></button>)}</div>}
    </div>
  )
})

function ProductModal({ onClose, onSave, initialProduct }: { onClose: () => void; onSave: (product: { id?: number; title: string; description: string; price: number; category: string; stock: number; imageUrls: string[]; colors: string[] }) => Promise<void>; initialProduct?: Product | null }) {
  const [title, setTitle] = useState(initialProduct?.name ?? '')
  const [description, setDescription] = useState(initialProduct?.description ?? '')
  const [category, setCategory] = useState(getDisplayCategory(initialProduct?.category ?? 'Chiffon'))
  const [price, setPrice] = useState(initialProduct ? String(initialProduct.price) : '')
  const [stock, setStock] = useState(initialProduct ? String(initialProduct.stock) : '')
  const [imageUrl, setImageUrl] = useState(initialProduct?.image ?? '')
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [filePreviewUrls, setFilePreviewUrls] = useState<string[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>(initialProduct?.imageUrls ?? (initialProduct?.image ? [initialProduct.image] : []))
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    if (!files.length) return
    const fileError = files.map(validateProductImageFile).find((message): message is string => Boolean(message))
    if (fileError) { notify.warning(fileError); input.value = ''; return }
    const newPreviewUrls = files.map(file => URL.createObjectURL(file))
    setImageFiles(current => [...current, ...files]); setFilePreviewUrls(current => [...current, ...newPreviewUrls]); setImageUrl('')
    setPreviewUrls(current => [...current, ...newPreviewUrls])
    input.value = ''
  }
  const removeImage = (index: number) => { const removedUrl = previewUrls[index]; const remainingUrls = previewUrls.filter((_, itemIndex) => itemIndex !== index); setPreviewUrls(remainingUrls); if (removedUrl?.startsWith('blob:')) { URL.revokeObjectURL(removedUrl); const fileIndex = filePreviewUrls.indexOf(removedUrl); if (fileIndex >= 0) { setFilePreviewUrls(current => current.filter((_, itemIndex) => itemIndex !== fileIndex)); setImageFiles(current => current.filter((_, itemIndex) => itemIndex !== fileIndex)) } } if (removedUrl === imageUrl) setImageUrl(remainingUrls.find(url => !url.startsWith('blob:')) ?? '') }
  const moveImage = (index: number, direction: number) => setPreviewUrls(current => { const target = index + direction; if (target < 0 || target >= current.length) return current; const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next })
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const parsedPrice = Number(price)
    const parsedStock = Number(stock)
    const colors: string[] = []
    if (!title.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0 || !Number.isInteger(parsedStock) || parsedStock < 0) { notify.warning('Enter a title, a valid price, and a whole-number stock count.'); return }
    const fileError = imageFiles.map(validateProductImageFile).find((message): message is string => Boolean(message))
    if (fileError) { notify.warning(fileError); return }
    const enteredImageUrl = imageUrl.trim()
    const normalizedEnteredImageUrl = enteredImageUrl ? normalizeProductImageUrl(enteredImageUrl) : null
    if (enteredImageUrl && !normalizedEnteredImageUrl) { notify.warning('Enter a valid HTTP(S) image URL or a root-relative image path.'); return }
    setBusy(true)
    const uploadedByPreview = new Map<string, string>()
    const uploadedObjectPaths: string[] = []
    try {
      if (imageFiles.length) {
        if (!supabase) throw new Error('Supabase is not configured, so product images cannot be uploaded.')
        if (filePreviewUrls.length !== imageFiles.length) throw new Error('The selected images could not be matched to their previews. Remove them and choose them again.')
        setUploading(true)
        const storage = supabase.storage.from(PRODUCT_IMAGE_BUCKET)
        let nextUploadIndex = 0
        let uploadFailure: Error | null = null
        const uploadWorker = async () => {
          while (!uploadFailure) {
            const index = nextUploadIndex++
            if (index >= imageFiles.length) return
            const file = imageFiles[index]
            const previewUrl = filePreviewUrls[index]
            try {
              if (!previewUrl || !previewUrls.includes(previewUrl)) throw new Error(`The selected image "${file.name}" is missing from the product gallery.`)
              const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(-120) || `product-image-${index + 1}`
              const path = `products/${crypto.randomUUID()}-${safeName}`
              const { data, error: storageError } = await storage.upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type })
              if (storageError) throw new Error(`Could not upload "${file.name}": ${describeError(storageError)}`)
              const uploadedPath = data?.path ?? path
              uploadedObjectPaths.push(uploadedPath)
              if (!data?.path) throw new Error(`Supabase did not confirm the upload for "${file.name}".`)
              const publicUrl = storage.getPublicUrl(uploadedPath).data.publicUrl
              const normalizedPublicUrl = normalizeProductImageUrl(publicUrl)
              if (!normalizedPublicUrl || !/^https?:\/\//i.test(normalizedPublicUrl)) throw new Error(`Supabase did not return a valid public URL for "${file.name}".`)
              uploadedByPreview.set(previewUrl, normalizedPublicUrl)
            } catch (error) {
              uploadFailure ??= error instanceof Error ? error : new Error(String(error))
            }
          }
        }
        const uploadWorkerCount = Math.min(PRODUCT_UPLOAD_CONCURRENCY, imageFiles.length)
        await Promise.all(Array.from({ length: uploadWorkerCount }, () => uploadWorker()))
        if (uploadFailure) throw uploadFailure
      }
      const orderedImageUrls = previewUrls.map((previewUrl) => {
        const candidateUrl = uploadedByPreview.get(previewUrl) ?? previewUrl
        const normalizedUrl = normalizeProductImageUrl(candidateUrl)
        if (!normalizedUrl) throw new Error('A product image is missing a valid URL. Upload it again or remove it before saving.')
        return normalizedUrl
      })
      const initialCoverUrl = initialProduct?.image ? normalizeProductImageUrl(initialProduct.image) : null
      let finalImageUrls = orderedImageUrls
      if (normalizedEnteredImageUrl && normalizedEnteredImageUrl !== initialCoverUrl) {
        finalImageUrls = [normalizedEnteredImageUrl, ...orderedImageUrls.filter(url => url !== initialCoverUrl && url !== normalizedEnteredImageUrl)]
      }
      if (!finalImageUrls.length && normalizedEnteredImageUrl) finalImageUrls = [normalizedEnteredImageUrl]
      if (!finalImageUrls.length) finalImageUrls = [PRODUCT_IMAGE_FALLBACK]
      finalImageUrls = [...new Set(finalImageUrls)]
      await onSave({ title: title.trim(), description: description.trim(), price: parsedPrice, category, stock: parsedStock, imageUrls: finalImageUrls, colors })
      filePreviewUrls.forEach(URL.revokeObjectURL)
      setTitle(''); setDescription(''); setPrice(''); setStock(''); setImageUrl(''); setImageFiles([]); setFilePreviewUrls([]); setPreviewUrls([])
    } catch (saveError) {
      console.error('[Taj Menna] Product save failed:', saveError)
      let message = describeError(saveError) || 'Could not save this product. Please check the product details and try again.'
      if (uploadedObjectPaths.length && supabase) {
        try {
          const { error: cleanupError } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove(uploadedObjectPaths)
          if (cleanupError) throw cleanupError
        } catch (cleanupError) {
          console.error('[Taj Menna] Product image cleanup failed:', cleanupError)
          message = `${message} Uploaded image cleanup also failed: ${describeError(cleanupError) || 'unknown storage error.'}`
        }
      }
      notify.error(message)
    } finally { setUploading(false); setBusy(false) }
  }
  const closeModal = () => { filePreviewUrls.forEach(URL.revokeObjectURL); onClose() }
  return <div className="overlay" onClick={closeModal}><div className="form-modal product-form-modal" onClick={e => e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">CATALOGUE</span><h2>Add product</h2><p className="form-intro">Create a considered addition to your live collection.</p></div><button onClick={closeModal} aria-label="Close add product"><X/></button></div><form className="product-form" onSubmit={submit}><div className="product-form-grid"><label>Product title<input required value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Noor Silk Chiffon" /></label><label>Category<select value={category} onChange={event => setCategory(event.target.value)}>{productCategories.map(option => <option key={option}>{option}</option>)}</select></label><label>Description<textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe the product" rows={4} /></label><div className="product-form-fields"><label>Price<input required type="number" min="0" step="0.01" value={price} onChange={event => setPrice(event.target.value)} placeholder="680" /></label><label>Stock count<input required type="number" min="0" step="1" value={stock} onChange={event => setStock(event.target.value)} placeholder="24" /></label></div><div className="image-manager">{previewUrls.length > 0 && <div className="image-preview-grid">{previewUrls.map((src, index) => <div className="image-preview-card" key={`${src}-${index}`}><OptimizedContentImage src={src} alt={`Product preview ${index + 1}`} loading="lazy"/><span>{index === 0 ? 'Cover' : `Image ${index + 1}`}</span><div><button type="button" onClick={() => moveImage(index, -1)} disabled={index === 0} aria-label="Move image left">‹</button><button type="button" onClick={() => moveImage(index, 1)} disabled={index === previewUrls.length - 1} aria-label="Move image right">›</button><button type="button" onClick={() => removeImage(index)} aria-label="Remove image">×</button></div></div>)}</div>}<div className="product-upload-section"><span className="form-section-label">Product image</span><label className="upload-dropzone"><input className="sr-only" type="file" accept="image/*" multiple onChange={handleImageChange} /><span className="upload-icon"><Package size={20}/></span><span><strong>{imageFiles.length ? `${imageFiles.length} image${imageFiles.length === 1 ? '' : 's'} selected` : 'Upload product images'}</strong><small>PNG, JPG or WEBP · choose from your device. The first image is the cover.</small></span><ArrowRight size={15}/></label></div></div></div><div className="product-form-actions"><button className="secondary-button" type="button" onClick={onClose}>Cancel</button><button className="dark-button" type="submit" disabled={busy}>{uploading ? 'Uploading image…' : busy ? 'Saving…' : 'Save product'} {!busy && <Check size={15}/>}</button></div></form></div></div>
}


type CustomerSummary = { key: string; name: string; phone: string; address: string; governorate: string; orderCount: number; latestOrder: string }

function CustomerTable({ orders }: { orders: Order[] }) {
  const customers = useMemo(() => {
    const grouped = new Map<string, CustomerSummary>()
    orders.forEach((order) => {
      const key = `${order.phone.trim()}|${(order.email ?? '').trim().toLowerCase()}`
      if (key === '|') return
      const existing = grouped.get(key)
      const governorate = order.city?.split(',').slice(-1)[0]?.trim() ?? ''
      grouped.set(key, {
        key,
        name: existing?.name || order.customer || '—',
        phone: existing?.phone || order.phone || '—',
        address: existing?.address || order.address || '—',
        governorate: existing?.governorate || governorate || '—',
        orderCount: (existing?.orderCount ?? 0) + 1,
        latestOrder: existing?.latestOrder && new Date(existing.latestOrder).getTime() > new Date(order.date).getTime() ? existing.latestOrder : order.date,
      })
    })
    return [...grouped.values()].sort((a, b) => new Date(b.latestOrder).getTime() - new Date(a.latestOrder).getTime())
  }, [orders])

  return <div className="admin-card customer-card"><div className="admin-card-head"><div><span className="eyebrow">TAJ MENNA / CUSTOMERS</span><h2>Customers</h2></div><span className="admin-count">{customers.length}</span></div><div className="table-scroll customer-table-scroll" role="region" aria-label="Customer list" tabIndex={0}><table className="customer-table"><thead><tr><th>Customer Name</th><th>Phone Number</th><th>Governorate / City</th><th>Full Address</th><th>Total Orders</th></tr></thead><tbody>{customers.length === 0 ? <tr><td colSpan={5} className="empty-table">No customers found yet</td></tr> : customers.map(customer => <tr key={customer.key}><td><strong className="customer-name">{customer.name}</strong></td><td className="customer-phone"><strong>{customer.phone}</strong></td><td><span className="customer-badge">{customer.governorate}</span></td><td className="customer-address" title={customer.address}>{customer.address}</td><td><span className="orders-badge">{customer.orderCount}</span></td></tr>)}</tbody></table></div></div>
}

function Admin({ adminEmail, metrics, metricsReady, analyticsData, analyticsRange, onAnalyticsRangeChange, isArabic, initialSettings, onBack, onSignOut, tab, setTab, money, onAdd, orders, products, onTogglePublished, onEdit, onDelete, onNotify, onStatusChange, onAssignCourier }: { adminEmail?: string; metrics: DashboardMetrics; metricsReady: boolean; analyticsData: AnalyticsData; analyticsRange: AnalyticsRange; onAnalyticsRangeChange: (range: AnalyticsRange) => void; isArabic: boolean; initialSettings: StoreContactSettings; onBack: () => void; onSignOut: () => void; tab: string; setTab: (tab: string) => void; money: (n: number) => string; onAdd: () => void; orders: Order[]; products: Product[]; onTogglePublished: (id: number) => void; onEdit: (product: Product) => void; onDelete: (id: number) => void; onNotify: (message?: string, type?: NotificationType) => void; onStatusChange: (orderNumber: string, status: string) => void; onAssignCourier: (orderId: string, courierId: string | null) => Promise<void> }) { const nav = [{ name: 'Overview', icon: LayoutDashboard }, { name: 'Products', icon: Package }, { name: 'Orders', icon: ShoppingCart }, { name: 'Customers', icon: Users }, { name: 'Coupons', icon: CreditCard }, { name: 'Reviews', icon: Star }, { name: 'Analytics', icon: BarChart3 }, { name: 'Settings', icon: Settings }]; const [searchQuery, setSearchQuery] = useState(''); const [selectedOrder, setSelectedOrder] = useState<Order | null>(null); const [mobileAdminOpen, setMobileAdminOpen] = useState(false); const [dateRangeOpen, setDateRangeOpen] = useState(false); const normalizedSearch = normalizeSearchText(searchQuery); const isSearching = normalizedSearch.length > 0; const noResultsMessage = 'لا توجد نتائج تطابق بحثك'; const handleSearchChange = (value: string) => { setSearchQuery(value); if (value.trim() && tab !== 'Products' && tab !== 'Orders' && tab !== 'Overview') setTab('Orders') }; const rangeCutoff = getAnalyticsCutoff(analyticsRange); const scopedOrders = useMemo(() => rangeCutoff === 0 ? orders : orders.filter(order => new Date(order.date).getTime() >= rangeCutoff), [orders, rangeCutoff]); const scopedMetrics = useMemo(() => ({ ...metrics, orders: scopedOrders.length, revenue: scopedOrders.reduce((sum, order) => sum + order.total, 0) }), [metrics, scopedOrders]); const filteredProducts = useMemo(() => isSearching ? products.filter(product => matchesProductSearch(product, normalizedSearch)) : products, [products, normalizedSearch, isSearching]); const filteredOrders = useMemo(() => isSearching ? scopedOrders.filter(order => matchesOrderSearch(order, normalizedSearch)) : scopedOrders, [scopedOrders, normalizedSearch, isSearching]); return <section className="admin-layout"><aside className="admin-sidebar"><Logo/><div className="admin-nav">{nav.map(({ name, icon: Icon }) => <button className={tab === name ? 'active' : ''} onClick={() => setTab(name)} key={name}><Icon size={17}/>{name}</button>)}</div><button className="store-link" onClick={onBack}><ChevronLeft size={16}/> Back to storefront</button><button className="store-link" onClick={onSignOut}><X size={16}/> {isArabic ? 'تسجيل الخروج' : 'Sign out securely'}</button><div className="admin-user"><div className="avatar">AM</div><div><strong>Admin Menna</strong><span>Store manager</span></div></div></aside>{mobileAdminOpen && <div className="mobile-menu-overlay admin-mobile-overlay" onClick={() => setMobileAdminOpen(false)}><aside id="admin-mobile-navigation" className="mobile-menu-drawer admin-mobile-drawer" role="dialog" aria-modal="true" aria-label="Admin navigation" onClick={event => event.stopPropagation()}><div className="drawer-head"><Logo/><button type="button" onClick={() => setMobileAdminOpen(false)} aria-label="Close admin navigation"><X/></button></div><nav className="mobile-menu-links">{nav.map(({ name, icon: Icon }) => <button key={name} className={tab === name ? 'active' : ''} onClick={() => { setTab(name); setMobileAdminOpen(false) }}><Icon size={16}/>{name}</button>)}<button onClick={onBack}><ChevronLeft size={16}/> Back to storefront</button><button onClick={onSignOut}><X size={16}/> Sign out securely</button></nav></aside></div>}<div className="admin-main min-h-screen w-full px-4 py-6 md:pl-64"><header className="admin-header"><button type="button" className="admin-mobile-menu-button" aria-label="Open admin navigation" aria-controls="admin-mobile-navigation" aria-expanded={mobileAdminOpen} onClick={() => setMobileAdminOpen(true)}><Menu size={18}/></button><div><span className="eyebrow">TAJ MENNA / ADMIN</span><h1>{tab === 'Overview' ? 'Good morning, Menna.' : tab}</h1></div><div className="admin-head-actions" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8, minWidth: 0 }}><button className="notification-button" onClick={() => onNotify()} aria-label="New order notifications"><Bell size={18}/></button><div className="date-range-menu" style={{ position: 'relative', flexShrink: 0 }}><button className="date-pill admin-date-range-pill" style={{ display: 'inline-flex', flexShrink: 0 }} onClick={() => setDateRangeOpen(open => !open)} aria-expanded={dateRangeOpen} aria-haspopup="menu" aria-label="Select date range">{analyticsRange === 'all' ? 'All time' : analyticsRange === 'today' ? 'Today' : analyticsRange === '7d' ? 'Last 7 days' : 'Last 30 days'} <ChevronDown size={14}/></button>{dateRangeOpen && <div className="date-range-menu-list" role="menu" style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 20, minWidth: 156, padding: 8, display: 'grid', gap: 4, background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 10, boxShadow: '0 12px 30px rgba(41, 34, 29, 0.16)' }}><span className="date-range-menu-label" style={{ padding: '4px 8px', fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Date range</span>{(['all', 'today', '7d', '30d'] as AnalyticsRange[]).map(range => <button key={range} type="button" role="menuitem" className={analyticsRange === range ? 'active' : ''} style={{ display: 'flex', width: '100%', justifyContent: 'flex-start', padding: '8px', border: 0, borderRadius: 6, background: analyticsRange === range ? 'var(--sand)' : 'transparent', color: 'var(--ink)', cursor: 'pointer', font: 'inherit', fontSize: 12 }} onClick={() => { onAnalyticsRangeChange(range); setDateRangeOpen(false) }}>{range === 'all' ? 'All time' : range === 'today' ? 'Today' : range === '7d' ? 'This week' : 'This month'}</button>)}</div>}</div><button className="icon-button" onClick={() => setTab('Settings')} aria-label="Open settings"><Settings size={18}/></button></div></header><div className="quick-actions"><button onClick={onAdd}><Plus size={15}/> Quick add product</button><button onClick={() => { downloadOrders(scopedOrders); printOrdersReport(scopedOrders, money) }}><Download size={15}/> Export orders CSV</button><label><Search size={15}/><input type="search" dir="auto" aria-label={tab === 'Products' ? 'Search products' : 'Search orders'} placeholder="Search orders or products" value={searchQuery} onChange={e => handleSearchChange(e.target.value)}/>{searchQuery && <button type="button" className="row-action" onClick={() => setSearchQuery('')} aria-label="Clear search"><X size={14}/></button>}</label></div>{tab === 'Overview' && <><div className="metric-grid"><Metric label="Total revenue" value={money(scopedMetrics.revenue)} icon={CreditCard}/><Metric label="Total orders" value={String(scopedMetrics.orders)} icon={ShoppingBag}/><Metric label="Products in stock" value={String(metrics.products)} icon={Package}/><Metric label="Active customers" value={String(metrics.customers)} icon={Users}/></div><div className="admin-card orders-card"><div className="card-head"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>Latest orders</h2></div><button className="text-button" onClick={() => setTab('Orders')}>View all <ArrowRight size={14}/></button></div><OrderTable orders={filteredOrders.slice(0, 4)} money={money} onSelect={setSelectedOrder} onStatusChange={onStatusChange} isArabic={isArabic} emptyMessage={isSearching ? noResultsMessage : undefined}/></div></>}{tab === 'Products' && <div className="admin-card products-admin"><div className="card-head"><div><span className="eyebrow">CATALOGUE</span><h2>Product management</h2></div><button className="dark-button" onClick={onAdd}><Plus size={15}/> Add product</button></div><div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock status</th><th>Published</th><th>Actions</th></tr></thead><tbody>{filteredProducts.length === 0 ? <tr><td colSpan={6} className="empty-table" role="status" dir={isSearching ? 'rtl' : undefined}>{isSearching ? noResultsMessage : 'No products found'}</td></tr> : filteredProducts.map(p => <tr key={p.id}><td><div className="admin-table-product"><OptimizedContentImage src={p.image || '/taj-menna-hero.png'} alt=""/><strong>{p.name}</strong></div></td><td>{p.category}</td><td>{money(p.price)}</td><td><span className={`stock-status ${p.stock === 0 ? 'out' : p.stock < 12 ? 'low' : 'in'}`}><i/>{p.stock === 0 ? 'Out of stock' : p.stock < 12 ? `Low stock · ${p.stock}` : `In stock · ${p.stock}`}</span></td><td><button className="publish-toggle" onClick={() => onTogglePublished(p.id)} aria-label={`${p.published ? 'Unpublish' : 'Publish'} ${p.name}`}>{p.published ? <ToggleRight size={28}/> : <ToggleLeft size={28}/>}<span>{p.published ? 'Live' : 'Draft'}</span></button></td><td><div className="product-row-actions"><button className="table-action edit" onClick={() => onEdit(p)} title={`Edit ${p.name}`} aria-label={`Edit ${p.name}`}><Pencil size={14}/></button><button className="table-action delete" onClick={() => onDelete(p.id)} title={`Delete ${p.name}`} aria-label={`Delete ${p.name}`}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div></div>}{tab === 'Orders' && <div className="admin-card orders-card"><div className="card-head"><div><span className="eyebrow">FULFILMENT</span><h2>Order management</h2></div></div><OrderTable orders={filteredOrders} money={money} onSelect={setSelectedOrder} onStatusChange={onStatusChange} isArabic={isArabic} emptyMessage={isSearching ? noResultsMessage : undefined}/></div>}{tab === 'Analytics' && <AdminAnalyticsPanel data={analyticsData} money={money} isArabic={isArabic} range={analyticsRange} onRangeChange={onAnalyticsRangeChange}/>} {tab === 'Coupons' && <CouponManagement money={money} onNotify={onNotify} />}{tab === 'Settings' && <AdminSettingsPanel initialSettings={initialSettings} email={adminEmail} isArabic={isArabic} onNotify={(message, type) => onNotify(message, type)}/>} {tab === 'Customers' && <CustomerTable orders={scopedOrders}/>}{tab === 'Reviews' && <AdminReviews isArabic={isArabic}/>}{selectedOrder && <OrderDetails order={selectedOrder} products={products} money={money} isArabic={isArabic} onAssignCourier={async (orderId, courierId) => { await onAssignCourier(orderId, courierId); setSelectedOrder(current => current?.dbId === orderId ? { ...current, courierId } : current) }} onClose={() => setSelectedOrder(null)}/>}</div></section> }

function Metric({ label, value, icon: Icon }: { label: string; value: string; change?: string; icon: typeof CreditCard }) { return <div className="metric"><div className="metric-icon"><Icon size={18}/></div><span>{label}</span><strong>{value}</strong></div> }
const ORDER_STATUS_LABELS: Record<string, string> = { Pending: 'قيد الانتظار', Processing: 'قيد التجهيز', Shipped: 'تم الشحن', Delivered: 'تم التوصيل', Cancelled: 'ملغي' }
function normalizeSearchText(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06F0))
    .replace(/\s+/g, ' ')
    .trim()
}
function matchesSearch(fields: (string | number | undefined | null)[], query: string) {
  const haystack = normalizeSearchText(fields.filter(field => field !== undefined && field !== null && field !== '').join(' '))
  return query.split(' ').every(term => haystack.includes(term))
}
function matchesOrderSearch(order: Order, query: string) {
  const queryDigits = query.replace(/\D/g, '')
  if (queryDigits.length >= 3 && order.phone.replace(/\D/g, '').includes(queryDigits)) return true
  return matchesSearch([order.id, order.customer, order.phone, order.status, ORDER_STATUS_LABELS[order.status]], query)
}
function productSku(product: Product) { return `TM-${String(product.id).padStart(4, '0')}` }
function matchesProductSearch(product: Product, query: string) {
  return matchesSearch([product.name, product.category, productSku(product), product.id], query)
}
function OrderTable({ orders, money, onSelect, onStatusChange, isArabic, emptyMessage }: { orders: Order[]; money: (n: number) => string; onSelect: (order: Order) => void; onStatusChange: (orderNumber: string, status: string) => void; isArabic: boolean; emptyMessage?: string }) { return <div className="table-scroll"><table><thead><tr><th>Order ID</th><th>Customer</th><th>Subtotal</th><th>Shipping</th><th>Total</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>{orders.length === 0 ? <tr><td colSpan={8} className="empty-table" role="status" dir={emptyMessage ? 'rtl' : undefined}>{emptyMessage ?? 'No orders found'}</td></tr> : orders.map(o => <tr key={o.id}><td><strong>{o.id}</strong></td><td>{o.customer}</td><td>{money(o.subtotal ?? Math.max(0, o.total - o.shippingFee))}</td><td>{o.shippingFee ? money(o.shippingFee) : 'Free'}</td><td>{money(o.total)}</td><td>{o.date}</td><td><select className={`status-select status-${o.status.toLowerCase()}`} aria-label={`${isArabic ? 'حالة الطلب' : 'Order status'} ${o.id}`} value={o.status} onChange={event => onStatusChange(o.id, event.target.value)}>{[['Pending', 'قيد الانتظار'], ['Processing', 'قيد التجهيز'], ['Shipped', 'تم الشحن'], ['Delivered', 'تم التوصيل'], ['Cancelled', 'ملغي']].map(([value, arabic]) => <option key={value} value={value}>{isArabic ? arabic : value}</option>)}</select></td><td><button className="row-action" onClick={() => onSelect(o)} aria-label={`View ${o.id}`}><Eye size={16}/></button></td></tr>)}</tbody></table></div> }
type CourierOption = { id: string; email?: string | null; full_name?: string | null; is_active: boolean | null }

async function fetchAdminCourierOptions(): Promise<CourierOption[]> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
  const accessToken = sessionData.session?.access_token
  if (sessionError || !accessToken) throw new Error('Your admin session has expired. Sign in again.')

  const response = await fetch('/api/admin/couriers', { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' })
  const payload = await response.json().catch(() => null) as { couriers?: CourierOption[]; error?: string } | null
  if (!response.ok) throw new Error(payload?.error ?? 'Could not load courier accounts.')
  return Array.isArray(payload?.couriers) ? payload.couriers : []
}

function CourierAssignment({ orderId, currentCourierId, isArabic, onAssignCourier }: { orderId: string; currentCourierId: string | null; isArabic: boolean; onAssignCourier: (orderId: string, courierId: string | null) => Promise<void> }) {
  const { data: couriers = [], error, isLoading } = useSWR<CourierOption[]>('admin-courier-options', fetchAdminCourierOptions, { revalidateOnFocus: true })
  const loadErrorNotified = useRef(false)
  useEffect(() => {
    if (!error) {
      loadErrorNotified.current = false
      return
    }
    if (loadErrorNotified.current) return
    loadErrorNotified.current = true
    notify.error(isArabic ? 'تعذر تحميل قائمة المندوبين.' : 'Could not load courier accounts.')
  }, [error, isArabic])
  const [selectedCourierId, setSelectedCourierId] = useState(currentCourierId ?? '')
  const [saving, setSaving] = useState(false)

  useEffect(() => setSelectedCourierId(currentCourierId ?? ''), [currentCourierId, orderId])

  const updateAssignment = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const previous = selectedCourierId
    const courierId = event.currentTarget.value || null
    setSelectedCourierId(courierId ?? '')
    setSaving(true)
    try {
      await onAssignCourier(orderId, courierId)
    } catch (assignmentError) {
      setSelectedCourierId(previous)
      notify.error(assignmentError instanceof Error ? assignmentError.message : (isArabic ? 'تعذر تحديث إسناد المندوب.' : 'Could not update courier assignment.'))
    } finally {
      setSaving(false)
    }
  }

  return <section className="receipt-section courier-assignment-section"><h3>{isArabic ? 'إسناد المندوب' : 'Courier Assignment'}</h3><label className="courier-status-field" htmlFor={`courier-assignment-${orderId}`}><span>{isArabic ? 'المندوب' : 'Courier'}</span><select id={`courier-assignment-${orderId}`} className="status-select" value={selectedCourierId} disabled={isLoading || saving || Boolean(error)} onChange={updateAssignment}><option value="">{isArabic ? 'غير مسند' : 'Unassigned'}</option>{selectedCourierId && !couriers.some((courier) => courier.id === selectedCourierId) && <option value={selectedCourierId} disabled>{isArabic ? 'المندوب الحالي' : 'Current assignment'}</option>}{couriers.map((courier) => <option key={courier.id} value={courier.id} disabled={courier.is_active === false}>{courier.full_name?.trim() || courier.email?.trim() || courier.id}{courier.is_active === false ? (isArabic ? ' — غير نشط' : ' — Inactive') : ''}</option>)}</select></label>{isLoading && <p role="status">{isArabic ? 'جارٍ تحميل المندوبين…' : 'Loading couriers…'}</p>}{error && <p role="status" className="field-hint">{isArabic ? 'قائمة المندوبين غير متاحة حالياً.' : 'Courier accounts are temporarily unavailable.'}</p>}{saving && <p role="status">{isArabic ? 'جارٍ حفظ الإسناد…' : 'Saving assignment…'}</p>}</section>
}

function OrderDetails({ order, products, money, onClose, isArabic, onAssignCourier }: { order: Order; products: Product[]; money: (n: number) => string; onClose: () => void; isArabic: boolean; onAssignCourier: (orderId: string, courierId: string | null) => Promise<void> }) { const [preview, setPreview] = useState<string | null>(null); return <div className="overlay order-overlay" onClick={onClose}><article className="order-details thermal-receipt" role="dialog" aria-modal="true" aria-labelledby="order-details-title" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="Close order details"><X/></button><header className="receipt-header"><strong>Taj Menna</strong><span>تاج منه</span><small>ORDER RECEIPT</small></header><section className="receipt-meta"><div><span>Order</span><strong id="order-details-title">{order.id}</strong></div><div><span>Date</span><strong>{order.date}</strong></div><div><span>Status</span><strong>{order.status}</strong></div></section><CourierAssignment orderId={order.dbId} currentCourierId={order.courierId} isArabic={isArabic} onAssignCourier={onAssignCourier}/><section className="receipt-section"><h3>Customer</h3><p>{order.customer}</p><p className="customer-phone-row">{order.phone}{order.email ? ` · ${order.email}` : ''}<a className="admin-whatsapp-link" href={`https://wa.me/${order.phone.replace(/\D/g, '').replace(/^0/, '20')}?text=${encodeURIComponent(`مرحباً ${order.customer}، معك Taj Menna بخصوص طلبك ${order.id}.`)}`} target="_blank" rel="noreferrer" aria-label="Chat with customer on WhatsApp"><MessageCircle size={15}/> WhatsApp</a></p><p>{order.city || '—'}</p><p>{order.address}</p>{order.locationUrl && <a className="dark-button full location-map-link" href={order.locationUrl} target="_blank" rel="noopener noreferrer">فتح الموقع على الخريطة 🗺️</a>}</section><section className="receipt-section"><h3>Items</h3><div className="receipt-items">{order.items.map((item, index) => { const product = products.find(candidate => item.toLowerCase().startsWith(candidate.name.toLowerCase())); const image = product?.imageUrls?.[0] || product?.image; return <div className="receipt-item" key={`${item}-${index}`}><div><p>{item}</p><small>Qty / unit price / subtotal</small></div>{image && <button type="button" className="product-image-button" onClick={() => setPreview(image)} aria-label="عرض صورة المنتج"><Eye size={14}/> ��رض صورة المنتج</button>}</div> })}</div></section>{order.notes && <section className="receipt-section"><h3>Notes</h3><p>{order.notes}</p></section>}<section className="receipt-summary"><div><span>Subtotal</span><strong>{money(order.subtotal ?? order.total - order.shippingFee)}</strong></div><div><span>Shipping</span><strong>{order.shippingFee ? money(order.shippingFee) : 'Free'}</strong></div><div className="receipt-total"><span>Total</span><strong>{money(order.total)}</strong></div></section><footer className="receipt-footer"><p>Thank you for shopping with Taj Menna</p><p>شكراً لتسوقكم مع تاج منه - شكراً لثقتكم</p></footer><div className="print-actions"><button className="light-button" onClick={() => window.print()}>Print Invoice</button><button className="dark-button full" onClick={onClose}>Close</button></div></article>{preview && <div className="image-lightbox" role="dialog" aria-modal="true" aria-label="Product image preview" onClick={() => setPreview(null)}><button type="button" className="image-lightbox-close" onClick={() => setPreview(null)} aria-label="Close image preview"><X size={20}/></button><OptimizedContentImage src={preview} alt="Product preview" onClick={event => event.stopPropagation()}/></div>}</div> }
function printOrdersReport(orders: Order[], money: (n: number) => string) { const report = window.open('', '_blank', 'noopener,noreferrer,width=900,height=700'); if (!report) return; const rows = orders.map(order => `<tr><td>${order.id}</td><td>${order.customer}</td><td>${order.status}</td><td>${order.date}</td><td>${money(order.total)}</td></tr>`).join(''); report.document.write(`<html><head><title>Taj Menna Orders Report</title><style>body{font-family:Arial,sans-serif;color:#2c221e;padding:40px}h1{font-family:Georgia,serif;font-weight:400}table{width:100%;border-collapse:collapse;margin-top:30px}th,td{padding:12px;border-bottom:1px solid #e5ddd0;text-align:left}th{color:#a98270;font-size:11px;text-transform:uppercase;letter-spacing:.08em}.summary{display:flex;gap:40px;margin:24px 0}.summary strong{display:block;font-size:24px}</style></head><body><h1>Taj Menna — Orders Report</h1><p>Generated ${new Date().toLocaleString()}</p><div class="summary"><div><span>Total orders</span><strong>${orders.length}</strong></div><div><span>Total revenue</span><strong>${money(orders.reduce((sum, order) => sum + order.total, 0))}</strong></div></div><table><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Date</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table></body></html>`); report.document.close(); report.focus(); report.print() }
function downloadOrders(orders: Order[]) { const csv = ['Order ID,Customer,Phone,Email,Address,City,Items,Total,Date,Status', ...orders.map(o => [o.id, o.customer, o.phone, o.email ?? '', o.address, o.city ?? '', o.items.join('; '), o.total, o.date, o.status].map(value => `"${String(value).replaceAll('"', '""')}"`).join(','))].join('\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const link = document.createElement('a'); link.href = url; link.download = 'taj-menna-orders.csv'; link.click(); URL.revokeObjectURL(url) }
