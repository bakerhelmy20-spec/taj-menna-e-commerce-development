/* Taj Menna Web Push service worker. */
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let payload = {}
    if (event.data) {
      // Read the message once. Some push services send plain text instead of JSON.
      const raw = event.data.text()
      try {
        const parsed = JSON.parse(raw)
        payload = parsed && typeof parsed === 'object' ? parsed : { body: raw }
      } catch {
        payload = { body: raw }
      }
    }

    const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title : 'Taj Menna'
    const body = typeof payload.body === 'string' && payload.body.trim() ? payload.body : 'You have a new update.'
    const tag = typeof payload.tag === 'string' ? payload.tag : 'taj-menna-admin'
    const path = typeof payload.url === 'string' && /^\/admin(?:\/|$)/.test(payload.url) ? payload.url : '/admin'

    await self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag,
      data: { url: path },
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = typeof event.notification.data?.url === 'string' && /^\/admin(?:\/|$)/.test(event.notification.data.url)
    ? event.notification.data.url
    : '/admin'
  const target = new URL(path, self.location.origin).href

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const sameWindow = windows.find(client => client.url === target)
    if (sameWindow) return sameWindow.focus()
    const sameOriginWindow = windows.find(client => client.url.startsWith(self.location.origin))
    if (sameOriginWindow && 'navigate' in sameOriginWindow) {
      await sameOriginWindow.navigate(target)
      return sameOriginWindow.focus()
    }
    return self.clients.openWindow(target)
  })())
})
