'use client'

export const FREE_SHIPPING_THRESHOLD = 1500

type FreeShippingProgressProps = {
  amount: number
  isArabic: boolean
  compact?: boolean
  threshold?: number
}

export function FreeShippingProgress({ amount, isArabic, compact = false, threshold = FREE_SHIPPING_THRESHOLD }: FreeShippingProgressProps) {
  if (!(threshold > 0)) return null
  const currentAmount = Number.isFinite(amount) ? Math.max(amount, 0) : 0
  const progress = Math.min(100, (currentAmount / threshold) * 100)
  const percentage = Math.round(progress)
  const remaining = Math.max(0, threshold - currentAmount)
  const formattedRemaining = new Intl.NumberFormat(isArabic ? 'ar-EG' : 'en-EG', { maximumFractionDigits: 2 }).format(remaining)
  const message = remaining > 0
    ? isArabic
      ? `أضيفي ${formattedRemaining} جنيهًا إضافيًا للحصول على شحن مجاني.`
      : `Add ${formattedRemaining} EGP more for free shipping.`
    : isArabic
      ? 'تم تفعيل الشحن المجاني لهذا الطلب.'
      : 'You’ve unlocked free shipping.'

  return (
    <div className={`free-shipping-progress${compact ? ' is-compact' : ''}`} dir={isArabic ? 'rtl' : 'ltr'} lang={isArabic ? 'ar' : 'en'}>
      <div className="free-shipping-progress-copy">
        <span key={message} className="free-shipping-message" aria-live="polite">{message}</span>
        <strong>{percentage}%</strong>
      </div>
      <div
        className="free-shipping-progress-track"
        role="progressbar"
        aria-label={isArabic ? 'تقدم الشحن المجاني' : 'Free shipping progress'}
        aria-valuemin={0}
        aria-valuemax={threshold}
        aria-valuenow={Math.min(currentAmount, threshold)}
        aria-valuetext={message}
      >
        <span className="free-shipping-progress-fill" style={{ transform: `scaleX(${progress / 100})` }} />
      </div>
    </div>
  )
}
