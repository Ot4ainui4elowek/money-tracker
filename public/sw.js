// Service worker: приложение открывается без сети и ставится на рабочий стол.
// VERSION и ASSETS подставляет сборка (vite.config.ts): новая сборка = новый кэш.
const VERSION = 'dev'
const ASSETS = []
const CACHE = `money-tracker-${VERSION}`
const SCOPE = self.registration.scope
const SHELL = ['', 'index.html', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png']

// Все файлы сборки (включая экраны, которые грузятся по требованию) кладём в кэш сразу,
// чтобы приложение целиком работало без сети уже после первого визита.
async function precache() {
  const cache = await caches.open(CACHE)
  await cache.addAll([...SHELL, ...ASSETS].map(p => new URL(p, SCOPE).toString()))
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('money-tracker-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET')
    return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin)
    return

  // Страница: сначала сеть (свежая версия), без сети — из кэша.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then(c => c.put(new URL('index.html', SCOPE).toString(), copy))
          return res
        })
        .catch(() => caches.match(new URL('index.html', SCOPE).toString())),
    )
    return
  }

  // Файлы сборки: из кэша, параллельно обновляем.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then(c => c.put(request, copy))
          }
          return res
        })
        .catch(() => cached)
      return cached || network
    }),
  )
})
