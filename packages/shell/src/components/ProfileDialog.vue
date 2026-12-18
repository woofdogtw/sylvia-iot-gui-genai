<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @keydown.enter.prevent="saveProfile"
  >
    <q-card style="min-width: 400px" data-testid="profile-dialog">
      <q-card-section>
        <div class="text-h6">{{ t('auth.profile') }}</div>
      </q-card-section>

      <q-card-section v-if="loading" class="flex flex-center">
        <q-spinner size="md" data-testid="profile-loading" />
      </q-card-section>

      <q-card-section v-else>
        <div class="q-mb-md">
          <span class="text-weight-medium">{{ account }}</span>
        </div>
        <q-input
          v-model="form.name"
          :label="t('auth.profileName')"
          class="q-mb-sm"
          data-testid="profile-name"
        />
        <q-input
          v-if="!identities.length"
          v-model="form.password"
          :label="t('auth.profilePassword')"
          type="password"
          class="q-mb-sm"
          data-testid="profile-password"
        />
        <q-input
          v-model="form.info"
          :label="t('auth.profileInfo')"
          type="textarea"
          autogrow
          :rules="[ruleJsonObject]"
          data-testid="profile-info"
        />
        <q-toggle
          v-if="selfDev"
          v-model="form.dev"
          :label="t('auth.profileDev')"
          data-testid="profile-dev"
        />
        <div v-if="selfDev" class="text-caption text-grey q-mb-sm">{{ t('auth.profileDevHint') }}</div>

        <div v-if="identities.length" data-testid="profile-identities">
          <div class="text-caption q-mt-sm">{{ t('auth.profileIdentities') }}</div>
          <q-list dense>
            <q-item v-for="item in identities" :key="`${item.provider}:${item.subject}`">
              <q-item-section>
                <q-item-label>{{ item.provider }}</q-item-label>
                <q-item-label caption>{{ item.email || item.subject }}</q-item-label>
              </q-item-section>
              <q-item-section side>
                <q-item-label caption>{{ t('auth.profileIdentityBound', { time: formatTime(item.createdAt) }) }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
          <div class="text-caption text-grey" data-testid="profile-password-note">
            {{ t('auth.profilePasswordExternal') }}
          </div>
        </div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat :label="t('auth.cancel')" v-close-popup />
        <q-btn
          flat
          color="primary"
          :label="t('auth.ok')"
          :disable="loading"
          :loading="saving"
          data-testid="profile-ok"
          @click="saveProfile"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { useAuthStore } from 'stores/auth-store.js'
import { api, coremgrUrl, showApiError } from '@sylvia-iot/shared'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

/** The Developer toggle is shown only when the deployment enables it (it must match the server). */
const selfDev = computed(() => window.config?.auth?.selfDev === true)

const loading = ref(false)
const saving = ref(false)
const account = ref('')
const identities = ref([])
/** Roles as loaded; `roles` is sent only when the toggle differs from `loadedRoles.dev`. */
const loadedRoles = ref({})
const form = ref({ name: '', password: '', info: '', dev: false })

watch(() => props.modelValue, (open) => {
  if (open) load()
}, { immediate: true })

function close() {
  emit('update:modelValue', false)
}

async function load() {
  loading.value = true
  account.value = authStore.user?.account || ''
  identities.value = []
  form.value = { name: '', password: '', info: '', dev: false }

  const [userResult, identityResult] = await Promise.allSettled([
    api.get(coremgrUrl('/api/v1/user')),
    api.get(coremgrUrl('/api/v1/user/identity')),
  ])
  loading.value = false

  if (userResult.status === 'rejected') {
    // A form filled from tokeninfo would lack Info and erase it on save, so do not show one.
    showApiError(userResult.reason, t)
    close()
    return
  }

  const user = userResult.value.data?.data || {}
  loadedRoles.value = { ...(user.roles || {}) }
  account.value = user.account || account.value
  form.value = {
    name: user.name || '',
    password: '',
    info: user.info && Object.keys(user.info).length ? JSON.stringify(user.info, null, 2) : '',
    dev: loadedRoles.value.dev === true,
  }
  // Core 0.6.0 has no identity API (404): treat any failure as no bindings.
  if (identityResult.status === 'fulfilled') {
    const list = identityResult.value.data?.data
    identities.value = Array.isArray(list) ? list : []
  }
}

/** YYYY/MM/DD hh:mm:ss in local time, as on the management pages. */
function formatTime(value) {
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function ruleJsonObject(val) {
  if (!val || !val.trim()) return true
  try {
    const parsed = JSON.parse(val)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return t('auth.profileInfoInvalid')
    }
    return true
  } catch {
    return t('auth.profileInfoInvalid')
  }
}

/** Whether the user still has one of the roles the current route requires. */
function routeAllowed() {
  const required = route.meta?.roles
  if (!required?.length) return true
  const roles = authStore.user?.roles || {}
  return required.some((role) => roles[role])
}

async function saveProfile() {
  if (loading.value || saving.value) return
  const f = form.value
  if (ruleJsonObject(f.info) !== true) return

  const body = { name: f.name }
  if (f.password && !identities.value.length) body.password = f.password
  body.info = f.info && f.info.trim() ? JSON.parse(f.info) : {}
  // Core rejects any `roles` when self dev is off, so send it only for a real change.
  if (selfDev.value && f.dev !== (loadedRoles.value.dev === true)) {
    body.roles = { ...loadedRoles.value, dev: f.dev }
  }

  saving.value = true
  try {
    await api.patch(coremgrUrl('/api/v1/user'), { data: body })
  } catch (err) {
    let detail
    if (err?.response?.status === 403) {
      // Core checks roles before the password.
      if (body.roles) detail = t('auth.profileDevDenied')
      else if (body.password) detail = t('auth.profilePasswordDenied')
    }
    showApiError(err, t, detail)
    return
  } finally {
    saving.value = false
  }

  close()
  $q.notify({ type: 'positive', message: t('auth.profileSaved') })
  await authStore.fetchTokenInfo()
  // The guard checked the roles when the route was entered and does not run again by itself.
  if (!routeAllowed()) {
    await router.replace({ name: 'home' })
  }
}
</script>
