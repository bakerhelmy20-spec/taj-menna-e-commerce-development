import { NextResponse } from 'next/server'
import { errorResponse, requireRole } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const ALLOWED_EXTENSIONS = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif']])

function hasValidSignature(bytes: Uint8Array, type: string) {
  if (type === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (type === 'image/png') return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)
  if (type === 'image/webp') return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  if (type === 'image/gif') return bytes.length >= 6 && String.fromCharCode(...bytes.slice(0, 6)) === 'GIF89a'
  return false
}

export async function POST(request: Request) {
  try {
    await requireRole(request, ['admin', 'staff', 'cashier'])
    const apiKey = process.env.IMGBB_API_KEY?.trim()
    if (!apiKey) return NextResponse.json({ error: 'Image upload is not configured.' }, { status: 503 })

    const formData = await request.formData()
    const file = formData.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image file first.' }, { status: 400 })
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return NextResponse.json({ error: 'Use a JPG, PNG, WEBP, or GIF image.' }, { status: 400 })
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'Images must be 10 MB or smaller.' }, { status: 413 })
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (!hasValidSignature(bytes, file.type)) return NextResponse.json({ error: 'The selected file is not a valid image.' }, { status: 400 })
    const extension = ALLOWED_EXTENSIONS.get(file.type)
    if (!extension) return NextResponse.json({ error: 'Use a JPG, PNG, WEBP, or GIF image.' }, { status: 400 })

    const uploadData = new FormData()
    uploadData.append('key', apiKey)
    uploadData.append('image', new Blob([bytes], { type: file.type }), `admin-upload.${extension}`)

    const response = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: uploadData })
    const result = await response.json() as { success?: boolean; data?: { display_url?: string }; error?: { message?: string } }
    const imageUrl = result.data?.display_url
    if (!response.ok || !result.success || !imageUrl) {
      console.warn('[admin-image-upload] Image service rejected upload', { status: response.status, success: result.success })
      return NextResponse.json({ error: 'The image service rejected the upload.' }, { status: 502 })
    }
    return NextResponse.json({ url: imageUrl })
  } catch (error) {
    return errorResponse(error, 'admin-image-upload')
  }
}
