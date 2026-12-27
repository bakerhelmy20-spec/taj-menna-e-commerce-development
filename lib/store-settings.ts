export type StoreContactSettings = {
  whatsapp_number: string
  instagram_url: string
  facebook_url: string
  tiktok_url: string
  shipping_cost: number
  free_shipping_threshold: number
  governorate_shipping_rates: Record<string, number>
  low_stock_threshold: number
  wallet_number?: string
  wallet_name?: string
  brand_name: string
  brand_name_ar: string
  logo_url: string
  accent_color: string
  icon_color: string
  heading_font: 'editorial' | 'classic' | 'modern' | 'cairo'
  announcement_enabled: boolean
  announcement_text_en: string
  announcement_text_ar: string
  hero_eyebrow: string
  hero_title_en: string
  hero_title_ar: string
  hero_subtitle_en: string
  hero_subtitle_ar: string
  hero_image_url: string
}

export const defaultStoreContactSettings: StoreContactSettings = {
  whatsapp_number: '201043939610',
  instagram_url: '',
  facebook_url: '',
  tiktok_url: '',
  shipping_cost: 85,
  free_shipping_threshold: 1500,
  governorate_shipping_rates: {},
  low_stock_threshold: 10,
  brand_name: 'Taj Menna',
  brand_name_ar: 'تاج منة',
  logo_url: '/taj-menna-logo.png',
  accent_color: '#a98270',
  icon_color: '#3e322b',
  heading_font: 'editorial',
  announcement_enabled: true,
  announcement_text_en: 'The Autumn Edit · 2027',
  announcement_text_ar: 'تشكيلة الخريف الجديدة · 2027',
  hero_eyebrow: 'THE AUTUMN EDIT · 2027',
  hero_title_en: 'Elevate your modest elegance.',
  hero_title_ar: 'ارتقي بأناقتك.',
  hero_subtitle_en: 'Thoughtfully crafted scarves for the woman who finds beauty in every detail.',
  hero_subtitle_ar: 'أوشحة مصممة بعناية للمرأة التي ترى الجمال في كل تفصيلة.',
  hero_image_url: '',
}
