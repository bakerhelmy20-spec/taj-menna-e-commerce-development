'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'

type Language = 'en' | 'ar'
type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void; toggleLanguage: () => void; isArabic: boolean }

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Language>('en')
  const value = useMemo(() => ({ language, setLanguage, toggleLanguage: () => setLanguage(current => current === 'en' ? 'ar' : 'en'), isArabic: language === 'ar' }), [language])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  }, [language])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider')
  return context
}
