'use client'

import { type FormEvent, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { CreditCard, KeyRound, Loader2, LockKeyhole, Mail, Power, User, UserPlus } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type CashierAccount = {
  id: string
  email: string
  full_name: string
  is_active: boolean
  created_at: string | null
}

const CASHIERS_ENDPOINT = '/api/admin/cashiers'
const CREATE_CASHIER_ENDPOINT = '/api/admin/create-cashier'

async function authorizedFetch(url: string, init?: RequestInit) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Your admin session has expired. Sign in again.')
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init?.headers },
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((payload as { error?: string }).error ?? 'Request failed.')
  return payload
}

const fetchCashiers = async (url: string) => ((await authorizedFetch(url)) as { cashiers: CashierAccount[] }).cashiers

const emptyForm = { fullName: '', email: '', password: '' }

export function PosSettings({ isArabic }: { isArabic: boolean }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en)
  const { data: cashiers, error: loadError, isLoading, mutate } = useSWR(CASHIERS_ENDPOINT, fetchCashiers, { revalidateOnFocus: false })
  const [form, setForm] = useState(emptyForm)
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [resetId, setResetId] = useState<string | null>(null)
  const [resetPassword, setResetPassword] = useState('')

  const createCashier = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    if (form.password.length < 8) {
      setFormError(t('يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.', 'Password must be at least 8 characters.'))
      return
    }
    setCreating(true)
    try {
      const { cashier } = (await authorizedFetch(CREATE_CASHIER_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify(form),
      })) as { cashier: CashierAccount }
      await mutate(current => [cashier, ...(current ?? []).filter(item => item.id !== cashier.id)], { revalidate: false })
      setForm(emptyForm)
      toast.success(t(`تم إنشاء حساب الكاشير لـ ${cashier.full_name} بنجاح`, `Cashier account created for ${cashier.full_name}`))
    } catch (error) {
      const message = error instanceof Error ? error.message : t('تعذر إنشاء حساب الكاشير.', 'Could not create the cashier account.')
      setFormError(message)
      toast.error(message)
    } finally {
      setCreating(false)
    }
  }

  const toggleActive = async (cashier: CashierAccount) => {
    if (cashier.is_active && !window.confirm(t(
      `إيقاف حساب ${cashier.full_name || cashier.email}؟ لن يتمكن من تسجيل الدخول.`,
      `Deactivate ${cashier.full_name || cashier.email}? They will no longer be able to sign in.`,
    ))) return

    setBusyId(cashier.id)
    const nextActive = !cashier.is_active
    const action = nextActive ? 'activate' : 'deactivate'
    try {
      await mutate(
        async current => {
          await authorizedFetch(`${CASHIERS_ENDPOINT}/${cashier.id}`, { method: 'PATCH', body: JSON.stringify({ action }) })
          return (current ?? []).map(item => item.id === cashier.id ? { ...item, is_active: nextActive } : item)
        },
        {
          optimisticData: current => (current ?? []).map(item => item.id === cashier.id ? { ...item, is_active: nextActive } : item),
          rollbackOnError: true,
          revalidate: false,
        },
      )
      toast.success(cashier.is_active ? t('تم إيقاف الحساب', 'Cashier account deactivated successfully') : t('تم تفعيل الحساب', 'Cashier account activated successfully'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('تعذر تحديث الحساب.', 'Could not update the account.'))
    } finally {
      setBusyId(null)
    }
  }

  const submitReset = async (event: FormEvent, cashier: CashierAccount) => {
    event.preventDefault()
    if (resetPassword.length < 8) {
      toast.warning(t('يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.', 'Password must be at least 8 characters.'))
      return
    }
    setBusyId(cashier.id)
    try {
      await authorizedFetch(`${CASHIERS_ENDPOINT}/${cashier.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'reset_password', password: resetPassword }),
      })
      setResetId(null)
      setResetPassword('')
      toast.success(t('تم تعيين كلمة مرور جديدة', 'New password set'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('تعذر إعادة تعيين كلمة المرور.', 'Could not reset the password.'))
    } finally {
      setBusyId(null)
    }
  }

  const update = (key: keyof typeof emptyForm, value: string) => setForm(current => ({ ...current, [key]: value }))

  return (
    <section className="settings-card courier-management w-full max-w-full box-border pb-24" aria-labelledby="cashier-management-title" dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="settings-card-head">
        <div>
          <span className="eyebrow">{t('إدارة الكاشير', 'CASHIER MANAGEMENT')}</span>
          <h2 id="cashier-management-title">{t('إنشاء حساب كاشير', 'Create Cashier Account')}</h2>
          <p>{t('أنشئي حساباً ليتمكن الكاشير من تسجيل الدخول إلى نقطة البيع.', 'Create an account that can sign in to the point-of-sale workspace.')}</p>
        </div>
        <CreditCard size={24} aria-hidden="true" />
      </div>

      <form className="contact-settings-form" onSubmit={createCashier}>
        <label>
          <span><User size={15} aria-hidden="true" />{t('الاسم بالكامل', 'Full Name')}</span>
          <input required minLength={2} maxLength={100} autoComplete="name" value={form.fullName} onChange={event => update('fullName', event.target.value)} />
        </label>
        <label>
          <span><Mail size={15} aria-hidden="true" />{t('البريد الإلكتروني', 'Email')}</span>
          <input required type="email" autoComplete="email" maxLength={254} dir="ltr" value={form.email} onChange={event => update('email', event.target.value)} placeholder="cashier@example.com" />
        </label>
        <label>
          <span><LockKeyhole size={15} aria-hidden="true" />{t('كلمة المرور', 'Password')}</span>
          <input required type="password" minLength={8} maxLength={72} autoComplete="new-password" dir="ltr" value={form.password} onChange={event => update('password', event.target.value)} />
          <small>{t('٨ أحرف على الأقل', 'At least 8 characters')}</small>
        </label>
        {formError && <p className="form-error courier-form-full" role="alert">{formError}</p>}
        <button type="submit" className="courier-submit courier-form-full" disabled={creating}>
          {creating ? <Loader2 size={16} className="courier-spin" aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
          <span>{creating ? t('جارٍ إنشاء الحساب...', 'Creating account...') : t('إنشاء حساب كاشير', 'Create Cashier Account')}</span>
        </button>
      </form>

      <div className="courier-list">
        <div className="courier-list-head">
          <h3>{t('حسابات الكاشير', 'Cashier accounts')}</h3>
          <span className="admin-count">{cashiers?.length ?? 0}</span>
        </div>
        {loadError ? (
          <p className="form-error" role="alert">{loadError.message}</p>
        ) : (
          <div className="courier-account-list" aria-label={t('قائمة حسابات الكاشير', 'Cashier account list')}>
            {isLoading ? (
              <p className="courier-account-empty">{t('جارٍ التحميل...', 'Loading...')}</p>
            ) : !cashiers?.length ? (
              <p className="courier-account-empty">{t('لا توجد حسابات كاشير بعد', 'No cashier accounts yet')}</p>
            ) : cashiers.map(cashier => (
              <article className="courier-account-card" key={cashier.id}>
                <div className="courier-account-heading">
                  <div className="courier-account-name">
                    <span className="courier-account-label">{t('الاسم', 'Name')}</span>
                    <strong>{cashier.full_name || 'N/A'}</strong>
                  </div>
                  <span className={`courier-status ${cashier.is_active ? 'active' : 'inactive'}`}>
                    {cashier.is_active ? t('نشط', 'Active') : t('موقوف', 'Inactive')}
                  </span>
                </div>
                <dl className="courier-account-details">
                  <div>
                    <dt>{t('البريد الإلكتروني', 'Email')}</dt>
                    <dd dir="ltr">{cashier.email || 'N/A'}</dd>
                  </div>
                </dl>
                <div className="courier-account-actions">
                  {resetId === cashier.id ? (
                    <form className="courier-reset-form" onSubmit={event => void submitReset(event, cashier)}>
                      <label className="sr-only" htmlFor={`reset-${cashier.id}`}>{t('كلمة المرور الجديدة', 'New password')}</label>
                      <input id={`reset-${cashier.id}`} type="password" required minLength={8} maxLength={72} autoComplete="new-password" dir="ltr" autoFocus value={resetPassword} onChange={event => setResetPassword(event.target.value)} placeholder={t('كلمة مرور جديدة', 'New password')} />
                      <button type="submit" className="row-action" disabled={busyId === cashier.id}>{t('حفظ', 'Save')}</button>
                      <button type="button" className="row-action" onClick={() => { setResetId(null); setResetPassword('') }}>{t('إلغاء', 'Cancel')}</button>
                    </form>
                  ) : (
                    <div className="courier-actions">
                      <button type="button" className="row-action" onClick={() => { setResetId(cashier.id); setResetPassword('') }} disabled={busyId === cashier.id}>
                        <KeyRound size={14} aria-hidden="true" />{t('إعادة تعيين كلمة المرور', 'Reset password')}
                      </button>
                      <button type="button" className={`row-action ${cashier.is_active ? 'danger' : ''}`} onClick={() => void toggleActive(cashier)} disabled={busyId === cashier.id}>
                        <Power size={14} aria-hidden="true" />{cashier.is_active ? t('إيقاف', 'Deactivate') : t('تفعيل', 'Activate')}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
