export function normalizeBuyerPhone(value: unknown) {
  if (typeof value !== 'string') return ''
  let digits = value.trim().replace(/\D/g, '')
  if (digits.startsWith('002')) digits = digits.slice(3)
  else if (digits.startsWith('20')) {
    const nationalNumber = digits.slice(2)
    digits = nationalNumber.startsWith('0') ? nationalNumber : `0${nationalNumber}`
  }
  return digits
}

export function buyerIdentifier(input: { phone?: unknown; userId?: unknown; email?: unknown }) {
  const phone = normalizeBuyerPhone(input.phone)
  if (phone) return `phone:${phone}`
  const userId = typeof input.userId === 'string' ? input.userId.trim().toLowerCase() : ''
  if (userId) return `user:${userId}`
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  return email ? `email:${email}` : ''
}

export function isValidBuyerOrderStatus(status: unknown) {
  const normalized = typeof status === 'string' ? status.trim().toLowerCase() : ''
  return !['cancelled', 'canceled', 'refunded', 'failed', 'void'].includes(normalized)
}
