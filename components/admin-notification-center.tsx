'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Check, CheckCheck } from 'lucide-react'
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

  const refresh = useCallback(async () => {
    const { data, error } = await client.from('notifications').select('id,type,title,message,link,metadata,is_read,created_at').order('created_at', { ascending: false }).limit(20)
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
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        const incoming = payload.new as AdminNotification
        if (!incoming?.id) return
        setItems(current => current.some(item => item.id === incoming.id) ? current : [incoming, ...current].slice(0, 20))
        void refreshUnreadCount()
        toast(incoming.title, { description: incoming.message, duration: 6000 })
        if ('Notification' in window && window.Notification.permission === 'granted') {
          new window.Notification(incoming.title, { body: incoming.message, icon: '/icon.png' })
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications' }, (payload) => {
        const updated = payload.new as AdminNotification
        setItems(current => current.map(item => item.id === updated.id ? updated : item))
        void refreshUnreadCount()
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void refresh()
          void refreshUnreadCount()
        }
      })

    return () => { void client.removeChannel(channel) }
  }, [client, refresh, refreshUnreadCount])

  const markReadAndNavigate = async (item: AdminNotification) => {
    if (!item.is_read) {
      const { error } = await client.from('notifications').update({ is_read: true }).eq('id', item.id)
      if (error) console.error('[Taj Menna] Could not mark notification as read:', error.message)
      else {
        setItems(current => current.map(value => value.id === item.id ? { ...value, is_read: true } : value))
        void refreshUnreadCount()
      }
    }
    setOpen(false)
    const destination = item.link?.startsWith('/admin/') && !item.link.startsWith('//') ? item.link : '/admin'
    router.push(destination)
  }

  const markAllRead = async () => {
    const { error } = await client.from('notifications').update({ is_read: true }).eq('is_read', false)
    if (error) {
      toast.error('Could not mark notifications as read.')
      return
    }
    setItems(current => current.map(item => ({ ...item, is_read: true })))
    setUnreadCount(0)
  }

  const enableBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      setPermission('unsupported')
      return
    }
    setPermission(await window.Notification.requestPermission())
  }

  return (
    <div className="admin-notification-center">
      <button type="button" className="admin-notification-trigger" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(value => !value)}>
        <Bell size={18} />
        {unreadCount > 0 && <span className="admin-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && <section className="admin-notification-popover" role="dialog" aria-label="Admin notifications">
        <div className="admin-notification-heading">
          <div><span className="eyebrow">TAJ MENNA / UPDATES</span><h2>Notifications</h2></div>
          {unreadCount > 0 && <button type="button" className="admin-notification-mark-all" onClick={() => void markAllRead()}><CheckCheck size={14}/> Mark all as read</button>}
        </div>
        {permission === 'default' && <button type="button" className="admin-notification-permission" onClick={() => void enableBrowserNotifications()}>Enable browser notifications</button>}
        {permission === 'denied' && <p className="admin-notification-permission-note">Browser notifications are blocked. Allow them in your browser’s site settings.</p>}
        {permission === 'unsupported' && <p className="admin-notification-permission-note">Browser notifications aren’t supported here.</p>}
        <div className="admin-notification-list">
          {items.length === 0 ? <p className="admin-notification-empty">You’re all caught up.</p> : items.map(item => <button type="button" className={`admin-notification-item${item.is_read ? '' : ' unread'}`} key={item.id} onClick={() => void markReadAndNavigate(item)}>
            <span className="admin-notification-indicator" aria-hidden="true">{item.is_read ? <Check size={13}/> : <i/>}</span>
            <span className="admin-notification-copy"><strong>{item.title}</strong><span>{item.message}</span><time dateTime={item.created_at}>{relativeTime(item.created_at)}</time></span>
          </button>)}
        </div>
      </section>}
    </div>
  )
}
