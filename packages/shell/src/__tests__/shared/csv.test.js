import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const { Notify } = vi.hoisted(() => ({ Notify: { create: vi.fn(() => vi.fn()) } }))
vi.mock('quasar', () => ({ Notify }))

const csv = await import('@sylvia-iot/shared/utils/csv.js')
const { setAccessTokenProvider } = await import('@sylvia-iot/shared/utils/auth-token.js')
const { buildCsvUrl, chooseCsvStrategy, exportCsv, workerDownloadOnce, resetCsvWorker } = csv

function csvResponse(text = 'a,b\n1,2\n', init = {}) {
  return new Response(text, { status: 200, ...init })
}

function errorResponse(status, body) {
  return new Response(JSON.stringify(body), { status, statusText: 'Bad', headers: { 'Content-Type': 'application/json' } })
}

describe('buildCsvUrl()', () => {
  it('should drop empty filters and add format=csv and limit=0', () => {
    const url = new URL(buildCsvUrl('http://localhost:1080/coremgr/api/v1/device/list', {
      unit: 'u1', contains: undefined, network: null, addr: '', limit: 20, offset: 40, sort: 'name:asc',
    }))
    expect(url.pathname).toBe('/coremgr/api/v1/device/list')
    expect([...url.searchParams.entries()]).toEqual([
      ['unit', 'u1'], ['sort', 'name:asc'], ['format', 'csv'], ['limit', '0'],
    ])
    expect(url.search).not.toContain('undefined')
    expect(url.search).not.toContain('null')
  })
})

describe('chooseCsvStrategy()', () => {
  it('should prefer the save-file picker, then the Service Worker, then Blob', () => {
    expect(chooseCsvStrategy({ showSaveFilePicker() {}, isSecureContext: true, navigator: { serviceWorker: {} } })).toBe('picker')
    expect(chooseCsvStrategy({ isSecureContext: true, navigator: { serviceWorker: {} } })).toBe('worker')
    expect(chooseCsvStrategy({ isSecureContext: false, navigator: { serviceWorker: {} } })).toBe('blob')
    expect(chooseCsvStrategy({ isSecureContext: true, navigator: {} })).toBe('blob')
  })
})

describe('exportCsv() with the save-file picker', () => {
  let order
  let writable

  beforeEach(() => {
    order = []
    writable = {
      write: vi.fn(async () => { order.push('write') }),
      close: vi.fn(async () => { order.push('close') }),
      abort: vi.fn(async () => { order.push('abort') }),
    }
    window.showSaveFilePicker = vi.fn(async () => {
      order.push('picker')
      return { createWritable: async () => writable }
    })
    setAccessTokenProvider(async ({ forceRefresh }) => (forceRefresh ? 'new-token' : 'token'))
  })

  afterEach(() => {
    delete window.showSaveFilePicker
    setAccessTokenProvider(null)
    vi.unstubAllGlobals()
  })

  it('should open the picker before sending the request, then stream to the file', async () => {
    const fetchMock = vi.fn(async () => { order.push('fetch'); return csvResponse() })
    vi.stubGlobal('fetch', fetchMock)

    await exportCsv('http://localhost:1080/coremgr/api/v1/unit/list', 'units.csv', { contains: 'a' })

    expect(order[0]).toBe('picker')
    expect(order[1]).toBe('fetch')
    expect(order.at(-1)).toBe('close')
    expect(window.showSaveFilePicker).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'units.csv' }))
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:1080/coremgr/api/v1/unit/list?contains=a&format=csv&limit=0')
    expect(init.headers.Authorization).toBe('Bearer token')
  })

  it('should not send the request when the picker is cancelled', async () => {
    window.showSaveFilePicker = vi.fn(async () => { throw Object.assign(new Error('cancel'), { name: 'AbortError' }) })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(exportCsv('http://x/list', 'x.csv')).resolves.toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('should abort the file and throw an axios-like error on a failed response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => errorResponse(400, { code: 'err_param', message: 'bad unit' })))

    const err = await exportCsv('http://x/list', 'x.csv').catch((e) => e)
    expect(err.response.status).toBe(400)
    expect(err.response.data).toEqual({ code: 'err_param', message: 'bad unit' })
    expect(writable.abort).toHaveBeenCalled()
    expect(writable.write).not.toHaveBeenCalled()
    expect(writable.close).not.toHaveBeenCalled()
  })

  it('should refresh the token and retry once after 401', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValueOnce(csvResponse())
    vi.stubGlobal('fetch', fetchMock)

    await exportCsv('http://x/list', 'x.csv')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer new-token')
  })
})

describe('exportCsv() Blob fallback', () => {
  const originalSecure = window.isSecureContext

  beforeEach(() => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    Object.defineProperty(window, 'isSecureContext', { value: originalSecure, configurable: true })
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('should download into a Blob in insecure contexts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => csvResponse()))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    await exportCsv('http://x/list', 'x.csv')
    expect(URL.createObjectURL).toHaveBeenCalled()
    expect(click).toHaveBeenCalled()
  })

  it('should throw API errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => errorResponse(403, { code: 'err_perm', message: 'no' })))
    const err = await exportCsv('http://x/list', 'x.csv').catch((e) => e)
    expect(err.response.status).toBe(403)
    expect(err.response.data.code).toBe('err_perm')
  })
})

