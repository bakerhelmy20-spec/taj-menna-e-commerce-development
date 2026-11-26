import 'server-only'

import { sendNotification, setVapidDetails } from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'

type PushPayload = { title: string; body: string; url: string; tag: string }
type SavedSubscription = { endpoint: string; p256dh: string; auth: string }

export type PushDeliverySummary = {
  configured: boolean
  attempted: number
  sent: number
  expiredRemoved: number
  failed: number
  reason?: string
}

export async function sendAdminPushNotifications(admin: SupabaseClient, payload: PushPayload, userId?: string): Promise<PushDeliverySummary> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject = process.env.VAPID_SUBJECT?.trim()
  if (!publicKey || !privateKey || !subject) {
    console.error('[Taj Menna] Web Push skipped: configure NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT.')
    return { configured: false, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, reason: 'VAPID settings are incomplete.' }
  }

  let query = admin.from('push_subscriptions').select('endpoint,p256dh,auth')
  if (userId) query = query.eq('user_id', userId)
  const { data: subscriptions, error } = await query
  if (error) {
    console.error('[Taj Menna] Web Push skipped: could not load saved subscriptions:', error.message)
    return { configured: true, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, reason: 'Could not load saved subscriptions.' }
  }

  const savedSubscriptions = (subscriptions ?? []) as SavedSubscription[]
  if (savedSubscriptions.length === 0) {
    console.warn('[Taj Menna] Web Push skipped: no saved subscriptions were found.', userId ? { userId } : undefined)
    return { configured: true, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, reason: 'No saved device subscriptions.' }
  }

  try {
    setVapidDetails(subject, publicKey, privateKey)
  } catch (error) {
    console.error('[Taj Menna] Web Push skipped: VAPID settings are invalid.', error)
    return { configured: false, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, reason: 'VAPID settings are invalid.' }
  }

  const outcomes = await Promise.all(savedSubscriptions.map(async (subscription) => {
    try {
      await sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(payload))
      return 'sent' as const
    } catch (error) {
      const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
        ? Number((error as { statusCode: unknown }).statusCode)
        : 0
      const endpointOrigin = (() => {
        try { return new URL(subscription.endpoint).origin } catch { return 'unknown push service' }
      })()

      if (statusCode === 404 || statusCode === 410) {
        const { error: deleteError } = await admin.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
        if (deleteError) {
          console.error('[Taj Menna] Expired Web Push subscription could not be removed:', { endpointOrigin, message: deleteError.message })
          return 'failed' as const
        }
        console.info('[Taj Menna] Removed expired Web Push subscription:', { endpointOrigin, statusCode })
        return 'expired' as const
      }

      console.error('[Taj Menna] Web Push delivery failed:', { endpointOrigin, statusCode, message: error instanceof Error ? error.message : String(error) })
      return 'failed' as const
    }
  }))

  const summary: PushDeliverySummary = {
    configured: true,
    attempted: outcomes.length,
    sent: outcomes.filter(outcome => outcome === 'sent').length,
    expiredRemoved: outcomes.filter(outcome => outcome === 'expired').length,
    failed: outcomes.filter(outcome => outcome === 'failed').length,
  }
  console.info('[Taj Menna] Web Push delivery finished:', summary)
  return summary
}
