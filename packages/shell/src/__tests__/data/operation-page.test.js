import { describe, it, expect, afterEach, vi } from 'vitest'
import dataMessages from '@sylvia-iot/mfe-data/i18n'
import { createFakeApi, tokenInfo, mountCorePage } from '../core/helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const { default: OperationDataPage } = await import('@sylvia-iot/mfe-data/src/pages/OperationDataPage.vue')

const OPS = [
  { dataId: 'o1', reqTime: '2026-12-05T00:00:00Z', latency: 3, status: 204, method: 'PATCH', path: '/coremgr/api/v1/unit/u1' },
  { dataId: 'o2', reqTime: '2026-12-05T00:00:01Z', latency: 5, status: 400, method: 'POST', path: '/coremgr/api/v1/unit/join', errCode: 'err_broker_invite_invalid' },
]

describe('OperationDataPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should show the error code column, empty for successful operations', async () => {
    fake.api = createFakeApi({
      'GET /auth/tokeninfo': tokenInfo(),
      'GET /api/v1/coremgr-opdata/list': () => ({ data: { data: OPS } }),
      'GET /api/v1/coremgr-opdata/count': () => ({ data: { data: { count: 2 } } }),
    })
    const { wrapper } = await mountCorePage(OperationDataPage, { messages: dataMessages['en-US'] })

    const headers = wrapper.findAll('thead th')
    const index = headers.findIndex((th) => th.text() === 'Error Code')
    expect(index).toBeGreaterThan(-1)
    // Hidden on small screens.
    expect(headers[index].classes()).toContain('gt-sm')

    const cells = wrapper.findAll('tbody tr').map((tr) => tr.findAll('td')[index].text())
    expect(cells).toEqual(['', 'err_broker_invite_invalid'])
  })
})
