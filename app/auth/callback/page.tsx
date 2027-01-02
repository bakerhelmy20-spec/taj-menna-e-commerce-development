'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { safePostAuthPath } from '@/lib/customer-auth'

export default function AuthCallbackPage() {
  const router = useRouter()
  const [error, setError] = useState(() =>
    typeof window !== 'undefined' && (!supabase || !new URLSearchParams(window.location.search).get('code'))
      ? 'This confirmation link is invalid or has expired.'
      : '',
  )

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const next = safePostAuthPath(params.get('next'))

    if (!supabase || !code) {
      return () => { active = false }
    }

    void (async () => {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
      if (!active) return
      if (exchangeError) {
        setError('We could not confirm your email. Request a new confirmation link and try again.')
        return
      }
      router.replace(next)
      router.refresh()
    })()

    return () => { active = false }
  }, [router])

  return <main className="admin-login-page"><section className="admin-login-card" aria-live="polite"><span className="eyebrow">TAJ MENNA · ACCOUNT</span><h1>{error ? 'Confirmation unavailable' : 'Confirming your email'}</h1><p>{error || 'Please wait while we securely verify your account.'}</p>{error && <Link className="dark-button full" href="/login">Return to sign in</Link>}</section></main>
}
