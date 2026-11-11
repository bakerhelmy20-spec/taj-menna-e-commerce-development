'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { supabase } from '@/lib/supabase'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'

export type CustomerUser = {
  id: string
  email?: string
  user_metadata?: Record<string, unknown>
}

export function useCustomerAuthUser() {
  const { data: user, isLoading, mutate } = useSWR<CustomerUser | null>(
    'customer-auth-user',
    async () => {
      if (!supabase) return null
      const { data, error } = await supabase.auth.getUser()
      return error ? null : data.user
    },
    { revalidateOnFocus: false },
  )

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      void mutate(session?.user ?? null, false)
    })
    return () => subscription.unsubscribe()
  }, [mutate])

  return { user: user ?? null, isLoading }
}

export function safePostAuthPath(value: string | null, fallback = '/account') {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}
