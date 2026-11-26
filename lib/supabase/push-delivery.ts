import 'server-only'

import { sendNotification, setVapidDetails } from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'

type PushPayload = { title: string; body: string; url: string; tag: string }

type SavedSubscription = { endpoint: string; p256dh: string; auth: string }

export async function sendAdminPushNotifications(admin: SupabaseClient, payload: PushPayload) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject = process.env.VAPID_SUBJECT?.trim()
  if (!publicKey || !privateKey || !subject) {
    console.info('[Taj Menna] Web Push is not configured; saved admin notifications remain available in the dashboard.')
    return
  }

  const { data: subscriptions, error } = await admin
    .from('push_subscriptions')
    .select('endpoint,p256dh,auth')
  if (error) {
    console.error('[Taj Menna] Could not load saved Web Push subscriptions:', error.message)
    return
  }

  try {
    setVapidDetails(subject, publicKey, privateKey)
  } catch (error) {
    console.error('[Taj Menna] Web Push VAPID settings are invalid; delivery skipped:', error)
    return
  }
  await Promise.all((subscriptions ?? []).map(async (subscription: SavedSubscription) => {
    try {
      await sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, JSON.stringify(payload))
    } catch (error) {
      const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
        ? Number((error as { statusCode: unknown }).statusCode)
        : 0
      if (statusCode === 404 || statusCode === 410) {
        const { error: deleteError } = await admin.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
        if (deleteError) console.error('[Taj Menna] Could not remove expired Web Push subscription:', deleteError.message)
        return
      }
      console.error('[Taj Menna] Web Push delivery failed:', statusCode || error)
    }
  }))
}
