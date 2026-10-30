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
      dir={isArabic ? 'rtl' : 'ltr'}
      duration={4000}
      expand={false}
      mobileOffset={{ bottom: 14, left: 14, right: 14 }}
      offset={18}
      position="bottom-right"
      richColors
      theme="light"
      toastOptions={{
        classNames: {
          toast:
            'notification-toast animate-in slide-in-from-right-5 fade-in duration-300 data-[removed=true]:animate-out data-[removed=true]:slide-out-to-right-5 data-[removed=true]:fade-out data-[removed=true]:duration-300',
        },
        closeButtonAriaLabel: isArabic ? 'إغلاق التنبيه' : 'Close notification',
        style: {
          fontFamily: 'Cairo, sans-serif',
          fontSize: '14px',
          lineHeight: 1.6,
          padding: '15px 18px',
          boxShadow: '0 12px 32px rgba(40, 31, 28, 0.15)',
        },
      }}
      style={toastThemeStyle}
    />
  )
}
