import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  createFakeApi, tokenInfo, mountCorePage, rowIcons, waitDialog, clickDialogButton, fieldByLabel,
} from './helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const { Notify } = await import('quasar')
const { default: UnitPage } = await import('@sylvia-iot/mfe-core/src/pages/UnitPage.vue')
const { userLabel, unitMembers, clearUserLabelCache } = await import(
  '@sylvia-iot/mfe-core/src/composables/useUserAccounts.js'
)

const OWNED = { unitId: 'owned', code: 'owned', ownerId: 'me', memberIds: ['me', 'bob', 'carol'] }
const JOINED = { unitId: 'joined', code: 'joined', ownerId: 'alice', memberIds: ['alice', 'me'] }

const UNIT_DETAILS = {
  owned: {
    ...OWNED,
    members: [
      { userId: 'me', account: 'me-account', name: 'Me' },
      { userId: 'bob', account: 'bob', name: null },
      { userId: 'carol', account: null, name: null },
    ],
  },
  joined: {
    ...JOINED,
    members: [
      { userId: 'alice', account: 'alice', name: 'Alice' },
      { userId: 'me', account: 'me-account', name: 'Me' },
    ],
  },
}

function setup({ roles = {}, details = UNIT_DETAILS, extra = {} } = {}) {
  fake.api = createFakeApi({
    'GET /auth/tokeninfo': tokenInfo({ roles }),
    'GET /api/v1/unit/list': () => ({ data: { data: [OWNED, JOINED] } }),
    'GET /api/v1/unit/count': () => ({ data: { data: { count: 2 } } }),
    'GET /api/v1/unit/owned': () => ({ data: { data: details.owned } }),
    'GET /api/v1/unit/joined': () => ({ data: { data: details.joined } }),
    'GET /api/v1/user/carol': () => ({ data: { data: { userId: 'carol', account: 'carol', name: 'Carol' } } }),
    'GET /api/v1/user/alice': () => ({ data: { data: { userId: 'alice', account: 'alice', name: 'Alice' } } }),
    'GET /api/v1/user/me': () => ({ data: { data: { userId: 'me', account: 'me-account', name: 'Me' } } }),
    'GET /api/v1/user/bob': () => ({ data: { data: { userId: 'bob', account: 'bob', name: '' } } }),
    'DELETE /api/v1/unit/owned/member/bob': () => ({ data: {} }),
    'DELETE /api/v1/unit/joined/member/me': () => ({ data: {} }),
    'PATCH /api/v1/unit/owned': () => ({ data: {} }),
    ...extra,
  })
}

const ROUTES = [
  { path: '/core/unit', name: 'core-unit', component: { template: '<div />' } },
  { path: '/core/unit-join', name: 'core-unit-join', component: { template: '<div />' } },
]

function rowByCode(wrapper, code) {
  return wrapper.findAll('tbody tr').find((tr) => tr.find('td').text() === code)
}

async function openMembers(wrapper, code) {
  const btn = rowByCode(wrapper, code).findAll('.q-btn').find((b) => b.text() === 'group')
  await btn.trigger('click')
  await waitDialog()
}

function memberLabels() {
  return [...document.querySelectorAll('[data-testid="unit-member-label"]')].map((e) => e.textContent.trim())
}

function memberRow(label) {
  return [...document.querySelectorAll('[data-testid="unit-member"]')].find(
    (e) => e.querySelector('[data-testid="unit-member-label"]').textContent.trim() === label,
  )
}

describe('useUserAccounts', () => {
  beforeEach(() => clearUserLabelCache())

  it('should format labels', () => {
    expect(userLabel({ account: 'a', name: 'A' })).toBe('a (A)')
    expect(userLabel({ account: 'a', name: null })).toBe('a')
    expect(userLabel({ account: null, name: 'A' })).toBe('')
  })

  it('should fall back to user IDs without members (core before 0.5.2)', async () => {
    const members = await unitMembers({ memberIds: ['x', 'y'] }, { canResolve: false })
    expect(members.map((m) => m.label)).toEqual(['x', 'y'])
  })

  it('should keep the memberIds order', async () => {
    const members = await unitMembers({
      memberIds: ['b', 'a'],
      members: [{ userId: 'a', account: 'a1', name: null }, { userId: 'b', account: 'b1', name: null }],
    }, { canResolve: false })
    expect(members.map((m) => m.label)).toEqual(['b1', 'a1'])
  })
})

