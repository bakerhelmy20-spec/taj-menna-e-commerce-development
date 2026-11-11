export type StoreContactSettings = {
  whatsapp_number: string
  instagram_url: string
  facebook_url: string
  tiktok_url: string
  shipping_cost: number
  wallet_number?: string
  wallet_name?: string
}

export const defaultStoreContactSettings: StoreContactSettings = {
  whatsapp_number: '201043939610',
  instagram_url: '',
  facebook_url: '',
  tiktok_url: '',
  shipping_cost: 85,
}
