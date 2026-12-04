export function sanitizeWhatsappNumber(phone: unknown): string {
  const digits = phone?.toString().replace(/\D/g, '') ?? ''
  if (!digits) return ''

  const withoutInternationalPrefix = digits.replace(/^00+/, '')
  if (/^01\d{9}$/.test(withoutInternationalPrefix)) return `20${withoutInternationalPrefix.slice(1)}`
  return withoutInternationalPrefix
}

export function buildWebWhatsappUrl(phone: string, message: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}

