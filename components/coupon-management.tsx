'use client'

import { useState } from 'react'
import { useLanguage } from '@/components/language-provider'
import { CalendarClock, Hash, ListFilter, Plus, ShoppingBag, TicketPercent, ToggleLeft, ToggleRight, Trash2, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { SupabaseClient } from '@supabase/supabase-js'

type Coupon = { id: string; code: string; discount_type: 'percentage' | 'fixed' | 'free_shipping'; discount_value: number; min_order_amount: number; max_uses: number | null; uses_count: number; expires_at: string | null; is_active: boolean }

export function CouponManagement({ money, onNotify }: { money: (amount: number) => string; onNotify: (message: string) => void }) {
  const { isArabic } = useLanguage()
  const text = (arabic: string, english: string) => isArabic ? arabic : english
  const supabase = createClient()
  const [coupons, setCoupons] = useState<Coupon[]>([])
  const [loaded, setLoaded] = useState(false)
  const [form, setForm] = useState({ code: '', type: 'percentage' as Coupon['discount_type'], value: '', minimum: '', maxUses: '', expires: '' })
  const load = async () => { if (!supabase) { setLoaded(true); return }; try { const { data, error } = await supabase.from('coupons').select('id,code,discount_type,discount_value,min_order_amount,max_uses,uses_count,expires_at,is_active').order('created_at', { ascending: false }); if (error) { console.warn('[v0] Coupon load failed:', error); setCoupons([]); onNotify(text('تعذر تحميل الكوبونات.', 'Could not load coupons.')); return }; setCoupons((data ?? []) as Coupon[]); } catch (error) { console.warn('[v0] Coupon fetch failed:', error); setCoupons([]); onNotify(text('تعذر تحميل الكوبونات.', 'Could not load coupons.')); } finally { setLoaded(true) } }
  if (!loaded) void load()
  const create = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase) return; const code = form.code.trim().toUpperCase(); const value = Number(form.value || 0); if (!/^[A-Z0-9_-]{3,40}$/.test(code) || value < 0 || (form.type === 'percentage' && value > 100)) { onNotify(text('أدخل كودًا وقيمة خصم صحيحة.', 'Enter a valid code and discount.')); return }; const { data, error } = await supabase.from('coupons').insert({ code, discount_type: form.type, discount_value: form.type === 'free_shipping' ? 0 : value, min_order_amount: Number(form.minimum || 0), max_uses: form.maxUses ? Number(form.maxUses) : null, expires_at: form.expires ? new Date(form.expires).toISOString() : null, is_active: true }).select('id,code,discount_type,discount_value,min_order_amount,max_uses,uses_count,expires_at,is_active').single(); if (error) { onNotify(error.code === '23505' ? text('كود الكوبون موجود بالفعل.', 'That coupon code already exists.') : text('تعذر إنشاء الكوبون.', 'Could not create coupon.')); return }; setCoupons(current => [data as Coupon, ...current]); setForm({ code: '', type: 'percentage', value: '', minimum: '', maxUses: '', expires: '' }); onNotify(text('تم إنشاء الكوبون.', 'Coupon created.')); }
  const toggle = async (coupon: Coupon) => { if (!supabase) return; const { error } = await supabase.from('coupons').update({ is_active: !coupon.is_active }).eq('id', coupon.id); if (error) { onNotify(text('تعذر تحديث الكوبون.', 'Could not update coupon.')); return }; setCoupons(current => current.map(item => item.id === coupon.id ? { ...item, is_active: !item.is_active } : item)); }
  const remove = async (coupon: Coupon) => { if (!supabase || !window.confirm(text(`حذف ${coupon.code}؟`, `Delete ${coupon.code}?`))) return; const { error } = await supabase.from('coupons').delete().eq('id', coupon.id); if (error) { onNotify(text('تعذر حذف الكوبون.', 'Could not delete coupon.')); return }; setCoupons(current => current.filter(item => item.id !== coupon.id)); onNotify(text('تم حذف الكوبون.', 'Coupon deleted.')); }
  return <div className="admin-card coupon-manager"><div className="admin-card-head"><div><span className="eyebrow">TAJ MENNA / PROMOTIONS</span><h2>Coupons</h2></div><span className="admin-count">{coupons.length}</span></div><form className="coupon-form" onSubmit={create} dir={isArabic ? 'rtl' : 'ltr'}>
  <div className="coupon-form-intro"><div className="coupon-form-icon"><TicketPercent aria-hidden="true" /></div><div><h3>{text('إنشاء كوبون خصم', 'Create a discount coupon')}</h3><p>{text('أضف عرضًا جديدًا وخصّص شروط استخدامه.', 'Add a new offer and set its conditions.')}</p></div></div>
  <div className="coupon-fields">
    <label><span><Hash aria-hidden="true" />{text('كود الخصم', 'Coupon code')}</span><input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="AUTUMN15" dir="ltr" /><small>{text('أحرف إنجليزية وأرقام فقط', 'Letters and numbers only')}</small></label>
    <label><span><ListFilter aria-hidden="true" />{text('نوع الخصم', 'Discount type')}</span><select value={form.type} onChange={e => setForm({ ...form, type: e.target.value as Coupon['discount_type'] })}><option value="percentage">{text('نسبة مئوية', 'Percentage')}</option><option value="fixed">{text('مبلغ ثابت', 'Fixed amount')}</option><option value="free_shipping">{text('شحن مجاني', 'Free shipping')}</option></select><small>{text('اختر طريقة تطبيق العرض', 'Choose how the offer applies')}</small></label>
    <label><span><TicketPercent aria-hidden="true" />{text('قيمة الخصم', 'Discount value')}</span><input type="number" min="0" step="0.01" disabled={form.type === 'free_shipping'} value={form.value} onChange={e => setForm({ ...form, value: e.target.value })} placeholder="15" dir="ltr" /><small>{text('النسبة أو المبلغ بالجنيه المصري', 'Percentage or amount in EGP')}</small></label>
    <label><span><ShoppingBag aria-hidden="true" />{text('الحد الأدنى للطلب', 'Minimum order')}</span><input type="number" min="0" step="0.01" value={form.minimum} onChange={e => setForm({ ...form, minimum: e.target.value })} placeholder="0" dir="ltr" /><small>{text('اتركه 0 لتطبيق الكوبون على أي طلب', 'Set to 0 to apply to any order')}</small></label>
    <label><span><Users aria-hidden="true" />{text('أقصى عدد مرات استخدام', 'Maximum uses')}</span><input type="number" min="1" step="1" value={form.maxUses} onChange={e => setForm({ ...form, maxUses: e.target.value })} placeholder={text('غير محدود', 'Unlimited')} /><small>{text('اتركه فارغًا لاستخدام غير محدود', 'Leave blank for unlimited uses')}</small></label>
    <label><span><CalendarClock aria-hidden="true" />{text('تاريخ الانتهاء', 'Expiration date')}</span><input type="datetime-local" value={form.expires} onChange={e => setForm({ ...form, expires: e.target.value })} /><small>{text('اختياري — لا ينتهي الكوبون بدونه', 'Optional — leave blank for no expiration')}</small></label>
  </div>
  <button className="dark-button coupon-submit" type="submit"><Plus aria-hidden="true" /><span>{text('إضافة الكوبون', 'Add coupon')}</span><span className="coupon-submit-spinner" aria-hidden="true" /></button>
