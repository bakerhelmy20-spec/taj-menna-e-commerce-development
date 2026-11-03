'use client'

import { FormEvent, useEffect, useState } from 'react'
import { Check, LockKeyhole, MessageCircle, Globe, Music2, Truck } from 'lucide-react'
import type { NotificationType } from '@/lib/notifications'
import { supabase } from '@/lib/supabase'
import { defaultStoreContactSettings, type StoreContactSettings } from '@/lib/store-settings'
import { CourierManagement } from '@/components/courier-management'

type DbError = { code?: string; message?: string; details?: string | null; hint?: string | null }
const isMissingTable = (error: DbError) => error.code === 'PGRST205' || error.code === '42P01'
const describeError = (error: DbError) => `${error.code ?? 'unknown'}: ${error.message ?? ''}${error.details ? ` (${error.details})` : ''}${error.hint ? ` hint: ${error.hint}` : ''}`

export function AdminSettings({ email, isArabic, onNotify, initialSettings = defaultStoreContactSettings }: { email?: string; isArabic: boolean; onNotify: (message: string, type?: NotificationType) => void; initialSettings?: StoreContactSettings }) {
  const [contact, setContact] = useState<StoreContactSettings>(initialSettings)
  const [shippingCost, setShippingCost] = useState(String(initialSettings.shipping_cost))
  const [contactSaving, setContactSaving] = useState(false)
  const [shippingSaving, setShippingSaving] = useState(false)
  const missingTableMessage = isArabic ? 'جدول إعدادات المتجر غير موجود في قاعدة البيانات. شغّل السكربت scripts/store-settings.sql في محرر SQL الخاص بـ Supabase.' : 'The store_settings table is missing in the database. Run scripts/store-settings.sql in the Supabase SQL editor.'
  useEffect(() => {
    if (!supabase) {
      onNotify(isArabic ? 'إعدادات المتجر غير متاحة حالياً.' : 'Store settings are unavailable right now.', 'error')
      return
    }
    void supabase.from('store_settings').select('whatsapp_number, instagram_url, facebook_url, tiktok_url, shipping_cost').eq('id', 1).maybeSingle().then((result: { data: { whatsapp_number?: string; instagram_url?: string; facebook_url?: string; tiktok_url?: string; shipping_cost?: number | string } | null; error: DbError | null }) => {
      const { data, error } = result
      if (error) {
        if (!isMissingTable(error)) console.warn('[v0] Contact settings load failed:', describeError(error))
        onNotify(isMissingTable(error) ? missingTableMessage : (isArabic ? 'تعذر تحميل إعدادات المتجر.' : 'Could not load store settings.'), 'error')
        return
      }
      if (data) {
        setContact({ ...defaultStoreContactSettings, whatsapp_number: data.whatsapp_number ?? defaultStoreContactSettings.whatsapp_number, instagram_url: data.instagram_url ?? '', facebook_url: data.facebook_url ?? '', tiktok_url: data.tiktok_url ?? '', shipping_cost: Number(data.shipping_cost) >= 0 ? Number(data.shipping_cost) : defaultStoreContactSettings.shipping_cost })
        setShippingCost(String(data.shipping_cost ?? defaultStoreContactSettings.shipping_cost))
      }
    })
  }, [missingTableMessage])
  const saveContact = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) {
      onNotify(isArabic ? 'إعدادات المتجر غير متاحة حالياً.' : 'Store settings are unavailable right now.', 'error')
      return
    }
    const parsedShippingCost = Number(shippingCost)
    if (!Number.isFinite(parsedShippingCost) || parsedShippingCost < 0) {
      onNotify(isArabic ? 'أدخلي سعراً صالحاً للشحن.' : 'Enter a valid non-negative shipping cost.', 'warning')
      return
    }
    setContactSaving(true)
    try {
      const { error } = await supabase.from('store_settings').update({ whatsapp_number: contact.whatsapp_number.trim(), instagram_url: contact.instagram_url.trim(), facebook_url: contact.facebook_url.trim(), tiktok_url: contact.tiktok_url.trim(), shipping_cost: parsedShippingCost, updated_at: new Date().toISOString() }).eq('id', 1)
      if (error) {
        if (!isMissingTable(error)) console.warn('[v0] Contact settings update failed:', describeError(error))
        const message = isMissingTable(error) ? missingTableMessage : error.code === '42501' ? (isArabic ? 'ليس لديك صلاحية المسؤول لحفظ هذه الإعدادات.' : 'Your account does not have admin permission to save these settings.') : (isArabic ? 'تعذر حفظ إعدادات المتجر.' : 'Could not save store settings.')
        onNotify(message, 'error')
        return
      }
      const savedSettings = { ...contact, whatsapp_number: contact.whatsapp_number.trim(), instagram_url: contact.instagram_url.trim(), facebook_url: contact.facebook_url.trim(), tiktok_url: contact.tiktok_url.trim(), shipping_cost: parsedShippingCost }
      setContact(savedSettings)
      setShippingCost(String(parsedShippingCost))
      window.dispatchEvent(new CustomEvent('store-settings-updated', { detail: savedSettings }))
      onNotify(isArabic ? 'تم حفظ إعدادات المتجر' : 'Store settings saved', 'success')
    } catch (error) {
      console.warn('[v0] Contact settings update failed:', error)
      onNotify(isArabic ? 'تعذر حفظ إعدادات المتجر.' : 'Could not save store settings.', 'error')
    } finally {
      setContactSaving(false)
    }
  }
  const handleSaveShipping = async () => {
    if (!supabase) {
      onNotify(isArabic ? 'إعدادات المتجر غير متاحة حالياً.' : 'Store settings are unavailable right now.', 'error')
      return
    }
    const parsedShippingCost = Number(shippingCost)
    if (!Number.isFinite(parsedShippingCost) || parsedShippingCost < 0) {
      onNotify(isArabic ? 'أدخلي سعراً صالحاً للشحن.' : 'Enter a valid non-negative shipping cost.', 'warning')
      return
    }
    setShippingSaving(true)
    try {
      const { error } = await supabase.from('store_settings').update({ shipping_cost: parsedShippingCost, updated_at: new Date().toISOString() }).eq('id', 1)
      if (error) {
        console.warn('[v0] Shipping cost update failed:', describeError(error))
        onNotify(error.code === '42501' ? (isArabic ? 'ليس لديك صلاحية المسؤول لحفظ قيمة الشحن.' : 'Your account does not have admin permission to save shipping.') : (isArabic ? 'تعذر حفظ قيمة الشحن.' : 'Could not save shipping cost.'), 'error')
        return
      }
      setShippingCost(String(parsedShippingCost))
      onNotify(isArabic ? 'تم حفظ قيمة الشحن بنجاح' : 'Shipping cost saved.', 'success')
    } catch (error) {
      console.warn('[v0] Shipping cost update failed:', error)
      onNotify(isArabic ? 'تعذر حفظ قيمة الشحن.' : 'Could not save shipping cost.', 'error')
    } finally {
      setShippingSaving(false)
    }
  }

  const updateContact = (key: keyof StoreContactSettings, value: string) => setContact(current => ({ ...current, [key]: value }))
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!email || !supabase) {
      onNotify(isArabic ? 'جلسة المشرف غير متاحة.' : 'Your admin session is unavailable.', 'error')
      return
    }
    if (next.length < 8) {
      onNotify(isArabic ? 'يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.' : 'The new password must be at least 8 characters.', 'warning')
      return
    }
    if (next !== confirm) {
      onNotify(isArabic ? 'كلمتا المرور غير متطابقتين.' : 'New passwords do not match.', 'warning')
      return
    }
    setSaving(true)
    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: current })
      if (verifyError) {
        onNotify(isArabic ? 'كلمة المرور الحالية غير صحيحة.' : 'Current password is incorrect.', 'error')
        return
      }
      const { error: updateError } = await supabase.auth.updateUser({ password: next })
      if (updateError) {
        console.error('[v0] Password update failed:', updateError)
        onNotify(isArabic ? 'تعذر تحديث كلمة المرور.' : 'Could not update your password.', 'error')
        return
      }
      setCurrent(''); setNext(''); setConfirm('')
      onNotify(isArabic ? 'تم تحديث كلمة المرور بنجاح' : 'Password updated successfully', 'success')
    } catch (error) {
      console.error('[v0] Password update failed:', error)
      onNotify(isArabic ? 'تعذر تحديث كلمة المرور.' : 'Could not update your password.', 'error')
    } finally {
      setSaving(false)
    }
  }
  return <div className="settings-stack flex w-full max-w-5xl min-w-0 flex-col gap-4 mx-auto px-4 sm:px-6 py-6"><section className="settings-card contact-settings-card min-w-0"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'تاج منة / التواصل' : 'TAJ MENNA / CONTACT'}</span><h2>{isArabic ? 'التواصل وروابط التواصل الاجتماعي' : 'Store Contact & Social Media'}</h2><p>{isArabic ? 'حدّث قنوات التواصل التي تظهر للعملاء في المتجر.' : 'Update the contact channels shown to customers across the store.'}</p></div><MessageCircle size={24}/></div><form className="contact-settings-form grid grid-cols-1 gap-6 md:grid-cols-2" onSubmit={saveContact} dir={isArabic ? 'rtl' : 'ltr'}><label><span><MessageCircle size={15}/>{isArabic ? 'رقم واتساب' : 'WhatsApp Phone Number'}</span><input className="w-full min-w-0" type="tel" inputMode="tel" placeholder="+201xxxxxxxxx" value={contact.whatsapp_number} onChange={event => updateContact('whatsapp_number', event.target.value)} /></label><label><span><Globe size={15}/>Instagram Profile URL</span><input className="w-full min-w-0" type="url" placeholder="https://instagram.com/..." value={contact.instagram_url} onChange={event => updateContact('instagram_url', event.target.value)} /></label><label><span><Globe size={15}/>Facebook Page URL</span><input className="w-full min-w-0" type="url" placeholder="https://facebook.com/..." value={contact.facebook_url} onChange={event => updateContact('facebook_url', event.target.value)} /></label><label><span><Music2 size={15}/>TikTok Profile URL <small>({isArabic ? 'اختياري' : 'optional'})</small></span><input className="w-full min-w-0" type="url" placeholder="https://tiktok.com/@..." value={contact.tiktok_url} onChange={event => updateContact('tiktok_url', event.target.value)} /></label><button className="dark-button" disabled={contactSaving}>{contactSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ التغييرات' : 'Save Changes'}</>}</button></form></section><section className="settings-card min-w-0"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الشحن' : 'SHIPPING'}</span><h2>{isArabic ? 'تكلفة الشحن' : 'Shipping Cost'}</h2><p>{isArabic ? 'تُستخدم هذه القيمة تلقائياً في السلة وملخص الدفع.' : 'This value is used automatically in the cart and checkout summary.'}</p></div><Truck size={24}/></div><div className="settings-field"><label htmlFor="shipping-cost">{isArabic ? 'التكلفة بالجنيه المصري' : 'Shipping cost (EGP)'}</label><div className="settings-field-controls"><input className="w-full min-w-0" id="shipping-cost" type="number" min="0" step="0.01" value={shippingCost} onChange={event => setShippingCost(event.target.value)} /><button type="button" className="dark-button" disabled={shippingSaving} onClick={handleSaveShipping}>{shippingSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ' : 'Save'}</>}</button></div></div></section><section className="settings-card min-w-0"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الأمان' : 'SECURITY'}</span><h2>{isArabic ? 'تغيير كلمة المرور' : 'Change password'}</h2><p>{isArabic ? 'تحقق من هويتك للحفاظ على أمان حساب المشرف.' : 'Verify your identity to keep the admin account secure.'}</p></div><LockKeyhole size={24}/></div><form className="password-form" onSubmit={submit}><label>{isArabic ? 'كلمة المرور الحالية' : 'Current password'}<input className="w-full min-w-0" type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} required /></label><label>{isArabic ? 'كلمة المرور الجديدة' : 'New password'}<input className="w-full min-w-0" type="password" autoComplete="new-password" minLength={8} value={next} onChange={event => setNext(event.target.value)} required /></label><label>{isArabic ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password'}<input className="w-full min-w-0" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} required /></label><button className="dark-button" disabled={saving}>{saving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'تحديث كلمة المرور' : 'Update password'}</>}</button></form></section><div className="settings-full-row min-w-0 md:col-span-2"><CourierManagement isArabic={isArabic} /></div></div>
}
