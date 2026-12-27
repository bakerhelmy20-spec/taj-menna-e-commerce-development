'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Check, CheckCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'

type AdminNotification = {
  id: string
  type: 'new_order' | 'new_review' | 'new_customer' | 'low_stock'
  title: string
  message: string
  link: string
  metadata: Record<string, unknown> | null
  is_read: boolean
  created_at: string
}

type DevicePushState = 'checking' | 'active' | 'inactive' | 'unsupported' | 'unconfigured'

function decodeVapidPublicKey(key: string) {
  const padded = key + '='.repeat((4 - key.length % 4) % 4)
  const decoded = window.atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(decoded, character => character.charCodeAt(0))
}

function encodeApplicationServerKey(key: ArrayBuffer | null) {
  if (!key) return ''
  return btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function relativeTime(value: string) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000)
  const absolute = Math.abs(seconds)
  const [amount, unit] = absolute < 60 ? [seconds, 'second'] : absolute < 3600 ? [Math.round(seconds / 60), 'minute'] : absolute < 86400 ? [Math.round(seconds / 3600), 'hour'] : [Math.round(seconds / 86400), 'day']
  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(amount, unit as Intl.RelativeTimeFormatUnit)
}

export function AdminNotificationCenter() {
  const router = useRouter()
  const client = useMemo(() => createClient(), [])
  const [items, setItems] = useState<AdminNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default')
  const [devicePushState, setDevicePushState] = useState<DevicePushState>('checking')
  const [devicePushBusy, setDevicePushBusy] = useState(false)
  const [testPushBusy, setTestPushBusy] = useState(false)
  const [iosInstallRequired, setIosInstallRequired] = useState(false)
  const [notificationPage, setNotificationPage] = useState(0)
  const [showAllNotifications, setShowAllNotifications] = useState(false)
  const devicePushIsActive = useRef(false)
  const centerRef = useRef<HTMLDivElement>(null)
  const notificationsPerPage = 5
  const pageCount = Math.max(1, Math.ceil(items.length / notificationsPerPage))
  const currentPage = Math.min(notificationPage, pageCount - 1)
  const pageStart = currentPage * notificationsPerPage
  const visibleItems = showAllNotifications
    ? items
    : items.slice(pageStart, pageStart + notificationsPerPage)

  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (!centerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [open])

  const refresh = useCallback(async () => {
    const { data, error } = await client.from('notifications').select('id,type,title,message,link,metadata,is_read,created_at').eq('is_read', false).order('created_at', { ascending: false }).limit(50)
    if (error) {
      console.error('[Taj Menna] Could not load admin notifications:', error.message)
      return
    }
    setItems((data ?? []) as AdminNotification[])
  }, [client])

  const refreshUnreadCount = useCallback(async () => {
    const { count, error } = await client.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false)
    if (error) {
      console.error('[Taj Menna] Could not count unread admin notifications:', error.message)
      return
    }
    setUnreadCount(count ?? 0)
  }, [client])

  useEffect(() => {
    setPermission(typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported')
    void refresh()
    void refreshUnreadCount()

    const channel = client.channel('admin-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload: { new: AdminNotification }) => {
        const incoming = payload.new as AdminNotification
        if (!incoming?.id) return
        if (!incoming.is_read) {
          setItems(current => current.some(item => item.id === incoming.id) ? current : [incoming, ...current].slice(0, 50))
          toast(incoming.title, { description: incoming.message, duration: 6000 })
          if (!devicePushIsActive.current && 'Notification' in window && window.Notification.permission === 'granted') {
            new window.Notification(incoming.title, { body: incoming.message, icon: '/icon-192.png' })
          }
        }
        void refreshUnreadCount()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications' }, (payload: { new: AdminNotification }) => {
        const updated = payload.new as AdminNotification
        setItems(current => updated.is_read
          ? current.filter(item => item.id !== updated.id)
          : current.map(item => item.id === updated.id ? updated : item))
        void refreshUnreadCount()
      })
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          void refresh()
          void refreshUnreadCount()
        }
      })

    return () => { void client.removeChannel(channel) }
  }, [client, refresh, refreshUnreadCount])

  useEffect(() => {
    let cancelled = false
    const checkDevicePush = async () => {
      const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      const isInstalled = window.matchMedia('(display-mode: standalone)').matches
        || (navigator as Navigator & { standalone?: boolean }).standalone === true
      if (isAppleMobile && !isInstalled) {
        if (!cancelled) {
          setIosInstallRequired(true)
          setDevicePushState('unsupported')
        }
        return
      }
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        if (!cancelled) setDevicePushState('unsupported')
        return
      }
      if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()) {
        if (!cancelled) setDevicePushState('unconfigured')
        return
      }
      try {
        const registration = await navigator.serviceWorker.register('/sw.js')
        const subscription = await registration.pushManager.getSubscription()
        const subscriptionIsCurrent = Boolean(subscription)
          && encodeApplicationServerKey(subscription?.options.applicationServerKey ?? null)
            === encodeApplicationServerKey(decodeVapidPublicKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY.trim()).buffer)
        if (!cancelled) {
          devicePushIsActive.current = subscriptionIsCurrent
          setDevicePushState(subscriptionIsCurrent ? 'active' : 'inactive')
        }
      } catch (error) {
        console.error('[Taj Menna] Service worker initialization failed:', error)
        if (!cancelled) setDevicePushState('unsupported')
      }
    }
    void checkDevicePush()
    return () => { cancelled = true }
  }, [])

  const markReadAndNavigate = async (item: AdminNotification) => {
    if (!item.is_read) {
      const previous = items
      setItems(current => current.filter(value => value.id !== item.id))
      setUnreadCount(current => Math.max(0, current - 1))
      const { error } = await client.from('notifications').delete().eq('id', item.id)
      if (error) {
        setItems(previous)
        setUnreadCount(current => current + 1)
        console.error('[Taj Menna] Could not delete notification:', error.message)
        toast.error('Could not mark notification as read.')
      }
    }
    setOpen(false)
    const destination = item.link?.startsWith('/admin/') && !item.link.startsWith('//') ? item.link : '/admin'
    router.push(destination)
  }

  const dismissNotification = async (id: string, event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    const previous = items
    setItems(current => current.filter(item => item.id !== id))
    setUnreadCount(current => Math.max(0, current - 1))
    const { error } = await client.from('notifications').delete().eq('id', id)
    if (error) {
      setItems(previous)
      setUnreadCount(current => current + 1)
      console.error('[Taj Menna] Could not delete notification:', error.message)
      toast.error('Could not mark notification as read.')
    }
  }

  const markAllRead = async () => {
    const previous = items
    const ids = items.map(item => item.id)
    if (!ids.length) return
    setItems([])
    setUnreadCount(0)
    const { error } = await client.from('notifications').delete().in('id', ids)
    if (error) {
      setItems(previous)
      setUnreadCount(previous.length)
      toast.error('Could not mark notifications as read.')
    }
  }

  const enableBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      setPermission('unsupported')
      return
    }
    setPermission(await window.Notification.requestPermission())
  }

  const toggleDevicePush = async () => {
    if (devicePushBusy) return
    setDevicePushBusy(true)
    try {
      const { data: { session } } = await client.auth.getSession()
      if (!session?.access_token) throw new Error('Your admin session has expired. Sign in again to enable device alerts.')
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
      const registration = await navigator.serviceWorker.register('/sw.js')
      const current = await registration.pushManager.getSubscription()

      if (devicePushState === 'active' && current) {
        const response = await fetch('/api/admin/push/unsubscribe', { method: 'POST', headers, body: JSON.stringify({ endpoint: current.endpoint }) })
        if (!response.ok) throw new Error('Could not remove this device subscription.')
        await current.unsubscribe()
        devicePushIsActive.current = false
        setDevicePushState('inactive')
        toast.success('Device alerts turned off for this browser.')
      } else {
        if (!('Notification' in window)) throw new Error('This browser does not support notifications.')
        let nextPermission = window.Notification.permission
        if (nextPermission !== 'granted') nextPermission = await window.Notification.requestPermission()
        setPermission(nextPermission)
        if (nextPermission !== 'granted') throw new Error('Allow notifications in your browser settings to enable device alerts.')
        const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
        if (!publicKey) throw new Error('Device push notifications are not configured yet.')
        // Browser subscriptions can survive server VAPID key rotation. Replace any
        // existing subscription before registering with the currently deployed key.
        if (current) {
          const removeResponse = await fetch('/api/admin/push/unsubscribe', { method: 'POST', headers, body: JSON.stringify({ endpoint: current.endpoint }) })
          if (!removeResponse.ok) throw new Error('Could not remove the previous device subscription.')
          await current.unsubscribe()
        }
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidPublicKey(publicKey) as BufferSource,
        })
        const response = await fetch('/api/admin/push/subscribe', { method: 'POST', headers, body: JSON.stringify(subscription.toJSON()) })
        if (!response.ok) {
          await subscription.unsubscribe()
          const result = await response.json().catch(() => null) as { error?: string } | null
          throw new Error(result?.error || 'Could not save this device subscription.')
        }
        devicePushIsActive.current = true
        setDevicePushState('active')
        toast.success('Device alerts are active for this browser.')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not update device alert settings.'
      toast.error(message)
    } finally {
      setDevicePushBusy(false)
    }
  }

  const sendTestPush = async () => {
    if (testPushBusy) return
    setTestPushBusy(true)
    try {
      const { data: { session } } = await client.auth.getSession()
      if (!session?.access_token) throw new Error('Your admin session has expired. Sign in again to test device alerts.')
      const response = await fetch('/api/admin/push/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const result = await response.json().catch(() => null) as { error?: string; delivery?: { sent?: number; failed?: number; expiredRemoved?: number; failures?: Array<{ endpointOrigin: string; statusCode: number | null; message: string; responseBody?: string }> } } | null
      const failures = result?.delivery?.failures ?? []
      const firstFailure = failures[0]
      const failureDetail = firstFailure
        ? `${firstFailure.endpointOrigin}: ${firstFailure.statusCode ? `HTTP ${firstFailure.statusCode}: ` : ''}${firstFailure.message}${firstFailure.responseBody ? ` — ${firstFailure.responseBody}` : ''}`
        : undefined
      if (!response.ok) {
        throw new Error(`${result?.error || 'The test push could not be sent.'}${failureDetail ? ` (${failureDetail})` : ''}`)
      }
      const sent = result?.delivery?.sent ?? 0
      const failed = result?.delivery?.failed ?? 0
      toast.success(`Test push sent to ${sent} device${sent === 1 ? '' : 's'}${failed ? `; ${failed} failed` : ''}.`, failureDetail ? { description: failureDetail } : undefined)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The test push could not be sent.')
    } finally {
      setTestPushBusy(false)
    }
  }

  return (
    <div className="admin-notification-center" ref={centerRef}>
      <button type="button" className="admin-notification-trigger" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(value => !value)}>
        <Bell size={18} />
        {unreadCount > 0 && <span className="admin-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && <section className="admin-notification-popover" role="dialog" aria-label="Admin notifications">
        <div className="admin-notification-heading">
          <div><span className="eyebrow">TAJ MENNA / UPDATES</span><h2>Notifications</h2></div>
          <div className="admin-notification-heading-actions">
            {unreadCount > 0 && <button type="button" className="admin-notification-mark-all" onClick={() => void markAllRead()}><CheckCheck size={14}/> Mark all as read</button>}
            <button type="button" className="admin-notification-close" aria-label="Close notifications" onClick={() => setOpen(false)}><X size={20} aria-hidden="true" /></button>
          </div>
        </div>
        {permission === 'default' && <button type="button" className="admin-notification-permission" onClick={() => void enableBrowserNotifications()}>Enable browser notifications</button>}
        {permission === 'denied' && <p className="admin-notification-permission-note">Browser notifications are blocked. Allow them in your browser’s site settings.</p>}
        {permission === 'unsupported' && <p className="admin-notification-permission-note">Browser notifications aren’t supported here.</p>}
        {(devicePushState === 'active' || devicePushState === 'inactive') && <div className="admin-notification-device-controls">
          {devicePushState === 'active' && <button type="button" className="admin-notification-device-push active" aria-label="Turn off device push notifications" disabled={devicePushBusy} onClick={() => void toggleDevicePush()}>{devicePushBusy ? 'Updating device alerts…' : 'Device alerts active'}</button>}
          {devicePushState === 'active' && <button type="button" className="admin-notification-device-push" disabled={testPushBusy} onClick={() => void sendTestPush()}>{testPushBusy ? 'Sending test push…' : 'Send test push'}</button>}
          {devicePushState === 'inactive' && <button type="button" className="admin-notification-device-push" aria-label="Enable device push notifications" disabled={devicePushBusy} onClick={() => void toggleDevicePush()}>{devicePushBusy ? 'Enabling device alerts…' : 'Enable device push notifications'}</button>}
        </div>}
        {devicePushState === 'checking' && <p className="admin-notification-permission-note">Checking device push support…</p>}
        {devicePushState === 'unconfigured' && <p className="admin-notification-permission-note">Device push notifications are not configured yet.</p>}
        {devicePushState === 'unsupported' && iosInstallRequired && <p className="admin-notification-permission-note">On iPhone, tap Share → Add to Home Screen first to enable lock-screen alerts.</p>}
        {devicePushState === 'unsupported' && !iosInstallRequired && <p className="admin-notification-permission-note">This browser does not support device push notifications.</p>}
        <div className="admin-notification-list" key={showAllNotifications ? 'all' : currentPage}>
          {items.length === 0 ? <p className="admin-notification-empty">You’re all caught up.</p> : visibleItems.map(item => <div className={`admin-notification-item${item.is_read ? '' : ' unread'}`} key={item.id}>
            <button type="button" className="admin-notification-open" aria-label={`Open notification: ${item.title}`} onClick={() => void markReadAndNavigate(item)}>
              <span className="admin-notification-indicator" aria-hidden="true">{item.is_read ? <Check size={13}/> : <i/>}</span>
              <span className="admin-notification-copy"><strong>{item.title}</strong><span>{item.message}</span><time dateTime={item.created_at}>{relativeTime(item.created_at)}</time></span>
            </button>
            {!item.is_read && <button type="button" className="admin-notification-dismiss" aria-label={`Mark ${item.title} as read`} title="Mark as read" onClick={event => void dismissNotification(item.id, event)}><Check size={15} aria-hidden="true"/></button>}
          </div>)}
        </div>
        {items.length > notificationsPerPage && <nav className="admin-notification-pagination" aria-label="Notification pages">
          <span aria-live="polite">{showAllNotifications ? `1-${items.length}` : `${pageStart + 1}-${Math.min(pageStart + notificationsPerPage, items.length)}`} of {items.length}</span>
          <div>
            <button type="button" aria-label="Previous notifications" disabled={showAllNotifications || currentPage === 0} onClick={() => setNotificationPage(currentPage - 1)}>Prev</button>
            <button type="button" aria-label="Next notifications" disabled={showAllNotifications || currentPage >= pageCount - 1} onClick={() => setNotificationPage(currentPage + 1)}>Next</button>
            <button type="button" aria-pressed={showAllNotifications} onClick={() => setShowAllNotifications(value => !value)}>{showAllNotifications ? 'Show pages' : 'View all'}</button>
          </div>
        </nav>}
      </section>}
    </div>
  )
}
