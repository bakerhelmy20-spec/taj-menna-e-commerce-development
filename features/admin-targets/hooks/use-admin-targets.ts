import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { loadActiveTarget, loadTargetSnapshot, normalizeTargetSteps } from '../services'
import type { AdvisorSnapshot, PeriodType, TargetRow } from '../types'

export function useAdminTargets(period: PeriodType, customStart: string, customEnd: string) {
  const [target, setTarget] = useState<TargetRow | null>(null)
  const [snapshot, setSnapshot] = useState<AdvisorSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError('')
      const row = await loadActiveTarget()
      setTarget(row)
      const start = row ? new Date(row.start_date) : period === 'custom' ? new Date(`${customStart}T00:00:00`) : new Date()
      const end = row ? new Date(row.end_date) : period === 'custom' ? new Date(`${customEnd}T23:59:59.999`) : new Date()
      const latest = await loadTargetSnapshot(start, end)
      setSnapshot(latest)
      return latest
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load target data.')
      return null
    } finally {
      setLoading(false)
    }
  }, [customEnd, customStart, period])

  const loadRef = useRef(load)
  useEffect(() => { loadRef.current = load }, [load])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    if (!supabase) return
    let channel = supabase.channel('admin-target-progress')
    for (const table of ['orders', 'order_items', 'products', 'profiles', 'coupons', 'reviews', 'wishlist_items', 'cart_items', 'store_settings']) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => { void loadRef.current() })
    }
    channel.subscribe()
    return () => { window.clearTimeout(timer); void supabase.removeChannel(channel) }
  }, [load])

  return { target, setTarget, snapshot, setSnapshot, loading, setLoading, loadError, setLoadError, load, normalizeTargetSteps }
}
