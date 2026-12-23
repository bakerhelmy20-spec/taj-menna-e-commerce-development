'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowRight, ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { safePostAuthPath } from '@/lib/customer-auth'
import { EGYPTIAN_GOVERNORATES } from '@/lib/egyptian-governorates'

type CustomerAuthFormProps = { mode: 'login' | 'register' }

function postAuthPath() {
  return safePostAuthPath(new URLSearchParams(window.location.search).get('next'))
}

function emailConfirmationUrl(next: string) {
  const configuredUrl = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL
  const url = new URL(configuredUrl || `${window.location.origin}/auth/callback`)
  url.searchParams.set('next', next)
  return url.toString()
}

export function CustomerAuthForm({ mode }: CustomerAuthFormProps) {
  const router = useRouter()
  const isRegister = mode === 'register'
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [governorate, setGovernorate] = useState('')
  const [address, setAddress] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [forgotPassword, setForgotPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [registeredSuccess, setRegisteredSuccess] = useState(false)

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) {
      setError('Account services are unavailable right now. Please try again later.')
      return
    }
    if (isRegister && phone.trim() && !/^01(?:0|1|2|5)\d{8}$/.test(phone.trim())) {
      setError('Enter a valid 11-digit Egyptian mobile number.')
      return
    }

    setBusy(true)
    setError('')
    setNotice('')
    const next = postAuthPath()
    try {
      if (isRegister) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: emailConfirmationUrl(next),
            data: { full_name: fullName.trim(), phone: phone.trim(), governorate, address: address.trim() },
          },
        })
        if (signUpError) {
          setError(signUpError.code === 'weak_password' ? 'Choose a stronger password and try again.' : 'We could not create your account. Check your details and try again.')
          return
        }
        if (data.user) {
          await fetch('/api/notifications/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'new_customer', id: data.user.id }) }).catch(notificationError => console.error('[Taj Menna] Customer notification request failed:', notificationError))
        }
        if (data.session && data.user) {
          const { error: profileError } = await supabase.from('profiles').upsert({
            id: data.user.id,
            email: data.user.email || email.trim(),
            full_name: fullName.trim(),
            phone: phone.trim(),
          }, { onConflict: 'id' })
          if (profileError) {
            setError('Your account was created, but we could not save your profile details. Please contact support.')
            return
          }
          if (governorate || address.trim()) {
            const { error: addressError } = await supabase.from('customer_addresses').insert({
              user_id: data.user.id,
              label: 'Home',
              governorate,
              address: address.trim(),
              is_default: true,
            })
            if (addressError) {
              setError('Your account was created, but we could not save your delivery address. You can add it from your account.')
              return
            }
          }
          setRegisteredSuccess(true)
          return
        }
        if (!data.session) {
          setNotice('Check your inbox for a confirmation link. After confirming your email, you will return to your account.')
          return
        }
      } else {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (signInError) {
          setError(signInError.code === 'email_not_confirmed' ? 'Confirm your email using the link we sent before signing in.' : 'Invalid email or password.')
          return
        }
        if (signInData.user) {
          const { data: profile } = await supabase.from('profiles').select('is_active').eq('id', signInData.user.id).maybeSingle()
          if ((profile as { is_active?: boolean | null } | null)?.is_active === false) {
            await supabase.auth.signOut()
            setError('Your account has been deactivated. Please contact the administrator.')
            return
          }
        }
      }
      router.replace(next)
      router.refresh()
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const sendPasswordReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) {
      setError('Account services are unavailable right now. Please try again later.')
      return
    }
    if (!email.trim()) {
      setError('Enter your email address to receive a password reset link.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/account`,
      })
      if (resetError) setError('We could not send a reset link. Check your email address and try again.')
      else setNotice('If an account exists for this email, a password reset link is on its way.')
    } catch {
      setError('We could not send a reset link. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const signInWithGoogle = async () => {
    if (!supabase) {
      setError('Account services are unavailable right now. Please try again later.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: emailConfirmationUrl(postAuthPath()) },
      })
      if (googleError) setError('We could not continue with Google. Please try again.')
    } catch {
      setError('We could not continue with Google. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const next = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('next')
  const linkQuery = next ? `?next=${encodeURIComponent(safePostAuthPath(next))}` : ''

  if (registeredSuccess) {
    return (
      <main className="admin-login-page customer-auth-page">
        <section className="admin-login-card customer-auth-card customer-auth-success" aria-live="polite">
          <div className="customer-auth-success-icon"><CheckCircle2 aria-hidden="true" /></div>
          <span className="eyebrow">TAJ MENNA · WELCOME</span>
          <h1>Welcome to Taj Menna, {fullName.trim() || 'friend'}!</h1>
          <p>Your account has been created successfully and you&apos;re now signed in.</p>
          <button className="dark-button full" type="button" onClick={() => window.location.assign(safePostAuthPath(next))}>Go to my account <ArrowRight aria-hidden="true" /></button>
          <button className="customer-auth-forgot" type="button" onClick={() => window.location.assign('/')}>Continue shopping</button>
        </section>
      </main>
    )
  }

  return (
    <main className="admin-login-page customer-auth-page">
      <section className="admin-login-card customer-auth-card" aria-labelledby="customer-auth-title">
        <Link href="/" className="text-link customer-auth-back"><ArrowLeft aria-hidden="true" /> Back to the collection</Link>
        <div className="customer-auth-brand"><img src="/taj-menna-logo.png" alt="Taj Menna" />
        <span className="eyebrow">TAJ MENNA · YOUR ACCOUNT</span>
        </div>
        <h1 id="customer-auth-title">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p>{isRegister ? 'Keep your order details close and follow each delivery.' : 'Sign in to see your account and track your orders.'}</p>
        {forgotPassword && !isRegister && <form onSubmit={sendPasswordReset}>
          <label htmlFor="reset-email">Email address<input id="reset-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="customer-auth-notice" role="status">{notice}</p>}
          <button className="dark-button full" disabled={busy}>{busy ? 'Please wait…' : 'Send reset link'} <ArrowRight aria-hidden="true" /></button>
          <button className="customer-auth-forgot" type="button" onClick={() => { setForgotPassword(false); setError(''); setNotice('') }}>Back to sign in</button>
        </form>}
        {!forgotPassword && <form onSubmit={submit}>
          {isRegister && <label htmlFor="customer-name">Full name<input id="customer-name" autoComplete="name" required value={fullName} onChange={event => setFullName(event.target.value)} /></label>}
          {isRegister && <label htmlFor="customer-phone">Phone number <span className="customer-auth-optional">(optional)</span><input id="customer-phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={event => setPhone(event.target.value.replace(/[^\d+\s()-]/g, '').slice(0, 24))} /></label>}
          {isRegister && <label htmlFor="customer-governorate">Governorate <span className="customer-auth-optional">(optional)</span><select id="customer-governorate" value={governorate} onChange={event => setGovernorate(event.target.value)}><option value="">Select a governorate</option>{EGYPTIAN_GOVERNORATES.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>}
          {isRegister && <label htmlFor="customer-address">Delivery address <span className="customer-auth-optional">(optional)</span><input id="customer-address" autoComplete="street-address" value={address} onChange={event => setAddress(event.target.value)} placeholder="Street, building, apartment" /></label>}
          <label htmlFor="customer-email">Email address<div className="customer-auth-input-wrap"><Mail aria-hidden="true" /><input id="customer-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></div></label>
          <div className="customer-auth-password-heading"><label htmlFor="customer-password">Password</label></div>
          <div className="customer-auth-input-wrap"><Lock aria-hidden="true" /><input id="customer-password" type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={isRegister ? 8 : undefined} required value={password} onChange={event => setPassword(event.target.value)} /><button className="customer-auth-password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></div>
          {!isRegister && <button className="customer-auth-forgot customer-auth-forgot-below" type="button" onClick={() => { setForgotPassword(true); setError(''); setNotice('') }}>Forgot password?</button>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="customer-auth-notice" role="status">{notice}</p>}
          <button className="dark-button full" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'} <ArrowRight aria-hidden="true" /></button>
          <div className="customer-auth-or" aria-hidden="true"><span>or</span></div>
          <button className="customer-auth-google-button" type="button" disabled={busy} onClick={signInWithGoogle}><svg className="customer-auth-google-mark" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.482h4.844a4.14 4.14 0 0 1-1.797 2.716v2.258h2.908c1.702-1.567 2.685-3.878 2.685-6.615Z"/><path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.955-2.18l-2.908-2.258c-.806.54-1.835.86-3.047.86-2.345 0-4.332-1.584-5.044-3.713H.95v2.332A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.956 10.709A5.41 5.41 0 0 1 3.673 9c0-.593.102-1.17.283-1.709V4.959H.95A9 9 0 0 0 0 9c0 1.451.348 2.824.95 4.041l3.006-2.332Z"/><path fill="#EA4335" d="M9 3.578c1.322 0 2.508.454 3.442 1.345l2.582-2.582C13.463.89 11.426 0 9 0A9 9 0 0 0 .95 4.959l3.006 2.332C4.668 5.162 6.655 3.578 9 3.578Z"/></svg>{busy ? 'Please wait…' : 'Continue with Google'}</button>
        </form>}
        {!forgotPassword && <p className="customer-auth-switch">{isRegister ? 'Already have an account?' : 'New to Taj Menna?'} <Link href={isRegister ? `/login${linkQuery}` : `/register${linkQuery}`}>{isRegister ? 'Sign in' : 'Create an account'}</Link></p>}
      </section>
    </main>
  )
}
