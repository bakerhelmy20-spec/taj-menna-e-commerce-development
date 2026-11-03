'use client'

import { type FormEvent, useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { notify } from '@/lib/notifications'
import { KeyRound, Loader2, Mail, Phone, Power, Truck, User, UserPlus, LockKeyhole } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type CourierAccount = {
  id: string
  email: string
  full_name: string
  phone: string
  is_active: boolean | null
  created_at: string | null
  last_sign_in_at: string | null
}

type CourierListResponse = { couriers: CourierAccount[]; authManagementAvailable: boolean }

const COURIERS_ENDPOINT = '/api/admin/couriers'

async function authorizedFetch(url: string, init?: RequestInit) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Your admin session has expired. Sign in again.')
  const response = await fetch(url, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init?.headers } })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((payload as { error?: string }).error ?? 'Request failed.')
  return payload
}

const fetchCouriers = async (url: string) => (await authorizedFetch(url)) as CourierListResponse

const emptyForm = { fullName: '', email: '', password: '', phone: '' }

export function CourierManagement({ isArabic }: { isArabic: boolean }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en)
  const { data: courierData, error: loadError, isLoading, mutate } = useSWR(COURIERS_ENDPOINT, fetchCouriers, { revalidateOnFocus: true, revalidateOnReconnect: true })
  const loadErrorNotified = useRef(false)
  useEffect(() => {
    if (!loadError) {
      loadErrorNotified.current = false
      return
    }
    if (loadErrorNotified.current) return
    loadErrorNotified.current = true
    notify.error(loadError instanceof Error ? loadError.message : t('تعذر تحميل حسابات شركات الشحن.', 'Could not load courier accounts.'))
  }, [loadError, isArabic])
  const couriers = courierData?.couriers
  const authManagementAvailable = courierData?.authManagementAvailable ?? false
  const [form, setForm] = useState(emptyForm)
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [resetId, setResetId] = useState<string | null>(null)
  const [resetPassword, setResetPassword] = useState('')

  const createCourier = async (event: FormEvent) => {
    event.preventDefault()
    const email = form.email.trim()
    if (form.password.length < 8) {
      notify.warning(t('يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.', 'Password must be at least 8 characters.'))
      return
    }
    setCreating(true)
    try {
      const { courier, emailConfirmationRequired } = (await authorizedFetch(COURIERS_ENDPOINT, { method: 'POST', body: JSON.stringify({ ...form, email }) })) as { courier: CourierAccount; emailConfirmationRequired: boolean }
      await mutate(current => ({
        couriers: [courier, ...(current?.couriers ?? []).filter(item => item.id !== courier.id)],
        authManagementAvailable: current?.authManagementAvailable ?? authManagementAvailable,
      }), { revalidate: false })
      void mutate().catch(() => undefined)
      setForm(emptyForm)
      const successMessage = emailConfirmationRequired
        ? t(`تم إنشاء الحساب وإرسال رسالة تأكيد إلى ${courier.email}. يجب تأكيد البريد قبل تسجيل الدخول.`, `Courier account created. A confirmation email was sent to ${courier.email}; they must confirm it before signing in.`)
        : t(`تم إنشاء حساب شركة الشحن لـ ${courier.full_name} بنجاح`, `Courier account created for ${courier.full_name}`)
      notify.success(successMessage)
    } catch (error) {
      notify.error(error instanceof Error ? error.message : t('تعذر إنشاء الحساب.', 'Could not create the account.'))
    } finally {
      setCreating(false)
    }
  }

  const toggleActive = async (courier: CourierAccount) => {
    if (courier.is_active === null) return
    if (courier.is_active && !window.confirm(t(`إيقاف حساب ${courier.full_name || courier.email}؟ لن يتمكن من تسجيل الدخول.`, `Deactivate ${courier.full_name || courier.email}? They will no longer be able to sign in.`))) return
    const nextIsActive = !courier.is_active
    setBusyId(courier.id)
    try {
      await mutate(current => current ? {
        ...current,
        couriers: current.couriers.map(item => (item.id === courier.id ? { ...item, is_active: nextIsActive } : item)),
      } : current, { revalidate: false })
      const action = courier.is_active ? 'deactivate' : 'activate'
      await authorizedFetch(`${COURIERS_ENDPOINT}/${courier.id}`, { method: 'PATCH', body: JSON.stringify({ action }) })
      void mutate().catch(() => undefined)
      notify.success(courier.is_active ? t('تم إيقاف الحساب', 'Account deactivated') : t('تم تفعيل الحساب', 'Account reactivated'))
    } catch (error) {
      await mutate(current => current ? {
        ...current,
        couriers: current.couriers.map(item => (item.id === courier.id ? { ...item, is_active: courier.is_active } : item)),
      } : current, { revalidate: false })
      notify.error(error instanceof Error ? error.message : t('تعذر تحديث الحساب.', 'Could not update the account.'))
    } finally {
      setBusyId(null)
    }
  }

  const submitReset = async (event: FormEvent, courier: CourierAccount) => {
    event.preventDefault()
    if (resetPassword.length < 8) return notify.warning(t('يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.', 'Password must be at least 8 characters.'))
    setBusyId(courier.id)
    try {
      await authorizedFetch(`${COURIERS_ENDPOINT}/${courier.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'reset_password', password: resetPassword }) })
      void mutate().catch(() => undefined)
      setResetId(null)
      setResetPassword('')
      notify.success(t('تم تعيين كلمة مرور جديدة', 'New password set'))
    } catch (error) {
      notify.error(error instanceof Error ? error.message : t('تعذر إعادة تعيين كلمة المرور.', 'Could not reset the password.'))
    } finally {
      setBusyId(null)
    }
  }

  const update = (key: keyof typeof emptyForm, value: string) => setForm(current => ({ ...current, [key]: value }))

  return (
    <section className="settings-card courier-management" aria-labelledby="courier-management-title" dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="settings-card-head">
        <div>
          <span className="eyebrow">{t('إدارة شركات الشحن', 'COURIER MANAGEMENT')}</span>
          <h2 id="courier-management-title">{t('إنشاء حساب شركة شحن', 'Create Courier Account')}</h2>
          <p>{t('سجّل شريك توصيل جديد ليتمكن من متابعة الطلبات وتحديث حالتها فقط.', 'Register a delivery partner who can only view orders and update their status.')}</p>
        </div>
        <Truck size={24} aria-hidden="true" />
      </div>

      <form className="contact-settings-form" onSubmit={createCourier}>
        <label>
          <span><User size={15} aria-hidden="true" />{t('الاسم بالكامل', 'Full Name')}</span>
          <input required minLength={2} maxLength={100} autoComplete="off" value={form.fullName} onChange={event => update('fullName', event.target.value)} placeholder={t('مثال: شركة بوسطة', 'e.g. Bosta Express')} />
        </label>
        <label>
          <span><Mail size={15} aria-hidden="true" />{t('البريد الإلكتروني', 'Email')}</span>
          <input required type="email" autoComplete="off" dir="ltr" value={form.email} onChange={event => update('email', event.target.value.trim())} placeholder="courier@example.com" />
        </label>
        <label>
          <span><LockKeyhole size={15} aria-hidden="true" />{t('كلمة المرور', 'Password')}</span>
          <input required type="password" minLength={8} maxLength={72} autoComplete="new-password" dir="ltr" value={form.password} onChange={event => update('password', event.target.value)} />
          <small>{t('٨ أحرف على الأقل', 'At least 8 characters')}</small>
        </label>
        <label>
          <span><Phone size={15} aria-hidden="true" />{t('رقم الهاتف', 'Phone Number')} <small>({t('اختياري', 'optional')})</small></span>
          <input type="tel" inputMode="tel" dir="ltr" value={form.phone} onChange={event => update('phone', event.target.value)} placeholder="+201xxxxxxxxx" />
        </label>
        <button type="submit" className="courier-submit courier-form-full" disabled={creating}>
          {creating ? <Loader2 size={16} className="courier-spin" aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
          <span>{creating ? t('جارٍ إنشاء الحساب...', 'Creating account...') : t('إنشاء حساب شركة الشحن', 'Create courier account')}</span>
        </button>
      </form>

      <div className="courier-list">
        <div className="courier-list-head">
          <h3>{t('حسابات شركات الشحن', 'Courier accounts')}</h3>
          <span className="admin-count">{couriers?.length ?? 0}</span>
        </div>
        {isLoading ? (
          <p className="empty-table" role="status">{t('جارٍ تحميل حسابات الشحن...', 'Loading courier accounts...')}</p>
        ) : loadError ? (
          <p className="empty-table" role="status">{t('تعذر تحميل حسابات الشحن حالياً.', 'Courier accounts are temporarily unavailable.')}</p>
        ) : (
          <div className="table-scroll">
            <table className="courier-table">
              <thead>
                <tr>
                  <th>{t('الاسم', 'Name')}</th>
                  <th>{t('البريد الإلكتروني', 'Email')}</th>
                  <th>{t('الهاتف', 'Phone')}</th>
                  <th>{t('الحالة', 'Status')}</th>
                  <th><span className="sr-only">{t('إجراءات', 'Actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={5} className="empty-table">{t('جارٍ التحميل...', 'Loading...')}</td></tr>
                ) : !couriers?.length ? (
                  <tr><td colSpan={5} className="empty-table">{t('لا توجد حسابات شحن بعد', 'No courier accounts yet')}</td></tr>
                ) : couriers.map(courier => (
                  <tr key={courier.id}>
                    <td><strong>{courier.full_name?.trim() || courier.email?.trim() || '—'}</strong></td>
                    <td dir="ltr">{courier.email?.trim() || '—'}</td>
                    <td dir="ltr">{courier.phone || '—'}</td>
                    <td>
                      <span className={`courier-status ${courier.is_active === null ? 'unknown' : courier.is_active ? 'active' : 'inactive'}`}>
                        {courier.is_active === null ? t('غير متاح', 'Unavailable') : courier.is_active ? t('نشط', 'Active') : t('موقوف', 'Inactive')}
                      </span>
                    </td>
                    <td>
                      {resetId === courier.id ? (
                        <form className="courier-reset-form" onSubmit={event => void submitReset(event, courier)}>
                          <label className="sr-only" htmlFor={`reset-${courier.id}`}>{t('كلمة المرور الجديدة', 'New password')}</label>
                          <input id={`reset-${courier.id}`} type="password" minLength={8} maxLength={72} autoComplete="new-password" dir="ltr" autoFocus value={resetPassword} onChange={event => setResetPassword(event.target.value)} placeholder={t('كلمة مرور جديدة', 'New password')} />
                          <button type="submit" className="row-action" disabled={busyId === courier.id}>{t('حفظ', 'Save')}</button>
                          <button type="button" className="row-action" onClick={() => { setResetId(null); setResetPassword('') }}>{t('إلغاء', 'Cancel')}</button>
                        </form>
                      ) : (
                        <div className="courier-actions">
                          <button type="button" className="row-action" onClick={() => { setResetId(courier.id); setResetPassword('') }} disabled={busyId === courier.id}>
                            <KeyRound size={14} aria-hidden="true" />{t('إعادة تعيين كلمة المرور', 'Reset password')}
                          </button>
                          <button type="button" className={`row-action ${courier.is_active ? 'danger' : ''}`} onClick={() => void toggleActive(courier)} disabled={busyId === courier.id}>
                            <Power size={14} aria-hidden="true" />{courier.is_active ? t('إيقاف', 'Deactivate') : t('تفعيل', 'Activate')}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
