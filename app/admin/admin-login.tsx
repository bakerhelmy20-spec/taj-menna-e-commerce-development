'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

export default function AdminLogin() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return setError('Supabase is not configured.')
    setBusy(true)
    setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError || !data.user) {
      setBusy(false)
      setError('Sign-in failed. Check your credentials.')
      return
    }
    const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
    if (profileError || profile?.role !== 'admin') {
      await supabase.auth.signOut()
      setBusy(false)
      setError('This account is not authorized for the admin dashboard.')
      return
    }
    router.replace('/?admin=1')
  }

  return <main className="admin-login-page" dir="ltr"><section className="admin-login-card"><p className="eyebrow">TAJ MENNA</p><h1>Admin sign in</h1><p>Authorized staff only.</p><form onSubmit={submit}><label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" /></label><label>Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form><a href="/">Return to store</a></section></main>
}
