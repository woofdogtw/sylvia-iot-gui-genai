import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createFakeApi, tokenInfo, mountCorePage, waitDialog, clickDialogButton } from './helpers.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const { Notify } = await import('quasar')
const { default: UserPage } = await import('@sylvia-iot/mfe-core/src/pages/UserPage.vue')

const USERS = [
  { userId: 'u1', account: 'verified', roles: {}, verifiedAt: '2026-12-01T00:00:00Z', expiredAt: null, createdAt: '2026-12-01T00:00:00Z', modifiedAt: '2026-12-01T00:00:00Z' },
  { userId: 'u2', account: 'pending', roles: {}, verifiedAt: null, expiredAt: '2026-12-08T00:00:00Z', createdAt: '2026-12-01T00:00:00Z', modifiedAt: '2026-12-01T00:00:00Z' },
]

function setup({ roles = { admin: true }, extra = {} } = {}) {
  fake.api = createFakeApi({
    'GET /auth/tokeninfo': tokenInfo({ roles }),
    'GET /api/v1/user/list': () => ({ data: { data: USERS } }),
    'GET /api/v1/user/count': () => ({ data: { data: { count: 2 } } }),
    'PATCH /api/v1/user/u2': () => ({ data: {} }),
    'DELETE /api/v1/unit/member/u2': () => ({ data: {} }),
    ...extra,
  })
}

function row(wrapper, account) {
  return wrapper.findAll('tbody tr').find((tr) => tr.find('td').text() === account)
}

async function clickRowIcon(wrapper, account, icon) {
  await row(wrapper, account).findAll('.q-btn').find((b) => b.text() === icon).trigger('click')
  await waitDialog()
}

