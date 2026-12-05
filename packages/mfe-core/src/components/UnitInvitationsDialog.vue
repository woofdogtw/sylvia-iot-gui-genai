<template>
  <q-dialog :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" @show="onShow" @keyup.escape="close">
    <q-card style="min-width: 560px; max-width: 90vw" data-testid="unit-invitations-dialog">
      <q-card-section>
        <div class="text-h6">{{ t('core.unit.invitations') }} - {{ unitRow.code }}</div>
      </q-card-section>

      <!-- Create form -->
      <q-card-section>
        <q-form ref="formRef" class="row q-col-gutter-sm items-start" greedy @submit.prevent="submitCreate">
          <q-select
            v-model="form.expiresIn" :options="expiryOptions" :label="t('core.unit.inviteExpiry')"
            dense outlined emit-value map-options class="col-12 col-sm-5"
          />
          <q-input
            v-model="form.maxUses" :label="t('core.unit.inviteMaxUses')" :rules="[ruleMaxUses]"
            type="number" min="1" max="1000" dense outlined class="col-12 col-sm-4"
            data-testid="invite-max-uses"
          />
          <div class="col-12 col-sm-3">
            <q-btn
              unelevated color="primary" icon="add" :label="t('core.unit.inviteCreate')" class="full-width"
              :disable="!isFormValid" data-testid="invite-create" @click="submitCreate"
            />
          </div>
        </q-form>
      </q-card-section>

      <!-- List -->
      <q-card-section>
        <div v-if="loading" class="text-center q-pa-md"><q-spinner size="32px" color="primary" /></div>
        <div v-else-if="!invites.length" class="text-grey">{{ t('core.unit.noInvitations') }}</div>
        <q-markup-table v-else dense flat>
          <thead>
            <tr>
              <th class="text-left">{{ t('core.common.created') }}</th>
              <th class="text-left">{{ t('core.unit.inviteExpiredAt') }}</th>
              <th class="text-left">{{ t('core.unit.inviteCreatedBy') }}</th>
              <th class="text-left">{{ t('core.unit.inviteUses') }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="inv in invites" :key="inv.inviteId" data-testid="invite-row">
              <td>{{ formatTime(inv.createdAt) }}</td>
              <td>{{ formatTime(inv.expiredAt) }}</td>
              <td data-testid="invite-created-by">{{ inv.createdByLabel }}</td>
              <td>{{ inv.remainingUses }} / {{ inv.maxUses }}</td>
              <td class="text-right">
                <q-btn
                  flat round dense size="sm" color="negative" icon="block" :title="t('core.unit.inviteRevoke')"
                  data-testid="invite-revoke" @click="confirmRevoke(inv)"
                />
              </td>
            </tr>
          </tbody>
        </q-markup-table>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat :label="t('core.common.close')" @click="close" />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <!-- One-time result -->
  <q-dialog v-model="showResult" persistent>
    <q-card style="min-width: 450px; max-width: 90vw" data-testid="invite-result-dialog">
      <q-card-section><div class="text-h6">{{ t('core.unit.inviteResultTitle') }}</div></q-card-section>
      <q-card-section>
        <q-banner dense class="bg-warning text-black q-mb-md" rounded>{{ t('core.unit.inviteOnceWarning') }}</q-banner>
        <q-input :model-value="result.code" :label="t('core.unit.inviteCode')" readonly outlined dense class="q-mb-sm" data-testid="invite-result-code">
          <template #append>
            <q-icon name="content_copy" class="cursor-pointer" :title="t('core.common.copyToClipboard')" @click="copy(result.code)" />
          </template>
        </q-input>
        <q-input :model-value="result.link" :label="t('core.unit.inviteJoinLink')" readonly outlined dense data-testid="invite-result-link">
          <template #append>
            <q-icon name="content_copy" class="cursor-pointer" :title="t('core.common.copyToClipboard')" @click="copy(result.link)" />
          </template>
        </q-input>
        <div class="text-caption text-grey q-mt-sm">{{ t('core.unit.inviteExpiresAt', { time: formatTime(result.expiredAt) }) }}</div>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat color="primary" :label="t('core.common.close')" @click="closeResult" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar, copyToClipboard } from 'quasar'
