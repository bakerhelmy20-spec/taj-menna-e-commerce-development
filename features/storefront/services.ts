import { supabase } from '@/lib/supabase'

export async function fetchPublishedProducts(columns: string) {
  if (!supabase) return []
  const { data, error } = await supabase.from('products').select(columns)
  if (error) throw error
  return data ?? []
}

export async function fetchAutomationRules() {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('automation_rules')
    .select('name,trigger_status,action_type,action_target,message_template')
    .eq('is_active', true)
    .eq('trigger_event', 'order_status_changed')
  if (error) throw error
  return data ?? []
}

export async function postNotificationEvent(payload: Record<string, unknown>) {
  const response = await fetch('/api/notifications/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return response
}