describe('UnitPage members', () => {
  beforeEach(() => clearUserLabelCache())

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should show row actions by permission', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })

    expect(rowIcons(rowByCode(wrapper, 'owned'))).toEqual(['group', 'person_add', 'delete', 'edit', 'info'])
    expect(rowIcons(rowByCode(wrapper, 'joined'))).toEqual(['group', 'info'])
  })

  it('should list members with accounts from the single-unit API', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    await openMembers(wrapper, 'owned')

    expect(fake.api.get.mock.calls.some(([u]) => u.endsWith('/api/v1/unit/owned'))).toBe(true)
    // A null account shows the user ID; a normal user does not call the user API.
    expect(memberLabels()).toEqual(['me-account (Me)', 'bob', 'carol'])
    expect(fake.api.get.mock.calls.some(([u]) => u.includes('/api/v1/user/'))).toBe(false)

    const me = memberRow('me-account (Me)')
    expect(me.textContent).toContain('Owner')
    expect(me.textContent).toContain('You')
    // The owner can remove other members, but not themselves.
    expect(me.querySelector('[data-testid="unit-member-remove"]')).toBeNull()
    expect(memberRow('bob').querySelector('[data-testid="unit-member-remove"]')).not.toBeNull()
    // The owner cannot leave.
    expect(document.querySelector('[data-testid="unit-leave"]')).toBeNull()
  })

  it('should resolve missing accounts through the user API for admin and manager', async () => {
    setup({ roles: { manager: true } })
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    await openMembers(wrapper, 'owned')

    expect(memberLabels()).toEqual(['me-account (Me)', 'bob', 'carol (Carol)'])
  })

  it('should show user IDs when the core has no members field', async () => {
    const details = { ...UNIT_DETAILS, owned: { ...OWNED } }
    setup({ details })
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    await openMembers(wrapper, 'owned')

    expect(memberLabels()).toEqual(['me', 'bob', 'carol'])
  })

  it('should remove a member after confirmation', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await openMembers(wrapper, 'owned')

    memberRow('bob').querySelector('[data-testid="unit-member-remove"]').click()
    await waitDialog()
    clickDialogButton('OK')
    await flushPromises()

    expect(fake.api.delete).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/unit\/owned\/member\/bob$/))
  })

  it('should let a member leave the unit', async () => {
    setup()
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await openMembers(wrapper, 'joined')

    // A member who is not the owner cannot remove others.
    expect(document.querySelector('[data-testid="unit-member-remove"]')).toBeNull()
    document.querySelector('[data-testid="unit-leave"]').click()
    await waitDialog()
    clickDialogButton('OK')
    await flushPromises()

    expect(fake.api.delete).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/unit\/joined\/member\/me$/))
  })

  it('should open the Join Unit page from the toolbar', async () => {
    setup()
    const { wrapper, router } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    await wrapper.find('[data-testid="unit-join-button"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('core-unit-join')
  })
})

describe('UnitPage edit members (admin/manager)', () => {
  beforeEach(() => clearUserLabelCache())

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  async function openEdit(wrapper) {
    const btn = rowByCode(wrapper, 'owned').findAll('.q-btn').find((b) => b.text() === 'edit')
    await btn.trigger('click')
    await waitDialog()
  }

  it('should show the current members and send memberIds only when changed', async () => {
    setup({ roles: { admin: true } })
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    await openEdit(wrapper)
    const members = fieldByLabel(wrapper, 'QSelect', 'Members')
    expect(members.props('modelValue')).toEqual(['me', 'bob', 'carol'])
    clickDialogButton('OK')
    await flushPromises()
    expect(fake.api.patch.mock.calls[0][1].data).not.toHaveProperty('memberIds')

    await openEdit(wrapper)
    fieldByLabel(wrapper, 'QSelect', 'Members').vm.$emit('update:model-value', ['me', 'carol'])
    await flushPromises()
    clickDialogButton('OK')
    await flushPromises()
    expect(fake.api.patch.mock.calls[1][1].data.memberIds).toEqual(['me', 'carol'])
  })

  it('should note that the previous owner stays a member when the owner changes', async () => {
    setup({ roles: { admin: true } })
    const { wrapper } = await mountCorePage(UnitPage, { routes: ROUTES, path: '/core/unit' })

    await openEdit(wrapper)
    expect(document.querySelector('[data-testid="unit-owner-change-note"]')).toBeNull()
    fieldByLabel(wrapper, 'QSelect', 'Owner').vm.$emit('update:model-value', 'bob')
    await flushPromises()
    expect(document.querySelector('[data-testid="unit-owner-change-note"]')).not.toBeNull()
  })
})
