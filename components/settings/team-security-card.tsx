'use client'

import { useState } from 'react'
import { Check, LockKeyhole } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { CourierManagement } from '@/components/courier-management'
import { PosSettings } from '@/components/pos-settings'

export function TeamSecurityCard({ email, isArabic, onNotify }: { email?: string; isArabic: boolean; onNotify: (message: string) => void }) {
  const [current, setCurrent] = useState(''); const [next, setNext] = useState(''); const [confirm, setConfirm] = useState(''); const [saving, setSaving] = useState(false)
  const submit = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !email) return; if (next.length < 8 || next !== confirm) return onNotify(isArabic ? 'تحققي من كلمة المرور الجديدة.' : 'Check the new password.'); setSaving(true); const verified = await supabase.auth.signInWithPassword({ email, password: current }); if (!verified.error) await supabase.auth.updateUser({ password: next }); setSaving(false); if (verified.error) return onNotify(isArabic ? 'كلمة المرور الحالية غير صحيحة.' : 'Current password is incorrect.'); setCurrent(''); setNext(''); setConfirm(''); onNotify(isArabic ? 'تم تحديث كلمة المرور.' : 'Password updated.') }
  return <div className="settings-stack" dir={isArabic ? 'rtl' : 'ltr'}><section className="settings-card"><div className="settings-card-head"><div><span className="eyebrow">SECURITY</span><h2>Change password</h2></div><LockKeyhole size={24}/></div><form className="password-form" onSubmit={submit}><label>Current password<input type="password" value={current} onChange={event => setCurrent(event.target.value)} required /></label><label>New password<input type="password" minLength={8} value={next} onChange={event => setNext(event.target.value)} required /></label><label>Confirm new password<input type="password" minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} required /></label><button className="dark-button" disabled={saving}><Check size={15}/>Update password</button></form></section><CourierManagement isArabic={isArabic}/><PosSettings isArabic={isArabic}/></div>
}
