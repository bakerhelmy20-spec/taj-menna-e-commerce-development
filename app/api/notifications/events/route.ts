import { errorResponse, requireAdmin } from '@/lib/supabase/admin'
import { sendAdminPushNotifications, type PushDeliverySummary } from '@/lib/supabase/push-delivery'

export const runtime = 'nodejs'

type NotificationEvent = 'new_order' | 'new_review' | 'new_customer' | 'low_stock'

function parseType(value: unknown): NotificationEvent | null {
  return value === 'new_order' || value === 'new_review' || value === 'new_customer' || value === 'low_stock' ? value : null
}

type NotificationInsertResult = { inserted: boolean; reason?: string; delivery?: PushDeliverySummary }

async function insertOnce(admin: Awaited<ReturnType<typeof requireAdmin>>['admin'], type: NotificationEvent, entityKey: string, title: string, message: string, link: string, unreadOnly = false): Promise<NotificationInsertResult> {
  let query = admin.from('notifications').select('id').contains('metadata', { entity_key: entityKey }).eq('type', type).limit(1)
  if (unreadOnly) query = query.eq('is_read', false)
  const { data, error } = await query
  if (error) throw error
  if (data?.length) return { inserted: false, reason: 'Notification already exists.' }
  const { data: inserted, error: insertError } = await admin.from('notifications').insert({
    type,
    title,
    message,
    link,
    metadata: { entity_key: entityKey },
    is_read: false,
  }).select('id').single()
  if (insertError) throw insertError
  const delivery = await sendAdminPushNotifications(admin, { title, body: message, url: link, tag: `taj-menna-${inserted.id}` })
  console.info('[Taj Menna] Admin notification push dispatch complete:', { type, notificationId: inserted.id, ...delivery })
  return { inserted: true, delivery }
}

export async function POST(request: Request) {
  try {
    const { admin: authorizedAdmin } = await requireAdmin(request)
    const body = await request.json() as { type?: unknown; id?: unknown; order_number?: unknown }
    const type = parseType(body.type)
    if (!type) return Response.json({ error: 'Unsupported notification event.' }, { status: 400 })

    if (type === 'low_stock') {
      const productId = typeof body.id === 'string' || typeof body.id === 'number' ? String(body.id) : ''
      if (!productId) return Response.json({ error: 'Product id is required.' }, { status: 400 })
      const { data: product, error } = await authorizedAdmin.from('products').select('id,title,name,stock').eq('id', productId).maybeSingle()
      if (error) throw error
      if (!product || Number(product.stock) > 2) return Response.json({ ok: true, skipped: true })
      const name = typeof product.title === 'string' ? product.title : typeof product.name === 'string' ? product.name : 'A product'
      const notification = await insertOnce(authorizedAdmin, type, `product:${productId}`, 'Low stock alert', `${name} has ${product.stock} units remaining.`, '/admin/products', true)
      return Response.json({ ok: true, notification })
    }

    const admin = authorizedAdmin
    let notification: NotificationInsertResult
    if (type === 'new_order') {
      const orderNumber = typeof body.order_number === 'string' ? body.order_number.trim() : ''
      if (!orderNumber) return Response.json({ error: 'Order number is required.' }, { status: 400 })
      const { data: order, error } = await admin.from('orders').select('id,order_number,customer_name').eq('order_number', orderNumber).maybeSingle()
      if (error) throw error
      if (!order) return Response.json({ error: 'Order not found.' }, { status: 404 })
      const customer = typeof order.customer_name === 'string' ? order.customer_name : 'A customer'
      notification = await insertOnce(admin, type, `order:${order.id}`, 'New order received', `${customer} placed order ${order.order_number}.`, '/admin/orders')
    } else if (type === 'new_review') {
      const reviewId = typeof body.id === 'string' ? body.id : ''
      if (!reviewId) return Response.json({ error: 'Review id is required.' }, { status: 400 })
      const { data: review, error } = await admin.from('reviews').select('id,customer_name').eq('id', reviewId).maybeSingle()
      if (error) throw error
      if (!review) return Response.json({ error: 'Review not found.' }, { status: 404 })
      const customer = typeof review.customer_name === 'string' ? review.customer_name : 'A customer'
      notification = await insertOnce(admin, type, `review:${review.id}`, 'New customer review', `${customer} submitted a product review.`, '/admin/reviews')
    } else {
      const userId = typeof body.id === 'string' ? body.id : ''
      if (!userId) return Response.json({ error: 'Customer id is required.' }, { status: 400 })
      const { data, error } = await admin.auth.admin.getUserById(userId)
      if (error) throw error
      const user = data.user
      if (!user) return Response.json({ error: 'Customer account not found.' }, { status: 404 })
      if (Date.now() - new Date(user.created_at).getTime() > 15 * 60 * 1000) return Response.json({ ok: true, skipped: true })
      const customer = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : user.email || 'A customer'
      notification = await insertOnce(admin, type, `customer:${user.id}`, 'New customer account', `${customer} created an account.`, '/admin/customers')
    }

    return Response.json({ ok: true, notification })
  } catch (error) {
    return errorResponse(error)
  }
}
