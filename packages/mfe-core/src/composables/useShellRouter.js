import { computed, getCurrentInstance } from 'vue'

/**
 * The shell's router and current route, without importing `vue-router`.
 *
 * Plugins do not depend on `vue-router` (it belongs to the shell, and a second copy would not
 * share the router's injection keys), so they use the `$router` and `$route` globals that the
 * shell's router installs on the app.
 *
 * @returns {{ router: import('vue-router').Router, route: import('vue').ComputedRef<import('vue-router').RouteLocationNormalizedLoaded> }}
 */
export function useShellRouter() {
  const proxy = getCurrentInstance()?.proxy
  return {
    router: proxy?.$router,
    route: computed(() => proxy?.$route),
  }
}
