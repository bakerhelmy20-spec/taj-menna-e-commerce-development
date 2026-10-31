export function sanitizeWhatsappNumber(phone: unknown): string {
  const digits = phone?.toString().replace(/\D/g, '') ?? ''
  if (!digits) return ''

  const withoutInternationalPrefix = digits.replace(/^00+/, '')
  if (/^01\d{9}$/.test(withoutInternationalPrefix)) return `20${withoutInternationalPrefix.slice(1)}`
  return withoutInternationalPrefix
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const isClassicIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent)
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return isClassicIOS || isIPadOS
}

export function buildWebWhatsappUrl(phone: string, message: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}

export function buildAppWhatsappUrl(phone: string, message: string): string {
  return `whatsapp://send?phone=${phone}&text=${encodeURIComponent(message)}`
}