describe('UserPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should show the verification status', async () => {
    setup()
    const { wrapper } = await mountCorePage(UserPage)
    expect(row(wrapper, 'verified').find('[data-testid="user-status"]').text()).toBe('Verified')
    expect(row(wrapper, 'pending').find('[data-testid="user-status"]').text()).toMatch(/^Unverified, expires 2026\/12\/0[78] /)
  })

  it('should explain unverified users in the detail dialog', async () => {
    setup()
    const { wrapper } = await mountCorePage(UserPage)
    await clickRowIcon(wrapper, 'pending', 'info')
    const text = document.querySelector('[data-testid="user-detail-verification"]').textContent
    expect(text).toContain('Unverified, expires')
    expect(text).toContain('cannot log in')
  })

  it('should let an admin mark an unverified user as verified', async () => {
    setup()
    const { wrapper } = await mountCorePage(UserPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    await clickRowIcon(wrapper, 'verified', 'edit')
    expect(document.querySelector('[data-testid="user-mark-verified"]')).toBeNull()
    clickDialogButton('Cancel')
    await waitDialog()

    await clickRowIcon(wrapper, 'pending', 'edit')
    document.querySelector('[data-testid="user-mark-verified"]').click()
    await flushPromises()
    const before = Date.now()
    clickDialogButton('OK')
    await flushPromises()

    const body = fake.api.patch.mock.calls[0][1]
    expect(Date.parse(body.data.verifiedAt)).toBeGreaterThanOrEqual(before - 1000)
    expect(body.data.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/)
  })

  it('should not send verifiedAt unless the toggle is on', async () => {
    setup()
    const { wrapper } = await mountCorePage(UserPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await clickRowIcon(wrapper, 'pending', 'edit')
    clickDialogButton('OK')
    await flushPromises()
    expect(fake.api.patch.mock.calls[0][1].data).not.toHaveProperty('verifiedAt')
  })

  it('should not show the verification toggle to managers', async () => {
    setup({ roles: { manager: true } })
    const { wrapper } = await mountCorePage(UserPage)
    await clickRowIcon(wrapper, 'pending', 'edit')
    expect(document.querySelector('[data-testid="user-mark-verified"]')).toBeNull()
  })

  it('should warn about owned units and keep the dialog open with Retry on failure', async () => {
    let calls = 0
    setup({
      extra: {
        'DELETE /api/v1/user/u2': () => {
          calls += 1
          if (calls === 1) {
            throw { response: { status: 503, data: { code: 'err_rsc', message: 'broker unavailable' } } }
          }
          return { data: {} }
        },
      },
    })
    const { wrapper } = await mountCorePage(UserPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    await clickRowIcon(wrapper, 'pending', 'delete')
    expect(document.querySelector('[data-testid="user-delete-warn"]').textContent).toContain('All units owned by this user')

    document.querySelector('[data-testid="user-delete-submit"]').click()
    await flushPromises()
    expect(document.querySelector('[data-testid="user-delete-error"]').textContent).toContain('broker unavailable')
    expect(document.querySelector('[data-testid="user-delete-submit"]').textContent).toContain('Retry')

    document.querySelector('[data-testid="user-delete-submit"]').click()
    await waitDialog()
    expect(calls).toBe(2)
    expect(document.querySelector('[data-testid="user-delete-error"]')).toBeNull()
  })

  it('should remove a user from all units after confirmation', async () => {
    setup({ roles: { manager: true } })
    const { wrapper } = await mountCorePage(UserPage)
    vi.spyOn(Notify, 'create').mockImplementation(() => {})

    await clickRowIcon(wrapper, 'pending', 'info')
    document.querySelector('[data-testid="user-remove-from-units"]').click()
    await waitDialog()
    clickDialogButton('OK')
    await flushPromises()

    expect(fake.api.delete).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/unit\/member\/u2$/))
  })

  it('should show roles the user does not have as unchecked', async () => {
    setup({ extra: { 'GET /api/v1/user/list': () => ({ data: { data: [{ ...USERS[0], roles: { dev: true } }, USERS[1]] } }) } })
    const { wrapper } = await mountCorePage(UserPage)
    const states = () => [...document.querySelectorAll('.q-dialog .q-checkbox')].map((c) => c.getAttribute('aria-checked'))

    await clickRowIcon(wrapper, 'verified', 'edit')
    expect(states()).toEqual(['false', 'false', 'false', 'true'])
    clickDialogButton('Cancel')
    await waitDialog()
    await clickRowIcon(wrapper, 'pending', 'edit')
    expect(states()).toEqual(['false', 'false', 'false', 'false'])
  })

  describe('external accounts', () => {
    const BINDING = { provider: 'google', subject: 'g-1', email: 'u@example.com', createdAt: '2026-12-01T00:00:00.000Z' }
    const note = () => document.querySelector('[data-testid="user-external-note"]')

    it('should note the providers next to the password', async () => {
      setup({
        extra: {
          'GET /api/v1/user/u2/identity': () => ({ data: { data: [BINDING, { ...BINDING, subject: 'g-2' }, { ...BINDING, provider: 'github' }] } }),
        },
      })
      const { wrapper } = await mountCorePage(UserPage)
      await clickRowIcon(wrapper, 'pending', 'edit')

      expect(fake.api.get).toHaveBeenCalledWith(expect.stringMatching(/\/coremgr\/api\/v1\/user\/u2\/identity$/))
      expect(note().textContent).toContain('created with an external account (google, github). A password set here')
    })

    it('should show no note for a user without bindings', async () => {
      setup()
      const { wrapper } = await mountCorePage(UserPage)
      await clickRowIcon(wrapper, 'verified', 'edit')
      expect(note()).toBeNull()
    })

    it('should hide the note without an error when the request fails', async () => {
      setup({
        extra: {
          'GET /api/v1/user/u2/identity': () => { throw { response: { status: 404, data: { code: 'err_not_found', message: 'no' } } } },
        },
      })
      const { Dialog } = await import('quasar')
      const { wrapper } = await mountCorePage(UserPage)
      const dialog = vi.spyOn(Dialog, 'create')
      await clickRowIcon(wrapper, 'pending', 'edit')

      expect(note()).toBeNull()
      expect(dialog).not.toHaveBeenCalled()
    })

    it('should ignore a response for a dialog that was closed and reopened for another user', async () => {
      let resolveU2
      setup({
        extra: {
          'GET /api/v1/user/u2/identity': () => new Promise((resolve) => { resolveU2 = resolve }),
          'GET /api/v1/user/u1/identity': () => ({ data: { data: [] } }),
        },
      })
      const { wrapper } = await mountCorePage(UserPage)
      await clickRowIcon(wrapper, 'pending', 'edit')
      clickDialogButton('Cancel')
      await waitDialog()
      await clickRowIcon(wrapper, 'verified', 'edit')

      resolveU2({ data: { data: [BINDING] } })
      await flushPromises()
      expect(note()).toBeNull()
    })
  })
})
