import { Notify } from 'quasar'
import { getAccessToken } from './auth-token.js'

/** Service Worker file in the shell's `public/` folder, served from the application root. */
export const CSV_WORKER_FILE = 'csv-download-sw.js'
/** Path (under the application base) that the worker answers with the download. */
export const CSV_DOWNLOAD_PREFIX = '__csv-download__/'
/** How long the page waits for the worker. */
const WORKER_TIMEOUT_MS = 60000
/** How long the hidden iframe stays after the download started. */
const IFRAME_LIFETIME_MS = 60000

/**
 * Build the CSV export URL: the given filters without `undefined`, `null` or empty values, plus
 * `format=csv` and `limit=0` (all rows).
 *
 * @param {string} url - Full list API URL (from `coremgrUrl()` or `dataUrl()`).
 * @param {object} [params] - Filter parameters.
 * @returns {string}
 */
export function buildCsvUrl(url, params = {}) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null || value === '') continue
    if (key === 'format' || key === 'limit' || key === 'offset') continue
    query.set(key, String(value))
  }
  query.set('format', 'csv')
  query.set('limit', '0')
  return `${url}${url.includes('?') ? '&' : '?'}${query}`
}

/**
 * Choose how to save the file.
 * - `picker`: File System Access API (Chromium), streams to the chosen file with progress.
 * - `worker`: Service Worker (secure contexts, for example Firefox and Safari), streams through the
 *   browser's download manager.
 * - `blob`: keeps the whole file in memory (insecure contexts such as `http://<LAN IP>`).
 *
 * @param {Window} [win]
 * @returns {'picker' | 'worker' | 'blob'}
 */
export function chooseCsvStrategy(win = window) {
  if (typeof win.showSaveFilePicker === 'function') return 'picker'
  if (win.isSecureContext && win.navigator && 'serviceWorker' in win.navigator) return 'worker'
  return 'blob'
}

/**
 * An error shaped like an axios error, so that the standard error display can show it.
 */
export function httpError(status, statusText, bodyText) {
  let data = null
  try {
    data = bodyText ? JSON.parse(bodyText) : null
  } catch {
    data = bodyText ? { message: bodyText } : null
  }
  const err = new Error(`HTTP ${status}`)
  err.response = { status, statusText: statusText || '', data }
  return err
}

/**
 * Export CSV from a list API.
 *
 * On Chromium the save-file picker opens first, while the click's user activation is still valid.
 * API errors are thrown as axios-like errors (`error.response.status/data`). Cancelling the picker
 * resolves without an error.
 *
 * @param {string} url - Full list API URL (from `coremgrUrl()` or `dataUrl()`).
 * @param {string} filename - Suggested file name (e.g. 'users.csv').
 * @param {object} [params] - Filter parameters.
 * @returns {Promise<void>}
 */
export async function exportCsv(url, filename, params = {}) {
  const csvUrl = buildCsvUrl(url, params)
  const strategy = chooseCsvStrategy()

  if (strategy === 'picker') {
    let handle
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'CSV', accept: { 'text/csv': ['.csv'] } }],
      })
    } catch (err) {
      if (err?.name === 'AbortError') return
      handle = null // For example, a SecurityError: fall back to the other strategies.
    }
    if (handle) {
      await streamToFile(handle, csvUrl)
      return
    }
  }

  if (strategy !== 'blob') {
    let worker = null
    try {
      worker = await getCsvWorker()
    } catch {
      worker = null
    }
    if (worker) {
      await downloadWithWorker(worker, csvUrl, filename)
      return
    }
  }

  await blobDownload(csvUrl, filename)
}

/**
 * `fetch` with the access token; after a 401, refresh the token and try once more.
 */
async function fetchWithAuth(url) {
  let token = await getAccessToken()
  let response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (response.status === 401) {
    token = await getAccessToken({ forceRefresh: true })
    response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  }
  return response
}

async function throwResponseError(response) {
  const body = await response.text().catch(() => '')
  throw httpError(response.status, response.statusText, body)
}

/**
 * Strategy 1: stream to a file chosen with the save-file picker. A failed response aborts the
 * writable stream, so no partial file content is kept.
 */
