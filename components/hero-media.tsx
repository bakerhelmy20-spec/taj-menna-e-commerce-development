'use client'

import { FormEvent, useEffect, useState } from 'react'
import { Check, ImagePlus, Trash2, Video } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type HeroMediaItem = { id: string; title: string | null; media_type: 'image' | 'video'; media_url: string; storage_path: string | null; is_active: boolean; display_order: number }
const BUCKET = 'store-media'
const MAX_BYTES = 50 * 1024 * 1024

export function HeroMediaManager({ isArabic, onNotify }: { isArabic: boolean; onNotify: (message: string) => void }) {
  const [items, setItems] = useState<HeroMediaItem[]>([])
  const [title, setTitle] = useState('')
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = async () => { if (!supabase) return; const { data, error } = await supabase.from('hero_media').select('id,title,media_type,media_url,storage_path,is_active,display_order').order('display_order').order('created_at', { ascending: false }); if (error) setError(isArabic ? 'تعذر تحميل وسائط الدعاية.' : 'Could not load hero media.'); else setItems((data ?? []) as HeroMediaItem[]) }
  useEffect(() => { void load() }, [])
  const add = async (event: FormEvent) => { event.preventDefault(); if (!supabase) return; setError(''); if (!file && !url.trim()) return setError(isArabic ? 'اختاري ملفاً أو أدخلي رابطاً.' : 'Choose a file or enter a URL.'); if (file && file.size > MAX_BYTES) return setError(isArabic ? 'الملف أكبر من 50 ميجابايت.' : 'Files must be smaller than 50 MB.'); setBusy(true); let mediaUrl = url.trim(); let storagePath: string | null = null; if (file) { storagePath = `hero/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`; const upload = await supabase.storage.from(BUCKET).upload(storagePath, file, { contentType: file.type, upsert: false }); if (upload.error) { setBusy(false); return setError(isArabic ? 'تعذر رفع الملف.' : 'File upload failed.'); } mediaUrl = supabase.storage.from(BUCKET).getPublicUrl(storagePath).data.publicUrl } const { error: insertError } = await supabase.from('hero_media').insert({ title: title.trim() || null, media_type: mediaType, media_url: mediaUrl, storage_path: storagePath, display_order: items.length }); setBusy(false); if (insertError) return setError(isArabic ? 'تعذر حفظ الوسائط.' : 'Could not save media.'); setTitle(''); setUrl(''); setFile(null); const input = document.getElementById('hero-media-file') as HTMLInputElement | null; if (input) input.value = ''; onNotify(isArabic ? 'تمت إضافة الوسائط' : 'Media added'); await load() }
  const toggle = async (item: HeroMediaItem) => { if (!supabase) return; const { error } = await supabase.from('hero_media').update({ is_active: !item.is_active }).eq('id', item.id); if (!error) await load() }
  const remove = async (item: HeroMediaItem) => { if (!supabase) return; const { error } = await supabase.from('hero_media').delete().eq('id', item.id); if (error) return setError(isArabic ? 'تعذر حذف الوسائط.' : 'Could not delete media.'); if (item.storage_path) await supabase.storage.from(BUCKET).remove([item.storage_path]); await load() }
  return <section className="settings-card hero-media-manager" dir={isArabic ? 'rtl' : 'ltr'}><div className="settings-card-head"><div><span className="eyebrow">TAJ MENNA / HERO MEDIA</span><h2>الدعاية والاعلان <small>(Hero Media)</small></h2><p>{isArabic ? 'أضيفي صوراً وفيديوهات تظهر في القسم الترويجي بالصفحة الرئيسية.' : 'Manage promotional images and videos shown on the homepage.'}</p></div><ImagePlus size={24}/></div><form className="hero-media-form" onSubmit={add}><label><span>{isArabic ? 'العنوان (اختياري)' : 'Title (optional)'}</span><input value={title} onChange={e => setTitle(e.target.value)} /></label><label><span>{isArabic ? 'نوع الوسائط' : 'Media Type'}</span><select value={mediaType} onChange={e => setMediaType(e.target.value as 'image' | 'video')}><option value="image">Image / صورة</option><option value="video">Video / فيديو</option></select></label><label><span>{isArabic ? 'رفع ملف' : 'Upload file'}</span><input id="hero-media-file" type="file" accept={mediaType === 'image' ? 'image/*' : 'video/*'} onChange={e => { setFile(e.target.files?.[0] ?? null); setUrl('') }} /></label><label><span>{isArabic ? 'أو رابط الوسائط' : 'Or media URL'}</span><input type="url" placeholder="https://..." value={url} onChange={e => { setUrl(e.target.value); setFile(null) }} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="dark-button" disabled={busy}>{busy ? (isArabic ? 'جارٍ الحفظ...' : 'Saving...') : <><Check size={15}/>{isArabic ? 'إضافة وسائط' : 'Add Media'}</>}</button></form><div className="hero-media-grid">{items.map(item => <article className={`hero-media-item ${!item.is_active ? 'inactive' : ''}`} key={item.id}>{item.media_type === 'video' ? <video src={item.media_url} muted loop playsInline controls /> : <img src={item.media_url} alt={item.title || 'Hero media'} /> }<div><strong>{item.title || (item.media_type === 'video' ? 'Video' : 'Image')}</strong><span>{item.is_active ? (isArabic ? 'نشطة' : 'Active') : (isArabic ? 'متوقفة' : 'Inactive')}</span></div><div className="hero-media-actions"><button type="button" onClick={() => void toggle(item)}>{item.is_active ? (isArabic ? 'تعطيل' : 'Deactivate') : (isArabic ? 'تفعيل' : 'Activate')}</button><button type="button" onClick={() => void remove(item)} aria-label={isArabic ? 'حذف الوسائط' : 'Delete media'}><Trash2 size={15}/></button></div></article>)}</div></section>
}

export function HeroMediaDisplay() {
  const [items, setItems] = useState<HeroMediaItem[]>([])
  useEffect(() => { if (!supabase) return; void supabase.from('hero_media').select('id,title,media_type,media_url,storage_path,is_active,display_order').eq('is_active', true).order('display_order').then((result: { data: unknown }) => setItems((result.data ?? []) as HeroMediaItem[])) }, [])
  if (!items.length) return null
  return <div className="hero-media-display" aria-label="Promotional media">{items.map(item => item.media_type === 'video' ? <video key={item.id} src={item.media_url} autoPlay muted loop playsInline aria-label={item.title || 'Promotional video'} /> : <img key={item.id} src={item.media_url} alt={item.title || 'Promotional image'} />)}</div>
}
