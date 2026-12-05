<template>
  <q-page class="flex flex-center">
    <div v-if="error" class="text-center" data-testid="oauth-callback-error">
      <q-icon name="error" size="48px" color="negative" />
      <p class="q-mt-md text-negative text-weight-medium">{{ t('auth.loginFailed') }}</p>
      <p class="text-negative" data-testid="oauth-callback-error-detail">{{ error }}</p>
      <div class="q-gutter-sm">
        <q-btn
          unelevated
          color="primary"
          icon="login"
          :label="t('auth.loginAgain')"
          data-testid="oauth-callback-login-again"
          @click="authStore.login()"
        />
        <q-btn flat color="primary" :label="t('error.goHome')" :to="{ name: 'welcome' }" />
      </div>
    </div>
    <div v-else class="text-center">
      <q-spinner size="48px" color="primary" />
      <p class="q-mt-md">{{ t('auth.authenticating') }}</p>
    </div>
  </q-page>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from 'stores/auth-store.js'
import { takeLoginRedirect } from 'src/utils/login-redirect.js'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const error = ref(null)

/**
 * Describe a failed token exchange. The auth server responds `400 {"error": "..."}`; the same
 * authorization code must not be retried, so the user can only start a new login.
 */
function describeTokenError(err) {
  const data = err?.response?.data
  if (data?.error_description) {
    return data.error_description
  }
  if (data?.error) {
    return data.error
  }
  if (err?.message === 'Invalid OAuth state') {
    return t('auth.invalidState')
  }
  return err?.message || t('auth.loginFailed')
}

onMounted(async () => {
  // In hash routing mode, the OAuth2 server appends ?code=...&state=... before the #,
  // so params are in window.location.search, not in route.query.
  const urlParams = new URLSearchParams(window.location.search)
  const param = (name) => route.query[name] || urlParams.get(name)

  // Remove the OAuth2 query parameters that sit before the hash, whatever the outcome.
  window.history.replaceState(null, '', window.location.pathname + window.location.hash)

  // Authorization errors (for example, PKCE errors) come back without `state`, so they are
  // reported before the state check.
  const authError = param('error')
  if (authError) {
    error.value = param('error_description') || authError
    return
  }

  const code = param('code')
  if (!code) {
    error.value = t('auth.noCode')
    return
  }

  try {
    await authStore.handleCallback(code, param('state'))
  } catch (err) {
    error.value = describeTokenError(err)
    return
  }
  const redirect = takeLoginRedirect()
  router.replace(redirect || { name: 'home' })
})
</script>
