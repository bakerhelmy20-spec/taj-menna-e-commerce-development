'use client'

import { useMemo, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { Check, Eye, EyeOff, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { getImageUrl } from '@/lib/image-url'
import { useLanguage } from '@/components/language-provider'

export type ReviewStats = { average: number; count: number }
export type ReviewStatsMap = Record<number, ReviewStats>

type PublicReview = { id: string; customer_name: string; rating: number; comment: string; created_at: string }
type AdminReview = PublicReview & {
  product_id: number
  is_approved: boolean
  product?: { name?: string | null; title?: string | null; image_url?: string | null } | null
}

const STATS_KEY = 'review-stats'
const reviewsKey = (productId: number) => `product-reviews-${productId}`
const ADMIN_KEY = 'admin-reviews'
const REVIEW_SUBMITTED_MESSAGE = 'Thank you for your review! It will appear after admin approval.'

async function fetchReviewStats(): Promise<ReviewStatsMap> {
  const { data, error } = await supabase.from('reviews').select('product_id, rating').eq('is_approved', true)
  if (error) {
    console.warn('[v0] Review stats load failed:', error)
    return {}
  }
  const totals: Record<number, { sum: number; count: number }> = {}
  for (const row of data ?? []) {
    const id = Number(row.product_id)
    const entry = totals[id] ?? { sum: 0, count: 0 }
    entry.sum += Number(row.rating)
    entry.count += 1
    totals[id] = entry
  }
  return Object.fromEntries(Object.entries(totals).map(([id, { sum, count }]) => [id, { average: Math.round((sum / count) * 10) / 10, count }]))
}

export function useReviewStats() {
  const { data } = useSWR<ReviewStatsMap>(STATS_KEY, fetchReviewStats, { revalidateOnFocus: false, shouldRetryOnError: false })
  return data ?? {}
}

function StarRow({ value, size = 13 }: { value: number; size?: number }) {
  return (
    <span className="stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} fill={i <= Math.round(value) ? 'currentColor' : 'none'} />)}
    </span>
  )
}

export function RatingSummary({ stats, size = 12 }: { stats?: ReviewStats; size?: number }) {
  const { isArabic } = useLanguage()
  if (!stats || stats.count === 0) {
    return <span className="rating-summary empty"><StarRow value={0} size={size} /><span className="rating">{isArabic ? 'لا توجد تقييمات' : 'No reviews yet'}</span></span>
  }
  const label = isArabic ? `${stats.average} من 5 نجوم، ${stats.count} تقييم` : `${stats.average} out of 5 stars, ${stats.count} ${stats.count === 1 ? 'review' : 'reviews'}`
  return (
    <span className="rating-summary" role="img" aria-label={label}>
      <StarRow value={stats.average} size={size} />
      <span className="rating" aria-hidden="true">{stats.average.toFixed(1)} ({stats.count})</span>
    </span>
  )
}

function StarPicker({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const [hover, setHover] = useState(0)
  const active = hover || value
  return (
    <div className="star-picker" role="radiogroup" aria-label={label} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} / 5`}
          className={i <= active ? 'on' : ''}
          onMouseEnter={() => setHover(i)}
          onFocus={() => setHover(i)}
          onBlur={() => setHover(0)}
          onClick={() => onChange(i)}
        >
          <Star size={24} fill={i <= active ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  )
}

function formatDate(value: string, isArabic: boolean) {
  return new Date(value).toLocaleDateString(isArabic ? 'ar-EG' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function ProductReviews({ productId, productName, productCategory }: { productId: number; productName?: string; productCategory?: string }) {
  const { isArabic } = useLanguage()
  const stats = useReviewStats()[productId]
  const { data: reviews, error, isLoading } = useSWR<PublicReview[]>(
    reviewsKey(productId),
    async () => {
      const { data, error: queryError } = await supabase
        .from('reviews')
        .select('id, customer_name, rating, comment, created_at')
        .eq('product_id', productId)
        .eq('is_approved', true)
        .order('created_at', { ascending: false })
      if (queryError) {
        console.warn('[v0] Product reviews load failed:', queryError)
        return []
      }
      return (data ?? []) as PublicReview[]
    },
    { revalidateOnFocus: false },
  )

  const [name, setName] = useState('')
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting) return
    const customerName = name.trim()
    if (!customerName) { toast.warning(isArabic ? 'برجاء إدخال الاسم' : 'Please enter your name'); return }
    if (rating < 1 || rating > 5) { toast.warning(isArabic ? 'برجاء اختيار التقييم بالنجوم' : 'Please choose a star rating'); return }
    setSubmitting(true)
    const reviewId = crypto.randomUUID()
    const { error: insertError } = await supabase.from('reviews').insert({ id: reviewId, product_id: productId, customer_name: customerName, rating, comment: comment.trim() })
    setSubmitting(false)
    if (insertError) {
      console.error('[v0] Review submit failed:', insertError.message)
      toast.error(isArabic ? 'تعذر إرسال التقييم، حاولي مرة أخرى' : 'Could not submit your review. Please try again.')
      return
    }
    await fetch('/api/notifications/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'new_review', id: reviewId }) }).catch(error => console.error('[Taj Menna] Review notification request failed:', error))
    toast.success(isArabic ? 'شكراً لتقييمك! سيتم عرضه بعد مراجعة الإدارة' : REVIEW_SUBMITTED_MESSAGE, { duration: 5000 })
    setName(''); setRating(0); setComment(''); setShowForm(false); setSubmitted(true)
  }

  const approved = reviews ?? []

  return (
    <section className="reviews-section" aria-labelledby={`reviews-title-${productId}`} dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="reviews-head">
        <div>
          <span className="eyebrow">{isArabic ? 'آراء العميلات' : 'CUSTOMER REVIEWS'}</span>
          <h3 id={`reviews-title-${productId}`}>{isArabic ? 'التقييمات' : 'Reviews'}</h3>

      <div className="review-rating-summary" aria-label={isArabic ? 'ملخص التقييمات' : 'Review rating summary'}>
        <strong>{stats?.count ? stats.average.toFixed(1) : '—'}</strong>
        <StarRow value={stats?.average ?? 0} size={15} />
        <span>{stats?.count ?? 0} {isArabic ? 'تقييم' : (stats?.count === 1 ? 'review' : 'reviews')}</span>
      </div>
        </div>
        {!showForm && (
          <button type="button" className="outline-button" onClick={() => { setShowForm(true); setSubmitted(false) }}>
            {isArabic ? 'اكتبي تقييماً' : 'Write a Review'}
          </button>
        )}
      </div>

      {submitted && !showForm && <p className="review-note" role="status"><Check size={14} /> {isArabic ? 'شكراً لتقييمك! سيتم عرضه بعد مراجعة الإدارة' : REVIEW_SUBMITTED_MESSAGE}</p>}

      {showForm && (
        <form className="review-form" onSubmit={submit} noValidate>
          <label>
            <span className="form-section-label">{isArabic ? 'الاسم' : 'Name'}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required />
          </label>
          <div>
            <span className="form-section-label">{isArabic ? 'التقييم' : 'Rating'}</span>
            <StarPicker value={rating} onChange={setRating} label={isArabic ? 'التقييم بالنجوم' : 'Star rating'} />
          </div>
          <label>
            <span className="form-section-label">{isArabic ? 'التعليق' : 'Comment'}</span>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} />
          </label>
          <div className="review-form-actions">
            <button type="submit" className="dark-button" disabled={submitting}>{submitting ? (isArabic ? 'جاري الإرسال...' : 'Submitting...') : (isArabic ? 'إرسال التقييم' : 'Submit review')}</button>
            <button type="button" className="text-button" onClick={() => setShowForm(false)}>{isArabic ? 'إلغاء' : 'Cancel'}</button>
          </div>
        </form>
      )}




      <ul className="review-list">
        {isLoading && <li className="review-empty" role="status">{isArabic ? 'جاري التحميل...' : 'Loading reviews...'}</li>}
        {!isLoading && error && <li className="review-empty">{isArabic ? 'تعذر تحميل التقييمات حالياً' : 'Reviews are unavailable right now.'}</li>}
        {!isLoading && !error && approved.length === 0 && <li className="review-empty">{isArabic ? 'كوني أول من تقيّم هذا المنتج' : 'Be the first to review this product.'}</li>}
        {approved.map((review) => (
          <li key={review.id} className="review-item">
            <div className="review-item-head">
              <strong>{review.customer_name}</strong>
              <time dateTime={review.created_at}>{formatDate(review.created_at, isArabic)}</time>
            </div>
            <span role="img" aria-label={isArabic ? `${review.rating} من 5 نجوم` : `${review.rating} out of 5 stars`}><StarRow value={review.rating} size={13} /></span>
            {(productName || productCategory) && <small className="review-product-context">{[productName, productCategory].filter(Boolean).join(' · ')}</small>}
            {review.comment && <p>{review.comment}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}

type AdminFilter = 'pending' | 'approved'

export function AdminReviews({ isArabic }: { isArabic: boolean }) {
  const { mutate } = useSWRConfig()
  const [filter, setFilter] = useState<AdminFilter>('pending')
  const [busyId, setBusyId] = useState<string | null>(null)
  const { data, error, isLoading, mutate: reload } = useSWR<AdminReview[]>(
    ADMIN_KEY,
    async () => {
      const [{ data: rows, error: queryError }, { data: products, error: productsError }] = await Promise.all([
        supabase
          .from('reviews')
          .select('id, product_id, customer_name, rating, comment, is_approved, created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('products')
          .select('id, name, title, image_url'),
      ])
      if (queryError) throw queryError
      if (productsError) console.warn('[v0] Review product details load failed:', productsError.message)
      const productById = new Map((products ?? []).map((product: { id: number | string }) => [Number(product.id), product]))
      return (rows ?? []).map((review: AdminReview) => ({ ...review, product: productById.get(Number(review.product_id)) ?? null })) as AdminReview[]
    },
    { revalidateOnFocus: true },
  )

  const reviews = data ?? []
  const pendingCount = reviews.filter((r) => !r.is_approved).length
  const visible = useMemo(() => reviews.filter((r) => (filter === 'pending' ? !r.is_approved : r.is_approved)), [reviews, filter])
  const productTitle = (review: AdminReview) => review.product?.name || review.product?.title || `#${review.product_id}`
  const productImage = (review: AdminReview) => getImageUrl(review.product)

  const refreshStorefront = (productId: number) => Promise.all([mutate(STATS_KEY), mutate(reviewsKey(productId))])

  const toggleApproval = async (review: AdminReview) => {
    const nextApproved = !review.is_approved
    setBusyId(review.id)
    const { error: updateError } = await supabase.from('reviews').update({ is_approved: nextApproved }).eq('id', review.id)
    setBusyId(null)
    if (updateError) {
      console.error('[v0] Review status update failed:', updateError.message)
      toast.error(isArabic ? 'تعذر تحديث حالة التقييم' : 'Could not update the review status.')
      return
    }
    await reload()
    await refreshStorefront(review.product_id)
    toast.success(nextApproved ? (isArabic ? 'تمت الموافقة على التقييم' : 'Review approved') : (isArabic ? 'تم إخفاء التقييم' : 'Review hidden'))
  }

  const remove = async (review: AdminReview) => {
    if (!window.confirm(isArabic ? 'هل تريد حذف هذا التقييم نهائياً؟' : 'Delete this review? This cannot be undone.')) return
    setBusyId(review.id)
    const { error: deleteError } = await supabase.from('reviews').delete().eq('id', review.id)
    setBusyId(null)
    if (deleteError) { console.error('[v0] Review delete failed:', deleteError.message); toast.error(isArabic ? 'تعذر حذف التقييم' : 'Could not delete the review.'); return }
    await reload()
    await refreshStorefront(review.product_id)
    toast.success(isArabic ? 'تم حذف التقييم' : 'Review deleted')
  }

  return (
    <div className="admin-card reviews-admin">
      <div className="card-head">
        <div><span className="eyebrow">MODERATION</span><h2>Reviews management</h2></div>
        <div className="review-filter" role="tablist" aria-label="Review status">
          <button type="button" role="tab" aria-selected={filter === 'pending'} className={filter === 'pending' ? 'active' : ''} onClick={() => setFilter('pending')}>Pending ({pendingCount})</button>
          <button type="button" role="tab" aria-selected={filter === 'approved'} className={filter === 'approved' ? 'active' : ''} onClick={() => setFilter('approved')}>Approved ({reviews.length - pendingCount})</button>
        </div>
      </div>
      {error ? (
        <p className="empty-table" role="alert">Could not load reviews right now. Please try again.</p>
      ) : isLoading ? (
        <p className="empty-table" role="status">Loading reviews...</p>
      ) : visible.length === 0 ? (
        <p className="empty-table">{filter === 'pending' ? 'No pending reviews. You are all caught up.' : 'No approved reviews yet.'}</p>
      ) : (
        <ul className="admin-review-list">
          {visible.map((review) => (
            <li key={review.id} className="admin-review-item">
              <div className="admin-review-body">
                <div className="admin-review-heading">
                  {productImage(review) ? <img src={productImage(review)} alt={productTitle(review)} className="admin-review-product-image" loading="lazy" decoding="async" width={56} height={56} /> : <span className="admin-review-product-image missing-product-image" role="img" aria-label={`${productTitle(review)} unavailable`} />}
                  <div className="admin-review-heading-content">
                    <div className="admin-review-meta">
                      <strong>{review.customer_name}</strong>
                      <StarRow value={review.rating} size={13} />
                      <span className="rating">{review.rating}/5</span>
                    </div>
                    <div className="admin-review-product">
                      <span className="product-category">{productTitle(review)} · {new Date(review.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
                <p>{review.comment || <em>No comment</em>}</p>
              </div>
              <div className="product-row-actions">
                <button
                  type="button"
                  className={`table-action ${review.is_approved ? 'hide' : 'approve'}`}
                  disabled={busyId === review.id}
                  onClick={() => void toggleApproval(review)}
                  title={review.is_approved ? 'Hide' : 'Approve'}
                  aria-label={`${review.is_approved ? 'Hide' : 'Approve'} review by ${review.customer_name}`}
                >
                  {review.is_approved ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button type="button" className="table-action delete" disabled={busyId === review.id} onClick={() => void remove(review)} title="Delete" aria-label={`Delete review by ${review.customer_name}`}><Trash2 size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
