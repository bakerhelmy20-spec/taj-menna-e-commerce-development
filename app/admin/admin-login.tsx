'use client'

import { FormEvent, useState } from 'react'
import { notify } from '@/lib/notifications'
import { createClient } from '@/lib/supabase/client'
import { fetchStaffRole, staffHomePath } from '@/lib/staff-roles'

export default function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const supabase = createClient()
    setBusy(true)
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (authError || !data.user) {
        notify.error('Sign-in failed. Check your credentials.')
        return
      }
      const role = await fetchStaffRole(supabase, data.user.id)
      if (!role) {
        await supabase.auth.signOut()
        notify.error('This account is not authorized for the staff portal.')
        return
      }
      await supabase.auth.getSession()
      window.location.href = staffHomePath(role)
    } catch (error) {
      console.error('[v0] Staff sign-in failed:', error)
      notify.error(error instanceof Error ? error.message : 'Could not sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="admin-login-page" dir="ltr"><section className="admin-login-card"><p className="eyebrow">TAJ MENNA</p><h1>Admin sign in</h1><p>Authorized staff only.</p><form onSubmit={submit}><label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" /></label><label>Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label><button className="dark-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form><a href="/">Return to store</a></section></main>
}
