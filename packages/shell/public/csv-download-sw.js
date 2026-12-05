/*
 * CSV download Service Worker.
 *
 * Browsers without the File System Access API (Firefox, Safari) cannot stream a fetch response to
 * a file. The page registers a download with this worker (ID, upstream URL, access token, file
 * name) over a MessageChannel and then opens `<base>__csv-download__/<id>` in a hidden iframe. The
 * worker fetches the upstream URL with the token and answers with `Content-Disposition: attachment`,
 * so the browser's download manager saves the file while it streams.
 *
 * The worker only answers its own path. It never calls `respondWith` for any other request and does
 * not cache anything, so it does not change how the application loads.
 */

const DOWNLOAD_PREFIX = '__csv-download__/'
const PENDING_TTL_MS = 60000

/** id → { url, token, filename, port, timer } */
const pending = new Map()

self.addEventListener('install', () => {
  self.skipWaiting()
})

function isString(value) {
  return typeof value === 'string' && value.length > 0
}

self.addEventListener('message', (event) => {
  const msg = event.data
  const port = event.ports && event.ports[0]
  if (!msg || msg.type !== 'register' || !port) return
  if (!isString(msg.id) || !isString(msg.url) || !isString(msg.filename) || typeof msg.token !== 'string') return

  let upstream
  try {
    upstream = new URL(msg.url)
  } catch {
    return
  }
  if (upstream.protocol !== 'http:' && upstream.protocol !== 'https:') return

  const previous = pending.get(msg.id)
  if (previous) clearTimeout(previous.timer)
  // Discard the entry (and the token) if it is not used in time.
  const timer = setTimeout(() => pending.delete(msg.id), PENDING_TTL_MS)
  pending.set(msg.id, { url: upstream.href, token: msg.token, filename: msg.filename, port, timer })
  port.postMessage({ type: 'registered', id: msg.id })
})

/**
 * `Content-Disposition` with an ASCII fallback name and the UTF-8 encoded name (RFC 6266).
 */
function contentDisposition(filename) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

async function download(id, entry) {
  let upstream
  try {
    upstream = await fetch(entry.url, {
      headers: { Authorization: `Bearer ${entry.token}` },
      cache: 'no-store',
      credentials: 'omit',
    })
  } catch (err) {
    entry.port.postMessage({ type: 'status', id, ok: false, status: 0, body: String((err && err.message) || err) })
    // 204: the iframe does not navigate and no file is downloaded.
    return new Response(null, { status: 204 })
  } finally {
    entry.token = ''
  }

  if (!upstream.ok) {
    const body = await upstream.text().catch(() => '')
    entry.port.postMessage({ type: 'status', id, ok: false, status: upstream.status, statusText: upstream.statusText, body })
    return new Response(null, { status: 204 })
  }

  entry.port.postMessage({ type: 'status', id, ok: true, status: upstream.status })
  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': contentDisposition(entry.filename),
      'Cache-Control': 'no-store',
    },
  })
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  const base = new URL(DOWNLOAD_PREFIX, self.registration.scope).href
  if (request.method !== 'GET' || !request.url.startsWith(base)) return

  const id = request.url.slice(base.length).split(/[?#]/)[0]
  const entry = pending.get(id)
  if (!entry) {
    event.respondWith(new Response(null, { status: 404 }))
    return
  }
  // Single use.
  pending.delete(id)
  clearTimeout(entry.timer)
  event.respondWith(download(id, entry))
})
