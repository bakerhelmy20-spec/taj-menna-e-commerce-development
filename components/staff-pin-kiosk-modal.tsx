'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Delete, LoaderCircle, LogIn, LogOut, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const cairoTime = (value: Date | string) => new Date(value).toLocaleTimeString('en-US', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: true })
const cairoDate = (value: Date) => value.toLocaleDateString('en-US', { timeZone: 'Africa/Cairo', weekday: 'short', month: 'short', day: 'numeric' })

export function StaffPinKioskModal({ onClose }: { onClose: () => void }) {
  const [action, setAction] = useState<'check_in' | 'check_out'>('check_in')
  const [pin, setPin] = useState('')
  const [clock, setClock] = useState(() => new Date())
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 1000); return () => window.clearInterval(timer) }, [])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') return onClose()
      if (event.key === 'Backspace') return setPin((value) => value.slice(0, -1))
      if (/^[0-9]$/.test(event.key)) setPin((value) => value.length < 6 ? value + event.key : value)
      if (event.key === 'Enter' && pin.length === 6 && !submitting) void submit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, pin, submitting])

  const submit = async () => {
    if (pin.length !== 6 || submitting) return
    setSubmitting(true); setFeedback(null)
    try {
      const session = await supabase?.auth.getSession()
      const response = await fetch('/api/staff/pin-attendance', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.data.session?.access_token ?? ''}` }, body: JSON.stringify({ pin, action }) })
      const data = await response.json()
      if (!response.ok) { setFeedback({ ok: false, text: data.error ?? 'Could not record attendance.' }); return }
      setFeedback({ ok: true, text: `${data.employeeName} — ${action === 'check_in' ? 'checked in' : 'checked out'} at ${cairoTime(data.time)}` }); setPin(''); window.setTimeout(() => setFeedback(null), 3500)
    } catch { setFeedback({ ok: false, text: 'Could not connect to the attendance service.' }) } finally { setSubmitting(false) }
  }
  const addDigit = (digit: string) => setPin((value) => value.length < 6 ? value + digit : value)

  return <div className="overlay staff-pin-overlay" onClick={onClose}>
    <section className="staff-pin-kiosk-modal" role="dialog" aria-modal="true" aria-labelledby="staff-kiosk-title" onClick={(event) => event.stopPropagation()}>
      <button className="modal-close" type="button" aria-label="Close attendance kiosk" onClick={onClose}><X size={18} /></button>
      <header className="staff-pin-header"><p className="staff-pin-eyebrow">TAJ MENNA · ATTENDANCE KIOSK</p><h2 id="staff-kiosk-title">Staff Attendance <span>/ حضور الموظفين</span></h2><div className="staff-pin-clock"><strong>{cairoTime(clock)}</strong><span>{cairoDate(clock)} · Africa/Cairo</span></div></header>
      <div className="staff-pin-toggle" role="group" aria-label="Attendance action"><button type="button" className={action === 'check_in' ? 'active' : ''} onClick={() => setAction('check_in')}><LogIn size={17} /> Check In <span>/ تسجيل حضور</span></button><button type="button" className={action === 'check_out' ? 'active' : ''} onClick={() => setAction('check_out')}><LogOut size={17} /> Check Out <span>/ تسجيل انصراف</span></button></div>
      <output className="staff-pin-display" aria-label={`${pin.length} of 6 digits entered`}><span className="staff-pin-group">{[0, 1, 2].map((index) => <span className={index === pin.length ? 'active' : ''} key={index}>{pin[index] ?? ''}</span>)}</span><span className="staff-pin-group">{[3, 4, 5].map((index) => <span className={index === pin.length ? 'active' : ''} key={index}>{pin[index] ?? ''}</span>)}</span></output>
      <div className="staff-pin-keypad">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => <button type="button" key={digit} onClick={() => addDigit(String(digit))}>{digit}</button>)}<button type="button" onClick={() => setPin('')} aria-label="Clear PIN"><Delete size={19} /> <span>Clear</span></button><button type="button" onClick={() => addDigit('0')}>0</button><button className="submit" type="button" disabled={pin.length !== 6 || submitting} onClick={() => void submit()}>{submitting ? <LoaderCircle className="staff-pin-spinner" size={19} /> : 'Submit'}</button></div>
      {feedback && <div className={`staff-pin-feedback ${feedback.ok ? 'success' : 'error'}`} role="status">{feedback.ok ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}<span>{feedback.text}</span></div>}
    </section>
  </div>
}
