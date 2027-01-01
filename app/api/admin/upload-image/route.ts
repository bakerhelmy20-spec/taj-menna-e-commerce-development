import { NextResponse } from 'next/server'
import { errorResponse, requireRole } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export async function POST(request: Request) {
  try {
    await requireRole(request, ['admin', 'staff', 'cashier'])
    const apiKey = process.env.IMGBB_API_KEY?.trim()
    if (!apiKey) return NextResponse.json({ error: 'Image upload is not configured.' }, { status: 503 })

    const formData = await request.formData()
    const file = formData.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image file first.' }, { status: 400 })
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return NextResponse.json({ error: 'Use a JPG, PNG, WEBP, or GIF image.' }, { status: 400 })
    if (file.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'Images must be 10 MB or smaller.' }, { status: 413 })

    const uploadData = new FormData()
    uploadData.append('key', apiKey)
    uploadData.append('image', file)

    const response = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: uploadData })
    const result = await response.json() as { success?: boolean; data?: { display_url?: string }; error?: { message?: string } }
    const imageUrl = result.data?.display_url
    if (!response.ok || !result.success || !imageUrl) {
      return NextResponse.json({ error: result.error?.message || 'The image service rejected the upload.' }, { status: 502 })
    }
    return NextResponse.json({ url: imageUrl })
  } catch (error) {
    return errorResponse(error, 'admin-image-upload')
  }
}