</form><div className="coupon-list" dir={isArabic ? 'rtl' : 'ltr'} aria-label="Coupon list">
  {coupons.length === 0 ? <p className="coupon-empty">No coupons created yet</p> : coupons.map(coupon => <article className="coupon-item" key={coupon.id}>
    <div className="coupon-item-head">
      <div className="coupon-code-group"><span className="coupon-detail-label">Code</span><strong className="coupon-code" dir="ltr">{coupon.code}</strong></div>
      <span className={`coupon-status${coupon.is_active ? ' is-active' : ' is-inactive'}`}>{coupon.is_active ? 'Active' : 'Inactive'}</span>
    </div>
    <dl className="coupon-details">
      <div><dt>Offer</dt><dd>{coupon.discount_type === 'percentage' ? `${coupon.discount_value}% off` : coupon.discount_type === 'fixed' ? `${money(coupon.discount_value)} off` : 'Free shipping'}</dd></div>
      <div><dt>Minimum order</dt><dd>{money(coupon.min_order_amount)}</dd></div>
      <div><dt>Uses</dt><dd>{coupon.uses_count}{coupon.max_uses ? ` / ${coupon.max_uses}` : ' / unlimited'}</dd></div>
      <div><dt>Expires</dt><dd>{coupon.expires_at ? new Date(coupon.expires_at).toLocaleDateString(isArabic ? 'ar-EG' : 'en-EG') : 'Never'}</dd></div>
    </dl>
    <div className="coupon-actions">
      <button className="row-action" type="button" onClick={() => void toggle(coupon)} aria-label={`Toggle ${coupon.code}`}>{coupon.is_active ? <ToggleRight size={20}/> : <ToggleLeft size={20}/>}<span>{coupon.is_active ? 'Deactivate' : 'Activate'}</span></button>
      <button className="row-action coupon-delete-action" type="button" onClick={() => void remove(coupon)} aria-label={`Delete ${coupon.code}`}><Trash2 size={16}/><span>Delete</span></button>
    </div>
  </article>)}
</div></div>
}
