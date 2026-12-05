<template>
  <q-page padding class="row justify-center">
    <q-card flat bordered class="col-12 col-sm-8 col-md-6" data-testid="unit-join-page">
      <q-card-section>
        <div class="text-h6">{{ t('core.unitJoin.title') }}</div>
        <div class="text-body2 text-grey-8 q-mt-sm">
          {{ fromLink ? t('core.unitJoin.confirmHint') : t('core.unitJoin.description') }}
        </div>
      </q-card-section>
      <q-card-section>
        <q-input
          v-model="code" :label="t('core.unitJoin.code')" outlined dense autofocus
          data-testid="unit-join-code" @keyup.enter="submitJoin"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat :label="t('core.common.cancel')" :to="{ name: 'core-unit' }" />
        <q-btn
          unelevated color="primary" icon="group_add" :label="t('core.unitJoin.join')"
          :disable="!trimmedCode" :loading="joining" data-testid="unit-join-submit" @click="submitJoin"
        />
      </q-card-actions>
    </q-card>
  </q-page>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useShellRouter } from '../composables/useShellRouter.js'
import { unitApi } from '../api/index.js'
import { showApiError, notifySuccess } from '../utils/notify.js'

const { t } = useI18n()
const { router, route } = useShellRouter()

/**
 * Read the code from the join link `#/core/unit-join#code=<code>`. In hash history the part after
 * the second `#` is `route.hash`, so the code never reaches the server or the query string.
 * The router has already decoded `route.hash`, so the value is not decoded again (a `+` in the
 * code must stay a `+`).
 */
function codeFromHash(hash) {
  if (!hash || hash.length < 2) return ''
  const param = hash.slice(1).split('&').find((p) => p.startsWith('code='))
  return param ? param.slice('code='.length) : ''
}

const code = ref(codeFromHash(route.value?.hash))
const fromLink = ref(!!code.value)
const joining = ref(false)
const trimmedCode = computed(() => code.value.trim())

watch(() => route.value?.hash, (hash) => {
  const c = codeFromHash(hash)
  if (c) {
    code.value = c
    fromLink.value = true
  }
})

// Joining needs an explicit click: link scanners and prefetching never call the API.
async function submitJoin() {
  if (!trimmedCode.value || joining.value) return
  joining.value = true
  try {
    await unitApi.join(trimmedCode.value)
    notifySuccess(t('core.unitJoin.success'))
    // Replace the route so that the code does not stay in the history.
    router.replace({ name: 'core-unit' })
  } catch (err) {
    showApiError(err, t)
  } finally {
    joining.value = false
  }
}
</script>
