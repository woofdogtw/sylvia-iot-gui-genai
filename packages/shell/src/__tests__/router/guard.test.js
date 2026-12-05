import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import createAppRouter from 'src/router/index.js'
import { useAuthStore } from 'stores/auth-store.js'
import { LOGIN_REDIRECT_KEY } from 'src/utils/login-redirect.js'

describe('router guard', () => {
  let store
  let router

  beforeEach(async () => {
    localStorage.clear()
    sessionStorage.clear()
    window.location.hash = ''
    store = createPinia()
    setActivePinia(store)
    router = createAppRouter({ store })
    router.addRoute('root', {
      path: 'core/unit-join',
      name: 'core-unit-join',
      meta: { requiresAuth: true },
      component: { template: '<div />' },
    })
    router.addRoute('root', {
      path: 'core/telemetry',
      name: 'core-telemetry',
      meta: { requiresAuth: true, roles: ['admin'] },
      component: { template: '<div />' },
    })
  })

  it('should remember the requested route of a logged-out user', async () => {
    await router.push('/core/unit-join#code=abc')

    expect(router.currentRoute.value.name).toBe('welcome')
    expect(sessionStorage.getItem(LOGIN_REDIRECT_KEY)).toBe('/core/unit-join#code=abc')
  })

  it('should not remember public routes', async () => {
    await router.push('/')
    expect(sessionStorage.getItem(LOGIN_REDIRECT_KEY)).toBeNull()
  })

  it('should let a logged-in user through', async () => {
    useAuthStore(store).accessToken = 'token'
    await router.push('/core/unit-join#code=abc')

    expect(router.currentRoute.value.name).toBe('core-unit-join')
    expect(sessionStorage.getItem(LOGIN_REDIRECT_KEY)).toBeNull()
  })

  it('should send a user without the required role home', async () => {
    const auth = useAuthStore(store)
    auth.accessToken = 'token'
    auth.user = { roles: { admin: false, manager: true } }
    await router.push('/core/telemetry')

    expect(router.currentRoute.value.name).toBe('home')
  })

  it('should wait for the session to be restored before checking roles (reload)', async () => {
    const auth = useAuthStore(store)
    auth.accessToken = 'token'
    auth.user = null
    let finish
    const ready = new Promise((resolve) => { finish = resolve })
    auth.whenReady = vi.fn(() => ready)

    const navigation = router.push('/core/telemetry')
    await vi.waitFor(() => expect(auth.whenReady).toHaveBeenCalled())
    // Still loading: the guard has not decided yet.
    expect(router.currentRoute.value.name).not.toBe('home')
    auth.user = { roles: { admin: true } }
    finish()
    await navigation

    expect(router.currentRoute.value.name).toBe('core-telemetry')
  })

  it('should send the user home when the restored session has no user', async () => {
    const auth = useAuthStore(store)
    auth.accessToken = 'token'
    auth.user = null
    auth.whenReady = () => Promise.resolve()
    await router.push('/core/telemetry')

    expect(router.currentRoute.value.name).toBe('home')
  })
})
