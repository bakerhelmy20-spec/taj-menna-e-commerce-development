'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Delete, LoaderCircle, LogIn, LogOut, Lock } from 'lucide-react'
import { fetchStaffRole, syncStaffRoleCookie, type StaffRole } from '@/lib/staff-roles'
import { supabase } from '@/lib/supabase'

const cairoTime = (value: Date | string) => new Date(value).toLocaleTimeString('en-US', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: true })
const cairoDate = (value: Date) => value.toLocaleDateString('en-US', { timeZone: 'Africa/Cairo', weekday: 'short', month: 'short', day: 'numeric' })

function KioskPanel({ onSignOut }: { onSignOut: () => void }) {
  const [action, setAction] = useState<'check_in' | 'check_out'>('check_in')
  const [pin, setPin] = useState('')
  const [clock, setClock] = useState(() => new Date())
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 1000); return () => window.clearInterval(timer) }, [])
  useEffect(() => { const key = (event: KeyboardEvent) => { if (event.key === 'Backspace') setPin(value => value.slice(0, -1)); else if (/^\d$/.test(event.key)) setPin(value => value.length < 6 ? value + event.key : value); else if (event.key === 'Enter' && pin.length === 6) void submit() }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key) }, [pin, submitting])
  const submit = async () => { if (pin.length !== 6 || submitting || !supabase) return; setSubmitting(true); setFeedback(null); try { const session = await supabase.auth.getSession(); const response = await fetch('/api/staff/pin-attendance', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.data.session?.access_token ?? ''}` }, body: JSON.stringify({ pin, action }) }); const data = await response.json(); if (!response.ok) setFeedback({ ok: false, text: data.error ?? 'Could not record attendance.' }); else { setFeedback({ ok: true, text: `${data.employeeName} — ${action === 'check_in' ? 'checked in' : 'checked out'} at ${cairoTime(data.time)}` }); setPin(''); window.setTimeout(() => setFeedback(null), 3500) } } catch { setFeedback({ ok: false, text: 'Could not connect to the attendance service.' }) } finally { setSubmitting(false) } }
  const add = (digit: string) => setPin(value => value.length < 6 ? value + digit : value)
  return <main className="staff-pin-kiosk-page"><header><div><span className="staff-pin-eyebrow">TAJ MENNA · ATTENDANCE KIOSK</span><h1>Staff Attendance <span>/ حضور الموظفين</span></h1><div className="staff-pin-clock"><strong>{cairoTime(clock)}</strong><span>{cairoDate(clock)} · Africa/Cairo</span></div></div><button className="staff-secondary-action" type="button" onClick={onSignOut}><Lock size={16}/> Lock / Sign out</button></header><div className="staff-pin-toggle"><button type="button" className={action === 'check_in' ? 'active' : ''} onClick={() => setAction('check_in')}><LogIn size={17}/> Check In <span>/ تسجيل حضور</span></button><button type="button" className={action === 'check_out' ? 'active' : ''} onClick={() => setAction('check_out')}><LogOut size={17}/> Check Out <span>/ تسجيل انصراف</span></button></div><output className="staff-pin-display" aria-label={`${pin.length} of 6 digits entered`}><span>{[0, 1, 2].map(index => <i className={index === pin.length ? 'active' : ''} key={index}>{pin[index] ?? ''}</i>)}</span><span>{[3, 4, 5].map(index => <i className={index === pin.length ? 'active' : ''} key={index}>{pin[index] ?? ''}</i>)}</span></output><div className="staff-pin-keypad">{[1,2,3,4,5,6,7,8,9].map(digit => <button type="button" key={digit} onClick={() => add(String(digit))}>{digit}</button>)}<button type="button" onClick={() => setPin('')}><Delete size={19}/> Clear</button><button type="button" onClick={() => add('0')}>0</button><button className="submit" type="button" disabled={pin.length !== 6 || submitting} onClick={() => void submit()}>{submitting ? <LoaderCircle className="staff-pin-spinner" size={19}/> : 'Submit'}</button></div>{feedback && <div className={`staff-pin-feedback ${feedback.ok ? 'success' : 'error'}`} role="status">{feedback.ok ? <CheckCircle2 size={18}/> : <AlertCircle size={18}/>}<span>{feedback.text}</span></div>}</main>
}

export default function KioskPage() {
  const [role, setRole] = useState<StaffRole | 'unauthorized' | null>(null)
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [loading, setLoading] = useState(true)
  const load = async () => { if (!supabase) { setLoading(false); return }; const { data } = await supabase.auth.getSession(); if (!data.session) { setRole(null); setLoading(false); return }; const currentRole = await fetchStaffRole(supabase, data.session.user.id, data.session.user.email, data.session.user.user_metadata); syncStaffRoleCookie(currentRole); setRole(currentRole === 'kiosk' || currentRole === 'admin' || currentRole === 'cashier' ? currentRole : 'unauthorized'); setLoading(false) }
  useEffect(() => { void load() }, [])
  const signIn = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase) return; setError(''); const result = await supabase.auth.signInWithPassword({ email, password }); if (result.error) { setError(result.error.message); return }; await load() }
  const signOut = async () => { await supabase?.auth.signOut(); syncStaffRoleCookie(null); setRole(null); setPassword('') }
  if (loading) return <main className="staff-pin-kiosk-page"><p>Loading kiosk…</p></main>
  if (role === 'unauthorized') return <main className="staff-kiosk-login"><section><h1>Store Kiosk</h1><p>This account is not authorized for the Store Attendance Kiosk</p><button className="dark-button" onClick={() => void signOut()}>Sign out</button></section></main>
  if (role) return <KioskPanel onSignOut={() => void signOut()} />
  return <main className="staff-kiosk-login"><form onSubmit={signIn}><span className="staff-pin-eyebrow">TAJ MENNA</span><h1>Store Kiosk Login</h1><label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)}/></label><label>Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)}/></label>{error && <p className="staff-state error">{error}</p>}<button className="dark-button">Sign in</button></form></main>
}
