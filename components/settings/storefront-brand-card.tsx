'use client'

import { useEffect, useState } from 'react'
import { Check, Globe } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { defaultStoreContactSettings, type StoreContactSettings } from '@/lib/store-settings'

export function StorefrontBrandCard({ initialSettings, isArabic, onNotify }: { initialSettings: StoreContactSettings; isArabic: boolean; onNotify: (message: string) => void }) {
  const [form, setForm] = useState({ ...defaultStoreContactSettings, ...initialSettings })
  const [saving, setSaving] = useState(false)
  useEffect(() => setForm(current => ({ ...current, ...initialSettings })), [initialSettings])
  const update = (key: keyof StoreContactSettings, value: string | boolean) => setForm(current => ({ ...current, [key]: value }))
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setSaving(true)
    const payload = { id: 1, brand_name: form.brand_name.trim(), brand_name_ar: form.brand_name_ar.trim(), logo_url: form.logo_url.trim(), accent_color: form.accent_color, icon_color: form.icon_color, heading_font: form.heading_font, announcement_enabled: form.announcement_enabled, announcement_text_en: form.announcement_text_en.trim(), announcement_text_ar: form.announcement_text_ar.trim(), hero_eyebrow: form.hero_eyebrow.trim(), hero_title_en: form.hero_title_en.trim(), hero_title_ar: form.hero_title_ar.trim(), hero_subtitle_en: form.hero_subtitle_en.trim(), hero_subtitle_ar: form.hero_subtitle_ar.trim(), hero_image_url: form.hero_image_url.trim(), updated_at: new Date().toISOString() }
    const { error } = await supabase.from('store_settings').upsert(payload, { onConflict: 'id' })
    setSaving(false)
    if (error) return onNotify(isArabic ? 'تعذر حفظ إعدادات الواجهة.' : 'Could not save storefront settings.')
    window.dispatchEvent(new CustomEvent('store-settings-updated', { detail: payload }))
    onNotify(isArabic ? 'تم حفظ إعدادات الواجهة.' : 'Storefront settings saved.')
  }
  const text = (key: keyof StoreContactSettings, label: string) => <label><span>{label}</span><input value={String(form[key] ?? '')} onChange={event => update(key, event.target.value)} /></label>
  return <section className="settings-card storefront-brand-control" dir={isArabic ? 'rtl' : 'ltr'}><div className="settings-card-head"><div><span className="eyebrow">STOREFRONT CONTROL</span><h2>{isArabic ? 'الواجهة والهوية' : 'Storefront & Brand Control'}</h2><p>{isArabic ? 'إدارة هوية المتجر والمحتوى الرئيسي.' : 'Manage the store identity and hero content.'}</p></div><Globe size={24}/></div><form className="storefront-control-grid" onSubmit={save}><div className="storefront-settings-subhead">{isArabic ? 'هوية العلامة' : 'Brand identity'}</div>{text('brand_name', 'Brand name (English)')}{text('brand_name_ar', 'Brand name (Arabic)')}{text('logo_url', 'Logo URL')}<label><span>Primary accent color</span><input type="color" value={form.accent_color} onChange={event => update('accent_color', event.target.value)} /><input value={form.accent_color} onChange={event => update('accent_color', event.target.value)} /></label><label><span>Icons &amp; Primary Buttons Color</span><input type="color" value={form.icon_color} onChange={event => update('icon_color', event.target.value)} /><input value={form.icon_color} onChange={event => update('icon_color', event.target.value)} /></label><label><span>Hero &amp; Headings Font</span><select value={form.heading_font} onChange={event => update('heading_font', event.target.value as StoreContactSettings['heading_font'])}><option value="editorial">Editorial — Georgia</option><option value="classic">Classic — Times New Roman</option><option value="modern">Modern — Inter / Arial</option><option value="cairo">Cairo</option></select></label><div className="storefront-settings-subhead">{isArabic ? 'شريط الإعلان' : 'Announcement bar'}</div><label className="storefront-toggle"><input type="checkbox" checked={form.announcement_enabled} onChange={event => update('announcement_enabled', event.target.checked)} /><span>{isArabic ? 'إظهار شريط الإعلان' : 'Show announcement bar'}</span></label>{text('announcement_text_en', 'Seasonal message (English)')}{text('announcement_text_ar', 'Seasonal message (Arabic)')}<div className="storefront-settings-subhead">{isArabic ? 'البانر الرئيسي' : 'Hero banner'}</div>{text('hero_eyebrow', 'Eyebrow')}{text('hero_title_en', 'Hero title (English)')}{text('hero_title_ar', 'Hero title (Arabic)')}{text('hero_subtitle_en', 'Hero subtitle (English)')}{text('hero_subtitle_ar', 'Hero subtitle (Arabic)')}{text('hero_image_url', 'Hero image URL')}<button className="dark-button storefront-save-button" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Check size={15}/>Save storefront settings</>}</button></form></section>
}
