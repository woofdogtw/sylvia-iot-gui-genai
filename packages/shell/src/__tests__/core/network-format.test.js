import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createFakeApi, tokenInfo, mountCorePage, fieldByLabel, waitDialog, clickDialogButton } from './helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const { Notify } = await import('quasar')
const { default: NetworkPage } = await import('@sylvia-iot/mfe-core/src/pages/NetworkPage.vue')

const NETWORKS = [
  { networkId: 'n1', unitId: 'u1', code: 'json-net', hostUri: 'mqtt://localhost', createdAt: '2026-12-05T00:00:00Z' },
  { networkId: 'n2', unitId: 'u1', code: 'pb-net', hostUri: 'mqtt://localhost', format: 'protobuf', createdAt: '2026-12-05T00:00:00Z' },
]

function setup() {
  fake.api = createFakeApi({
    'GET /auth/tokeninfo': tokenInfo({ roles: { admin: true } }),
    'GET /api/v1/unit/list': () => ({ data: { data: [{ unitId: 'u1', code: 'u1', ownerId: 'me' }] } }),
    'GET /api/v1/network/list': () => ({ data: { data: NETWORKS } }),
    'GET /api/v1/network/count': () => ({ data: { data: { count: 2 } } }),
    'POST /api/v1/network': () => ({ data: { data: { networkId: 'n3' } } }),
    'PATCH /api/v1/network/n1': () => ({ data: {} }),
  })
}

describe('NetworkPage format', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should show the format column, with JSON for a missing value', async () => {
    setup()
    const { wrapper } = await mountCorePage(NetworkPage)
    const headers = wrapper.findAll('thead th').map((th) => th.text())
    const formatIndex = headers.indexOf('Format')
    expect(formatIndex).toBeGreaterThan(-1)

    const cells = wrapper.findAll('tbody tr').map((tr) => tr.findAll('td')[formatIndex].text())
    expect(cells).toEqual(['JSON', 'Protocol Buffers'])
  })

  it('should send the format when creating a network', async () => {
    setup()
    const { wrapper } = await mountCorePage(NetworkPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    await wrapper.find('button[title="Add"]').trigger('click')
    await flushPromises()
    await fieldByLabel(wrapper, 'QInput', 'Code').setValue('net')
    await fieldByLabel(wrapper, 'QInput', 'Host URI').setValue('mqtt://localhost')
    await flushPromises()
    clickDialogButton('OK')
    await flushPromises()

    const [, body] = fake.api.post.mock.calls.find(([url]) => url.endsWith('/api/v1/network'))
    expect(body.data.format).toBe('json')
  })

  it('should send the format on edit only when it changed', async () => {
    setup()
    const { wrapper } = await mountCorePage(NetworkPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    const editButton = () => wrapper.findAll('tbody tr')[0].findAll('.q-btn').find((b) => b.text() === 'edit')

    await editButton().trigger('click')
    await waitDialog()
    clickDialogButton('OK')
    await flushPromises()
    expect(fake.api.patch.mock.calls[0][1].data).not.toHaveProperty('format')

    await editButton().trigger('click')
    await waitDialog()
    fieldByLabel(wrapper, 'QSelect', 'Format').vm.$emit('update:model-value', 'protobuf')
    await flushPromises()
    clickDialogButton('OK')
    await flushPromises()
    expect(fake.api.patch.mock.calls[1][1].data.format).toBe('protobuf')
  })
})
