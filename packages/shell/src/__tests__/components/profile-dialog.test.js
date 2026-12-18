import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { createFakeApi, waitDialog, clickDialogButton } from '../core/helpers.js'
import messages from 'src/i18n/index.js'
import enUS from 'src/i18n/en-US.js'
import zhTW from 'src/i18n/zh-TW.js'

const fake = vi.hoisted(() => ({ api: null }))
vi.mock('@sylvia-iot/shared', async (importOriginal) => {
  const orig = await importOriginal()
  return { ...orig, api: new Proxy({}, { get: (_t, k) => fake.api[k] }) }
})

const quasar = await import('quasar')
const { Quasar, Notify, Dialog } = quasar
const { useAuthStore } = await import('stores/auth-store.js')
const { default: ProfileDialog } = await import('src/components/ProfileDialog.vue')

const quasarComponents = Object.fromEntries(
  Object.entries(quasar).filter(([key, value]) => /^Q[A-Z]/.test(key) && value && typeof value === 'object' && (value.setup || value.render)),
)

const USER = { userId: 'me', account: 'me-account', name: 'Me', roles: {}, info: { team: 'iot' } }
const BINDING = { provider: 'google', subject: 'g-1', email: 'me@example.com', createdAt: '2026-12-01T00:00:00.000Z' }

function setup({ user = USER, identity, patch } = {}) {
  fake.api = createFakeApi({
    'GET /api/v1/user': () => ({ data: { data: user } }),
    'GET /api/v1/user/identity': identity || (() => ({ data: { data: [] } })),
    'PATCH /api/v1/user': patch || (() => ({ data: {} })),
  })
}

function httpError(status, code, message) {
  const err = new Error(message)
  err.response = { status, data: { code, message } }
  return err
}

let authStore
let wrapper

async function mountDialog({ path = '/', tokenRoles = {}, newRoles } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  authStore = useAuthStore()
  authStore.user = { userId: 'me', account: 'me-account', name: 'Me', roles: tokenRoles }
  vi.spyOn(authStore, 'fetchTokenInfo').mockImplementation(async () => {
    authStore.user = { ...authStore.user, roles: newRoles ?? authStore.user.roles }
  })

  const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false, messages })
  const Dummy = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Dummy },
      { path: '/client', name: 'client', component: Dummy, meta: { roles: ['admin', 'manager', 'dev'] } },
    ],
  })
  await router.push(path)

  const Host = {
    components: { ProfileDialog },
    data: () => ({ open: false }),
    template: '<ProfileDialog v-model="open" />',
  }
  wrapper = mount(Host, {
    attachTo: document.body,
    global: {
      plugins: [[Quasar, { components: quasarComponents, plugins: { Notify, Dialog } }], i18n, router, pinia],
    },
  })
  // Quasar defines `create` when its plugins are installed.
  // `$q.notify` is bound when Quasar is installed, so spy on it rather than on `Notify.create`.
  vi.spyOn(wrapper.vm.$q, 'notify').mockImplementation(() => {})
  if (!vi.isMockFunction(Dialog.create)) vi.spyOn(Dialog, 'create').mockImplementation(() => {})
  wrapper.vm.open = true
  await flushPromises()
  await waitDialog()
  return { router }
}

const $ = (testid) => document.querySelector(`[data-testid="${testid}"]`)

/** The native field of a QInput (Quasar puts the test id on the field itself). */
function field(testid) {
  const el = $(testid)
  return el.matches('input, textarea') ? el : el.querySelector('input, textarea')
}

async function setInput(testid, value) {
  const el = field(testid)
  el.value = value
  el.dispatchEvent(new Event('input'))
  await flushPromises()
}

async function clickOk() {
  clickDialogButton('OK')
  await flushPromises()
  await flushPromises()
}

function patchBody() {
  expect(fake.api.patch).toHaveBeenCalledTimes(1)
  const [url, body] = fake.api.patch.mock.calls[0]
  expect(new URL(url).pathname).toBe('/coremgr/api/v1/user')
  return body.data
}

