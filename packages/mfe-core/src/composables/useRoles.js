import { ref, computed, onMounted } from 'vue'
import { api } from '@sylvia-iot/shared'

/**
 * Composable for fetching and checking user roles from tokeninfo.
 * Roles object from API: { admin: bool, manager: bool, service: bool, dev: bool }
 */
export function useRoles() {
  const roles = ref({})
  const userId = ref('')
  const account = ref('')
  const name = ref('')
  const loaded = ref(false)

  const isAdmin = computed(() => !!roles.value.admin)
  const isManager = computed(() => !!roles.value.manager)
  const isDev = computed(() => !!roles.value.dev)
  const isService = computed(() => !!roles.value.service)
  const isAdminOrManager = computed(() => isAdmin.value || isManager.value)

  let loadedPromise = null

  async function fetchRoles() {
    try {
      const baseUrl = window.config?.auth?.baseUrl || ''
      const res = await api.get(`${baseUrl}/api/v1/auth/tokeninfo`)
      const data = res.data?.data || {}
      roles.value = data.roles || {}
      userId.value = data.userId || ''
      account.value = data.account || ''
      name.value = data.name || ''
    } catch {
      roles.value = {}
      userId.value = ''
      account.value = ''
      name.value = ''
    }
    loaded.value = true
  }

  /**
   * Resolve when the roles have been loaded (once per component).
   * @returns {Promise<void>}
   */
  function whenLoaded() {
    if (!loadedPromise) {
      loadedPromise = fetchRoles()
    }
    return loadedPromise
  }

  onMounted(whenLoaded)

  return {
    roles,
    userId,
    account,
    name,
    loaded,
    isAdmin,
    isManager,
    isDev,
    isService,
    isAdminOrManager,
    fetchRoles,
    whenLoaded,
  }
}
