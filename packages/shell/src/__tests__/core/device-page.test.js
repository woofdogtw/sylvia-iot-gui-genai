import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createFakeApi, tokenInfo, mountCorePage, rowIcons } from './helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const { Notify } = await import('quasar')
const { default: DevicePage } = await import('@sylvia-iot/mfe-core/src/pages/DevicePage.vue')

const UNITS = [
  { unitId: 'owned', code: 'owned', ownerId: 'me', memberIds: ['me'] },
  { unitId: 'shared', code: 'shared', ownerId: 'other', memberIds: ['other', 'me'] },
]
const DEVICES = [
  { deviceId: 'd1', unitId: 'owned', networkCode: 'n', networkAddr: 'a1', createdAt: '2026-12-05T00:00:00Z' },
  { deviceId: 'd2', unitId: 'shared', networkCode: 'n', networkAddr: 'a2', createdAt: '2026-12-05T00:00:00Z' },
]

function setup({ roles = {}, deleteHandler } = {}) {
  fake.api = createFakeApi({
    'GET /auth/tokeninfo': tokenInfo({ roles }),
    'GET /api/v1/unit/list': () => ({ data: { data: UNITS } }),
    'GET /api/v1/device/list': () => ({ data: { data: DEVICES } }),
    'GET /api/v1/device/count': () => ({ data: { data: { count: DEVICES.length } } }),
    'DELETE /api/v1/device/d1': deleteHandler || (() => ({ data: {} })),
  })
}

function rows(wrapper) {
  return wrapper.findAll('tbody tr')
}

function toolbarIcons(wrapper) {
  return wrapper.findAll('.row.q-mb-md > .q-btn .q-icon').map((i) => i.text())
}

describe('DevicePage unit permissions', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should hide edit and delete on devices of units the user does not own', async () => {
    setup()
    const { wrapper } = await mountCorePage(DevicePage)

    const [owned, shared] = rows(wrapper)
    expect(rowIcons(owned)).toEqual(['delete', 'edit', 'info'])
    expect(rowIcons(shared)).toEqual(['info'])
  })

  it('should show the add button only for a unit the user can manage', async () => {
    setup()
    const { wrapper } = await mountCorePage(DevicePage)
    // The first unit (owned) is selected for normal users.
    expect(toolbarIcons(wrapper)).toContain('add')

    const vm = wrapper.findComponent({ name: 'QSelect' }).vm
    vm.$emit('update:model-value', 'shared')
    await flushPromises()
    expect(toolbarIcons(wrapper)).not.toContain('add')
  })

  it('should show every action to admin and manager', async () => {
    setup({ roles: { manager: true } })
    const { wrapper } = await mountCorePage(DevicePage)

    for (const row of rows(wrapper)) {
      expect(rowIcons(row)).toEqual(['delete', 'edit', 'info'])
    }
    expect(toolbarIcons(wrapper)).toContain('add')
  })

  it('should treat 404 on delete as already removed', async () => {
    setup({
      deleteHandler: () => {
        throw { response: { status: 404, data: { code: 'err_not_found' } } }
      },
    })
    const { wrapper } = await mountCorePage(DevicePage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    const listCalls = () => fake.api.get.mock.calls.filter(([u]) => u.endsWith('/device/list')).length
    const before = listCalls()

    await rows(wrapper)[0].findAll('.q-btn')[0].trigger('click')
    await flushPromises()
    const deleteBtn = [...document.querySelectorAll('.q-dialog .q-btn')].find((b) => b.textContent.includes('Delete'))
    deleteBtn.click()
    await flushPromises()

    expect(fake.api.delete).toHaveBeenCalledTimes(1)
    expect(Notify.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'info' }))
    expect(listCalls()).toBeGreaterThan(before)
  })
})
