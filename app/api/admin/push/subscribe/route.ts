import { errorResponse, requireAdmin } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

type SubscriptionRequest = {
  endpoint?: unknown
  keys?: { p256dh?: unknown; auth?: unknown }
}

export async function POST(request: Request) {
  try {
    const { admin, adminUser } = await requireAdmin(request)
    if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
      || !process.env.VAPID_PRIVATE_KEY?.trim()
      || !process.env.VAPID_SUBJECT?.trim()) {
      return Response.json({ error: 'Device push notifications are not configured yet.' }, { status: 503 })
    }
    const subscription = await request.json() as SubscriptionRequest
    const endpoint = typeof subscription.endpoint === 'string' ? subscription.endpoint.trim() : ''
    const p256dh = typeof subscription.keys?.p256dh === 'string' ? subscription.keys.p256dh : ''
    const auth = typeof subscription.keys?.auth === 'string' ? subscription.keys.auth : ''
    if (!endpoint.startsWith('https://') || !p256dh || !auth) {
      return Response.json({ error: 'A valid browser push subscription is required.' }, { status: 400 })
    }

    const { error } = await admin.from('push_subscriptions').upsert({
      user_id: adminUser.id,
      endpoint,
      p256dh,
      auth,
      user_agent: request.headers.get('user-agent')?.slice(0, 1000) ?? '',
    }, { onConflict: 'endpoint' })
    if (error) throw error
    return Response.json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
