// Runs in the background: opens the app without a signal, and shows alerts while it is closed.
// The build fills these two in (vite.config.ts); in development nothing is stored ahead.
const VERSION = 'dev'
const FILES = []
const CACHE = `sitecord-${VERSION}`

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('sitecord-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  // Live data is never stored here; the app keeps its own copy, cleared on signing out.
  if (VERSION === 'dev' || request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') e.respondWith(page(request))
  else if (url.pathname.startsWith('/assets/')) e.respondWith(asset(request))
  else e.respondWith(fetch(request).catch(() => caches.match(request).then((hit) => hit ?? Response.error())))
})

/** The newest page when the network answers soon, otherwise the stored one. */
async function page(request) {
  const stored = await caches.match('/')
  if (!stored) return fetch(request)
  const patience = new Promise((ok) => setTimeout(ok, 4000, null))
  const fresh = fetch(request).catch(() => null)
  const res = await Promise.race([fresh, patience])
  return res?.ok ? res : stored
}

/** Built files never change under the same name, so a stored copy is always right. */
async function asset(request) {
  const hit = await caches.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok) {
    const copy = res.clone()
    caches.open(CACHE).then((c) => c.put(request, copy))
  }
  return res
}

const alreadyShown = (window, id) =>
  new Promise((ok) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = (e) => ok(e.data === true)
    setTimeout(ok, 1500, false)
    window.postMessage({ shown: id }, [port2])
  })

self.addEventListener('push', (e) => {
  const n = e.data?.json() ?? { title: 'SiteCord' }
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      // Stay quiet only if an open app says it already showed this one. A page can look open for a while
      // after it was closed, or have lost its connection. Safari insists that every push is shown.
      const safari = /Safari\//.test(navigator.userAgent) && !/Chrom/.test(navigator.userAgent)
      if (!safari && (await Promise.all(windows.map((w) => alreadyShown(w, n.id)))).includes(true)) return
      return self.registration.showNotification(n.title, { body: n.body ?? undefined, tag: n.id, icon: '/icon-192.png', lang: n.lang, dir: n.lang === 'ur' ? 'rtl' : 'ltr', data: { link: n.link ?? '/' } })
    }),
  )
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const { link } = e.notification.data
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((w) => w.visibilityState === 'visible') ?? windows[0]
      if (!open) return self.clients.openWindow(link)
      open.postMessage({ go: link })
      return open.focus()
    }),
  )
})
