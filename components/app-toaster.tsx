'use client'

import type { CSSProperties } from 'react'
import { Toaster } from 'sonner'
import { useLanguage } from '@/components/language-provider'

const toastThemeStyle = {
  fontFamily: 'Cairo, sans-serif',
  '--border-radius': '14px',
  '--normal-bg': '#fffdfa',
  '--normal-border': '#e7ddd6',
  '--normal-text': '#332e2b',
  '--success-bg': '#eff7ef',
  '--success-border': '#c8dfca',
  '--success-text': '#285333',
  '--info-bg': '#edf5f6',
  '--info-border': '#cbdde0',
  '--info-text': '#31545b',
  '--warning-bg': '#fff7e5',
  '--warning-border': '#ead59a',
  '--warning-text': '#715006',
  '--error-bg': '#fff0ee',
  '--error-border': '#edc1ba',
  '--error-text': '#8a3028',
} as CSSProperties

export function AppToaster() {
  const { isArabic } = useLanguage()

  return (
    <Toaster
      containerAriaLabel={isArabic ? 'الإشعارات' : 'Notifications'}
      closeButton
      className="!fixed !top-20 sm:!top-24 !left-1/2 !right-auto !bottom-auto !-translate-x-1/2 !translate-y-0 !z-[100] !w-[calc(100%-2rem)] !max-w-md"
      dir={isArabic ? 'rtl' : 'ltr'}
      duration={4000}
      expand={false}
      mobileOffset={{ top: 14, left: 14, right: 14 }}
      offset={18}
      position={isArabic ? 'top-right' : 'top-left'}
      richColors
      theme="light"
      toastOptions={{
        closeButtonAriaLabel: isArabic ? 'إغلاق التنبيه' : 'Close notification',
        style: {
          fontFamily: 'Cairo, sans-serif',
          fontSize: '14px',
          lineHeight: 1.6,
          padding: '15px 18px',
          boxShadow: '0 12px 32px rgba(40, 31, 28, 0.15)',
          animation: 'toast-center-in 300ms ease-out both',
        },
      }}
      style={toastThemeStyle}
    />
  )
}
