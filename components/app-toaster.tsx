'use client'

import type { CSSProperties } from 'react'
import { Check, CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { Toaster } from 'sonner'
import { useLanguage } from '@/components/language-provider'

const toastThemeStyle = {
  fontFamily: 'var(--font-cairo, "Cairo"), sans-serif',
  '--border-radius': '16px',
  '--normal-bg': 'rgba(255, 253, 250, 0.94)',
  '--normal-border': 'rgba(62, 50, 43, 0.14)',
  '--normal-text': '#3e322b',
  '--success-bg': 'rgba(239, 248, 240, 0.96)',
  '--success-border': '#b7d9bd',
  '--success-text': '#275b32',
  '--info-bg': 'rgba(237, 245, 246, 0.96)',
  '--info-border': '#bfd4d7',
  '--info-text': '#31545b',
  '--warning-bg': 'rgba(255, 247, 229, 0.97)',
  '--warning-border': '#e7cf83',
  '--warning-text': '#715006',
  '--error-bg': 'rgba(255, 240, 238, 0.97)',
  '--error-border': '#e7b8b1',
  '--error-text': '#8a3028',
} as CSSProperties

export function AppToaster() {
  const { isArabic } = useLanguage()

  return (
    <Toaster
      containerAriaLabel={isArabic ? 'الإشعارات' : 'Notifications'}
      closeButton
      className="app-toaster"
      dir={isArabic ? 'rtl' : 'ltr'}
      duration={4000}
      expand={false}
      icons={{
        success: <Check size={16} aria-hidden="true" />,
        error: <CircleAlert size={16} aria-hidden="true" />,
        warning: <TriangleAlert size={16} aria-hidden="true" />,
        info: <Info size={16} aria-hidden="true" />,
      }}
      mobileOffset={{ bottom: 16, left: 14, right: 14 }}
      offset={18}
      position="top-right"
      richColors
      theme="light"
      toastOptions={{
        closeButtonAriaLabel: isArabic ? 'إغلاق التنبيه' : 'Close notification',
        style: {
          fontFamily: 'var(--font-cairo, "Cairo"), sans-serif',
          fontSize: '14px',
          lineHeight: 1.6,
          padding: '14px 16px',
        },
      }}
      style={toastThemeStyle}
    />
  )
}
