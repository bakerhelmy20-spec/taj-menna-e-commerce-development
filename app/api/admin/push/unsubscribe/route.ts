import { errorResponse, requireAdmin } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const { admin, adminUser } = await requireAdmin(request)
    const body = await request.json() as { endpoint?: unknown }
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : ''
    if (!endpoint.startsWith('https://')) return Response.json({ error: 'A valid browser push endpoint is required.' }, { status: 400 })
    const { error } = await admin.from('push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', adminUser.id)
    if (error) throw error
    return Response.json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
