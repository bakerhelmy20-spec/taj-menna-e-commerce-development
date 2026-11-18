'use client'

import type { CSSProperties } from 'react'
import { Toaster } from 'sonner'
import { useLanguage } from '@/components/language-provider'

const toastThemeStyle = {
  fontFamily: 'Cairo, sans-serif',
  '--border-radius': '12px',
  '--normal-bg': '#FBF8F3',
  '--normal-border': '#E5DDD3',
  '--normal-text': '#2C241E',
  '--success-bg': '#2C241E',
  '--success-border': '#4A3F36',
  '--success-text': '#FBF8F3',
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
      className="!z-[100] !w-[calc(100%-2rem)] !max-w-sm"
      dir={isArabic ? 'rtl' : 'ltr'}
      duration={2800}
      expand={false}
      mobileOffset={{ bottom: 84, right: 16 }}
      offset={24}
      position="bottom-right"
      richColors
      theme="light"
      toastOptions={{
        closeButtonAriaLabel: isArabic ? 'إغلاق التنبيه' : 'Close notification',
        style: {
          fontFamily: 'Cairo, sans-serif',
          fontSize: '13px',
          lineHeight: 1.45,
          padding: '10px 14px',
          boxShadow: '0 8px 24px rgba(44, 36, 30, 0.16)',
        },
      }}
      style={toastThemeStyle}
    />
  )
}
