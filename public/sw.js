/* SnapWords service worker: offline app shell + AI runtime */
const CACHE_NAME = 'snapwords-shell-v5'
const CACHE_PREFIX = 'snapwords-shell-'
// 构建时由 vite.config.ts 注入：dist/assets 下所有带哈希的 JS / CSS / 字体（部署版还含很小 mjs，不含大块 WASM）
const BUILD_ASSETS = []
const CORE_SHELL = [
  '/',
  '/index.html',
  '/widget.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
]

async function cacheEntry(cache, url, requestInit) {
  try {
    const response = await fetch(url, requestInit)
    if (response && response.ok) await cache.put(url, response.clone())
    return response
  } catch {
    return undefined
  }
}

async function precache() {
  const cache = await caches.open(CACHE_NAME)
  await Promise.allSettled(CORE_SHELL.map((url) => cacheEntry(cache, url)))

  // 从入口 HTML 里找出带哈希的 JS / CSS，离线时也能直接打开
  for (const page of ['/index.html', '/widget.html']) {
    try {
      const response = await fetch(page, { cache: 'reload' })
      if (!response.ok) continue
      const html = await response.text()
      await cache.put(page, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
      const assets = new Set()
      for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) assets.add(match[1])
      await Promise.allSettled([...assets].map((url) => cache.add(url)))
    } catch {
      // 离线安装时走运行时缓存
    }
  }

  // 构建产物里的所有 JS / CSS / 字体（包含按需加载的识别模型代码）
  await Promise.allSettled(BUILD_ASSETS.map((url) => cache.add(url).catch(() => undefined)))

  // 注意：OWLv2 模型约 160MB，不在这里预缓存；它由 Transformers.js 在首次使用时
  // 写入自己的 Cache Storage，避免同一份权重在离线缓存里存两份。
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache())
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // 只清理旧版本的应用外壳缓存！Transformers.js 的模型/WASM 缓存（transformers-cache）
      // 必须保留，否则每次发布新版 Service Worker 都会导致用户重新下载 160MB 模型。
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // 识别模型、分块文件由 Transformers.js 的缓存 / HTTP 缓存管理，SW 不再重复缓存一份
  // （否则 160MB 模型 + 190MB 分块会在用户设备上占用双倍空间）。
  if (url.pathname.includes('/models/') || url.pathname.startsWith('/__owl-chunks/') || url.pathname.startsWith('/__owl-manifests/')) return

  // 页面导航：网络优先，离线时回退到缓存的应用外壳
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined)
          }
          return response
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME)
          const fallback = url.pathname.endsWith('/widget.html') ? '/widget.html' : '/index.html'
          return (
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(fallback)) ||
            Response.error()
          )
        }),
    )
    return
  }

  // 静态资源、字体与识别模型：缓存优先，同时后台静默更新
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request)
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            cache.put(request, response.clone()).catch(() => undefined)
          }
          return response
        })
        .catch(() => undefined)

      if (cached) {
        event.waitUntil(network.catch(() => undefined))
        return cached
      }
      return (await network) || Response.error()
    }),
  )
})