describe('workerDownloadOnce() page side', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    resetCsvWorker()
  })

  /** A fake worker that answers like csv-download-sw.js. */
  function fakeWorker(status) {
    return {
      postMessage: vi.fn((msg, [port]) => {
        port.postMessage({ type: 'registered', id: msg.id })
        setTimeout(() => port.postMessage({ type: 'status', id: msg.id, ...status }), 0)
      }),
    }
  }

  it('should register the download, then open the download path in a hidden iframe', async () => {
    const worker = fakeWorker({ ok: true, status: 200 })
    const result = await workerDownloadOnce(worker, 'http://x/list?format=csv', 'token', 'x.csv')

    expect(result).toEqual(expect.objectContaining({ ok: true, status: 200 }))
    const [msg, transfer] = worker.postMessage.mock.calls[0]
    expect(msg).toEqual({ type: 'register', id: expect.stringMatching(/^[0-9a-f]{32}$/), url: 'http://x/list?format=csv', token: 'token', filename: 'x.csv' })
    expect(transfer[0]).toBeInstanceOf(MessagePort)

    const iframe = document.querySelector('iframe')
    expect(iframe.style.display).toBe('none')
    expect(iframe.src).toBe(new URL(`__csv-download__/${msg.id}`, new URL('.', document.baseURI)).href)
  })

  it('should report upstream errors', async () => {
    const worker = fakeWorker({ ok: false, status: 400, statusText: 'Bad Request', body: '{"code":"err_param"}' })
    const result = await workerDownloadOnce(worker, 'http://x/list', 'token', 'x.csv')
    expect(result).toEqual(expect.objectContaining({ ok: false, status: 400, body: '{"code":"err_param"}' }))
  })
})

describe('csv-download-sw.js', () => {
  const SCOPE = 'http://localhost:9000/'
  let listeners
  let fetchMock

  async function loadWorker() {
    const fs = await import('node:fs/promises')
    const path = await import('node:path')
    const code = await fs.readFile(path.resolve(process.cwd(), 'public/csv-download-sw.js'), 'utf8')
    listeners = {}
    const self = {
      registration: { scope: SCOPE },
      skipWaiting: vi.fn(),
      addEventListener: (type, fn) => { listeners[type] = fn },
    }
    fetchMock = vi.fn()
    new Function('self', 'fetch', code)(self, fetchMock)
  }

  function register(msg) {
    const port = { postMessage: vi.fn() }
    listeners.message({ data: { type: 'register', ...msg }, ports: [port] })
    return port
  }

  function fetchEvent(url, method = 'GET') {
    const event = { request: { url, method }, respondWith: vi.fn() }
    listeners.fetch(event)
    return event
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    await loadWorker()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should stream a registered download as an attachment', async () => {
    const port = register({ id: 'abc', url: 'http://localhost:1080/coremgr/api/v1/unit/list?format=csv', token: 't', filename: '單位.csv' })
    expect(port.postMessage).toHaveBeenCalledWith({ type: 'registered', id: 'abc' })

    fetchMock.mockResolvedValue(new Response('a,b\n', { status: 200 }))
    const event = fetchEvent(`${SCOPE}__csv-download__/abc`)
    const response = await event.respondWith.mock.calls[0][0]

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:1080/coremgr/api/v1/unit/list?format=csv', expect.objectContaining({
      headers: { Authorization: 'Bearer t' },
    }))
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('text/csv; charset=utf-8')
    expect(response.headers.get('Content-Disposition')).toBe(
      `attachment; filename="__.csv"; filename*=UTF-8''${encodeURIComponent('單位.csv')}`,
    )
    expect(await response.text()).toBe('a,b\n')
    expect(port.postMessage).toHaveBeenLastCalledWith({ type: 'status', id: 'abc', ok: true, status: 200 })
  })

  it('should answer 204 and report the status when the upstream fails', async () => {
    const port = register({ id: 'e1', url: 'http://localhost:1080/list', token: 't', filename: 'x.csv' })
    fetchMock.mockResolvedValue(new Response('{"code":"err_auth"}', { status: 401, statusText: 'Unauthorized' }))
    const event = fetchEvent(`${SCOPE}__csv-download__/e1`)
    const response = await event.respondWith.mock.calls[0][0]

    expect(response.status).toBe(204)
    expect(port.postMessage).toHaveBeenLastCalledWith({
      type: 'status', id: 'e1', ok: false, status: 401, statusText: 'Unauthorized', body: '{"code":"err_auth"}',
    })
  })

  it('should use a registration only once', async () => {
    register({ id: 'once', url: 'http://localhost:1080/list', token: 't', filename: 'x.csv' })
    fetchMock.mockResolvedValue(new Response('x'))
    await fetchEvent(`${SCOPE}__csv-download__/once`).respondWith.mock.calls[0][0]

    const again = await fetchEvent(`${SCOPE}__csv-download__/once`).respondWith.mock.calls[0][0]
    expect(again.status).toBe(404)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('should discard registrations after 60 seconds', async () => {
    register({ id: 'old', url: 'http://localhost:1080/list', token: 't', filename: 'x.csv' })
    vi.advanceTimersByTime(60001)
    const response = await fetchEvent(`${SCOPE}__csv-download__/old`).respondWith.mock.calls[0][0]
    expect(response.status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('should not intercept other requests', () => {
    expect(fetchEvent(`${SCOPE}index.html`).respondWith).not.toHaveBeenCalled()
    expect(fetchEvent('http://localhost:1080/coremgr/api/v1/unit/list').respondWith).not.toHaveBeenCalled()
    expect(fetchEvent(`${SCOPE}__csv-download__/abc`, 'POST').respondWith).not.toHaveBeenCalled()
  })

  it('should ignore invalid registrations', () => {
    const port = register({ id: 'bad', url: 'javascript:alert(1)', token: 't', filename: 'x.csv' })
    expect(port.postMessage).not.toHaveBeenCalled()
    const port2 = register({ id: '', url: 'http://x/', token: 't', filename: 'x.csv' })
    expect(port2.postMessage).not.toHaveBeenCalled()
  })
})
