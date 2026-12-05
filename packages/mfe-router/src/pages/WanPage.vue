<template>
  <q-page padding>
    <div class="row items-center q-mb-md">
      <div class="text-h6">{{ t('router.wan.title') }}</div>
      <q-space />
      <q-btn flat round icon="refresh" :title="t('router.common.refresh')" @click="fetchWanList" />
    </div>

    <div v-if="loading" class="text-center q-pa-lg">
      <q-spinner size="40px" />
    </div>

    <div v-else class="row q-gutter-md">
      <q-card v-for="(wan, index) in wanList" :key="wan.wanId" class="col-12 col-md-5" data-testid="wan-card">
        <q-card-section>
          <div class="row items-center">
            <div class="text-subtitle1">{{ wan.wanId }}</div>
            <q-space />
            <!-- With PPPoE, the WAN interface itself has no address (it is on the PPP interface). -->
            <q-badge
              v-if="isPppoeWithoutAddress(wan)" color="blue-grey" :label="t('router.wan.typePppoe')"
              :title="t('router.wan.pppoeHint')" data-testid="wan-status"
            />
            <q-badge
              v-else :color="wan.conn4?.address ? 'positive' : 'grey'"
              :label="wan.conn4?.address ? t('router.wan.connected') : t('router.wan.disconnected')" data-testid="wan-status"
            />
          </div>
        </q-card-section>

        <q-separator />

        <q-card-section>
          <q-list dense>
            <q-item>
              <q-item-section>
                <q-item-label caption>{{ t('router.wan.type') }}</q-item-label>
                <q-item-label>{{ typeLabel(wan.conf?.type) }}</q-item-label>
                <q-item-label v-if="isPppoeWithoutAddress(wan)" caption>{{ t('router.wan.pppoeHint') }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>{{ t('router.wan.metric') }}</q-item-label>
                <q-item-label data-testid="wan-metric">{{ metricLabel(wan, index) }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item v-if="wan.conn4?.address">
              <q-item-section>
                <q-item-label caption>{{ t('router.wan.address') }}</q-item-label>
                <q-item-label>{{ wan.conn4.address }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item v-if="wan.conn4?.gateway">
              <q-item-section>
                <q-item-label caption>{{ t('router.wan.gateway') }}</q-item-label>
                <q-item-label>{{ wan.conn4.gateway }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item v-if="wan.conn4?.dns?.length">
              <q-item-section>
                <q-item-label caption>{{ t('router.wan.dns') }}</q-item-label>
                <q-item-label>{{ wan.conn4.dns.join(', ') }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat icon="edit" :label="t('router.common.edit')" @click="openEdit(wan)" />
        </q-card-actions>
      </q-card>
    </div>

    <!-- Edit Dialog -->
    <q-dialog v-model="showEdit" @show="onEditDialogShow" @keyup.escape="showEdit = false">
      <q-card style="min-width: 450px">
        <q-card-section>
          <div class="text-h6">{{ editWanId }}</div>
        </q-card-section>
        <q-card-section>
          <q-form ref="editFormRef" greedy>
            <q-select
              v-model="editForm.type"
              :label="t('router.wan.type')"
              :options="typeOptions"
              emit-value
              map-options
              dense
              outlined
              class="q-mb-sm"
            />

            <template v-if="editForm.type === 'ethernet'">
              <q-select
                v-model="editForm.type4"
                :label="t('router.wan.type')"
                :options="subTypeOptions"
                emit-value
                map-options
                dense
                outlined
                class="q-mb-sm"
              />
              <template v-if="editForm.type4 === 'static'">
                <q-input
                  v-model="editForm.address"
                  :label="t('router.wan.address')"
                  :rules="[v => isValidCIDR(v, t)]"
                  dense
                  outlined
                  class="q-mb-sm"
                />
                <q-input
                  v-model="editForm.gateway"
                  :label="t('router.wan.gateway')"
                  :rules="[v => isValidIPv4(v, t)]"
                  dense
                  outlined
                  class="q-mb-sm"
                />
                <q-input
                  v-model="editForm.dns"
                  :label="t('router.wan.dns')"
                  hint="comma-separated"
                  :rules="[v => validateDns(v)]"
                  dense
                  outlined
                  class="q-mb-sm"
                />
              </template>
            </template>

            <template v-if="editForm.type === 'pppoe'">
              <q-input v-model="editForm.username" :label="t('router.wan.username')" :rules="[v => isNonEmpty(v, t)]" dense outlined class="q-mb-sm" />
              <q-input v-model="editForm.password" :label="t('router.wan.password')" type="password" :rules="[v => isNonEmpty(v, t)]" dense outlined class="q-mb-sm" />
            </template>

            <q-select
              v-model="editForm.metricMode"
              :label="t('router.wan.metric')"
              :options="metricModeOptions"
              emit-value
              map-options
              dense
              outlined
              class="q-mb-sm"
            />
            <q-input
              v-if="editForm.metricMode === 'manual'"
              v-model="editForm.metric"
              :label="t('router.wan.metricValue')"
              :hint="t('router.wan.metricHint')"
              :rules="[v => isValidMetric(v, t)]"
              type="number"
              min="1"
              dense
              outlined
              class="q-mb-sm"
            />
          </q-form>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('router.common.cancel')" @click="showEdit = false" />
          <q-btn flat color="primary" :label="t('router.common.save')" :disable="!isEditFormValid" @click="submitEdit" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { wanApi } from '../api/index.js'
import { showApiError, notifySuccess } from '../utils/notify.js'
import { isValidCIDR, isValidIPv4, isNonEmpty, isValidMetric } from '../utils/validate.js'

const { t } = useI18n()

const loading = ref(false)
const wanList = ref([])
const showEdit = ref(false)
const editWanId = ref('')
const editFormRef = ref(null)
const editForm = ref({ type: 'disable', type4: 'dhcp', address: '', gateway: '', dns: '', username: '', password: '', metricMode: 'auto', metric: '' })
const isEditFormValid = ref(false)

async function onEditDialogShow() {
  await nextTick()
  isEditFormValid.value = await editFormRef.value?.validate(false) ?? false
}

watch(editForm, async () => {
  if (!editFormRef.value) return
  await nextTick()
  isEditFormValid.value = await editFormRef.value.validate(false) ?? false
}, { deep: true })

const typeOptions = computed(() => [
  { label: t('router.wan.typeDisable'), value: 'disable' },
  { label: t('router.wan.typeEthernet'), value: 'ethernet' },
  { label: t('router.wan.typePppoe'), value: 'pppoe' },
])

const subTypeOptions = computed(() => [
  { label: t('router.wan.subTypeDhcp'), value: 'dhcp' },
  { label: t('router.wan.subTypeStatic'), value: 'static' },
])

const metricModeOptions = computed(() => [
  { label: t('router.wan.metricAuto'), value: 'auto' },
  { label: t('router.wan.metricManual'), value: 'manual' },
])

/** The automatic metric follows the WAN order: 100 for the first WAN, 101 for the second, ... */
function metricLabel(wan, index) {
  const metric = wan.conf?.metric
  if (metric !== undefined && metric !== null) return String(metric)
  return t('router.wan.metricAutoValue', { metric: 100 + index })
}

function isPppoeWithoutAddress(wan) {
  return wan.conf?.type === 'pppoe' && !wan.conn4?.address
}

function typeLabel(type) {
  if (type === 'ethernet') return t('router.wan.typeEthernet')
  if (type === 'pppoe') return t('router.wan.typePppoe')
  return t('router.wan.typeDisable')
}

function validateDns(val) {
  const entries = val.split(',').map((s) => s.trim()).filter(Boolean)
  for (const entry of entries) {
    const result = isValidIPv4(entry, t)
    if (result !== true) return result
  }
  return true
}

/** Interval of the background refresh (addresses from DHCP or PPPoE can change after a save). */
const POLL_INTERVAL_MS = 5000
let pollTimer = null
let stopped = false

async function fetchWanList() {
  loading.value = true
  try {
    const res = await wanApi.list()
    wanList.value = res.data?.data || []
  } catch (err) {
    showApiError(err, t)
  } finally {
    loading.value = false
  }
}

/** Background refresh: no spinner, and errors are silent (the next poll retries). */
async function pollWanList() {
  try {
    const res = await wanApi.list()
    if (!stopped) wanList.value = res.data?.data || []
  } catch {
    // Silent: the refresh button and the next poll show the current state.
  }
}

function scheduleNextPoll() {
  if (pollTimer !== null || stopped) return
  pollTimer = setTimeout(async () => {
    pollTimer = null
    await pollWanList()
    scheduleNextPoll()
  }, POLL_INTERVAL_MS)
}

function openEdit(wan) {
  editWanId.value = wan.wanId
  const conf = wan.conf || {}
  editForm.value = {
    type: conf.type || 'disable',
    type4: conf.type4 || 'dhcp',
    address: conf.static4?.address || '',
    gateway: conf.static4?.gateway || '',
    dns: (conf.static4?.dns || []).join(', '),
    username: conf.pppoe?.username || '',
    password: conf.pppoe?.password || '',
    metricMode: conf.metric !== undefined && conf.metric !== null ? 'manual' : 'auto',
    metric: conf.metric !== undefined && conf.metric !== null ? String(conf.metric) : '',
  }
  showEdit.value = true
}

async function submitEdit() {
  const valid = await editFormRef.value.validate()
  if (!valid) return

  try {
    const body = { type: editForm.value.type }
    if (editForm.value.type === 'ethernet') {
      body.type4 = editForm.value.type4
      if (editForm.value.type4 === 'static') {
        body.static4 = {
          address: editForm.value.address,
          gateway: editForm.value.gateway,
          dns: editForm.value.dns.split(',').map((s) => s.trim()).filter(Boolean),
        }
      }
    } else if (editForm.value.type === 'pppoe') {
      body.pppoe = {
        // The server trims the user name as well.
        username: editForm.value.username.trim(),
        password: editForm.value.password,
      }
    }
    // Without `metric`, the server uses the automatic metric.
    if (editForm.value.metricMode === 'manual') {
      body.metric = Number(String(editForm.value.metric).trim())
    }
    await wanApi.update(editWanId.value, body)
    notifySuccess(t('router.common.saveSuccess'))
    showEdit.value = false
    fetchWanList()
  } catch (err) {
    showApiError(err, t)
  }
}

onMounted(async () => {
  await fetchWanList()
  scheduleNextPoll()
})

onUnmounted(() => {
  stopped = true
  clearTimeout(pollTimer)
  pollTimer = null
})
</script>
