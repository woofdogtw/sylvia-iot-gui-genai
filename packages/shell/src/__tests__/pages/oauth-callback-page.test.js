import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createI18n } from 'vue-i18n'
import { Quasar } from 'quasar'
import OAuthCallbackPage from 'pages/OAuthCallbackPage.vue'
import { useAuthStore } from 'stores/auth-store.js'
import { LOGIN_REDIRECT_KEY } from 'src/utils/login-redirect.js'
import enUS from 'src/i18n/en-US.js'

function createTestRouter() {
  const Dummy = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'welcome', component: Dummy },
      { path: '/home', name: 'home', component: Dummy },
      { path: '/core/unit-join', name: 'core-unit-join', component: Dummy },
      { path: '/auth/callback', name: 'callback', component: OAuthCallbackPage },
    ],
  })
}

async function mountAt(search, query = {}) {
  window.history.replaceState(null, '', `/${search}#/auth/callback`)
  const router = createTestRouter()
  await router.push({ path: '/auth/callback', query })
  const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS } })
  const wrapper = mount(OAuthCallbackPage, {
    global: { plugins: [Quasar, router, i18n], stubs: { QPage: { template: '<div><slot /></div>' } } },
  })
  await flushPromises()
  return { wrapper, router }
}

describe('OAuthCallbackPage', () => {
  let store

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useAuthStore()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState(null, '', '/')
  })

  it('should report an authorization error before checking the state', async () => {
    const handleCallback = vi.spyOn(store, 'handleCallback')
    const { wrapper } = await mountAt(
      '?error=invalid_request&error_description=code_challenge%20required',
    )

    expect(handleCallback).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Login failed')
    expect(wrapper.get('[data-testid="oauth-callback-error-detail"]').text()).toBe(
      'code_challenge required',
    )
    expect(wrapper.find('[data-testid="oauth-callback-login-again"]').exists()).toBe(true)
    // The query string is removed from the address bar.
    expect(window.location.search).toBe('')
  })

  it('should show the error code when there is no description', async () => {
    const { wrapper } = await mountAt('?error=access_denied')
    expect(wrapper.get('[data-testid="oauth-callback-error-detail"]').text()).toBe('access_denied')
  })

  it('should report a missing code', async () => {
    const { wrapper } = await mountAt('')
    expect(wrapper.get('[data-testid="oauth-callback-error-detail"]').text()).toBe(
      'No authorization code received',
    )
  })

  it('should report a state mismatch', async () => {
    sessionStorage.setItem('oauth_pkce', JSON.stringify({ state: 's1', verifier: 'v' }))
    const { wrapper } = await mountAt('?code=c&state=other')
    expect(wrapper.get('[data-testid="oauth-callback-error-detail"]').text()).toContain(
      'does not match',
    )
  })

  it('should show a token exchange error and offer a new login', async () => {
    vi.spyOn(store, 'handleCallback').mockRejectedValue({
      response: { status: 400, data: { error: 'invalid_request' } },
    })
    const login = vi.spyOn(store, 'login').mockResolvedValue()
    const { wrapper } = await mountAt('?code=c&state=s')

    expect(wrapper.get('[data-testid="oauth-callback-error-detail"]').text()).toBe(
      'invalid_request',
    )
    await wrapper.get('[data-testid="oauth-callback-login-again"]').trigger('click')
    expect(login).toHaveBeenCalledTimes(1)
  })

  it('should go to the home page after login', async () => {
    const handleCallback = vi.spyOn(store, 'handleCallback').mockResolvedValue()
    const { router } = await mountAt('?code=c&state=s')

    expect(handleCallback).toHaveBeenCalledWith('c', 's')
    expect(router.currentRoute.value.name).toBe('home')
  })

  it('should return to the requested page after login', async () => {
    sessionStorage.setItem(LOGIN_REDIRECT_KEY, '/core/unit-join#code=abc')
    vi.spyOn(store, 'handleCallback').mockResolvedValue()
    const { router } = await mountAt('?code=c&state=s')

    expect(router.currentRoute.value.name).toBe('core-unit-join')
    expect(router.currentRoute.value.hash).toBe('#code=abc')
    expect(sessionStorage.getItem(LOGIN_REDIRECT_KEY)).toBeNull()
  })
})
