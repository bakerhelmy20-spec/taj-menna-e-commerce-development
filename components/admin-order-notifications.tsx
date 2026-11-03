'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { adminPathForTab } from '@/lib/staff-roles'

type NewOrderNotification = {
  id?: string | number
  order_number?: string | null
  full_name?: string | null
  customer_name?: string | null
  total_amount?: number | string | null
}

function playOrderChime(audioContext: AudioContext | null) {
  if (!audioContext) return

  if (audioContext.state === 'suspended') {
    void audioContext.resume().then(() => playOrderChime(audioContext)).catch(() => undefined)
    return
  }

  if (audioContext.state !== 'running') return

  const startedAt = audioContext.currentTime
  const masterGain = audioContext.createGain()
  masterGain.gain.setValueAtTime(0.22, startedAt)
  masterGain.connect(audioContext.destination)

  ;[784, 988, 1174.66].forEach((frequency, index) => {
    const startAt = startedAt + index * 0.1
    const oscillator = audioContext.createOscillator()
    const noteGain = audioContext.createGain()

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, startAt)
    noteGain.gain.setValueAtTime(0.0001, startAt)
    noteGain.gain.exponentialRampToValueAtTime(0.8, startAt + 0.02)
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.32)
    oscillator.connect(noteGain)
    noteGain.connect(masterGain)
    oscillator.start(startAt)
    oscillator.stop(startAt + 0.34)
  })
}

export function AdminOrderNotifications({ isArabic }: { isArabic: boolean }) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default')
  const audioContextRef = useRef<AudioContext | null>(null)

  const getAudioContext = useCallback(() => {
    if (typeof window === 'undefined' || !window.AudioContext) return null
    if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
      audioContextRef.current = new window.AudioContext()
    }
    return audioContextRef.current
  }, [])

  const showOrderNotification = useCallback((newOrder: NewOrderNotification) => {
    playOrderChime(getAudioContext())

    if (!('Notification' in window) || Notification.permission !== 'granted') return

    const customerName = newOrder.full_name?.trim() || newOrder.customer_name?.trim() || 'عميل جديد'
    const numericTotal = newOrder.total_amount == null ? null : Number(newOrder.total_amount)
    const formattedTotal = numericTotal === null
      ? '—'
      : Number.isFinite(numericTotal)
        ? numericTotal.toLocaleString('ar-EG')
        : String(newOrder.total_amount)

    try {
      const notification = new Notification('وصل أوردر جديد! 📦', {
        body: `العميل: ${customerName} - الإجمالي: ${formattedTotal} ج.م`,
        icon: '/apple-icon.png',
        tag: `new-order-${newOrder.id ?? newOrder.order_number ?? Date.now()}`,
      })

      notification.onclick = () => {
        notification.close()
        window.focus()
        window.location.assign(adminPathForTab('Orders'))
      }
    } catch (error) {
      console.warn('[v0] Could not display the new-order notification:', error)
    }
  }, [getAudioContext])

  useEffect(() => {
    setPermission('Notification' in window ? Notification.permission : 'unsupported')

    const unlockAudio = () => {
      const audioContext = getAudioContext()
      if (audioContext?.state === 'suspended') void audioContext.resume().catch(() => undefined)
    }

    window.addEventListener('pointerdown', unlockAudio, { once: true })
    window.addEventListener('keydown', unlockAudio, { once: true })

    return () => {
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
      void audioContextRef.current?.close()
      audioContextRef.current = null
    }
  }, [getAudioContext])

  useEffect(() => {
    const client = supabase
    if (!client) return

    const channel = client
      .channel('admin-orders')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (payload: { new: unknown }) => {
        showOrderNotification(payload.new as NewOrderNotification)
      })
      .subscribe((status: string) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('[v0] Admin order notifications realtime status:', status)
        }
      })

    return () => {
      void client.removeChannel(channel)
    }
  }, [showOrderNotification])

  const statusText = permission === 'granted'
    ? (isArabic ? 'الحالة: مفعّلة' : 'Status: granted')
    : permission === 'denied'
      ? (isArabic ? 'الحالة: مرفوضة من المتصفح' : 'Status: denied by browser')
      : permission === 'unsupported'
        ? (isArabic ? 'المتصفح لا يدعم الإشعارات' : 'Notifications are not supported')
        : (isArabic ? 'الحالة: لم يتم التفعيل بعد' : 'Status: not enabled yet')

  const requestPermission = async () => {
    if (!('Notification' in window)) {
      setPermission('unsupported')
      return
    }

    const audioContext = getAudioContext()
    if (audioContext?.state === 'suspended') void audioContext.resume().catch(() => undefined)

    try {
      setPermission(await Notification.requestPermission())
    } catch (error) {
      console.warn('[v0] Browser notification permission request failed:', error)
      setPermission(Notification.permission)
    }
  }

  return (
    <div className="flex min-w-0 shrink-0 flex-col items-end gap-1" dir={isArabic ? 'rtl' : 'ltr'}>
      <button
        type="button"
        className="date-pill"
        onClick={() => void requestPermission()}
        disabled={permission === 'unsupported'}
        aria-describedby="admin-order-notification-status"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
          maxWidth: 'min(100%, 320px)',
          whiteSpace: 'normal',
          textAlign: isArabic ? 'right' : 'left',
          cursor: permission === 'unsupported' ? 'not-allowed' : 'pointer',
        }}
      >
        <Bell size={15} aria-hidden="true" />
        <span>{isArabic ? 'تفعيل إشعارات الطلبات الفورية 🔔' : 'Enable instant order notifications'}</span>
      </button>
      <span
        id="admin-order-notification-status"
        className="text-xs"
        role="status"
        aria-live="polite"
        data-permission={permission}
        style={{ color: permission === 'granted' ? 'var(--ink)' : 'var(--muted)', fontSize: 10 }}
      >
        {statusText}
      </span>
    </div>
  )
}
