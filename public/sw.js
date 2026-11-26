/* Taj Menna Web Push service worker. */
self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : '' }
  }

  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Taj Menna'
  const body = typeof payload.body === 'string' && payload.body.trim() ? payload.body : 'You have a new update.'
  const tag = typeof payload.tag === 'string' ? payload.tag : 'taj-menna-admin'
  const path = typeof payload.url === 'string' && payload.url.startsWith('/admin') ? payload.url : '/admin'

  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag,
    data: { url: path },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = typeof event.notification.data?.url === 'string' && event.notification.data.url.startsWith('/admin')
    ? event.notification.data.url
    : '/admin'
  const target = new URL(path, self.location.origin).href

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin)) {
        if (client.url !== target && 'navigate' in client) await client.navigate(target)
        return client.focus()
      }
    }
    return self.clients.openWindow(target)
  })())
})
