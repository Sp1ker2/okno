// The site itself opens without a connection; the answers of the services are kept by the site.
const NAME = 'okno-1'
addEventListener('install', () => skipWaiting())
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key !== NAME) await caches.delete(key)
  await clients.claim()
})()))
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const forever = url.pathname.includes('/assets/') // the name changes together with the content
  e.respondWith((async () => {
    const cache = await caches.open(NAME)
    const kept = await cache.match(e.request, { ignoreSearch: true })
    if (forever && kept) return kept
    try {
      const fresh = await fetch(e.request)
      if (fresh.ok) await cache.put(e.request, fresh.clone())
      return fresh
    } catch (error) {
      if (kept) return kept
      throw error
    }
  })())
})
