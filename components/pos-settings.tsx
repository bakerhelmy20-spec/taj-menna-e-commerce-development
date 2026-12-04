'use client'

import { FormEvent, useEffect, useState } from 'react'
import { Check, CreditCard } from 'lucide-react'
import { supabase } from '@/lib/supabase'

export function PosSettings({ isArabic }: { isArabic: boolean }) {
  const [enabled, setEnabled] = useState(true)
  const [label, setLabel] = useState('Taj Menna')
  const [footer, setFooter] = useState('Thank you for shopping with Taj Menna.')
  const [cashierId, setCashierId] = useState('')
  const [cashierActive, setCashierActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => { void (async () => { if (!supabase) return; const [{ data: settings }, { data: role }] = await Promise.all([supabase.from('store_settings').select('pos_enabled,pos_store_label,pos_receipt_footer').eq('id', 1).maybeSingle(), supabase.from('user_roles').select('user_id,is_active').eq('role', 'cashier').maybeSingle()]); if (settings) { setEnabled(settings.pos_enabled !== false); setLabel(settings.pos_store_label || 'Taj Menna'); setFooter(settings.pos_receipt_footer || '') } if (role) { setCashierId(role.user_id || ''); setCashierActive(role.is_active !== false) } })() }, [])
  const save = async (event: FormEvent) => { event.preventDefault(); if (!supabase) return; setSaving(true); setMessage(''); const { error } = await supabase.from('store_settings').update({ pos_enabled: enabled, pos_store_label: label.trim() || 'Taj Menna', pos_receipt_footer: footer.trim(), updated_at: new Date().toISOString() }).eq('id', 1); if (error) { setMessage(error.message); setSaving(false); return } if (cashierId.trim()) { const { error: roleError } = await supabase.from('user_roles').upsert({ user_id: cashierId.trim(), role: 'cashier', is_active: cashierActive }, { onConflict: 'user_id' }); if (roleError) { setMessage(roleError.message); setSaving(false); return } } setMessage(isArabic ? 'تم حفظ إعدادات نقطة البيع' : 'POS settings saved'); setSaving(false) }
  return <section className="settings-card pos-settings-card" aria-labelledby="pos-settings-title" dir={isArabic ? 'rtl' : 'ltr'}><div className="settings-card-head"><div><span className="eyebrow">TAJ MENNA / POS</span><h2 id="pos-settings-title">Cashier / POS</h2><p>Configure the in-store checkout workspace and receipt identity.</p></div><CreditCard size={24} aria-hidden="true" /></div><form className="contact-settings-form" onSubmit={save}><label className="pos-settings-toggle"><span>Enable POS</span><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} /></label><label><span>Store label</span><input value={label} maxLength={120} onChange={event => setLabel(event.target.value)} /></label><label className="wide"><span>Receipt footer</span><textarea rows={2} value={footer} maxLength={240} onChange={event => setFooter(event.target.value)} /></label><label className="wide"><span>Cashier user ID</span><input dir="ltr" placeholder="Supabase auth user UUID" value={cashierId} onChange={event => setCashierId(event.target.value)} /><small>Enter the Auth user UUID to assign or update the cashier role.</small></label><label className="pos-settings-toggle"><span>Cashier active</span><input type="checkbox" checked={cashierActive} onChange={event => setCashierActive(event.target.checked)} /></label>{message && <p className="form-error wide" role="status">{message}</p>}<button className="dark-button" disabled={saving}>{saving ? 'Saving…' : <><Check size={15}/> Save POS settings</>}</button></form></section>
}
