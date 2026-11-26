import { errorResponse, requireAdmin } from '@/lib/supabase/admin'
import { sendAdminPushNotifications } from '@/lib/supabase/push-delivery'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const { admin, adminUser } = await requireAdmin(request)
    const delivery = await sendAdminPushNotifications(admin, {
      title: 'Taj Menna test alert',
      body: 'Web Push is reaching this device, including when the site is closed.',
      url: '/admin',
      tag: `taj-menna-test-${Date.now()}`,
    }, adminUser.id)

    if (!delivery.configured) return Response.json({ error: delivery.reason, delivery }, { status: 503 })
    if (delivery.attempted === 0) return Response.json({ error: delivery.reason, delivery }, { status: 409 })
    if (delivery.sent === 0) return Response.json({ error: 'The test push could not be delivered to any saved device.', delivery }, { status: 502 })
    return Response.json({ ok: true, delivery })
  } catch (error) {
    return errorResponse(error)
  }
}
