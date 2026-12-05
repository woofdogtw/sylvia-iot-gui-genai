import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createFakeApi, mountCorePage, fieldByLabel } from './helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const { Notify } = await import('quasar')
const { default: TelemetryPage } = await import('@sylvia-iot/mfe-core/src/pages/TelemetryPage.vue')
const { telemetryUrl } = await import('@sylvia-iot/mfe-core/src/api/index.js')

const SETTINGS = { logFilter: 'info', apiSampleRatio: 1, mqSampleRatio: 0.01, mqPropagation: true }

function setup() {
  fake.api = createFakeApi({
    'GET /telemetry': () => ({ data: { data: SETTINGS } }),
    'PATCH /telemetry': () => ({ data: {} }),
  })
}

function saveButton() {
  return document.querySelector('[data-testid="telemetry-save"]')
}

describe('telemetryUrl()', () => {
  const originalConfig = window.config

  afterEach(() => {
    window.config = originalConfig
  })

  it('should use the root of the coremgr origin', () => {
    window.config = { ...originalConfig, coremgr: { baseUrl: 'http://localhost:1080/coremgr' } }
    expect(telemetryUrl()).toBe('http://localhost:1080/telemetry')
  })

  it('should resolve a relative coremgr base URL against the page', () => {
    window.config = { ...originalConfig, coremgr: { baseUrl: '/coremgr' } }
    expect(telemetryUrl()).toBe(`${window.location.origin}/telemetry`)
  })
})

describe('TelemetryPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should load the settings and explain the scope', async () => {
    setup()
    const { wrapper } = await mountCorePage(TelemetryPage)

    expect(fake.api.get).toHaveBeenCalledWith('http://localhost:1080/telemetry')
    expect(fieldByLabel(wrapper, 'QInput', 'Log filter').props('modelValue')).toBe('info')
    expect(fieldByLabel(wrapper, 'QInput', 'Message queue sampling ratio').props('modelValue')).toBe('0.01')
    expect(wrapper.find('[data-testid="telemetry-scope"]').text()).toContain('lost when that process restarts')
    // Nothing changed yet.
    expect(saveButton().disabled).toBe(true)
  })

  it('should send only the changed fields', async () => {
    setup()
    const { wrapper } = await mountCorePage(TelemetryPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    await fieldByLabel(wrapper, 'QInput', 'Log filter').setValue(' info,sylvia_iot_broker=debug ')
    await fieldByLabel(wrapper, 'QInput', 'Message queue sampling ratio').setValue('0.5')
    await flushPromises()
    expect(saveButton().disabled).toBe(false)
    saveButton().click()
    await flushPromises()

    expect(fake.api.patch).toHaveBeenCalledWith('http://localhost:1080/telemetry', {
      data: { logFilter: 'info,sylvia_iot_broker=debug', mqSampleRatio: 0.5 },
    })
    // Reloaded after saving.
    expect(fake.api.get).toHaveBeenCalledTimes(2)
  })

  it('should send the propagation toggle', async () => {
    setup()
    const { wrapper } = await mountCorePage(TelemetryPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    fieldByLabel(wrapper, 'QToggle', 'Propagate the trace context with message queue headers')
      .vm.$emit('update:model-value', false)
    await flushPromises()
    saveButton().click()
    await flushPromises()

    expect(fake.api.patch.mock.calls[0][1]).toEqual({ data: { mqPropagation: false } })
  })

  it('should validate the ratios', async () => {
    setup()
    const { wrapper } = await mountCorePage(TelemetryPage)

    for (const bad of ['1.5', '-0.1', '', 'abc']) {
      await fieldByLabel(wrapper, 'QInput', 'HTTP request sampling ratio').setValue(bad)
      await flushPromises()
      expect(saveButton().disabled).toBe(true)
    }
    await fieldByLabel(wrapper, 'QInput', 'HTTP request sampling ratio').setValue('0')
    await flushPromises()
    expect(saveButton().disabled).toBe(false)
  })
})
