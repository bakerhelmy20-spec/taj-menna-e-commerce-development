'use client'

import type { MouseEvent, ReactNode } from 'react'
import { buildAppWhatsappUrl, buildWebWhatsappUrl, isIOSDevice, sanitizeWhatsappNumber } from '@/lib/whatsapp'

const DEFAULT_MESSAGE = 'مرحباً، أريد الاستفسار عن منتجاتكم'

type WhatsAppButtonProps = {
  phone?: string | number | null
  message?: string
  className?: string
  ariaLabel?: string
  children: ReactNode
}

export function WhatsAppButton({ phone, message = DEFAULT_MESSAGE, className, ariaLabel, children }: WhatsAppButtonProps) {
  const cleanPhone = sanitizeWhatsappNumber(phone)
  if (!cleanPhone) return null

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()

    if (isIOSDevice()) {
      window.location.href = buildAppWhatsappUrl(cleanPhone, message)
      return
    }

    window.open(buildWebWhatsappUrl(cleanPhone, message), '_blank', 'noopener,noreferrer')
  }

  return (
    <a className={className} href={buildWebWhatsappUrl(cleanPhone, message)} onClick={handleClick} aria-label={ariaLabel} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}
