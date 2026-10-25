'use client'

import { FormEvent, useState } from 'react'
import { Check, LockKeyhole } from 'lucide-react'
import { supabase } from '@/lib/supabase'

export function AdminSettings({ email, isArabic, onNotify }: { email?: string; isArabic: boolean; onNotify: (message: string) => void }) {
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
  return <section className="settings-card"><div className="settings-card-head"><div><span className="eyebrow">{isArabic ? 'الأمان' : 'SECURITY'}</span><h2>{isArabic ? 'تغيير كلمة المرور' : 'Change password'}</h2><p>{isArabic ? 'تحقق من هويتك للحفاظ على أمان حساب المشرف.' : 'Verify your identity to keep the admin account secure.'}</p></div><LockKeyhole size={24}/></div><form className="password-form" onSubmit={submit}><label>{isArabic ? 'كلمة المرور الحالية' : 'Current password'}<input type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} required /></label><label>{isArabic ? 'كلمة المرور الجديدة' : 'New password'}<input type="password" autoComplete="new-password" minLength={8} value={next} onChange={event => setNext(event.target.value)} required /></label><label>{isArabic ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password'}<input type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} required /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" disabled={saving}>{saving ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'تحديث كلمة المرور' : 'Update password'}</>}</button></form></section>
}
