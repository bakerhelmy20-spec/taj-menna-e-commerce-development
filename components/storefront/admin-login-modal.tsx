'use client'

import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { COURIER_DEACTIVATED_MESSAGE, fetchCourierIsActive, fetchStaffRole, type StaffUser } from '@/lib/staff-roles'
import { useLanguage } from '@/components/language-provider'

export function AdminLogin({ onClose, onSuccess }: { onClose: () => void; onSuccess: (user: StaffUser) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const { isArabic } = useLanguage()
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return setError('Supabase is not configured.')
    setBusy(true)
    setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError || !data.user) { setBusy(false); setError('Sign-in failed. Check your credentials.'); return }
    const role = await fetchStaffRole(supabase, data.user.id, data.user.email, data.user.user_metadata)
    if (role === 'courier' && await fetchCourierIsActive(supabase, data.user.id) === false) { await supabase.auth.signOut(); setBusy(false); setError(COURIER_DEACTIVATED_MESSAGE); return }
    if (!role) { await supabase.auth.signOut(); setBusy(false); setError('This account is not authorized for the staff portal.'); return }
    onSuccess({ id: data.user.id, email: data.user.email, role })
    setBusy(false)
  }
  return <div className="overlay auth-overlay" onClick={onClose}><div className="form-modal auth-modal" onClick={event => event.stopPropagation()} dir={isArabic ? 'rtl' : 'ltr'}><button className="auth-close" type="button" onClick={onClose} aria-label={isArabic ? 'إغلاق تسجيل الدخول' : 'Close staff sign in'}><X size={18}/></button><img className="auth-logo" src="/taj-menna-logo.png" alt="Taj Menna"/><span className="auth-eyebrow">{isArabic ? 'بوابة الموظفين' : 'STAFF PORTAL'}</span><h2>{isArabic ? 'تسجيل دخول الفريق' : 'Staff sign in'}</h2><p className="auth-copy">{isArabic ? 'سجّل الدخول بحساب فريق تاج منة لإدارة الطلبات والمخزون والمبيعات.' : 'Sign in with your Taj Menna staff account to manage orders, inventory, and sales.'}</p><form onSubmit={submit}><label>{isArabic ? 'البريد الإلكتروني' : 'Email address'}<span className="auth-input-wrap"><Mail size={16}/><input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></span></label><label>{isArabic ? 'كلمة المرور' : 'Password'}<span className="auth-input-wrap"><Lock size={16}/><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /><button type="button" className="auth-password-toggle" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="dark-button full auth-submit" disabled={busy}>{busy ? (isArabic ? 'جارٍ التحقق…' : 'Verifying…') : (isArabic ? 'متابعة بأمان' : 'Continue securely')} <ArrowRight size={15}/></button></form><div className="auth-footer"><ShieldCheck size={15}/>{isArabic ? 'مساحة عمل محمية' : 'Protected Taj Menna workspace'}</div></div></div>
}
