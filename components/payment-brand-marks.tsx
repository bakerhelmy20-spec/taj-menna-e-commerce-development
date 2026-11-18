'use client'

import Image from 'next/image'

type PaymentBrandVariant = 'wallet' | 'instapay' | 'all'

type PaymentBrandMarksProps = {
  variant: PaymentBrandVariant
  compact?: boolean
}

const walletBrands = [
  { name: 'Vodafone Cash', src: '/payment-logos/vodafone.svg' },
  { name: 'Orange Cash', src: '/payment-logos/orange.svg' },
  { name: 'Etisalat Cash', src: '/payment-logos/etisalat.svg' },
  { name: 'WE Pay', wordmark: 'WE' },
]

function InstaPayMark() {
  return (
    <span className="payment-brand-mark payment-brand-mark--instapay" role="img" aria-label="InstaPay">
      <span className="payment-brand-instapay-logo" aria-hidden="true" />
    </span>
  )
}

export function PaymentBrandMarks({ variant, compact = false }: PaymentBrandMarksProps) {
  const includeWallets = variant === 'wallet' || variant === 'all'
  const includeInstaPay = variant === 'instapay' || variant === 'all'

  return (
    <span className={`payment-brand-marks${compact ? ' payment-brand-marks--compact' : ''}${variant === 'all' ? ' payment-brand-marks--all' : ''}`}>
      {includeWallets && walletBrands.map((brand) => (
        <span
          key={brand.name}
          className={`payment-brand-mark${brand.wordmark ? ' payment-brand-mark--we' : ''}`}
          role={compact ? 'img' : undefined}
          aria-label={compact ? brand.name : undefined}
        >
          {brand.src ? (
            <Image src={brand.src} alt="" aria-hidden="true" width={20} height={20} loading="lazy" decoding="async" unoptimized />
          ) : (
            <span className="payment-brand-we" aria-hidden="true">{brand.wordmark}</span>
          )}
          {!compact && <span className="payment-brand-name">{brand.name}</span>}
        </span>
      ))}
      {includeInstaPay && <InstaPayMark />}
    </span>
  )
}
