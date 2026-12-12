'use client'

import { EGYPTIAN_GOVERNORATES } from '@/lib/egyptian-governorates'

type Props = {
  isArabic: boolean
  shippingCost: string
  freeShippingThreshold: string
  lowStockThreshold: string
  governorateRates: Record<string, number>
  onChange: (field: 'shipping_cost' | 'free_shipping_threshold' | 'low_stock_threshold' | 'governorate_shipping_rates', value: string | Record<string, number>) => void
  onSave: () => void
  saving: boolean
}

export function GovernorateShippingSettings({ isArabic, shippingCost, freeShippingThreshold, lowStockThreshold, governorateRates, onChange, onSave, saving }: Props) {
  const resetRates = () => onChange('governorate_shipping_rates', {})
  return (
    <section className="governorate-shipping-settings" dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="governorate-shipping-fields">
        <label><span>{isArabic ? 'تكلفة الشحن الافتراضية (جنيه)' : 'Default shipping cost (EGP)'}</span><input type="number" min="0" step="0.01" value={shippingCost} onChange={event => onChange('shipping_cost', event.target.value)} /></label>
        <label><span>{isArabic ? 'حد الشحن المجاني (جنيه)' : 'Free shipping threshold (EGP)'}</span><input type="number" min="0" step="0.01" value={freeShippingThreshold} onChange={event => onChange('free_shipping_threshold', event.target.value)} /><small>{isArabic ? '0 = معطل' : '0 = disabled'}</small></label>
        <label><span>{isArabic ? 'حد تنبيه المخزون المنخفض' : 'Low-stock alert threshold'}</span><input type="number" min="0" step="1" value={lowStockThreshold} onChange={event => onChange('low_stock_threshold', event.target.value)} /></label>
      </div>
      <details className="governorate-rates-panel" open>
        <summary>{isArabic ? 'الأسعار حسب المحافظة' : 'Rates by Governorate'} <span>{isArabic ? 'اختياري' : 'Optional'}</span></summary>
        <div className="governorate-rates-toolbar"><small>{isArabic ? 'اتركي السعر فارغاً لاستخدام التكلفة الافتراضية.' : 'Leave blank to use the default shipping cost.'}</small><button type="button" className="light-button" onClick={resetRates}>{isArabic ? 'إعادة الكل' : 'Reset all'}</button></div>
        <div className="governorate-rates-grid">
          {EGYPTIAN_GOVERNORATES.map(governorate => <label key={governorate.name}><span>{governorate.name}<small>{governorate.arabicName}</small></span><input type="number" min="0" step="0.01" placeholder={shippingCost} value={governorateRates[governorate.name] ?? ''} onChange={event => { const next = { ...governorateRates }; if (event.target.value === '') delete next[governorate.name]; else next[governorate.name] = Number(event.target.value); onChange('governorate_shipping_rates', next) }} /></label>)}
        </div>
      </details>
      <button type="button" className="dark-button" onClick={onSave} disabled={saving}>{saving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : (isArabic ? 'حفظ إعدادات الشحن' : 'Save shipping settings')}</button>
    </section>
  )
}

