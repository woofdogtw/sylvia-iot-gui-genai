<template>
  <q-page padding>
    <div class="row q-mb-md q-gutter-sm items-center">
      <div class="text-h6">{{ t('core.telemetry.title') }}</div>
      <q-space />
      <q-btn flat round icon="refresh" :title="t('core.common.refresh')" :loading="loading" @click="load" />
    </div>

    <q-banner rounded dense class="bg-blue-1 text-grey-9 q-mb-md" data-testid="telemetry-scope">
      <template #avatar><q-icon name="info" color="primary" /></template>
      <div>{{ t('core.telemetry.scopeNotice') }}</div>
      <div class="text-caption q-mt-xs">{{ t('core.telemetry.process', { url: processUrl }) }}</div>
    </q-banner>

    <q-card flat bordered style="max-width: 640px">
      <q-card-section>
        <q-form ref="formRef" greedy @submit.prevent="save">
          <q-input
            v-model="form.logFilter" :label="t('core.telemetry.logFilter')" :hint="t('core.telemetry.logFilterHint')"
            :rules="[ruleRequired]" dense outlined class="q-mb-md" data-testid="telemetry-log-filter"
          />
          <q-input
            v-model="form.apiSampleRatio" :label="t('core.telemetry.apiSampleRatio')" :hint="t('core.telemetry.ratioHint')"
            :rules="[ruleRatio]" type="number" min="0" max="1" step="0.01" dense outlined class="q-mb-md"
            data-testid="telemetry-api-ratio"
          />
          <q-input
            v-model="form.mqSampleRatio" :label="t('core.telemetry.mqSampleRatio')" :hint="t('core.telemetry.ratioHint')"
            :rules="[ruleRatio]" type="number" min="0" max="1" step="0.01" dense outlined class="q-mb-md"
            data-testid="telemetry-mq-ratio"
          />
          <q-toggle v-model="form.mqPropagation" :label="t('core.telemetry.mqPropagation')" data-testid="telemetry-mq-propagation" />
        </q-form>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat :label="t('core.telemetry.reset')" :disable="!changes || saving" @click="reset" />
        <q-btn
          unelevated color="primary" :label="t('core.telemetry.save')" :loading="saving"
          :disable="!canSave" data-testid="telemetry-save" @click="save"
        />
      </q-card-actions>
    </q-card>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { telemetryApi, telemetryUrl } from '../api/index.js'
import { showApiError, notifySuccess } from '../utils/notify.js'

const { t } = useI18n()

const processUrl = computed(() => new URL(telemetryUrl()).origin)
const loading = ref(false)
const saving = ref(false)
const formRef = ref(null)
const original = ref(null)
const form = ref({ logFilter: '', apiSampleRatio: '', mqSampleRatio: '', mqPropagation: false })

function ruleRequired(val) {
  return !!String(val ?? '').trim() || t('core.validate.required')
}

/** A number from 0 to 1. */
function parseRatio(val) {
  const s = String(val ?? '').trim()
  if (s === '') return NaN
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : NaN
}

function ruleRatio(val) {
  return !Number.isNaN(parseRatio(val)) || t('core.telemetry.ratioRange')
}

const isValid = computed(() =>
  ruleRequired(form.value.logFilter) === true &&
  ruleRatio(form.value.apiSampleRatio) === true &&
  ruleRatio(form.value.mqSampleRatio) === true,
)

/** The changed fields only, or `null` when nothing changed. */
const changes = computed(() => {
  if (!original.value) return null
  const data = {}
  const logFilter = form.value.logFilter.trim()
  if (logFilter !== original.value.logFilter) data.logFilter = logFilter
  for (const key of ['apiSampleRatio', 'mqSampleRatio']) {
    const n = parseRatio(form.value[key])
    if (!Number.isNaN(n) && n !== original.value[key]) data[key] = n
  }
  if (form.value.mqPropagation !== original.value.mqPropagation) data.mqPropagation = form.value.mqPropagation
  return Object.keys(data).length ? data : null
})

const canSave = computed(() => isValid.value && !!changes.value && !saving.value)

function fill(settings) {
  original.value = {
    logFilter: settings.logFilter ?? '',
    apiSampleRatio: Number(settings.apiSampleRatio ?? 0),
    mqSampleRatio: Number(settings.mqSampleRatio ?? 0),
    mqPropagation: !!settings.mqPropagation,
  }
  reset()
}

function reset() {
  if (!original.value) return
  form.value = {
    logFilter: original.value.logFilter,
    apiSampleRatio: String(original.value.apiSampleRatio),
    mqSampleRatio: String(original.value.mqSampleRatio),
    mqPropagation: original.value.mqPropagation,
  }
}

async function load() {
  loading.value = true
  try {
    const res = await telemetryApi.get()
    fill(res.data?.data || {})
  } catch (err) {
    showApiError(err, t)
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!canSave.value) return
  saving.value = true
  try {
    await telemetryApi.update(changes.value)
    notifySuccess(t('core.telemetry.saved'))
    await load()
  } catch (err) {
    showApiError(err, t)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>
