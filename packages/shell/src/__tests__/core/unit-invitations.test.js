import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  createFakeApi, tokenInfo, mountCorePage, waitDialog, clickDialogButton, fieldByLabel,
} from './helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const quasar = await import('quasar')
const { Notify } = quasar
const { default: UnitPage } = await import('@sylvia-iot/mfe-core/src/pages/UnitPage.vue')
const { default: UnitJoinPage } = await import('@sylvia-iot/mfe-core/src/pages/UnitJoinPage.vue')
const { clearUserLabelCache } = await import('@sylvia-iot/mfe-core/src/composables/useUserAccounts.js')

const UNIT = { unitId: 'u1', code: 'u1', ownerId: 'me', memberIds: ['me', 'bob'] }
const INVITES = [
  { inviteId: 'i1', createdAt: '2026-12-05T00:00:00Z', expiredAt: '2026-12-12T00:00:00Z', createdBy: 'me', maxUses: 3, remainingUses: 2 },
  { inviteId: 'i2', createdAt: '2026-12-05T00:00:00Z', expiredAt: '2026-12-12T00:00:00Z', createdBy: 'admin-id', maxUses: 1, remainingUses: 1 },
]

const ROUTES = [
  { path: '/core/unit', name: 'core-unit', component: { template: '<div />' } },
  { path: '/core/unit-join', name: 'core-unit-join', component: UnitJoinPage },
]

function setup({ roles = {}, extra = {} } = {}) {
  fake.api = createFakeApi({
    'GET /auth/tokeninfo': tokenInfo({ roles }),
    'GET /api/v1/unit/list': () => ({ data: { data: [UNIT] } }),
    'GET /api/v1/unit/count': () => ({ data: { data: { count: 1 } } }),
    'GET /api/v1/unit/u1': () => ({
      data: { data: { ...UNIT, members: [{ userId: 'me', account: 'me-account', name: null }, { userId: 'bob', account: null, name: null }] } },
    }),
    'GET /api/v1/unit/u1/invite/list': () => ({ data: { data: INVITES } }),
    'GET /api/v1/user/admin-id': () => ({ data: { data: { userId: 'admin-id', account: 'admin', name: '' } } }),
    'POST /api/v1/unit/u1/invite': () => ({ data: { data: { inviteId: 'i3', code: 'Ab+c/1', expiredAt: '2026-12-06T00:00:00Z' } } }),
    'DELETE /api/v1/unit/u1/invite/i1': () => ({ data: {} }),
    ...extra,
  })
}

async function openInvites(wrapper) {
  const btn = wrapper.find('tbody tr').findAll('.q-btn').find((b) => b.text() === 'person_add')
  await btn.trigger('click')
  await waitDialog()
}

function createdBy() {
  return [...document.querySelectorAll('[data-testid="invite-created-by"]')].map((e) => e.textContent.trim())
}

