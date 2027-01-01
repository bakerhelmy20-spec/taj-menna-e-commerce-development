export type Product = {
  id: number
  name: string
  searchTerms?: string
  description: string
  category: string
  price: number
  offer_active: boolean
  discount_percent: number
  oldPrice?: number
  rating: number
  image: string
  image_url?: string
  imageUrls: string[]
  stock: number
  barcode: string
  in_stock?: boolean
  colors: string[]
  is_new: boolean
  published: boolean
  createdAt: number
}

export type ProductRow = {
  id: number | string
  title?: unknown
  name?: unknown
  description?: unknown
  category?: unknown
  price?: unknown
  offer_active?: unknown
  discount_percent?: unknown
  image_url?: unknown
  image_urls?: unknown
  stock?: unknown
  barcode?: unknown
  in_stock?: unknown
  colors?: unknown
  is_new?: unknown
  is_published?: unknown
  created_at: string
}

export type CartItem = Product & {
  originalPrice: number
  quantity: number
  selectedColor: string
  selected_color: string
}

export type Order = {
  id: string
  databaseId?: string
  customer: string
  email?: string
  phone: string
  userId?: string | null
  subtotal?: number
  shippingFee: number
  discountAmount?: number
  couponCode?: string | null
  total: number
  returnedAmount?: number
  orderSource?: string | null
  receiptNumber?: string | null
  date: string
  status: string
  address: string
  locationUrl?: string | null
  city?: string
  notes?: string
  payment: string
  paymentReceiptUrl?: string | null
  items: string[]
  itemImageUrls: string[]
  itemProductIds: Array<number | string | null>
  courierId?: string | null
  courierName?: string | null
  assignedToEmail?: string | null
}

export type AppliedCoupon = {
  code: string
  discountType: 'percentage' | 'fixed' | 'free_shipping'
  discountValue: number
  discountAmount: number
}
