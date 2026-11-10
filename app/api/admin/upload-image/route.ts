import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const roleFromMetadata = user.user_metadata?.role
  let role = typeof roleFromMetadata === 'string' ? roleFromMetadata : ''
  if (!role) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    role = typeof profile?.role === 'string' ? profile.role : ''
  }
  if (user.email?.toLowerCase() !== 'admin@tajmenna.com' && role !== 'admin' && role !== 'staff') {
    return NextResponse.json({ error: 'Staff access required.' }, { status: 403 })
  }

  const apiKey = process.env.IMGBB_API_KEY || process.env.NEXT_PUBLIC_IMGBB_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'Image upload is not configured.' }, { status: 503 })

  const formData = await request.formData()
  const file = formData.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image file first.' }, { status: 400 })
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) return NextResponse.json({ error: 'Use a JPG, PNG, WEBP, or GIF image.' }, { status: 400 })
  if (file.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'Images must be 10 MB or smaller.' }, { status: 400 })

  const uploadData = new FormData()
  uploadData.append('key', apiKey)
  uploadData.append('image', file)

  try {
    const response = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: uploadData })
    const result = await response.json() as { success?: boolean; data?: { display_url?: string }; error?: { message?: string } }
    const imageUrl = result.data?.display_url
    if (!response.ok || !result.success || !imageUrl) {
      return NextResponse.json({ error: result.error?.message || 'The image service rejected the upload.' }, { status: 502 })
    }
    return NextResponse.json({ url: imageUrl })
  } catch (error) {
    console.error('[Taj Menna] ImgBB upload failed:', error)
    return NextResponse.json({ error: 'Could not reach the image service.' }, { status: 502 })
  }
}
