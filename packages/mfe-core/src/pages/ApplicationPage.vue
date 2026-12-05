<template>
  <q-page padding>
    <!-- Toolbar -->
    <div class="row q-mb-md q-gutter-sm items-center">
      <q-select
        v-model="selectedUnit"
        :options="unitOptions"
        :label="t('core.common.selectUnit')"
        dense
        outlined
        emit-value
        map-options
        class="col-auto"
        style="min-width: 180px"
        @update:model-value="onUnitChange"
      />
      <q-space />
      <q-btn flat round icon="refresh" :title="t('core.common.refresh')" @click="refresh" />
      <q-btn v-if="canManageUnitId(selectedUnit)" flat round icon="add" :title="t('core.common.add')" @click="openAddDialog" />
      <q-btn flat round icon="download" :title="t('core.common.exportCsv')" @click="onExportCsv" />
    </div>

    <!-- Data Table -->
    <q-table
      :rows="rows"
      :columns="columns"
      :loading="loading"
      v-model:pagination="pagination"
      row-key="applicationId"
      :visible-columns="visibleColumns"
      :no-data-label="t('core.common.noData')"
      @request="onRequest"
    >
      <template #body-cell-actions="props">
        <q-td :props="props" auto-width>
          <q-btn v-if="canManageUnitId(props.row.unitId)" flat round dense icon="send" size="sm" :title="t('core.common.sendData')" @click="openSendDialog(props.row)" />
          <q-btn flat round dense icon="bar_chart" size="sm" :title="t('core.common.stats')" @click="openStatsDialog(props.row)" />
          <q-btn v-if="canManageUnitId(props.row.unitId)" flat round dense icon="delete" size="sm" color="negative" @click="openDeleteDialog(props.row)" />
          <q-btn v-if="canManageUnitId(props.row.unitId)" flat round dense icon="edit" size="sm" @click="openEditDialog(props.row)" />
          <q-btn flat round dense icon="info" size="sm" @click="openDetailDialog(props.row)" />
        </q-td>
      </template>
    </q-table>

    <!-- Add Dialog -->
    <q-dialog v-model="showAdd" @show="onAddDialogShow" @keyup.enter="submitAdd" @keyup.escape="showAdd = false">
      <q-card style="min-width: 450px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.add') }}</div>
        </q-card-section>
        <q-card-section>
          <q-form ref="addFormRef" greedy>
            <q-input
              v-model="addForm.code"
              :label="t('core.application.code')"
              :rules="[ruleRequired, ruleCode]"
              dense outlined class="q-mb-sm"
            />
            <q-select
              v-model="addForm.unitId"
              :options="addUnitOptions"
              :label="t('core.application.unitId')"
              :rules="[ruleRequired]"
              dense outlined emit-value map-options class="q-mb-sm"
            />
            <q-input
              v-model="addForm.hostUri"
              :label="t('core.application.hostUri')"
              :rules="[ruleRequired, ruleHostUri]"
              dense outlined class="q-mb-sm"
            />
            <q-input
              v-model="addForm.name"
              :label="t('core.application.name')"
              dense outlined class="q-mb-sm"
            />
            <q-select
              v-model="addForm.format"
              :options="formatOptions"
              :label="t('core.common.format')"
              dense outlined emit-value map-options class="q-mb-sm"
            />
            <q-input
              v-if="isAmqp(addForm.hostUri)"
              v-model="addForm.ttl"
              :label="t('core.application.ttl')"
              :rules="[ruleNonNeg]"
              dense outlined class="q-mb-sm"
            />
            <q-input
              v-if="isAmqp(addForm.hostUri)"
              v-model="addForm.length"
              :label="t('core.application.length')"
              :rules="[ruleNonNeg]"
              dense outlined class="q-mb-sm"
            />
            <q-input
              v-model="addForm.info"
              :label="t('core.application.info')"
              :rules="[ruleJson]"
              type="textarea" dense outlined autogrow
            />
          </q-form>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.cancel')" @click="showAdd = false" />
          <q-btn flat color="primary" :label="t('core.common.ok')" :disable="!isAddFormValid" @click="submitAdd" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Password Display Dialog -->
    <q-dialog v-model="showPassword" @keyup.escape="showPassword = false">
      <q-card style="min-width: 400px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.password') }}</div>
        </q-card-section>
        <q-card-section>
          <q-input
            v-model="passwordValue"
            :type="passwordVisible ? 'text' : 'password'"
            readonly outlined dense
          >
            <template #append>
              <q-icon
                :name="passwordVisible ? 'visibility_off' : 'visibility'"
                class="cursor-pointer"
                @click="passwordVisible = !passwordVisible"
              />
              <q-icon name="content_copy" class="cursor-pointer q-ml-sm" @click="copyPassword" />
            </template>
          </q-input>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.close')" @click="showPassword = false" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Edit Dialog -->
    <q-dialog v-model="showEdit" @show="onEditDialogShow" @keyup.enter="submitEdit" @keyup.escape="showEdit = false">
      <q-card style="min-width: 450px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.edit') }}</div>
        </q-card-section>
        <q-card-section>
          <q-form ref="editFormRef" greedy>
            <q-input
              v-model="editForm.hostUri"
              :label="t('core.application.hostUri')"
              :rules="[ruleRequired, ruleHostUri]"
              dense outlined class="q-mb-sm"
            />
            <q-input
              v-model="editForm.name"
              :label="t('core.application.name')"
              dense outlined class="q-mb-sm"
            />
            <q-select
              v-model="editForm.format"
              :options="formatOptions"
              :label="t('core.common.format')"
              dense outlined emit-value map-options class="q-mb-sm"
            />
            <q-input
              v-if="isAmqp(editForm.hostUri)"
              v-model="editForm.ttl"
              :label="t('core.application.ttl')"
              :rules="[ruleNonNeg]"
              dense outlined class="q-mb-sm"
            />
            <q-input
              v-if="isAmqp(editForm.hostUri)"
              v-model="editForm.length"
              :label="t('core.application.length')"
              :rules="[ruleNonNeg]"
              dense outlined class="q-mb-sm"
            />
            <q-input
              v-model="editForm.password"
              :label="t('core.common.password')"
              :rules="hostUriChanged ? [ruleRequired] : []"
              type="password" dense outlined class="q-mb-sm"
            />
            <q-input
              v-model="editForm.info"
              :label="t('core.application.info')"
              :rules="[ruleJson]"
              type="textarea" dense outlined autogrow
            />
          </q-form>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.cancel')" @click="showEdit = false" />
          <q-btn flat color="primary" :label="t('core.common.ok')" :disable="!isEditFormValid" @click="submitEdit" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Stats Dialog -->
    <q-dialog v-model="showStats" @hide="closeStatsDialog">
      <q-card style="min-width: 500px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.stats') }} - {{ statsItem.code }}</div>
        </q-card-section>
        <q-card-section>
          <q-markup-table dense flat>
            <thead>
              <tr>
                <th>Queue</th>
                <th>{{ t('core.common.consumers') }}</th>
                <th>{{ t('core.common.messages') }}</th>
                <th>{{ t('core.common.publishRate') }}</th>
                <th>{{ t('core.common.deliveryRate') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="q in ['uldata', 'dldataResp', 'dldataResult']" :key="q">
                <td>{{ t(`core.application.queue${q.charAt(0).toUpperCase() + q.slice(1)}`) }}</td>
                <td>{{ statsData[q]?.consumers ?? '-' }}</td>
                <td>{{ statsData[q]?.messages ?? '-' }}</td>
                <td>{{ statsData[q]?.publishRate ?? '-' }}</td>
                <td>{{ statsData[q]?.deliveryRate ?? '-' }}</td>
              </tr>
            </tbody>
          </q-markup-table>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.close')" @click="closeStatsDialog" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Send DL Data Dialog -->
    <q-dialog v-model="showSend" @show="onSendDialogShow" @keyup.enter="submitSend" @keyup.escape="showSend = false">
      <q-card style="min-width: 450px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.sendData') }}</div>
        </q-card-section>
        <q-card-section>
          <q-form ref="sendFormRef" greedy>
            <q-select
              v-model="sendForm.deviceId"
              :options="deviceOptions"
              :label="t('core.application.deviceId')"
              :rules="[ruleRequired]"
              dense outlined emit-value map-options class="q-mb-sm"
            />
            <q-select
              v-model="sendForm.payloadType"
              :options="payloadTypeOptions"
              :label="t('core.common.payloadType')"
              dense outlined emit-value map-options class="q-mb-sm"
            />
            <q-input
              v-model="sendForm.payload"
              :label="t('core.common.payload')"
              :rules="sendForm.payloadType === 'hex' ? [ruleHex] : []"
              dense outlined class="q-mb-sm"
            />
          </q-form>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.cancel')" @click="showSend = false" />
          <q-btn flat color="primary" :label="t('core.common.send')" :disable="!isSendFormValid" @click="submitSend" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Detail Dialog -->
    <q-dialog v-model="showDetail" @keyup.escape="showDetail = false">
      <q-card style="min-width: 450px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.detail') }}</div>
        </q-card-section>
        <q-card-section>
          <q-list dense>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.application.code') }}</q-item-label>
              <q-item-label>{{ detailItem.code }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.application.name') }}</q-item-label>
              <q-item-label>{{ detailItem.name || '-' }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.application.unitId') }}</q-item-label>
              <q-item-label>{{ detailItem.unitId || '-' }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.application.hostUri') }}</q-item-label>
              <q-item-label>{{ detailItem.hostUri }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.application.protocol') }}</q-item-label>
              <q-item-label>{{ extractProtocol(detailItem.hostUri) }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.common.format') }}</q-item-label>
              <q-item-label>{{ t(dataFormatKey(detailItem.format)) }}</q-item-label>
              <q-item-label caption>{{ t('core.application.formatHint') }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.application.info') }}</q-item-label>
              <q-item-label style="white-space: pre-wrap">{{ formatJson(detailItem.info) }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.common.created') }}</q-item-label>
              <q-item-label>{{ formatTime(detailItem.createdAt) }}</q-item-label>
            </q-item-section></q-item>
            <q-item><q-item-section>
              <q-item-label caption>{{ t('core.common.modified') }}</q-item-label>
              <q-item-label>{{ formatTime(detailItem.modifiedAt) }}</q-item-label>
            </q-item-section></q-item>
          </q-list>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.close')" @click="showDetail = false" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Delete Dialog -->
    <q-dialog v-model="showDelete" @keyup.enter="submitDelete" @keyup.escape="showDelete = false">
      <q-card>
        <q-card-section>
          <div class="text-h6">{{ t('core.common.confirm') }}</div>
        </q-card-section>
        <q-card-section>
          {{ t('core.common.deleteConfirm', { name: deleteItem.code }) }}
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.cancel')" @click="showDelete = false" />
          <q-btn flat color="negative" :label="t('core.common.delete')" @click="submitDelete" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar, copyToClipboard } from 'quasar'
import { useListPage } from '../composables/useListPage.js'
import { useRoles } from '../composables/useRoles.js'
import { useUnitPermission } from '../composables/useUnitPermission.js'
import { applicationApi, unitApi, deviceApi } from '../api/index.js'
import {
  validateCode, validateHostUri, validateNonNegativeInt, validateJsonObject, validateHexPayload,
  parseJsonInfo, trimValue, textToHex,
} from '../utils/validate.js'
import { coremgrUrl } from '@sylvia-iot/shared'
import { exportCsv } from '@sylvia-iot/shared/utils/csv.js'
import { showApiError, notifySuccess, runDelete } from '../utils/notify.js'
import { formatTime, dataFormatKey, dataFormatOptions } from '../utils/format.js'

const { t } = useI18n()
const formatOptions = computed(() => dataFormatOptions(t))
const $q = useQuasar()
const roles = useRoles()
const { isAdminOrManager } = roles
const { setUnits, canManageUnitId } = useUnitPermission(roles)

// ── Unit selector ──
const selectedUnit = ref(null)
const unitOptions = ref([])
const unitListOptions = ref([])
// Add dialog: only the units the user can manage
const addUnitOptions = computed(() => unitListOptions.value.filter((o) => canManageUnitId(o.value)))

async function loadUnits() {
  try {
    await roles.whenLoaded()
    const res = await unitApi.list({ limit: 0 })
    const units = res.data?.data || []
    setUnits(units)
    unitListOptions.value = units.map((u) => ({ label: u.code, value: u.unitId }))
    if (isAdminOrManager.value) {
      unitOptions.value = [
        { label: t('core.common.allUnits'), value: null },
        ...unitListOptions.value,
      ]
    } else {
      unitOptions.value = [...unitListOptions.value]
      if (unitListOptions.value.length) {
        selectedUnit.value = unitListOptions.value[0].value
        filterParams.unit = selectedUnit.value
      }
    }
  } catch { /* ignore */ }
}

function onUnitChange() {
  filterParams.unit = selectedUnit.value || undefined
  refresh()
}

// ── Table ──
const columns = computed(() => [
  { name: 'code', label: t('core.application.code'), field: 'code', align: 'left', sortable: true },
  { name: 'name', label: t('core.application.name'), field: 'name', align: 'left', sortable: true },
  { name: 'unitId', label: t('core.application.unitId'), field: 'unitCode', align: 'left' },
  { name: 'protocol', label: t('core.application.protocol'), field: 'protocol', align: 'left' },
  { name: 'format', label: t('core.common.format'), field: (row) => t(dataFormatKey(row.format)), align: 'left' },
  { name: 'createdAt', label: t('core.common.created'), field: 'createdAtStr', align: 'left', sortable: true },
  { name: 'actions', label: '', field: 'actions', align: 'right' },
])

const visibleColumns = computed(() => {
  const cols = ['code', 'name', 'actions']
  if ($q.screen.gt.sm) cols.push('unitId', 'protocol', 'format', 'createdAt')
  return cols
})

const {
  rows, loading, pagination, filterParams, fetchData, onRequest, refresh,
} = useListPage({
  apiList: applicationApi.list,
  apiCount: applicationApi.count,
  mapRow: (row) => ({
    ...row,
    unitCode: row.unitCode || row.unitId || '-',
    protocol: extractProtocol(row.hostUri),
    createdAtStr: formatTime(row.createdAt),
  }),
})

// ── Helpers ──
function extractProtocol(uri) {
  if (!uri) return '-'
  if (uri.startsWith('amqps://')) return 'AMQPS'
  if (uri.startsWith('amqp://')) return 'AMQP'
  if (uri.startsWith('mqtts://')) return 'MQTTS'
  if (uri.startsWith('mqtt://')) return 'MQTT'
  return '-'
}

function isAmqp(uri) {
  return uri && (uri.startsWith('amqp://') || uri.startsWith('amqps://'))
}

function formatJson(val) {
  if (!val || (typeof val === 'object' && Object.keys(val).length === 0)) return '{}'
  return typeof val === 'string' ? val : JSON.stringify(val, null, 2)
}

// Validation rules
function ruleRequired(val) { return !!val || t('core.validate.required') }
function ruleCode(val) { const r = validateCode(val); return r === true ? true : t(r) }
function ruleHostUri(val) { const r = validateHostUri(val); return r === true ? true : t(r) }
function ruleNonNeg(val) { const r = validateNonNegativeInt(val); return r === true ? true : t(r) }
function ruleJson(val) { const r = validateJsonObject(val); return r === true ? true : t(r) }
function ruleHex(val) { const r = validateHexPayload(val); return r === true ? true : t(r) }

// ── Add Dialog ──
const showAdd = ref(false)
const addFormRef = ref(null)
const addForm = ref({ code: '', unitId: '', hostUri: '', name: '', format: 'json', ttl: '', length: '', info: '' })
const isAddFormValid = ref(false)

async function onAddDialogShow() {
  await nextTick()
  isAddFormValid.value = await addFormRef.value?.validate(false) ?? false
}

watch(addForm, async () => {
  if (!addFormRef.value) return
  await nextTick()
  isAddFormValid.value = await addFormRef.value.validate(false) ?? false
}, { deep: true })

function openAddDialog() {
  addForm.value = { code: '', unitId: selectedUnit.value || '', hostUri: '', name: '', format: 'json', ttl: '', length: '', info: '' }
  showAdd.value = true
}

async function submitAdd() {
  const valid = await addFormRef.value?.validate()
  if (!valid) return
  try {
    const data = {
      code: trimValue(addForm.value.code).toLowerCase(),
      unitId: addForm.value.unitId,
      hostUri: trimValue(addForm.value.hostUri),
    }
    const name = trimValue(addForm.value.name)
    if (name) data.name = name
    data.format = addForm.value.format || 'json'
    if (isAmqp(data.hostUri)) {
      if (addForm.value.ttl !== '') data.ttl = Number(addForm.value.ttl)
      if (addForm.value.length !== '') data.length = Number(addForm.value.length)
    }
    data.info = parseJsonInfo(addForm.value.info)
    const res = await applicationApi.create(data)
    showAdd.value = false
    // Show one-time password
    if (res.data?.data?.password) {
      passwordValue.value = res.data.data.password
      passwordVisible.value = false
      showPassword.value = true
    }
    notifySuccess(t('core.common.createSuccess'))
    refresh()
  } catch (err) {
    showApiError(err, t)
  }
}

// ── Password Display ──
const showPassword = ref(false)
const passwordValue = ref('')
const passwordVisible = ref(false)

function copyPassword() {
  copyToClipboard(passwordValue.value)
  notifySuccess(t('core.common.copied'))
}

// ── Edit Dialog ──
const showEdit = ref(false)
const editFormRef = ref(null)
const editForm = ref({ hostUri: '', name: '', format: 'json', ttl: '', length: '', password: '', info: '' })
const editingApp = ref(null)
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

const hostUriChanged = computed(() => {
  return editingApp.value && editForm.value.hostUri !== editingApp.value.hostUri
})

function openEditDialog(row) {
  editingApp.value = row
  editForm.value = {
    hostUri: row.hostUri || '',
    name: row.name || '',
    format: row.format || 'json',
    ttl: row.ttl != null ? String(row.ttl) : '',
    length: row.length != null ? String(row.length) : '',
    password: '',
    info: row.info ? JSON.stringify(row.info, null, 2) : '',
  }
  showEdit.value = true
}

async function submitEdit() {
  const valid = await editFormRef.value?.validate()
  if (!valid) return
  try {
    const data = {
      hostUri: trimValue(editForm.value.hostUri),
      name: trimValue(editForm.value.name),
    }
    if (isAmqp(data.hostUri)) {
      if (editForm.value.ttl !== '') data.ttl = Number(editForm.value.ttl)
      if (editForm.value.length !== '') data.length = Number(editForm.value.length)
    }
    // Only send the format when it changed.
    if (editForm.value.format !== (editingApp.value.format || 'json')) data.format = editForm.value.format
    const pw = editForm.value.password
    if (pw) data.password = pw
    data.info = parseJsonInfo(editForm.value.info)
    await applicationApi.update(editingApp.value.applicationId, data)
    notifySuccess(t('core.common.updateSuccess'))
    showEdit.value = false
    refresh()
  } catch (err) {
    showApiError(err, t)
  }
}

// ── Stats Dialog ──
const showStats = ref(false)
const statsItem = ref({})
const statsData = ref({})
let statsTimer = null

function openStatsDialog(row) {
  if (statsTimer !== null) { clearInterval(statsTimer); statsTimer = null }
  statsItem.value = row
  statsData.value = {}
  showStats.value = true
  fetchStats()
  statsTimer = setInterval(fetchStats, 1000)
}

function closeStatsDialog() {
  showStats.value = false
  if (statsTimer) {
    clearInterval(statsTimer)
    statsTimer = null
  }
}

async function fetchStats() {
  try {
    const res = await applicationApi.stats(statsItem.value.applicationId)
    statsData.value = res.data?.data || {}
  } catch { /* ignore */ }
}

// ── Send DL Data Dialog ──
const showSend = ref(false)
const sendFormRef = ref(null)
const sendForm = ref({ deviceId: '', payload: '', payloadType: 'hex' })
const isSendFormValid = ref(false)

async function onSendDialogShow() {
  await nextTick()
  isSendFormValid.value = await sendFormRef.value?.validate(false) ?? false
}

watch(sendForm, async () => {
  if (!sendFormRef.value) return
  await nextTick()
  isSendFormValid.value = await sendFormRef.value.validate(false) ?? false
}, { deep: true })
watch(() => sendForm.value.payloadType, () => { sendFormRef.value?.validate() })
const deviceOptions = ref([])

const payloadTypeOptions = computed(() => [
  { label: t('core.common.hex'), value: 'hex' },
  { label: t('core.common.text'), value: 'text' },
])

async function openSendDialog(row) {
  sendForm.value = { deviceId: '', payload: '', payloadType: 'hex' }
  showSend.value = true
  // Load devices for this application's unit
  try {
    const params = { limit: 0 }
    if (row.unitId) params.unit = row.unitId
    const res = await deviceApi.list(params)
    deviceOptions.value = (res.data?.data || []).map((d) => ({
      label: d.networkAddr,
      value: d.deviceId,
    }))
  } catch { deviceOptions.value = [] }
  sendForm.value._applicationId = row.applicationId
}

async function submitSend() {
  const valid = await sendFormRef.value?.validate()
  if (!valid) return
  try {
    let payload = sendForm.value.payload
    if (sendForm.value.payloadType === 'text') {
      payload = textToHex(payload)
    }
    await applicationApi.sendDlData(sendForm.value._applicationId, {
      deviceId: sendForm.value.deviceId,
      payload,
    })
    notifySuccess(t('core.common.sendData'))
    showSend.value = false
  } catch (err) {
    showApiError(err, t)
  }
}

// ── Detail ──
const showDetail = ref(false)
const detailItem = ref({})
function openDetailDialog(row) { detailItem.value = row; showDetail.value = true }

// ── Delete ──
const showDelete = ref(false)
const deleteItem = ref({})
function openDeleteDialog(row) { deleteItem.value = row; showDelete.value = true }

async function submitDelete() {
  await runDelete(() => applicationApi.delete(deleteItem.value.applicationId), t, () => { showDelete.value = false; refresh() })
}

async function onExportCsv() {
  try {
    await exportCsv(coremgrUrl('/api/v1/application/list'), 'applications.csv', filterParams)
  } catch (err) { showApiError(err, t) }
}

onMounted(async () => {
  await loadUnits()
  fetchData()
})
</script>
