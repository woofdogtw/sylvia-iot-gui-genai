<template>
  <!-- `persistent`: clicking outside or pressing Escape must not close it, or the secret is lost. -->
  <q-dialog
    :model-value="modelValue"
    persistent
    @update:model-value="(v) => emit('update:modelValue', v)"
    @hide="emit('hidden')"
  >
    <q-card style="min-width: 450px; max-width: 90vw" data-testid="client-secret-dialog">
      <q-card-section><div class="text-h6">{{ t('core.client.secretTitle') }}</div></q-card-section>
      <q-card-section>
        <q-banner dense rounded class="bg-warning text-black q-mb-md">{{ t('core.client.secretOnceWarning') }}</q-banner>
        <q-input
          :model-value="clientId"
          :label="t('core.client.clientId')"
          readonly
          outlined
          dense
          class="q-mb-sm"
          data-testid="client-secret-client-id"
        >
          <template #append>
            <q-icon name="content_copy" class="cursor-pointer" :title="t('core.common.copyToClipboard')" @click="copy(clientId)" />
          </template>
        </q-input>
        <!-- Plain text on purpose: the dialog exists to let the user copy (or select) the secret. -->
        <q-input
          :model-value="secret"
          :label="t('core.client.secret')"
          readonly
          outlined
          dense
          data-testid="client-secret-value"
        >
          <template #append>
            <q-icon
              name="content_copy"
              class="cursor-pointer"
              :title="t('core.common.copyToClipboard')"
              data-testid="client-secret-copy"
              @click="copy(secret)"
            />
          </template>
        </q-input>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn
          flat
          color="primary"
          :label="t('core.common.close')"
          data-testid="client-secret-close"
          @click="emit('update:modelValue', false)"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { copyToClipboard } from 'quasar'
import { notifySuccess } from '../utils/notify.js'

defineProps({
  modelValue: { type: Boolean, default: false },
  clientId: { type: String, default: '' },
  /** The client secret. Core returns it only once (on create or regenerate). */
  secret: { type: String, default: '' },
})
/** `hidden`: the dialog has closed; the parent should drop the secret. */
const emit = defineEmits(['update:modelValue', 'hidden'])

const { t } = useI18n()

function copy(text) {
  copyToClipboard(text).then(() => notifySuccess(t('core.common.copied'))).catch(() => {})
}
</script>
