'use client'

import { FormEvent, useEffect, useState } from 'react'
import { Check, LockKeyhole, MessageCircle, Globe, Music2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'

export type StoreContactSettings = { whatsapp_number: string; instagram_url: string; facebook_url: string; tiktok_url: string }
export const defaultStoreContactSettings: StoreContactSettings = { whatsapp_number: '', instagram_url: '', facebook_url: '', tiktok_url: '' }

type DbError = { code?: string; message?: string; details?: string | null; hint?: string | null }
const isMissingTable = (error: DbError) => error.code === 'PGRST205' || error.code === '42P01'
const describeError = (error: DbError) => `${error.code ?? 'unknown'}: ${error.message ?? ''}${error.details ? ` (${error.details})` : ''}${error.hint ? ` hint: ${error.hint}` : ''}`

export function AdminSettings({ email, isArabic, onNotify }: { email?: string; isArabic: boolean; onNotify: (message: string) => void }) {
  const [contact, setContact] = useState<StoreContactSettings>(defaultStoreContactSettings)
  const [contactSaving, setContactSaving] = useState(false)
  const [contactError, setContactError] = useState('')
  const missingTableMessage = isArabic ? 'جدول إعدادات المتجر غير موجود في قاعدة البيانات. شغّل السكربت scripts/store-settings.sql في محرر SQL الخاص بـ Supabase.' : 'The store_settings table is missing in the database. Run scripts/store-settings.sql in the Supabase SQL editor.'
  useEffect(() => { if (!supabase) return; void supabase.from('store_settings').select('whatsapp_number, instagram_url, facebook_url, tiktok_url').eq('id', 1).maybeSingle().then(({ data, error }) => { if (error) { if (isMissingTable(error)) setContactError(missingTableMessage); else console.warn('[v0] Contact settings load failed:', describeError(error)); return } if (data) setContact({ whatsapp_number: data.whatsapp_number ?? '', instagram_url: data.instagram_url ?? '', facebook_url: data.facebook_url ?? '', tiktok_url: data.tiktok_url ?? '' }) }) }, [missingTableMessage])
  const saveContact = async (event: FormEvent) => { event.preventDefault(); if (!supabase) return; setContactSaving(true); setContactError(''); const { error } = await supabase.from('store_settings').upsert({ id: 1, ...contact, updated_at: new Date().toISOString() }); setContactSaving(false); if (error) { if (isMissingTable(error)) { setContactError(missingTableMessage); return } if (error.code === '42501') { setContactError(isArabic ? 'ليس لديك صلاحية المسؤول لحفظ هذه الإعدادات.' : 'Your account does not have admin permission to save these settings.'); return } console.warn('[v0] Contact settings update failed:', describeError(error)); setContactError(isArabic ? 'تعذر حفظ إعدادات التواصل.' : 'Could not save contact settings.'); return } onNotify(isArabic ? 'تم حفظ إعدادات التواصل' : 'Contact settings saved') }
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
  return <div className="settings-stack"><section className="settings-card contact-settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'تاج منة / التواصل' : 'TAJ MENNA / CONTACT'}</span><h2>{isArabic ? 'التواصل وروابط التواصل الاجتماعي' : 'Store Contact & Social Media'}</h2><p>{isArabic ? 'حدّث قنوات التواصل التي تظهر للعملاء في المتجر.' : 'Update the contact channels shown to customers across the store.'}</p></div><MessageCircle size={24}/></div><form className="contact-settings-form" onSubmit={saveContact} dir={isArabic ? 'rtl' : 'ltr'}><label><span><MessageCircle size={15}/>{isArabic ? 'رقم واتساب' : 'WhatsApp Phone Number'}</span><input type="tel" inputMode="tel" placeholder="+201xxxxxxxxx" value={contact.whatsapp_number} onChange={event => updateContact('whatsapp_number', event.target.value)} /></label><label><span><Globe size={15}/>Instagram Profile URL</span><input type="url" placeholder="https://instagram.com/..." value={contact.instagram_url} onChange={event => updateContact('instagram_url', event.target.value)} /></label><label><span><Globe size={15}/>Facebook Page URL</span><input type="url" placeholder="https://facebook.com/..." value={contact.facebook_url} onChange={event => updateContact('facebook_url', event.target.value)} /></label><label><span><Music2 size={15}/>TikTok Profile URL <small>({isArabic ? 'اختياري' : 'optional'})</small></span><input type="url" placeholder="https://tiktok.com/@..." value={contact.tiktok_url} onChange={event => updateContact('tiktok_url', event.target.value)} /></label>{contactError && <p className="form-error" role="alert">{contactError}</p>}<button className="dark-button" disabled={contactSaving}>{contactSaving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'حفظ التغييرات' : 'Save Changes'}</>}</button></form></section><section className="settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الأمان' : 'SECURITY'}</span><h2>{isArabic ? 'تغيير كلمة المرور' : 'Change password'}</h2><p>{isArabic ? 'تحقق من هويتك للحفاظ على أمان حساب المشرف.' : 'Verify your identity to keep the admin account secure.'}</p></div><LockKeyhole size={24}/></div><form className="password-form" onSubmit={submit}><label>{isArabic ? 'كلمة المرور الحالية' : 'Current password'}<input type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} required /></label><label>{isArabic ? 'كلمة المرور الجديدة' : 'New password'}<input type="password" autoComplete="new-password" minLength={8} value={next} onChange={event => setNext(event.target.value)} required /></label><label>{isArabic ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password'}<input type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} required /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" disabled={saving}>{saving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'تحديث كلمة المرور' : 'Update password'}</>}</button></form></section></div>
}
