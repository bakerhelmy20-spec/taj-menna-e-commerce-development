'use client'

import { FormEvent, useEffect, useState } from 'react'
import { Check, CreditCard, Loader2, LockKeyhole, Mail, User, UserPlus } from 'lucide-react'
import { supabase } from '@/lib/supabase'

export function PosSettings({ isArabic }: { isArabic: boolean }) {
  const [enabled, setEnabled] = useState(true)
  const [label, setLabel] = useState('Taj Menna')
  const [footer, setFooter] = useState('Thank you for shopping with Taj Menna.')
  const [cashierId, setCashierId] = useState('')
  const [cashierActive, setCashierActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [account, setAccount] = useState({ email: '', password: '', name: '' })
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [accountError, setAccountError] = useState('')
  const [accountMessage, setAccountMessage] = useState('')
  useEffect(() => { void (async () => { if (!supabase) return; const [{ data: settings }, { data: role }] = await Promise.all([supabase.from('store_settings').select('pos_enabled,pos_store_label,pos_receipt_footer').eq('id', 1).maybeSingle(), supabase.from('user_roles').select('user_id,is_active').eq('role', 'cashier').maybeSingle()]); if (settings) { setEnabled(settings.pos_enabled !== false); setLabel(settings.pos_store_label || 'Taj Menna'); setFooter(settings.pos_receipt_footer || '') } if (role) { setCashierId(role.user_id || ''); setCashierActive(role.is_active !== false) } })() }, [])
  const save = async (event: FormEvent) => { event.preventDefault(); if (!supabase) return; setSaving(true); setMessage(''); const { error } = await supabase.from('store_settings').update({ pos_enabled: enabled, pos_store_label: label.trim() || 'Taj Menna', pos_receipt_footer: footer.trim(), updated_at: new Date().toISOString() }).eq('id', 1); if (error) { setMessage(error.message); setSaving(false); return } if (cashierId.trim()) { const { error: roleError } = await supabase.from('user_roles').upsert({ user_id: cashierId.trim(), role: 'cashier', is_active: cashierActive }, { onConflict: 'user_id' }); if (roleError) { setMessage(roleError.message); setSaving(false); return } } setMessage(isArabic ? 'تم حفظ إعدادات نقطة البيع' : 'POS settings saved'); setSaving(false) }
  const createAccount = async (event: FormEvent) => {
    event.preventDefault()
    setAccountError('')
    setAccountMessage('')
    if (!supabase) {
      setAccountError(isArabic ? 'تعذر الاتصال بقاعدة البيانات.' : 'Could not connect to the database.')
      return
    }
    if (account.password.length < 8) {
      setAccountError(isArabic ? 'يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.' : 'Password must be at least 8 characters.')
      return
    }
    setCreatingAccount(true)
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session?.access_token) throw new Error('Your admin session has expired. Sign in again.')
      const response = await fetch('/api/admin/create-cashier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify(account),
      })
      const result = await response.json().catch(() => ({})) as { error?: string; cashier?: { id: string; email: string; name: string } }
      if (!response.ok || !result.cashier) throw new Error(result.error ?? 'Could not create the cashier account.')
      setCashierId(result.cashier.id)
      setCashierActive(true)
      setAccount({ email: '', password: '', name: '' })
      setAccountMessage(isArabic ? `تم إنشاء حساب الكاشير ${result.cashier.email} بنجاح` : `Cashier account created for ${result.cashier.email}. They can sign in now.`)
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : (isArabic ? 'تعذر إنشاء حساب الكاشير.' : 'Could not create the cashier account.'))
    } finally {
      setCreatingAccount(false)
    }
  }
  return <section className="settings-card pos-settings-card" aria-labelledby="pos-settings-title" dir={isArabic ? 'rtl' : 'ltr'}><div className="settings-card-head"><div><span className="eyebrow">TAJ MENNA / POS</span><h2 id="pos-settings-title">Cashier / POS</h2><p>Configure the in-store checkout workspace and receipt identity.</p></div><CreditCard size={24} aria-hidden="true" /></div><form className="contact-settings-form" onSubmit={save}><label className="pos-settings-toggle"><span>Enable POS</span><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} /></label><label><span>Store label</span><input value={label} maxLength={120} onChange={event => setLabel(event.target.value)} /></label><label className="wide"><span>Receipt footer</span><textarea rows={2} value={footer} maxLength={240} onChange={event => setFooter(event.target.value)} /></label><label className="wide"><span>Cashier user ID</span><input dir="ltr" placeholder="Supabase auth user UUID" value={cashierId} onChange={event => setCashierId(event.target.value)} /><small>Enter the Auth user UUID to assign or update the cashier role.</small></label><label className="pos-settings-toggle"><span>Cashier active</span><input type="checkbox" checked={cashierActive} onChange={event => setCashierActive(event.target.checked)} /></label>{message && <p className="form-error wide" role="status">{message}</p>}<button className="dark-button" disabled={saving}>{saving ? 'Saving…' : <><Check size={15}/> Save POS settings</>}</button></form><div className="pos-cashier-account"><h3>Create Cashier Account</h3><p>Create a sign-in account that is assigned the cashier role automatically.</p><form className="contact-settings-form" onSubmit={createAccount}><label><span><Mail size={15} aria-hidden="true" />Email</span><input type="email" autoComplete="email" required maxLength={254} dir="ltr" value={account.email} onChange={event => { setAccount(current => ({ ...current, email: event.target.value })); setAccountError(''); setAccountMessage('') }} placeholder="cashier@example.com" /></label><label><span><LockKeyhole size={15} aria-hidden="true" />Password</span><input type="password" autoComplete="new-password" required minLength={8} maxLength={72} dir="ltr" value={account.password} onChange={event => { setAccount(current => ({ ...current, password: event.target.value })); setAccountError(''); setAccountMessage('') }} /><small>At least 8 characters</small></label><label className="wide"><span><User size={15} aria-hidden="true" />Name <small>(optional)</small></span><input type="text" autoComplete="name" maxLength={100} value={account.name} onChange={event => { setAccount(current => ({ ...current, name: event.target.value })); setAccountError(''); setAccountMessage('') }} /></label>{accountError && <p className="form-error" role="alert">{accountError}</p>}{accountMessage && <p className="wide" role="status">{accountMessage}</p>}<button className="dark-button" type="submit" disabled={creatingAccount || !supabase}>{creatingAccount ? <><Loader2 size={16} className="courier-spin" aria-hidden="true" />Creating account...</> : <><UserPlus size={16} aria-hidden="true" />Create Account</>}</button></form></div></section>
}
