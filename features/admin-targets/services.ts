import { supabase } from '@/lib/supabase'
import type { AdvisorSnapshot, TargetRow } from './types'

export async function loadActiveTarget() {
  if (!supabase) throw new Error('Supabase is not configured.')
  const result = await supabase
    .from('admin_targets')
    .select('id,title,target_revenue,target_orders,period_type,start_date,end_date,status,action_steps')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (result.error) throw result.error
  return result.data as TargetRow | null
}

export async function normalizeTargetSteps(id: string, actionSteps: unknown) {
  if (!supabase) return
  await supabase.from('admin_targets').update({ action_steps: actionSteps, updated_at: new Date().toISOString() }).eq('id', id)
}

export async function loadTargetSnapshot(start: Date, end: Date): Promise<AdvisorSnapshot> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const session = await supabase.auth.getSession()
  const token = session.data.session?.access_token
  if (session.error || !token) throw new Error('Could not verify your admin session. Sign in again and retry.')
  const params = new URLSearchParams({ start: start.toISOString(), end: end.toISOString() })
  const response = await fetch(`/api/admin/targets/snapshot?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!response.ok) {
    const failure = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(failure.error || 'Could not load the full-store intelligence snapshot.')
  }
  return await response.json() as AdvisorSnapshot
}

export async function saveTarget(input: {
  id?: string
  title: string
  target_revenue: number
  target_orders: number | null
  period_type: TargetRow['period_type']
  start_date: string
  end_date: string
  action_steps: unknown
}) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const row = {
    title: input.title,
    target_revenue: input.target_revenue,
    target_orders: input.target_orders,
    period_type: input.period_type,
    start_date: input.start_date,
    end_date: input.end_date,
    action_steps: input.action_steps,
    updated_at: new Date().toISOString(),
  }
  if (input.id) {
    const result = await supabase.from('admin_targets').update(row).eq('id', input.id).select().single()
    if (result.error) throw result.error
    return result.data as TargetRow
  }
  const result = await supabase.from('admin_targets').insert({ ...row, status: 'active' }).select().single()
  if (result.error) throw result.error
  return result.data as TargetRow
}
