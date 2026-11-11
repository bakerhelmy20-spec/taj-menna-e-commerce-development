'use client'

import { FormEvent, useEffect, useState } from 'react'
import useSWR from 'swr'
import { Check, CreditCard, LockKeyhole, MessageCircle, Globe, Music2, Truck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { defaultStoreContactSettings, type StoreContactSettings } from '@/lib/store-settings'
import { CourierManagement } from '@/components/courier-management'

type DbError = { code?: string; message?: string; details?: string | null; hint?: string | null }
const isMissingTable = (error: DbError) => error.code === 'PGRST205' || error.code === '42P01'
const describeError = (error: DbError) => `${error.code ?? 'unknown'}: ${error.message ?? ''}${error.details ? ` (${error.details})` : ''}${error.hint ? ` hint: ${error.hint}` : ''}`

export function AdminSettings({ email, isArabic, onNotify, initialSettings = defaultStoreContactSettings }: { email?: string; isArabic: boolean; onNotify: (message: string) => void; initialSettings?: StoreContactSettings }) {
  const [contact, setContact] = useState<StoreContactSettings>(initialSettings)
  const [shippingCost, setShippingCost] = useState(String(initialSettings.shipping_cost))
  const [contactSaving, setContactSaving] = useState(false)
  const [shippingSaving, setShippingSaving] = useState(false)
  const [contactError, setContactError] = useState('')
  const [walletNumber, setWalletNumber] = useState<string | null>(null)
  const [walletName, setWalletName] = useState<string | null>(null)
  const [walletSaving, setWalletSaving] = useState(false)
  const [walletError, setWalletError] = useState('')
  const { data: walletSettings, error: walletSettingsLoadError, mutate: mutateWalletSettings } = useSWR<{ wallet_number: string | null; wallet_name: string | null } | null>(supabase ? ['checkout-wallet-details'] : null, async () => {
    const { data, error } = await supabase!.from('store_settings').select('wallet_number,wallet_name').eq('id', 1).maybeSingle()
    if (error) throw error
    return data as { wallet_number: string | null; wallet_name: string | null } | null
  })
  const missingTableMessage = isArabic ? 'جدول إعدادات المتجر غير موجود في قاعدة البيانات. شغّل السكربت scripts/store-settings.sql في محرر SQL الخاص بـ Supabase.' : 'The store_settings table is missing in the database. Run scripts/store-settings.sql in the Supabase SQL editor.'
  useEffect(() => { if (!supabase) return; void supabase.from('store_settings').select('whatsapp_number, instagram_url, facebook_url, tiktok_url, shipping_cost').eq('id', 1).maybeSingle().then((result: { data: { whatsapp_number?: string; instagram_url?: string; facebook_url?: string; tiktok_url?: string; shipping_cost?: number | string } | null; error: DbError | null }) => { const { data, error } = result; if (error) { if (isMissingTable(error)) setContactError(missingTableMessage); else console.warn('[v0] Contact settings load failed:', describeError(error)); return } if (data) { setContact({ ...defaultStoreContactSettings, whatsapp_number: data.whatsapp_number ?? defaultStoreContactSettings.whatsapp_number, instagram_url: data.instagram_url ?? '', facebook_url: data.facebook_url ?? '', tiktok_url: data.tiktok_url ?? '', shipping_cost: Number(data.shipping_cost) >= 0 ? Number(data.shipping_cost) : defaultStoreContactSettings.shipping_cost }); setShippingCost(String(data.shipping_cost ?? defaultStoreContactSettings.shipping_cost)) } }) }, [missingTableMessage])
  const saveContact = async (event: FormEvent) => { event.preventDefault(); if (!supabase) return; const parsedShippingCost = Number(shippingCost); if (!Number.isFinite(parsedShippingCost) || parsedShippingCost < 0) { setContactError(isArabic ? 'أدخلي سعراً صالحاً للشحن.' : 'Enter a valid non-negative shipping cost.'); return } setContactSaving(true); setContactError(''); const { error } = await supabase.from('store_settings').update({ whatsapp_number: contact.whatsapp_number.trim(), instagram_url: contact.instagram_url.trim(), facebook_url: contact.facebook_url.trim(), tiktok_url: contact.tiktok_url.trim(), shipping_cost: parsedShippingCost, updated_at: new Date().toISOString() }).eq('id', 1); setContactSaving(false); if (error) { if (isMissingTable(error)) { setContactError(missingTableMessage); return } if (error.code === '42501') { setContactError(isArabic ? 'ليس لديك صلاحية المسؤول لحفظ هذه الإعدادات.' : 'Your account does not have admin permission to save these settings.'); return } console.warn('[v0] Contact settings update failed:', describeError(error)); setContactError(isArabic ? 'تعذر حفظ إعدادات المتجر.' : 'Could not save store settings.'); return } const savedSettings = { ...contact, whatsapp_number: contact.whatsapp_number.trim(), instagram_url: contact.instagram_url.trim(), facebook_url: contact.facebook_url.trim(), tiktok_url: contact.tiktok_url.trim(), shipping_cost: parsedShippingCost }; setContact(savedSettings); setShippingCost(String(parsedShippingCost)); window.dispatchEvent(new CustomEvent('store-settings-updated', { detail: savedSettings })); onNotify(isArabic ? 'تم حفظ إعدادات المتجر' : 'Store settings saved') }
  const saveWalletSettings = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) {
      setWalletError(isArabic ? 'تعذر الاتصال بقاعدة البيانات.' : 'Could not connect to the database.')
      return
    }
    const nextWalletNumber = (walletNumber ?? walletSettings?.wallet_number ?? initialSettings.wallet_number ?? '').trim()
    const nextWalletName = (walletName ?? walletSettings?.wallet_name ?? initialSettings.wallet_name ?? '').trim()
    if (Boolean(nextWalletNumber) !== Boolean(nextWalletName)) {
      setWalletError(isArabic ? 'أدخلي رقم المحفظة واسم صاحب الحساب معاً.' : 'Enter both the wallet number and account holder name, or clear both.')
      return
    }
    if (nextWalletNumber && nextWalletNumber.replace(/\\D/g, '').length < 7) {
      setWalletError(isArabic ? 'أدخلي رقم محفظة صالحاً.' : 'Enter a valid wallet phone number.')
      return
    }
    setWalletSaving(true)
    setWalletError('')
    try {
      const { data, error } = await supabase.from('store_settings').update({ wallet_number: nextWalletNumber || null, wallet_name: nextWalletName || null, updated_at: new Date().toISOString() }).eq('id', 1).select('id').maybeSingle()
      if (error) {
        console.warn('[v0] Wallet settings update failed:', describeError(error))
        setWalletError(error.code === '42501' ? (isArabic ? 'ليس لديك صلاحية المسؤول لحفظ هذه الإعدادات.' : 'Your account does not have permission to save wallet settings.') : (isArabic ? 'تعذر حفظ إعدادات المحفظة.' : 'Could not save wallet settings.'))
        return
      }
      if (!data) {
        setWalletError(isArabic ? 'لم يتم العثور على إعدادات المتجر لحفظها.' : 'Store settings could not be found to update.')
        return
      }
      setWalletNumber(nextWalletNumber)
      setWalletName(nextWalletName)
      await mutateWalletSettings({ wallet_number: nextWalletNumber || null, wallet_name: nextWalletName || null }, false)
      window.dispatchEvent(new CustomEvent('store-settings-updated', { detail: { wallet_number: nextWalletNumber, wallet_name: nextWalletName } }))
      onNotify(isArabic ? 'تم حفظ إعدادات المحفظة بنجاح' : 'Wallet settings saved successfully')
    } catch (saveError) {
      console.error('[v0] Wallet settings update failed:', saveError)
      setWalletError(isArabic ? 'تعذر حفظ إعدادات المحفظة.' : 'Could not save wallet settings.')
    } finally {
      setWalletSaving(false)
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
    const { error } = await supabase.from('store_settings').update({ shipping_cost: parsedShippingCost, updated_at: new Date().toISOString() }).eq('id', 1)
    setShippingSaving(false)
    if (error) {
      console.warn('[v0] Shipping cost update failed:', describeError(error))
      setContactError(error.code === '42501' ? (isArabic ? 'ليس لديك صلاحية المسؤول لحفظ قيمة الشحن.' : 'Your account does not have admin permission to save shipping.') : (isArabic ? 'تعذر حفظ قيمة الشحن.' : 'Could not save shipping cost.'))
      return
    }
    setShippingCost(String(parsedShippingCost))
    onNotify('تم حفظ قيمة الشحن بنجاح')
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
  return <div className="settings-stack"><section className="settings-card contact-settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'تاج منة / التواصل' : 'TAJ MENNA / CONTACT'}</span><h2>{isArabic ? 'التواصل وروابط التواصل الاجتماعي' : 'Store Contact & Social Media'}</h2><p>{isArabic ? 'حدّث قنوات التواصل التي تظهر للعملاء في المتجر.' : 'Update the contact channels shown to customers across the store.'}</p></div><MessageCircle size={24}/></div><form className="contact-settings-form" onSubmit={saveContact} dir={isArabic ? 'rtl' : 'ltr'}><label><span><MessageCircle size={15}/>{isArabic ? 'رقم واتساب' : 'WhatsApp Phone Number'}</span><input type="tel" inputMode="tel" placeholder="+201xxxxxxxxx" value={contact.whatsapp_number} onChange={event => updateContact('whatsapp_number', event.target.value)} /></label><label><span><Globe size={15}/>Instagram Profile URL</span><input type="url" placeholder="https://instagram.com/..." value={contact.instagram_url} onChange={event => updateContact('instagram_url', event.target.value)} /></label><label><span><Globe size={15}/>Facebook Page URL</span><input type="url" placeholder="https://facebook.com/..." value={contact.facebook_url} onChange={event => updateContact('facebook_url', event.target.value)} /></label><label><span><Music2 size={15}/>TikTok Profile URL <small>({isArabic ? 'اختياري' : 'optional'})</small></span><input type="url" placeholder="https://tiktok.com/@..." value={contact.tiktok_url} onChange={event => updateContact('tiktok_url', event.target.value)} /></label>{contactError && <p className="form-error" role="alert">{contactError}</p>}<button className="dark-button" disabled={contactSaving}>{contactSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ التغييرات' : 'Save Changes'}</>}</button></form></section><section className="settings-card payment-settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'إعدادات الدفع' : 'PAYMENT SETTINGS'}</span><h2>{isArabic ? 'إعدادات الدفع' : 'Payment Settings'}</h2><p>{isArabic ? 'حدّث بيانات إنستا باي أو المحفظة التي تظهر للعملاء عند الدفع.' : 'Manage the InstaPay or mobile wallet details shown to customers at checkout.'}</p></div><CreditCard size={24}/></div><form className="wallet-settings-form" onSubmit={saveWalletSettings} dir={isArabic ? 'rtl' : 'ltr'}><label htmlFor="wallet-number"><span>{isArabic ? 'رقم المحفظة / إنستا باي' : 'InstaPay / Wallet Phone Number'}</span><input id="wallet-number" type="tel" inputMode="tel" autoComplete="off" dir="ltr" maxLength={32} placeholder="+20 1X XXX XXXX" value={walletNumber ?? walletSettings?.wallet_number ?? initialSettings.wallet_number ?? ''} onChange={event => { setWalletNumber(event.target.value); setWalletError('') }} aria-invalid={Boolean(walletError)} aria-describedby={walletError ? 'wallet-settings-error' : undefined} /></label><label htmlFor="wallet-name"><span>{isArabic ? 'اسم صاحب الحساب' : 'Account Holder Name'}</span><input id="wallet-name" type="text" autoComplete="name" maxLength={120} placeholder={isArabic ? 'الاسم كما يظهر في الحساب' : 'Name shown on the account'} value={walletName ?? walletSettings?.wallet_name ?? initialSettings.wallet_name ?? ''} onChange={event => { setWalletName(event.target.value); setWalletError('') }} aria-invalid={Boolean(walletError)} aria-describedby={walletError ? 'wallet-settings-error' : undefined} /></label>{(walletError || (walletSettingsLoadError && !walletSettings)) && <p className="form-error" id="wallet-settings-error" role="alert">{walletError || (isArabic ? 'تعذر تحميل إعدادات المحفظة.' : 'Could not load wallet settings.')}</p>}<button className="dark-button" type="submit" disabled={walletSaving || !supabase}>{walletSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ التغييرات' : 'Save Changes'}</>}</button></form></section><section className="settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الشحن' : 'SHIPPING'}</span><h2>{isArabic ? 'تكلفة الشحن' : 'Shipping Cost'}</h2><p>{isArabic ? 'تُستخدم هذه القيمة تلقائياً في السلة وملخص الدفع.' : 'This value is used automatically in the cart and checkout summary.'}</p></div><Truck size={24}/></div><label className="settings-field"><span>{isArabic ? 'التكلفة بالجنيه المصري' : 'Shipping cost (EGP)'}</span><input type="number" min="0" step="0.01" value={shippingCost} onChange={event => setShippingCost(event.target.value)} /><button type="button" className="dark-button" disabled={shippingSaving} onClick={handleSaveShipping}>{shippingSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ' : 'Save'}</>}</button></label></section><section className="settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الأمان' : 'SECURITY'}</span><h2>{isArabic ? 'تغيير كلمة المرور' : 'Change password'}</h2><p>{isArabic ? 'تحقق من هويتك للحفاظ على أمان حساب المشرف.' : 'Verify your identity to keep the admin account secure.'}</p></div><LockKeyhole size={24}/></div><form className="password-form" onSubmit={submit}><label>{isArabic ? 'كلمة المرور الحالية' : 'Current password'}<input type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} required /></label><label>{isArabic ? 'كلمة المرور الجديدة' : 'New password'}<input type="password" autoComplete="new-password" minLength={8} value={next} onChange={event => setNext(event.target.value)} required /></label><label>{isArabic ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password'}<input type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} required /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" disabled={saving}>{saving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'تحديث كلمة المرور' : 'Update password'}</>}</button></form></section><CourierManagement isArabic={isArabic} /></div>
}