describe('ProfileDialog', () => {
  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    delete window.config.auth.selfDev
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('should load the user and the bindings in parallel and fill the form', async () => {
    setup()
    await mountDialog()

    const urls = fake.api.get.mock.calls.map(([url]) => new URL(url).pathname)
    expect(urls).toEqual(['/coremgr/api/v1/user', '/coremgr/api/v1/user/identity'])
    expect(field('profile-name').value).toBe('Me')
    expect(JSON.parse(field('profile-info').value)).toEqual({ team: 'iot' })
    expect($('profile-password')).not.toBeNull()
    expect($('profile-identities')).toBeNull()
  })

  it('should save through the self route and keep Info', async () => {
    setup()
    await mountDialog()
    await setInput('profile-name', 'New name')
    await clickOk()

    expect(patchBody()).toEqual({ name: 'New name', info: { team: 'iot' } })
    expect(authStore.fetchTokenInfo).toHaveBeenCalled()
    expect(wrapper.vm.$q.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'positive', message: 'Profile updated' }))
  })

  it('should send the password when one is entered', async () => {
    setup()
    await mountDialog()
    await setInput('profile-password', 'secret')
    await clickOk()

    expect(patchBody().password).toBe('secret')
  })

  it('should show the error and close when the user cannot be loaded', async () => {
    setup()
    fake.api.get.mockImplementation((url) => (new URL(url).pathname.endsWith('/identity')
      ? Promise.resolve({ data: { data: [] } })
      : Promise.reject(httpError(401, 'err_auth', 'bad token'))))
    await mountDialog()

    expect(Dialog.create).toHaveBeenCalledWith({ title: 'Authorization error. Re-login again.', message: 'bad token' })
    expect(wrapper.vm.open).toBe(false)
    expect(fake.api.patch).not.toHaveBeenCalled()
  })

  it('should treat an identity failure as no bindings', async () => {
    setup({ identity: () => { throw httpError(404, 'err_not_found', 'not found') } })
    await mountDialog()

    expect(Dialog.create).not.toHaveBeenCalled()
    expect($('profile-password')).not.toBeNull()
    expect($('profile-identities')).toBeNull()
  })

  it('should list the bindings and hide the password', async () => {
    setup({ identity: () => ({ data: { data: [BINDING] } }) })
    await mountDialog()

    const list = $('profile-identities').textContent
    expect(list).toContain('google')
    expect(list).toContain('me@example.com')
    expect(list).toMatch(/Bound 2026\/1[12]\/\d{2} \d{2}:\d{2}:\d{2}/)
    expect($('profile-password')).toBeNull()
    expect($('profile-password-note').textContent).toContain('logs in through the external account')

    await clickOk()
    expect(patchBody()).not.toHaveProperty('password')
  })

  describe('Developer toggle', () => {
    it('should be hidden when the flag is missing or false', async () => {
      setup()
      await mountDialog()
      expect($('profile-dev')).toBeNull()
      wrapper.unmount()
      document.body.innerHTML = ''

      window.config.auth.selfDev = false
      setup()
      await mountDialog()
      expect($('profile-dev')).toBeNull()
    })

    it('should not send roles when the toggle is unchanged', async () => {
      window.config.auth.selfDev = true
      setup({ user: { ...USER, roles: { service: true } } })
      await mountDialog()
      expect($('profile-dev')).not.toBeNull()
      await clickOk()

      expect(patchBody()).not.toHaveProperty('roles')
    })

    it('should send the complete roles when the toggle changed', async () => {
      window.config.auth.selfDev = true
      setup({ user: { ...USER, roles: { service: true } } })
      await mountDialog({ newRoles: { service: true, dev: true } })
      $('profile-dev').click()
      await flushPromises()
      await clickOk()

      expect(patchBody().roles).toEqual({ service: true, dev: true })
      expect(authStore.user.roles.dev).toBe(true)
    })

    it('should treat missing roles as none', async () => {
      window.config.auth.selfDev = true
      const { roles: _roles, ...user } = USER
      setup({ user })
      await mountDialog()
      $('profile-dev').click()
      await flushPromises()
      await clickOk()

      expect(patchBody().roles).toEqual({ dev: true })
    })

    it('should go home when the current page needs the role that was removed', async () => {
      window.config.auth.selfDev = true
      setup({ user: { ...USER, roles: { dev: true } } })
      const { router } = await mountDialog({ path: '/client', tokenRoles: { dev: true }, newRoles: {} })
      $('profile-dev').click()
      await flushPromises()
      await clickOk()

      expect(patchBody().roles).toEqual({ dev: false })
      expect(router.currentRoute.value.name).toBe('home')
    })

    it('should stay on a page that still allows the user', async () => {
      window.config.auth.selfDev = true
      setup()
      const { router } = await mountDialog({ path: '/client', tokenRoles: { manager: true }, newRoles: { manager: true, dev: true } })
      $('profile-dev').click()
      await flushPromises()
      await clickOk()

      expect(router.currentRoute.value.name).toBe('client')
    })
  })

  describe('errors', () => {
    it('should explain a 403 for roles and keep the dialog open', async () => {
      window.config.auth.selfDev = true
      setup({ patch: () => { throw httpError(403, 'err_perm', 'cannot change roles by yourself') } })
      await mountDialog()
      $('profile-dev').click()
      await flushPromises()
      await setInput('profile-password', 'secret')
      await clickOk()

      expect(Dialog.create).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Do not have permission to access.',
        message: 'cannot change roles by yourself\n\nThe server does not allow users to change their developer role.',
      }))
      expect(wrapper.vm.open).toBe(true)
      expect(authStore.fetchTokenInfo).not.toHaveBeenCalled()
    })

    it('should explain a 403 for the password', async () => {
      setup({ patch: () => { throw httpError(403, 'err_perm', 'users of external accounts cannot set passwords') } })
      await mountDialog()
      await setInput('profile-password', 'secret')
      await clickOk()

      expect(Dialog.create).toHaveBeenCalledWith(expect.objectContaining({
        message: 'users of external accounts cannot set passwords\n\nUsers bound to external accounts cannot set passwords.',
      }))
      expect(wrapper.vm.open).toBe(true)
    })

    it('should show other errors without an explanation', async () => {
      setup({ patch: () => { throw httpError(400, 'err_param', 'bad name') } })
      await mountDialog()
      await clickOk()

      expect(Dialog.create).toHaveBeenCalledWith({ title: 'Request parameters error.', message: 'bad name' })
      expect(wrapper.vm.open).toBe(true)
    })
  })
})

describe('shell i18n', () => {
  function keys(obj, prefix = '') {
    return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`])).sort()
  }

  it('should have the same keys in both locales', () => {
    expect(keys(zhTW)).toEqual(keys(enUS))
  })
})
