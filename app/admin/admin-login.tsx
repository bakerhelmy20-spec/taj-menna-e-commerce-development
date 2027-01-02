'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { COURIER_DEACTIVATED_MESSAGE, fetchCourierIsActive, fetchStaffRole, staffHomePath, syncStaffRoleCookie } from '@/lib/staff-roles'

export default function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('deactivated') === '1'
      ? COURIER_DEACTIVATED_MESSAGE
      : '',
  )
  const [busy, setBusy] = useState(false)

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
    let role
    try {
      role = await fetchStaffRole(supabase, data.user.id, data.user.email, data.user.user_metadata)
    } catch {
      await supabase.auth.signOut()
      setBusy(false)
      setError('Could not verify your staff role. Check the account authorization and try again.')
      return
    }
    if (!role) {
      await supabase.auth.signOut()
      setBusy(false)
      setError('This account is not authorized for the staff portal or its access is disabled.')
      return
    }
    if (role === 'courier' && await fetchCourierIsActive(supabase, data.user.id) === false) {
      await supabase.auth.signOut()
      setBusy(false)
      setError(COURIER_DEACTIVATED_MESSAGE)
      return
    }
    syncStaffRoleCookie(role)
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !sessionData.session) {
      syncStaffRoleCookie(null)
      setBusy(false)
      setError('The staff session could not be restored. Please try signing in again.')
      return
    }
    window.location.href = staffHomePath(role)
  }

  return <main className="admin-login-page" dir="ltr"><section className="admin-login-card"><p className="eyebrow">TAJ MENNA</p><h1>Admin sign in</h1><p>Authorized staff only.</p><form onSubmit={submit}><label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" /></label><label>Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form><Link href="/">Return to store</Link></section></main>
}
