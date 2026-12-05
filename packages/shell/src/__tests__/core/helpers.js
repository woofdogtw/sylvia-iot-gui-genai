import { vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import * as quasar from 'quasar'
import coreMessages from '@sylvia-iot/mfe-core/i18n'
import sharedMessages from '@sylvia-iot/shared/i18n'

/**
 * Create a fake `api` (axios instance) whose responses are chosen by URL path.
 *
 * @param {Record<string, (config: object, body?: object) => unknown>} handlers - Keys are
 *   `<METHOD> <path suffix>` (for example, `GET /api/v1/unit/list`); the longest matching suffix
 *   wins. A handler returns `{ data }` or throws.
 */
export function createFakeApi(handlers = {}) {
  function handle(method, url, body, config) {
    const path = new URL(url, 'http://localhost').pathname
    const key = Object.keys(handlers)
      .filter((k) => {
        const [m, suffix] = k.split(' ')
        return m === method && path.endsWith(suffix)
      })
      .sort((a, b) => b.length - a.length)[0]
    if (!key) {
      return Promise.resolve({ data: { data: [] } })
    }
    try {
      return Promise.resolve(handlers[key]({ ...config, url: path }, body))
    } catch (err) {
      return Promise.reject(err)
    }
  }
  return {
    get: vi.fn((url, config) => handle('GET', url, undefined, config)),
    delete: vi.fn((url, config) => handle('DELETE', url, undefined, config)),
    post: vi.fn((url, body, config) => handle('POST', url, body, config)),
    patch: vi.fn((url, body, config) => handle('PATCH', url, body, config)),
  }
}

/** A tokeninfo handler for the given user. */
export function tokenInfo({ userId = 'me', account = 'me-account', roles = {} } = {}) {
  return () => ({ data: { data: { userId, account, name: '', roles } } })
}

const { Quasar, Notify, Dialog } = quasar

/** All Quasar components (the app registers them through the Quasar Vite plugin). */
const quasarComponents = Object.fromEntries(
  Object.entries(quasar).filter(([key, value]) => /^Q[A-Z]/.test(key) && value && typeof value === 'object' && (value.setup || value.render)),
)

/**
 * Mount a plugin page with Quasar, i18n (en-US: core, shared and the given `messages`) and a memory
 * router.
 */
export async function mountCorePage(component, { routes = [], path = '/', messages = {} } = {}) {
  const i18n = createI18n({
    legacy: false,
    locale: 'en-US',
    missingWarn: false,
    fallbackWarn: false,
    messages: { 'en-US': { ...coreMessages['en-US'], ...sharedMessages['en-US'], ...messages } },
  })
  const Dummy = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: Dummy }, ...routes],
  })
  await router.push(path)
  const wrapper = mount(component, {
    attachTo: document.body,
    global: {
      plugins: [[Quasar, { components: quasarComponents, plugins: { Notify, Dialog } }], i18n, router],
      stubs: { QPage: { template: '<div><slot /></div>' } },
    },
  })
  await flushPromises()
  await flushPromises()
  return { wrapper, router }
}

/** Icon names of the buttons in a table row. */
export function rowIcons(rowWrapper) {
  return rowWrapper.findAll('.q-btn .q-icon').map((i) => i.text())
}

/** Find a Quasar component inside the open dialog by its label. */
export function fieldByLabel(wrapper, name, label) {
  return wrapper.findAllComponents({ name }).find((c) => c.props('label') === label)
}

/** Wait for the dialog transition so that its `@show` handler (initial validation) runs. */
export async function waitDialog() {
  await new Promise((resolve) => setTimeout(resolve, 400))
  await flushPromises()
}

/** Click the button with the given text in the open dialog(s); the last match wins. */
export function clickDialogButton(label) {
  const btns = [...document.querySelectorAll('.q-dialog .q-btn')].filter((b) => b.textContent.trim() === label)
  if (!btns.length) throw new Error(`No dialog button "${label}"`)
  btns[btns.length - 1].click()
}
