import { defineRouter } from '#q-app'
import { createRouter, createMemoryHistory, createWebHistory, createWebHashHistory } from 'vue-router'
import routes from './routes.js'
import { useAuthStore } from 'stores/auth-store.js'
import { saveLoginRedirect } from 'src/utils/login-redirect.js'

export default defineRouter(function ({ store }) {
  const createHistory = import.meta.env.QUASAR_SERVER
    ? createMemoryHistory
    : (import.meta.env.QUASAR_VUE_ROUTER_MODE === 'history' ? createWebHistory : createWebHashHistory)

  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,
    history: createHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE),
  })

  Router.beforeEach(async (to) => {
    if (to.meta.requiresAuth) {
      const authStore = useAuthStore(store)
      if (!authStore.isAuthenticated) {
        // Come back here after login (for example, a unit join link).
        saveLoginRedirect(to.fullPath)
        return { name: 'welcome' }
      }
      // Check role-based access
      if (to.meta.roles?.length) {
        // On a reload or a direct link, the user (and roles) may still be loading.
        if (!authStore.user) await authStore.whenReady()
        const userRoles = authStore.user?.roles || {}
        const hasRole = to.meta.roles.some((role) => userRoles[role])
        if (!hasRole) {
          return { name: 'home' }
        }
      }
    }
  })

  return Router
})