import { unitApi } from '../api/index.js'
import { unitMembers, resolveUserLabel } from '../composables/useUserAccounts.js'
import { showApiError, notifySuccess, notifyInfo } from '../utils/notify.js'
import { formatTime } from '../utils/format.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** The unit row from the list (`unitId`, `code`). */
  unitRow: { type: Object, default: () => ({}) },
  /** Whether the current user can resolve accounts through the user API (admin or manager). */
  canResolve: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'changed'])

const { t } = useI18n()
const $q = useQuasar()

const DAY = 86400
const expiryOptions = computed(() => [
  { label: t('core.unit.inviteExpiry1h'), value: 3600 },
  { label: t('core.unit.inviteExpiry1d'), value: DAY },
  { label: t('core.unit.inviteExpiry7d'), value: 7 * DAY },
  { label: t('core.unit.inviteExpiry30d'), value: 30 * DAY },
])

const loading = ref(false)
const invites = ref([])
const formRef = ref(null)
const form = ref({ expiresIn: 7 * DAY, maxUses: '1' })
const isFormValid = ref(true)
const showResult = ref(false)
const result = ref({ code: '', link: '', expiredAt: '' })

function close() {
  emit('update:modelValue', false)
}

/** Integer from 1 to 1000. */
function ruleMaxUses(val) {
  const s = String(val ?? '').trim()
  const n = Number(s)
  return (/^\d+$/.test(s) && n >= 1 && n <= 1000) || t('core.unit.inviteMaxUsesRange')
}

watch(form, async () => {
  await nextTick()
  isFormValid.value = ruleMaxUses(form.value.maxUses) === true
}, { deep: true })

/**
 * The link that opens the Join Unit page with the code. The code is in the second hash, so it
 * never reaches the web server or the query string.
 */
function joinLink(code) {
  const { origin, pathname } = window.location
  return `${origin}${pathname}#/core/unit-join#code=${encodeURIComponent(code)}`
}

function onShow() {
  form.value = { expiresIn: 7 * DAY, maxUses: '1' }
  load()
}

async function load() {
  loading.value = true
  try {
    const [listRes, unitRes] = await Promise.all([
      unitApi.listInvites(props.unitRow.unitId),
      unitApi.get(props.unitRow.unitId),
    ])
    const members = await unitMembers(unitRes.data?.data, { canResolve: props.canResolve })
    const labels = new Map(members.filter((m) => m.resolved).map((m) => [m.userId, m.label]))
    const list = listRes.data?.data || []
    invites.value = await Promise.all(list.map(async (inv) => {
      let createdByLabel = labels.get(inv.createdBy)
      if (!createdByLabel) {
        // The creator may be an admin or manager who is not a member.
        createdByLabel = props.canResolve ? await resolveUserLabel(inv.createdBy) : inv.createdBy
      }
      return { ...inv, createdByLabel }
    }))
  } catch (err) {
    invites.value = []
    showApiError(err, t)
  } finally {
    loading.value = false
  }
}

async function submitCreate() {
  if (ruleMaxUses(form.value.maxUses) !== true) return
  try {
    const res = await unitApi.createInvite(props.unitRow.unitId, {
      expiresIn: form.value.expiresIn,
      maxUses: Number(form.value.maxUses),
    })
    const data = res.data?.data || {}
    result.value = { code: data.code, link: joinLink(data.code), expiredAt: data.expiredAt }
    showResult.value = true
    emit('changed')
    load()
  } catch (err) {
    showApiError(err, t)
  }
}

function closeResult() {
  showResult.value = false
  result.value = { code: '', link: '', expiredAt: '' }
}

function copy(text) {
  copyToClipboard(text).then(() => notifySuccess(t('core.common.copied'))).catch(() => {})
}

function confirmRevoke(inv) {
  $q.dialog({
    title: t('core.common.confirm'),
    message: t('core.unit.inviteRevokeConfirm'),
    cancel: { flat: true, label: t('core.common.cancel') },
    ok: { flat: true, color: 'negative', label: t('core.common.ok') },
    persistent: true,
  }).onOk(async () => {
    try {
      await unitApi.deleteInvite(props.unitRow.unitId, inv.inviteId)
      notifySuccess(t('core.unit.inviteRevoked'))
    } catch (err) {
      if (err?.response?.status !== 404) {
        showApiError(err, t)
        return
      }
      notifyInfo(t('core.common.alreadyDeleted'))
    }
    load()
  })
}

defineExpose({ joinLink })
</script>
