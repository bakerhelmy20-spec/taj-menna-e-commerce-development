'use client'

import { useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { COURIER_DEACTIVATED_MESSAGE, fetchCourierIsActive, fetchStaffRole, type StaffUser } from '@/lib/staff-roles'

export function AdminLogin({ onClose, onSuccess }: { onClose: () => void; onSuccess: (user: StaffUser) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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

  return <div className="overlay" onClick={onClose}><div className="form-modal auth-modal" onClick={event => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">RESTRICTED AREA</span><h2>Staff sign in</h2></div><button onClick={onClose} aria-label="Close admin sign in"><X/></button></div><p className="auth-copy">Use an authorized Supabase Auth account to access sales, inventory, and orders.</p><form onSubmit={submit}><label>Email address<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="dark-button full" disabled={busy}>{busy ? 'Verifying…' : 'Continue securely'} <ArrowRight size={15}/></button></form></div></div>
}
