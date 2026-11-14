'use client'

import { FormEvent, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { COURIER_DEACTIVATED_MESSAGE, fetchCourierIsActive, fetchStaffRole, staffHomePath } from '@/lib/staff-roles'

export default function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('deactivated') === '1') setError(COURIER_DEACTIVATED_MESSAGE)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const supabase = createClient()
    setBusy(true)
    setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError || !data.user) {
      setBusy(false)
      setError('Sign-in failed. Check your credentials.')
      return
    }
    const role = await fetchStaffRole(supabase, data.user.id, data.user.email, data.user.user_metadata)
    if (role === 'courier' && await fetchCourierIsActive(supabase, data.user.id) === false) {
      await supabase.auth.signOut()
      setBusy(false)
      setError(COURIER_DEACTIVATED_MESSAGE)
      return
    }
    if (!role) {
      await supabase.auth.signOut()
      setBusy(false)
      setError('This account is not authorized for the staff portal.')
      return
    }
    await supabase.auth.getSession()
    window.location.href = staffHomePath(role)
  }

  return <main className="admin-login-page" dir="ltr"><section className="admin-login-card"><p className="eyebrow">TAJ MENNA</p><h1>Admin sign in</h1><p>Authorized staff only.</p><form onSubmit={submit}><label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" /></label><label>Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form><a href="/">Return to store</a></section></main>
}