describe('Unit invitations', () => {
  beforeEach(() => clearUserLabelCache())

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should list invitations with the creator from members', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    await openInvites(wrapper)

    expect(document.querySelectorAll('[data-testid="invite-row"]')).toHaveLength(2)
    // A creator who is not a member (an admin) shows the user ID to the owner.
    expect(createdBy()).toEqual(['me-account', 'admin-id'])
    expect(document.body.textContent).toContain('2 / 3')
  })

  it('should resolve a creator who is not a member for admin and manager', async () => {
    setup({ roles: { admin: true } })
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    await openInvites(wrapper)

    expect(createdBy()).toEqual(['me-account', 'admin'])
  })

  it('should create an invitation and show the code and join link once', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await openInvites(wrapper)

    fieldByLabel(wrapper, 'QSelect', 'Expires in').vm.$emit('update:model-value', 86400)
    await fieldByLabel(wrapper, 'QInput', 'Max uses').setValue('5')
    await flushPromises()
    document.querySelector('[data-testid="invite-create"]').click()
    await waitDialog()

    const [, body] = fake.api.post.mock.calls.find(([u]) => u.endsWith('/api/v1/unit/u1/invite'))
    expect(body).toEqual({ data: { expiresIn: 86400, maxUses: 5 } })

    const code = fieldByLabel(wrapper, 'QInput', 'Invitation code').props('modelValue')
    const link = fieldByLabel(wrapper, 'QInput', 'Join link').props('modelValue')
    expect(code).toBe('Ab+c/1')
    expect(link).toBe(`${window.location.origin}${window.location.pathname}#/core/unit-join#code=Ab%2Bc%2F1`)
    expect(document.body.textContent).toContain('shown only once')
  })

  it('should default to 7 days and 1 use, and validate max uses', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    await openInvites(wrapper)

    expect(fieldByLabel(wrapper, 'QSelect', 'Expires in').props('modelValue')).toBe(604800)
    expect(fieldByLabel(wrapper, 'QInput', 'Max uses').props('modelValue')).toBe('1')

    for (const bad of ['0', '1001', '1.5', '']) {
      await fieldByLabel(wrapper, 'QInput', 'Max uses').setValue(bad)
      await flushPromises()
      expect(document.querySelector('[data-testid="invite-create"]').disabled).toBe(true)
    }
    await fieldByLabel(wrapper, 'QInput', 'Max uses').setValue('1000')
    await flushPromises()
    expect(document.querySelector('[data-testid="invite-create"]').disabled).toBe(false)
  })

  it('should revoke an invitation after confirmation', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await openInvites(wrapper)

    document.querySelector('[data-testid="invite-revoke"]').click()
    await waitDialog()
    clickDialogButton('OK')
    await flushPromises()

    expect(fake.api.delete).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/unit\/u1\/invite\/i1$/))
  })
})

describe('UnitJoinPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  function setupJoin(joinHandler = () => ({ data: { data: { unitId: 'u1' } } })) {
    fake.api = createFakeApi({ 'POST /api/v1/unit/join': joinHandler })
  }

  it('should fill the code from the link and wait for the user to click Join', async () => {
    setupJoin()
    const { wrapper, router } = await mountCorePage(UnitJoinPage, {
      routes: ROUTES, path: '/core/unit-join#code=Ab%2Bc%2F1',
    })
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    expect(fieldByLabel(wrapper, 'QInput', 'Invitation code').props('modelValue')).toBe('Ab+c/1')
    expect(fake.api.post).not.toHaveBeenCalled()

    await wrapper.find('[data-testid="unit-join-submit"]').trigger('click')
    await flushPromises()

    expect(fake.api.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/unit\/join$/),
      { data: { code: 'Ab+c/1' } },
    )
    expect(router.currentRoute.value.name).toBe('core-unit')
  })

  it('should disable Join while the code is empty', async () => {
    setupJoin()
    const { wrapper } = await mountCorePage(UnitJoinPage, { routes: ROUTES, path: '/core/unit-join' })

    expect(wrapper.find('[data-testid="unit-join-submit"]').attributes('disabled')).toBeDefined()
    await fieldByLabel(wrapper, 'QInput', 'Invitation code').setValue('  code  ')
    await flushPromises()
    expect(wrapper.find('[data-testid="unit-join-submit"]').attributes('disabled')).toBeUndefined()
  })

  it('should show the invalid-code error and stay on the page', async () => {
    setupJoin(() => {
      throw { response: { status: 400, data: { code: 'err_broker_invite_invalid', message: 'invalid' } } }
    })
    const { wrapper, router } = await mountCorePage(UnitJoinPage, {
      routes: ROUTES, path: '/core/unit-join#code=bad',
    })
    const dialog = vi.spyOn(quasar.Dialog, 'create').mockImplementation(() => {})

    await wrapper.find('[data-testid="unit-join-submit"]').trigger('click')
    await flushPromises()

    expect(dialog).toHaveBeenCalledWith(expect.objectContaining({
      title: 'The invitation code is wrong, expired or used up, or the unit has been deleted.',
    }))
    expect(router.currentRoute.value.name).toBe('core-unit-join')
  })
})
