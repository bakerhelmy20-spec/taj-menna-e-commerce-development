'use client'

import type { MouseEvent, ReactNode } from 'react'
import { buildWebWhatsappUrl, sanitizeWhatsappNumber } from '@/lib/whatsapp'

const DEFAULT_MESSAGE = 'Hello, I have a question about your products.'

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
    const whatsappUrl = buildWebWhatsappUrl(cleanPhone, message)

    // Use the canonical HTTPS URL on every device. It lets iOS Safari and in-app browsers
    // hand off to WhatsApp without relying on the less compatible whatsapp:// scheme.
    window.location.href = whatsappUrl
  }

  return (
    <a className={className} href={buildWebWhatsappUrl(cleanPhone, message)} onClick={handleClick} aria-label={ariaLabel} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}
