'use client'

import { FormEvent, useEffect, useState } from 'react'
import { PaymentBrandMarks } from '@/components/payment-brand-marks'
import { Check, CreditCard, LockKeyhole, MessageCircle, Globe, Music2, Truck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { defaultStoreContactSettings, type StoreContactSettings } from '@/lib/store-settings'
import { CourierManagement } from '@/components/courier-management'
import { PosSettings } from '@/components/pos-settings'
import { GovernorateShippingSettings } from '@/components/governorate-shipping-settings'

type DbError = { code?: string; message?: string; details?: string | null; hint?: string | null }
const isMissingTable = (error: DbError) => error.code === 'PGRST205' || error.code === '42P01'
const describeError = (error: DbError) => `${error.code ?? 'unknown'}: ${error.message ?? ''}${error.details ? ` (${error.details})` : ''}${error.hint ? ` hint: ${error.hint}` : ''}`
type PaymentSettings = { wallet_number?: string | null; wallet_name?: string | null; instapay_account?: string | null; instapay_name?: string | null }

function StorefrontBrandControl({ initialSettings, isArabic, onNotify }: { initialSettings: StoreContactSettings; isArabic: boolean; onNotify: (message: string) => void }) {
  const [form, setForm] = useState({ ...defaultStoreContactSettings, ...initialSettings })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'logo_url' | 'hero_image_url' | null>(null)
  const update = (key: keyof StoreContactSettings, value: string | boolean | Record<string, number>) => setForm(current => ({ ...current, [key]: value }))
  useEffect(() => { setForm(current => ({ ...current, ...initialSettings })) }, [initialSettings])
  const upload = async (key: 'logo_url' | 'hero_image_url', file?: File) => {
    if (!file) return
    setUploading(key)
    try {
      const body = new FormData(); body.append('file', file)
      const response = await fetch('/api/admin/upload-image', { method: 'POST', body })
      const result = await response.json() as { url?: string; error?: string }
      if (!response.ok || !result.url) throw new Error(result.error || 'Upload failed.')
      update(key, result.url)
    } catch (error) { onNotify(error instanceof Error ? error.message : 'Upload failed.') } finally { setUploading(null) }
  }
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (!supabase) return
    setSaving(true)
    const payload = { id: 1, brand_name: form.brand_name.trim(), brand_name_ar: form.brand_name_ar.trim(), logo_url: form.logo_url.trim(), accent_color: /^#[0-9a-f]{6}$/i.test(form.accent_color) ? form.accent_color : '#a98270', announcement_enabled: form.announcement_enabled, announcement_text_en: form.announcement_text_en.trim(), announcement_text_ar: form.announcement_text_ar.trim(), hero_eyebrow: form.hero_eyebrow.trim(), hero_title_en: form.hero_title_en.trim(), hero_title_ar: form.hero_title_ar.trim(), hero_subtitle_en: form.hero_subtitle_en.trim(), hero_subtitle_ar: form.hero_subtitle_ar.trim(), hero_image_url: form.hero_image_url.trim(), updated_at: new Date().toISOString() }
    const { error } = await supabase.from('store_settings').upsert({ ...payload, icon_color: /^#[0-9a-f]{6}$/i.test(form.icon_color) ? form.icon_color : '#3e322b', heading_font: form.heading_font, shipping_cost: Number(form.shipping_cost), free_shipping_threshold: Number(form.free_shipping_threshold), low_stock_threshold: Number(form.low_stock_threshold), governorate_shipping_rates: form.governorate_shipping_rates }, { onConflict: 'id' })
    setSaving(false)
    if (error) { onNotify(isArabic ? 'تعذر حفظ إعدادات هوية المتجر.' : 'Could not save storefront settings.'); return }
    setForm(current => ({ ...current, ...payload })); window.dispatchEvent(new CustomEvent('store-settings-updated', { detail: payload })); onNotify(isArabic ? 'تم حفظ إعدادات هوية المتجر.' : 'Storefront settings saved.')
  }
  const text = (key: keyof StoreContactSettings, label: string, type = 'text') => <>{<label><span>{label}</span><input type={type} value={String(form[key] ?? '')} onChange={event => update(key, event.target.value)} /></label>}{key === 'brand_name' && <><label><span>Icons &amp; Primary Buttons Color</span><div className="storefront-color-control"><input type="color" value={/^#[0-9a-f]{6}$/i.test(form.icon_color) ? form.icon_color : '#3e322b'} onChange={event => update('icon_color', event.target.value)} /><input type="text" value={form.icon_color} onChange={event => update('icon_color', event.target.value)} /></div></label><label><span>Hero &amp; Headings Font</span><select value={form.heading_font} onChange={event => update('heading_font', event.target.value)}><option value="editorial">Editorial — Georgia</option><option value="classic">Classic — Times New Roman</option><option value="modern">Modern — Inter / Arial</option><option value="cairo">Cairo</option></select></label><GovernorateShippingSettings isArabic={isArabic} shippingCost={String(form.shipping_cost)} freeShippingThreshold={String(form.free_shipping_threshold)} lowStockThreshold={String(form.low_stock_threshold)} governorateRates={form.governorate_shipping_rates} onChange={(field, value) => update(field, value as never)} onSave={() => void save(new Event('submit') as unknown as FormEvent)} saving={saving} /></>}</>
  const imageField = (key: 'logo_url' | 'hero_image_url', label: string) => <label><span>{label}</span><input type="url" value={form[key]} onChange={event => update(key, event.target.value)} /><input id={`storefront-${key}-upload`} className="storefront-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => void upload(key, event.target.files?.[0])} disabled={uploading === key} /><label htmlFor={`storefront-${key}-upload`} className="light-button storefront-upload-button">{isArabic ? `رفع صورة` : `Upload image`}</label>{form[key] && <img className="storefront-setting-preview" src={form[key]} alt="" />}</label>
  return <section className="settings-card storefront-brand-control"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'هوية المتجر' : 'STOREFRONT CONTROL'}</span><h2>{isArabic ? 'التحكم في هوية وواجهة المتجر' : 'Storefront & Brand Control'}</h2><p>{isArabic ? 'حدّثي العلامة التجارية والرسائل والصورة الرئيسية الظاهرة للعملاء.' : 'Manage the brand, announcements, and hero content shown to customers.'}</p></div><Globe size={24}/></div><form className="storefront-control-grid" onSubmit={save} dir={isArabic ? 'rtl' : 'ltr'}><div className="storefront-settings-subhead">{isArabic ? 'اسم العلامة والشعار' : 'Brand identity'}</div>{text('brand_name', 'Brand name (English)')}{text('brand_name_ar', 'اسم العلامة (العربية)')}{imageField('logo_url', 'Brand logo')}<label className="storefront-color-field"><span>Primary accent color</span><div className="storefront-color-control"><input type="color" value={/^#[0-9a-f]{6}$/i.test(form.accent_color) ? form.accent_color : `#a98270`} onChange={event => update(`accent_color`, event.target.value)} /><input type="text" value={form.accent_color} onChange={event => update(`accent_color`, event.target.value)} /></div></label><div className="storefront-settings-subhead">{isArabic ? 'شريط الإعلان' : 'Announcement bar'}</div><label className="storefront-toggle"><input type="checkbox" checked={form.announcement_enabled} onChange={event => update('announcement_enabled', event.target.checked)} /><span>{isArabic ? 'إظهار شريط الإعلان' : 'Show announcement bar'}</span></label>{text('announcement_text_en', 'Seasonal message (English)')}{text('announcement_text_ar', 'الرسالة الموسمية (العربية)')}<div className="storefront-settings-subhead">{isArabic ? 'البانر الرئيسي' : 'Hero banner'}</div>{imageField('hero_image_url', 'Hero image')}{text('hero_eyebrow', 'Eyebrow')}{text('hero_title_en', 'Hero title (English)')}{text('hero_title_ar', 'عنوان البانر (العربية)')}{text('hero_subtitle_en', 'Hero subtitle (English)')}{text('hero_subtitle_ar', 'العنوان الفرعي (العربية)')}<button className="dark-button storefront-save-button" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Check size={15}/>Save storefront settings</>}</button></form></section>
}

export function AdminSettings(props: AdminSettingsProps) {
  const [activeTab, setActiveTab] = useState<'storefront' | 'shipping' | 'contact' | 'team'>('storefront')
  const tabs = [
    ['storefront', props.isArabic ? 'الواجهة والهوية' : 'Storefront & Brand'],
    ['shipping', props.isArabic ? 'الشحن والمخزون' : 'Shipping & Inventory'],
    ['contact', props.isArabic ? 'التواصل والدفع' : 'Contact & Payments'],
    ['team', props.isArabic ? 'الحسابات والأمان' : 'Team & Security'],
  ] as const
  return <div className={`admin-settings-tabs-shell admin-settings-tab-${activeTab}`}><nav className="staff-tabs admin-settings-tabs" aria-label={props.isArabic ? 'أقسام الإعدادات' : 'Settings sections'}>{tabs.map(([value, label]) => <button type="button" key={value} className={activeTab === value ? 'active' : ''} onClick={() => setActiveTab(value)}>{label}</button>)}</nav><AdminSettingsContent {...props}/></div>
}

type AdminSettingsProps = { email?: string; isArabic: boolean; onNotify: (message: string) => void; initialSettings?: StoreContactSettings; paymentSettings?: PaymentSettings | null; paymentSettingsError?: boolean }

function AdminSettingsContent({ email, isArabic, onNotify, initialSettings = defaultStoreContactSettings, paymentSettings, paymentSettingsError = false }: AdminSettingsProps) {
  const [contact, setContact] = useState<StoreContactSettings>(initialSettings)
  const [shippingCost, setShippingCost] = useState(String(initialSettings.shipping_cost))
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(String(initialSettings.free_shipping_threshold ?? 1500))
  const [lowStockThreshold, setLowStockThreshold] = useState(String(initialSettings.low_stock_threshold ?? 5))
  const [governorateRates, setGovernorateRates] = useState<Record<string, number>>(initialSettings.governorate_shipping_rates ?? {})
  const [contactSaving, setContactSaving] = useState(false)
  const [shippingSaving, setShippingSaving] = useState(false)
  const [contactError, setContactError] = useState('')
  const [walletNumber, setWalletNumber] = useState<string | null>(null)
  const [walletName, setWalletName] = useState<string | null>(null)
  const [instapayAccount, setInstapayAccount] = useState<string | null>(null)
  const [instapayName, setInstapayName] = useState<string | null>(null)
  const [walletSaving, setWalletSaving] = useState(false)
  const [instapaySaving, setInstapaySaving] = useState(false)
  const [walletError, setWalletError] = useState('')
  const [instapayError, setInstapayError] = useState('')
  const missingTableMessage = isArabic ? 'جدول إعدادات المتجر غير موجود في قاعدة البيانات. شغّل السكربت scripts/store-settings.sql في محرر SQL الخاص بـ Supabase.' : 'The store_settings table is missing in the database. Run scripts/store-settings.sql in the Supabase SQL editor.'
  useEffect(() => {
    setContact(initialSettings)
  }, [initialSettings.whatsapp_number, initialSettings.instagram_url, initialSettings.facebook_url, initialSettings.tiktok_url])
  useEffect(() => {
    setShippingCost(String(initialSettings.shipping_cost))
    setFreeShippingThreshold(String(initialSettings.free_shipping_threshold ?? 1500))
    setLowStockThreshold(String(initialSettings.low_stock_threshold ?? 5))
    setGovernorateRates(initialSettings.governorate_shipping_rates ?? {})
  }, [initialSettings.shipping_cost, initialSettings.free_shipping_threshold, initialSettings.low_stock_threshold, initialSettings.governorate_shipping_rates])
  const saveContact = async (event: FormEvent) => { event.preventDefault(); if (!supabase) return; const parsedShippingCost = Number(shippingCost); if (!Number.isFinite(parsedShippingCost) || parsedShippingCost < 0) { setContactError(isArabic ? 'أدخلي سعراً صالحاً للشحن.' : 'Enter a valid non-negative shipping cost.'); return } setContactSaving(true); setContactError(''); const { error } = await supabase.from('store_settings').update({ whatsapp_number: contact.whatsapp_number.trim(), instagram_url: contact.instagram_url.trim(), facebook_url: contact.facebook_url.trim(), tiktok_url: contact.tiktok_url.trim(), shipping_cost: parsedShippingCost, updated_at: new Date().toISOString() }).eq('id', 1); setContactSaving(false); if (error) { if (isMissingTable(error)) { setContactError(missingTableMessage); return } if (error.code === '42501') { setContactError(isArabic ? 'ليس لديك صلاحية المسؤول لحفظ هذه الإعدادات.' : 'Your account does not have admin permission to save these settings.'); return } console.warn('[v0] Contact settings update failed:', describeError(error)); setContactError(isArabic ? 'تعذر حفظ إعدادات المتجر.' : 'Could not save store settings.'); return } const savedSettings = { ...contact, whatsapp_number: contact.whatsapp_number.trim(), instagram_url: contact.instagram_url.trim(), facebook_url: contact.facebook_url.trim(), tiktok_url: contact.tiktok_url.trim(), shipping_cost: parsedShippingCost }; setContact(savedSettings); setShippingCost(String(parsedShippingCost)); window.dispatchEvent(new CustomEvent('store-settings-updated', { detail: savedSettings })); onNotify(isArabic ? 'تم حفظ إعدادات المتجر' : 'Store settings saved') }
  const savePaymentSettings = async (event: FormEvent, method: 'wallet' | 'instapay') => {
    event.preventDefault()
    const setMethodError = method === 'wallet' ? setWalletError : setInstapayError
    const setMethodSaving = method === 'wallet' ? setWalletSaving : setInstapaySaving
    if (!supabase) {
      setMethodError(isArabic ? 'تعذر الاتصال بقاعدة البيانات.' : 'Could not connect to the database.')
      return
    }
    const number = (method === 'wallet' ? walletNumber ?? paymentSettings?.wallet_number ?? initialSettings.wallet_number ?? '' : instapayAccount ?? paymentSettings?.instapay_account ?? '').trim()
    const name = (method === 'wallet' ? walletName ?? paymentSettings?.wallet_name ?? initialSettings.wallet_name ?? '' : instapayName ?? paymentSettings?.instapay_name ?? '').trim()
    if (Boolean(number) !== Boolean(name)) {
      setMethodError(isArabic ? 'أدخلي الرقم واسم صاحب الحساب معاً.' : 'Enter both the account number and holder name, or clear both.')
      return
    }
    if (number && number.replace(/\D/g, '').length < 7) {
      setMethodError(isArabic ? 'أدخلي رقماً صالحاً.' : 'Enter a valid account number.')
      return
    }
    setMethodSaving(true)
    setMethodError('')
    const numberColumn = method === 'wallet' ? 'wallet_number' : 'instapay_account'
    const nameColumn = method === 'wallet' ? 'wallet_name' : 'instapay_name'
    try {
      const { data, error } = await supabase.from('store_settings').upsert({ id: 1, [numberColumn]: number || null, [nameColumn]: name || null, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select('id').maybeSingle()
      if (error || !data) {
        console.warn(`[v0] ${method} settings update failed:`, error ? describeError(error) : 'No store settings row found')
        setMethodError(error?.code === '42501' ? (isArabic ? 'ليس لديك صلاحية المسؤول لحفظ هذه الإعدادات.' : 'Your account does not have permission to save these settings.') : (isArabic ? 'تعذر حفظ إعدادات الدفع.' : 'Could not save payment settings.'))
        return
      }
      if (method === 'wallet') { setWalletNumber(number); setWalletName(name) }
      else { setInstapayAccount(number); setInstapayName(name) }
      window.dispatchEvent(new CustomEvent('store-wallet-settings-updated', { detail: { [numberColumn]: number || null, [nameColumn]: name || null } }))
      onNotify(isArabic ? 'تم حفظ إعدادات الدفع بنجاح' : 'Payment settings saved successfully')
    } catch (saveError) {
      console.error(`[v0] ${method} settings update failed:`, saveError)
      setMethodError(isArabic ? 'تعذر حفظ إعدادات الدفع.' : 'Could not save payment settings.')
    } finally {
      setMethodSaving(false)
    }
  }
  const handleSaveShipping = async () => {
    if (!supabase) return
    const parsedShippingCost = Number(shippingCost)
    if (!Number.isFinite(parsedShippingCost) || parsedShippingCost < 0) {
      setContactError(isArabic ? 'أدخلي سعراً صالحاً للشحن.' : 'Enter a valid non-negative shipping cost.')
      return
    }
    setShippingSaving(true)
    setContactError('')
    const parsedFreeShippingThreshold = Number(freeShippingThreshold)
    const parsedLowStockThreshold = Number(lowStockThreshold)
    if (![parsedFreeShippingThreshold, parsedLowStockThreshold].every(value => Number.isFinite(value) && value >= 0)) { setContactError('Enter valid non-negative shipping and stock thresholds.'); return }
    const { error } = await supabase.from('store_settings').update({ shipping_cost: parsedShippingCost, free_shipping_threshold: parsedFreeShippingThreshold, low_stock_threshold: Math.floor(parsedLowStockThreshold), governorate_shipping_rates: governorateRates, updated_at: new Date().toISOString() }).eq('id', 1)
    setShippingSaving(false)
    if (error) {
      console.warn('[v0] Shipping cost update failed:', describeError(error))
      setContactError(error.code === '42501' ? (isArabic ? 'ليس لديك صلاحية المسؤول لحفظ قيمة الشحن.' : 'Your account does not have admin permission to save shipping.') : (isArabic ? 'تعذر حفظ قيمة الشحن.' : 'Could not save shipping cost.'))
      return
    }
    setShippingCost(String(parsedShippingCost))
    window.dispatchEvent(new CustomEvent('store-settings-updated', { detail: { shipping_cost: parsedShippingCost, free_shipping_threshold: parsedFreeShippingThreshold, low_stock_threshold: Math.floor(parsedLowStockThreshold), governorate_shipping_rates: governorateRates } }))
    onNotify(isArabic ? 'تم حفظ قيمة الشحن بنجاح' : 'Shipping cost saved successfully.')
  }

  const updateContact = (key: keyof StoreContactSettings, value: string) => setContact(current => ({ ...current, [key]: value }))
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!email || !supabase) return setError(isArabic ? 'جلسة المشرف غير متاحة.' : 'Your admin session is unavailable.')
    if (next.length < 8) return setError(isArabic ? 'يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.' : 'The new password must be at least 8 characters.')
    if (next !== confirm) return setError(isArabic ? 'كلمتا المرور غير متطابقتين.' : 'New passwords do not match.')
    setSaving(true)
    const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: current })
    if (verifyError) { setSaving(false); setError(isArabic ? 'كلمة المرور الحالية غير صحيحة.' : 'Current password is incorrect.'); return }
    const { error: updateError } = await supabase.auth.updateUser({ password: next })
    setSaving(false)
    if (updateError) { console.error('[v0] Password update failed:', updateError); setError(isArabic ? 'تعذر تحديث كلمة المرور.' : 'Could not update your password.'); return }
    setCurrent(''); setNext(''); setConfirm('')
    onNotify(isArabic ? 'تم تحديث كلمة المرور بنجاح' : 'Password updated successfully')
  }
  return <div className="settings-stack"><StorefrontBrandControl initialSettings={initialSettings} isArabic={isArabic} onNotify={onNotify}/><section className="settings-card contact-settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'تاج منة / التواصل' : 'TAJ MENNA / CONTACT'}</span><h2>{isArabic ? 'التواصل وروابط التواصل الاجتماعي' : 'Store Contact & Social Media'}</h2><p>{isArabic ? 'حدّث قنوات التواصل التي تظهر للعملاء في المتجر.' : 'Update the contact channels shown to customers across the store.'}</p></div><MessageCircle size={24}/></div><form className="contact-settings-form" onSubmit={saveContact} dir={isArabic ? 'rtl' : 'ltr'}><label><span><MessageCircle size={15}/>{isArabic ? 'رقم واتساب' : 'WhatsApp Phone Number'}</span><input type="tel" inputMode="tel" placeholder="+201xxxxxxxxx" value={contact.whatsapp_number} onChange={event => updateContact('whatsapp_number', event.target.value)} /></label><label><span><Globe size={15}/>Instagram Profile URL</span><input type="url" placeholder="https://instagram.com/..." value={contact.instagram_url} onChange={event => updateContact('instagram_url', event.target.value)} /></label><label><span><Globe size={15}/>Facebook Page URL</span><input type="url" placeholder="https://facebook.com/..." value={contact.facebook_url} onChange={event => updateContact('facebook_url', event.target.value)} /></label><label><span><Music2 size={15}/>TikTok Profile URL <small>({isArabic ? 'اختياري' : 'optional'})</small></span><input type="url" placeholder="https://tiktok.com/@..." value={contact.tiktok_url} onChange={event => updateContact('tiktok_url', event.target.value)} /></label>{contactError && <p className="form-error" role="alert">{contactError}</p>}<button className="dark-button" disabled={contactSaving}>{contactSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ التغييرات' : 'Save Changes'}</>}</button></form></section><section className="settings-card payment-settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'إعدادات الدفع' : 'PAYMENT SETTINGS'}</span><h2>{isArabic ? 'بيانات الدفع لكل طريقة' : 'Payment details by method'}</h2><p>{isArabic ? 'أدخلي بيانات منفصلة للمحفظة وإنستا باي.' : 'Set separate account details for mobile wallet and InstaPay.'}</p></div><CreditCard size={24}/></div><form className="wallet-settings-form" onSubmit={event => void savePaymentSettings(event, 'wallet')} dir={isArabic ? 'rtl' : 'ltr'}><div className="payment-method-admin-heading"><h3>{isArabic ? 'إعدادات المحفظة الإلكترونية (Mobile Wallet)' : 'Mobile Wallet'}</h3><PaymentBrandMarks variant="wallet" /></div><label htmlFor="wallet-number"><span>{isArabic ? 'رقم المحفظة الإلكترونية' : 'Mobile wallet number'}</span><input id="wallet-number" type="tel" inputMode="tel" autoComplete="off" dir="ltr" maxLength={32} placeholder="+20 1X XXX XXXX" value={walletNumber ?? paymentSettings?.wallet_number ?? initialSettings.wallet_number ?? ''} onChange={event => { setWalletNumber(event.target.value); setWalletError('') }} aria-invalid={Boolean(walletError)} aria-describedby={walletError ? 'wallet-settings-error' : undefined} /></label><label htmlFor="wallet-name"><span>{isArabic ? 'اسم صاحب المحفظة' : 'Wallet account holder'}</span><input id="wallet-name" type="text" autoComplete="name" maxLength={120} placeholder={isArabic ? 'الاسم كما يظهر في الحساب' : 'Name shown on the account'} value={walletName ?? paymentSettings?.wallet_name ?? initialSettings.wallet_name ?? ''} onChange={event => { setWalletName(event.target.value); setWalletError('') }} aria-invalid={Boolean(walletError)} aria-describedby={walletError ? 'wallet-settings-error' : undefined} /></label>{(walletError || (paymentSettingsError && !paymentSettings)) && <p className="form-error" id="wallet-settings-error" role="alert">{walletError || (isArabic ? 'تعذر تحميل إعدادات المحفظة.' : 'Could not load payment settings.')}</p>}<button className="dark-button" type="submit" disabled={walletSaving || !supabase}>{walletSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ المحفظة' : 'Save wallet details'}</>}</button></form><form className="wallet-settings-form" onSubmit={event => void savePaymentSettings(event, 'instapay')} dir={isArabic ? 'rtl' : 'ltr'}><div className="payment-method-admin-heading"><h3>{isArabic ? 'إعدادات حساب إنستا باي البنكي (InstaPay Bank Account)' : 'InstaPay Bank Account'}</h3><PaymentBrandMarks variant="instapay" /></div><label htmlFor="instapay-account"><span>{isArabic ? 'رقم الحساب / IPA / رقم الهاتف المرتبط بـ InstaPay' : 'Account number / IPA / phone linked to InstaPay'}</span><input id="instapay-account" type="text" autoComplete="off" dir="ltr" maxLength={120} value={instapayAccount ?? paymentSettings?.instapay_account ?? ''} onChange={event => { setInstapayAccount(event.target.value); setInstapayError('') }} aria-invalid={Boolean(instapayError)} aria-describedby={instapayError ? 'instapay-settings-error' : undefined} /></label><label htmlFor="instapay-name"><span>{isArabic ? 'اسم صاحب حساب إنستا باي' : 'InstaPay account holder'}</span><input id="instapay-name" type="text" autoComplete="name" maxLength={120} value={instapayName ?? paymentSettings?.instapay_name ?? ''} onChange={event => { setInstapayName(event.target.value); setInstapayError('') }} aria-invalid={Boolean(instapayError)} aria-describedby={instapayError ? 'instapay-settings-error' : undefined} /></label>{instapayError && <p className="form-error" id="instapay-settings-error" role="alert">{instapayError}</p>}<button className="dark-button" type="submit" disabled={instapaySaving || !supabase}>{instapaySaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ إنستا باي' : 'Save InstaPay details'}</>}</button></form></section><section className="settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الشحن' : 'SHIPPING'}</span><h2>{isArabic ? 'تكلفة الشحن' : 'Shipping Cost'}</h2><p>{isArabic ? 'تُستخدم هذه القيمة تلقائياً في السلة وملخص الدفع.' : 'This value is used automatically in the cart and checkout summary.'}</p></div><Truck size={24}/></div><label className="settings-field"><span>{isArabic ? 'التكلفة بالجنيه المصري' : 'Shipping cost (EGP)'}</span><input type="number" min="0" step="0.01" value={shippingCost} onChange={event => setShippingCost(event.target.value)} /><button type="button" className="dark-button" disabled={shippingSaving} onClick={handleSaveShipping}>{shippingSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ' : 'Save'}</>}</button></label></section><section className="settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الأمان' : 'SECURITY'}</span><h2>{isArabic ? 'تغيير كلمة المرور' : 'Change password'}</h2><p>{isArabic ? 'تحقق من هويتك للحفاظ على أمان حساب المشرف.' : 'Verify your identity to keep the admin account secure.'}</p></div><LockKeyhole size={24}/></div><form className="password-form" onSubmit={submit}><label>{isArabic ? 'كلمة المرور الحالية' : 'Current password'}<input type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} required /></label><label>{isArabic ? 'كلمة المرور الجديدة' : 'New password'}<input type="password" autoComplete="new-password" minLength={8} value={next} onChange={event => setNext(event.target.value)} required /></label><label>{isArabic ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password'}<input type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} required /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" disabled={saving}>{saving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'تحديث كلمة المرور' : 'Update password'}</>}</button></form></section><CourierManagement isArabic={isArabic} /><PosSettings isArabic={isArabic} /></div>
}
