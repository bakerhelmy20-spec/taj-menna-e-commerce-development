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
  failures: Array<{ endpointOrigin: string; statusCode: number | null; message: string; responseBody?: string }>
  reason?: string
}

function getPushErrorDetails(error: unknown) {
  const detail = typeof error === 'object' && error !== null ? error as Record<string, unknown> : {}
  const statusCode = typeof detail.statusCode === 'number' ? detail.statusCode : null
  const responseBody = typeof detail.body === 'string' ? detail.body.slice(0, 2000) : undefined
  const message = error instanceof Error ? error.message : String(error)
  return { statusCode, message, responseBody }
}

export async function sendAdminPushNotifications(admin: SupabaseClient, payload: PushPayload, userId?: string): Promise<PushDeliverySummary> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject = process.env.VAPID_SUBJECT?.trim()
  if (!publicKey || !privateKey || !subject) {
    const missing = [!publicKey && 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', !privateKey && 'VAPID_PRIVATE_KEY', !subject && 'VAPID_SUBJECT'].filter(Boolean)
    const reason = `Missing VAPID settings: ${missing.join(', ')}.`
    console.error('[Taj Menna] Web Push skipped:', reason)
    return { configured: false, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, failures: [], reason }
  }

  let query = admin.from('push_subscriptions').select('endpoint,p256dh,auth')
  if (userId) query = query.eq('user_id', userId)
  const { data: subscriptions, error } = await query
  if (error) {
    console.error('[Taj Menna] Web Push skipped: could not load saved subscriptions:', error.message)
    return { configured: true, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, failures: [], reason: `Could not load saved subscriptions: ${error.message}` }
  }

  const savedSubscriptions = (subscriptions ?? []) as SavedSubscription[]
  if (savedSubscriptions.length === 0) {
    console.warn('[Taj Menna] Web Push skipped: no saved subscriptions were found.', userId ? { userId } : undefined)
    return { configured: true, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, failures: [], reason: 'No saved device subscriptions.' }
  }

  try {
    setVapidDetails(subject, publicKey, privateKey)
  } catch (error) {
    console.error('[Taj Menna] Web Push skipped: VAPID settings are invalid.', error)
    return { configured: false, attempted: 0, sent: 0, expiredRemoved: 0, failed: 0, failures: [], reason: error instanceof Error ? error.message : 'VAPID settings are invalid.' }
  }

  console.info('[Taj Menna] Web Push dispatch starting:', { subscriptionCount: savedSubscriptions.length, userId: userId ?? null })
  const outcomes = await Promise.all(savedSubscriptions.map(async (subscription) => {
    try {
      const response = await sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(payload))
      console.info('[Taj Menna] Web Push accepted by push service:', { endpointOrigin: new URL(subscription.endpoint).origin, statusCode: response.statusCode })
      return { result: 'sent' as const, statusCode: response.statusCode }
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
          const details = getPushErrorDetails(error)
          return { result: 'failed' as const, endpointOrigin, ...details, message: `${details.message}; expired subscription cleanup also failed: ${deleteError.message}` }
        }
        console.info('[Taj Menna] Removed expired Web Push subscription:', { endpointOrigin, statusCode })
        return { result: 'expired' as const }
      }

      const details = getPushErrorDetails(error)
      console.error('[Taj Menna] Web Push delivery failed:', { endpointOrigin, ...details })
      return { result: 'failed' as const, endpointOrigin, ...details }
    }
  }))

  const summary: PushDeliverySummary = {
    configured: true,
    attempted: outcomes.length,
    sent: outcomes.filter(outcome => outcome.result === 'sent').length,
    expiredRemoved: outcomes.filter(outcome => outcome.result === 'expired').length,
    failed: outcomes.filter(outcome => outcome.result === 'failed').length,
    failures: outcomes.flatMap(outcome => outcome.result === 'failed'
      ? [{ endpointOrigin: outcome.endpointOrigin, statusCode: outcome.statusCode, message: outcome.message, responseBody: outcome.responseBody }]
      : []),
  }
  console.info('[Taj Menna] Web Push delivery finished:', { ...summary, statusCodes: outcomes.flatMap(outcome => 'statusCode' in outcome ? [outcome.statusCode] : []) })
  return summary
}
