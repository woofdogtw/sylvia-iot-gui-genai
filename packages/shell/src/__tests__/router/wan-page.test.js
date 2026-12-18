import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import routerMessages from '@sylvia-iot/mfe-router/i18n'
import {
  createFakeApi, mountCorePage, fieldByLabel, waitDialog, clickDialogButton,
} from '../core/helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const { Notify } = await import('quasar')
const { default: WanPage } = await import('@sylvia-iot/mfe-router/src/pages/WanPage.vue')

const WANS = [
  { wanId: 'wan1', conf: { type: 'ethernet', type4: 'dhcp' }, conn4: { address: '10.0.0.2/24', gateway: '10.0.0.1', dns: [] } },
  { wanId: 'wan2', conf: { type: 'pppoe', pppoe: { username: 'user', password: 'pass' }, metric: 50 }, conn4: { address: '', gateway: '', dns: [] } },
  { wanId: 'wan3', conf: { type: 'disable' }, conn4: { address: '', gateway: '', dns: [] } },
]

function setup() {
  fake.api = {
    ...createFakeApi({ 'GET /api/v1/net/wan': () => ({ data: { data: WANS } }) }),
    put: vi.fn(() => Promise.resolve({ data: {} })),
  }
}

// Pages left mounted keep polling with real timers and would call the next test's fake API.
const mounted = []

async function mountWan() {
  const result = await mountCorePage(WanPage, { messages: routerMessages['en-US'] })
  mounted.push(result.wrapper)
  return result
}

function cards(wrapper) {
  return wrapper.findAll('[data-testid="wan-card"]')
}

async function openEdit(wrapper, index) {
  await cards(wrapper)[index].findAll('.q-btn').find((b) => b.text().includes('edit')).trigger('click')
  await waitDialog()
}

describe('WanPage', () => {
  afterEach(() => {
    // Unmounting an already unmounted wrapper is a no-op.
    for (const wrapper of mounted.splice(0)) wrapper.unmount()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should show manual and automatic metrics', async () => {
    setup()
    const { wrapper } = await mountWan()
    const metrics = cards(wrapper).map((c) => c.find('[data-testid="wan-metric"]').text())
    expect(metrics).toEqual(['Auto (100)', '50', 'Auto (102)'])
  })

  it('should show a neutral PPPoE status when the WAN interface has no address', async () => {
    setup()
    const { wrapper } = await mountWan()
    const statuses = cards(wrapper).map((c) => c.find('[data-testid="wan-status"]').text())
    expect(statuses).toEqual(['Connected', 'PPPoE', 'Disconnected'])
    expect(cards(wrapper)[1].text()).toContain('the address is on the PPP interface')
  })

  it('should open in manual mode with the current metric and send it', async () => {
    setup()
    const { wrapper } = await mountWan()
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await openEdit(wrapper, 1)

    expect(fieldByLabel(wrapper, 'QSelect', 'Route metric').props('modelValue')).toBe('manual')
    expect(fieldByLabel(wrapper, 'QInput', 'Metric').props('modelValue')).toBe('50')
    await fieldByLabel(wrapper, 'QInput', 'Username').setValue('  user  ')
    await flushPromises()
    clickDialogButton('Save')
    await flushPromises()

    const [url, body] = fake.api.put.mock.calls[0]
    expect(url).toMatch(/\/api\/v1\/net\/wan\/wan2$/)
    expect(body.data).toEqual({ type: 'pppoe', pppoe: { username: 'user', password: 'pass' }, metric: 50 })
  })

  it('should omit the metric in automatic mode', async () => {
    setup()
    const { wrapper } = await mountWan()
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await openEdit(wrapper, 0)

    expect(fieldByLabel(wrapper, 'QSelect', 'Route metric').props('modelValue')).toBe('auto')
    expect(fieldByLabel(wrapper, 'QInput', 'Metric')).toBeUndefined()
    clickDialogButton('Save')
    await flushPromises()

    expect(fake.api.put.mock.calls[0][1].data).toEqual({ type: 'ethernet', type4: 'dhcp' })
  })

  it('should validate a manual metric', async () => {
    setup()
    const { wrapper } = await mountWan()
    await openEdit(wrapper, 0)

    fieldByLabel(wrapper, 'QSelect', 'Route metric').vm.$emit('update:model-value', 'manual')
    await flushPromises()
    const save = () => [...document.querySelectorAll('.q-dialog .q-btn')].find((b) => b.textContent.trim() === 'Save')

    await fieldByLabel(wrapper, 'QInput', 'Metric').setValue('0')
    await flushPromises()
    expect(save().disabled).toBe(true)
    await fieldByLabel(wrapper, 'QInput', 'Metric').setValue('4294967295')
    await flushPromises()
    expect(save().disabled).toBe(false)
  })

  describe('background refresh', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    function setupPolling(responses) {
      let call = 0
      fake.api = {
        ...createFakeApi({
          'GET /api/v1/net/wan': () => {
            const next = responses[Math.min(call, responses.length - 1)]
            call += 1
            if (next instanceof Error) throw next
            return { data: { data: next } }
          },
        }),
        put: vi.fn(() => Promise.resolve({ data: {} })),
      }
    }

    function wanGets() {
      return fake.api.get.mock.calls.filter(([url]) => url.endsWith('/api/v1/net/wan')).length
    }

    it('should refresh every 5 seconds and show a new address', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const before = [{ wanId: 'wan1', conf: { type: 'ethernet', type4: 'dhcp' }, conn4: { address: '', gateway: '', dns: [] } }]
      const after = [{ wanId: 'wan1', conf: { type: 'ethernet', type4: 'dhcp' }, conn4: { address: '10.0.0.9/24', gateway: '10.0.0.1', dns: [] } }]
      setupPolling([before, after])
      const { wrapper } = await mountWan()
      expect(cards(wrapper)[0].text()).not.toContain('10.0.0.9/24')

      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()

      expect(wanGets()).toBe(2)
      expect(cards(wrapper)[0].text()).toContain('10.0.0.9/24')
      // No spinner during the background refresh.
      expect(wrapper.find('.q-spinner').exists()).toBe(false)
    })

    it('should keep the list and stay silent when a background refresh fails', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const err = Object.assign(new Error('HTTP 503'), { response: { status: 503, data: {} } })
      setupPolling([WANS, err, WANS])
      const { wrapper } = await mountWan()
      const notify = vi.spyOn(Notify, 'create').mockImplementation(() => {})

      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()

      expect(cards(wrapper)).toHaveLength(3)
      expect(notify).not.toHaveBeenCalled()
      expect(document.querySelector('.q-dialog')).toBeNull()

      // The next poll still runs.
      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()
      expect(wanGets()).toBe(3)
    })

    it('should stop refreshing after leaving the page', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      setupPolling([WANS])
      const { wrapper } = await mountWan()
      wrapper.unmount()

      await vi.advanceTimersByTimeAsync(15000)
      expect(wanGets()).toBe(1)
    })
  })
})
