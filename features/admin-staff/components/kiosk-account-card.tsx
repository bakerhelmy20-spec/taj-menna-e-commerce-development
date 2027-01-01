import { useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createKioskAccount } from '../services'

export function KioskAccountCard({ client, isArabic }: { client: SupabaseClient; isArabic: boolean }) {
  const [draft, setDraft] = useState({ email: '', password: '', label: '' })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const result = await createKioskAccount(client, draft)
      setMessage(`Kiosk account created: ${result.email}`)
      setDraft({ email: '', password: '', label: '' })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not create kiosk account.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="admin-card staff-form" autoComplete="off" onSubmit={submit}>
      <div className="staff-section-heading">
        <div>
          <span className="eyebrow">STORE KIOSK</span>
          <h3>{isArabic ? 'حساب جهاز الحضور' : 'Store Kiosk Account'}</h3>
        </div>
        <a className="staff-secondary-action" href="/kiosk" target="_blank" rel="noreferrer">
          {isArabic ? 'فتح' : 'Open'}
        </a>
      </div>
      <div className="staff-form-grid">
        <label>
          {isArabic ? 'البريد الإلكتروني' : 'Email'}
          <input required autoComplete="off" type="email" value={draft.email} onChange={event => setDraft({ ...draft, email: event.target.value })} />
        </label>
        <label>
          {isArabic ? 'كلمة المرور' : 'Password'}
          <input required autoComplete="new-password" minLength={8} type="password" value={draft.password} onChange={event => setDraft({ ...draft, password: event.target.value })} />
        </label>
        <label>
          Label
          <input value={draft.label} onChange={event => setDraft({ ...draft, label: event.target.value })} />
        </label>
      </div>
      <div className="staff-form-actions">
        <button className="dark-button" disabled={saving}>
          {saving ? (isArabic ? 'جارٍ الإنشاء…' : 'Creating…') : (isArabic ? 'إنشاء حساب الجهاز' : 'Create kiosk account')}
        </button>
        {message && <span>{message}</span>}
      </div>
    </form>
  )
}