async function streamToFile(handle, url) {
  const writable = await handle.createWritable()
  let response
  try {
    response = await fetchWithAuth(url)
  } catch (err) {
    await writable.abort().catch(() => {})
    throw err
  }
  if (!response.ok) {
    await writable.abort().catch(() => {})
    await throwResponseError(response)
  }

  const reader = response.body.getReader()
  let downloaded = 0
  const dismiss = Notify.create({
    group: false,
    spinner: true,
    message: 'Downloading... 0 B',
    timeout: 0,
    position: 'bottom',
  })
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      await writable.write(value)
      downloaded += value.byteLength
      dismiss({ message: `Downloading... ${formatBytes(downloaded)}` })
    }
    await writable.close()
  } catch (err) {
    await writable.abort().catch(() => {})
    throw err
  } finally {
    dismiss()
  }
}

let workerPromise = null

/** The application base URL (the directory of the page, without the hash). */
function appBaseUrl() {
  return new URL('.', document.baseURI)
}

function waitActivated(registration) {
  if (registration.active) return Promise.resolve(registration.active)
  const sw = registration.installing || registration.waiting
  if (!sw) return Promise.reject(new Error('No Service Worker'))
  return new Promise((resolve, reject) => {
    sw.addEventListener('statechange', () => {
      if (sw.state === 'activated') resolve(sw)
      else if (sw.state === 'redundant') reject(new Error('Service Worker is redundant'))
    })
  })
}

/**
 * Register the CSV download Service Worker on first use and resolve to the active worker.
 * @returns {Promise<ServiceWorker>}
 */
export function getCsvWorker() {
  if (!workerPromise) {
    workerPromise = navigator.serviceWorker
      .register(new URL(CSV_WORKER_FILE, appBaseUrl()).href)
      .then(waitActivated)
      .catch((err) => {
        workerPromise = null
        throw err
      })
  }
  return workerPromise
}

/** Reset the cached worker (tests). */
export function resetCsvWorker() {
  workerPromise = null
}

function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Strategy 2, one attempt: register the download with the worker over a `MessageChannel`, then
 * point a hidden iframe at `<base>__csv-download__/<id>`. The worker fetches the CSV with the token
 * and answers with `Content-Disposition: attachment`, so the browser saves the file as it streams.
 *
 * @returns {Promise<{ ok: boolean, status: number, statusText?: string, body?: string }>}
 */
export function workerDownloadOnce(worker, url, token, filename) {
  return new Promise((resolve, reject) => {
    const id = randomId()
    const channel = new MessageChannel()
    let iframe = null
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('CSV download timed out'))
    }, WORKER_TIMEOUT_MS)

    function cleanup() {
      clearTimeout(timer)
      channel.port1.close()
    }

    channel.port1.onmessage = (event) => {
      const msg = event.data || {}
      if (msg.id !== id) return
      if (msg.type === 'registered') {
        iframe = document.createElement('iframe')
        iframe.style.display = 'none'
        iframe.src = new URL(CSV_DOWNLOAD_PREFIX + id, appBaseUrl()).href
        document.body.appendChild(iframe)
        // Removing the iframe right away could cancel the download in some browsers.
        setTimeout(() => iframe.remove(), IFRAME_LIFETIME_MS)
      } else if (msg.type === 'status') {
        cleanup()
        resolve(msg)
      }
    }
    worker.postMessage({ type: 'register', id, url, token, filename }, [channel.port2])
  })
}

async function downloadWithWorker(worker, url, filename) {
  let result = await workerDownloadOnce(worker, url, await getAccessToken(), filename)
  if (!result.ok && result.status === 401) {
    result = await workerDownloadOnce(worker, url, await getAccessToken({ forceRefresh: true }), filename)
  }
  if (!result.ok) {
    if (!result.status) throw new Error(result.body || 'Network error')
    throw httpError(result.status, result.statusText, result.body)
  }
}

/** Strategy 3: download the whole file into a Blob, then save it. */
async function blobDownload(url, filename) {
  const response = await fetchWithAuth(url)
  if (!response.ok) {
    await throwResponseError(response)
  }
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = filename
  a.click()
  URL.revokeObjectURL(objectUrl)
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
