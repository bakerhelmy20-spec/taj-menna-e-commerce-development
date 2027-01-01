import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

const MAX_RECEIPT_BYTES = 4 * 1024 * 1024
const MAX_REQUEST_BYTES = MAX_RECEIPT_BYTES + 64 * 1024
const RECEIPT_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

function hasValidImageSignature(bytes: Uint8Array, contentType: string) {
  if (contentType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (contentType === 'image/png') return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  if (contentType === 'image/webp') return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  return false
}

function isImgBBUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && (url.hostname === 'ibb.co' || url.hostname.endsWith('.ibb.co') || url.hostname === 'imgbb.com' || url.hostname.endsWith('.imgbb.com'))
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'This upload request is not allowed.' }, { status: 403 })
  }

  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: 'Choose an image that is 4 MB or smaller.' }, { status: 413 })
  }

  const apiKey = process.env.IMGBB_API_KEY?.trim()
  if (!apiKey) {
    console.error('[v0] ImgBB receipt upload is missing its server-side key.')
    return NextResponse.json({ error: 'Receipt uploads are temporarily unavailable.' }, { status: 503 })
  }

  let image: FormDataEntryValue | null
  try {
    image = (await request.formData()).get('image')
  } catch {
    return NextResponse.json({ error: 'Choose a valid image file.' }, { status: 400 })
  }

  if (!(image instanceof File)) {
    return NextResponse.json({ error: 'Choose an image file first.' }, { status: 400 })
  }

  const extension = RECEIPT_TYPES.get(image.type)
  if (!extension) {
    return NextResponse.json({ error: 'Use a JPG, PNG, or WEBP receipt image.' }, { status: 400 })
  }
  if (image.size === 0 || image.size > MAX_RECEIPT_BYTES) {
    return NextResponse.json({ error: 'Choose an image that is 4 MB or smaller.' }, { status: 413 })
  }

  const imageBytes = new Uint8Array(await image.arrayBuffer())
  if (!hasValidImageSignature(imageBytes, image.type)) {
    return NextResponse.json({ error: 'The selected file is not a valid image.' }, { status: 400 })
  }

  const uploadData = new FormData()
  uploadData.set('key', apiKey)
  uploadData.set('image', new Blob([imageBytes], { type: image.type }), `payment-receipt.${extension}`)

  try {
    const response = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      body: uploadData,
      signal: AbortSignal.timeout(25_000),
    })

    let result: { success?: boolean; data?: { url?: string } } | null = null
    try {
      result = await response.json() as { success?: boolean; data?: { url?: string } }
    } catch {
      return NextResponse.json({ error: 'The image service returned an invalid response.' }, { status: 502 })
    }

    const imageUrl = result?.data?.url
    if (!response.ok || !result?.success || !imageUrl || !isImgBBUrl(imageUrl)) {
      console.warn('[v0] ImgBB rejected a receipt upload:', response.status)
      return NextResponse.json({ error: 'The receipt could not be uploaded. Please try again.' }, { status: 502 })
    }

    return NextResponse.json({ data: { url: imageUrl } }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[v0] ImgBB receipt upload failed:', error instanceof Error ? error.name : 'unknown error')
    return NextResponse.json({ error: 'Could not reach the receipt image service. Please try again.' }, { status: 502 })
  }
}
