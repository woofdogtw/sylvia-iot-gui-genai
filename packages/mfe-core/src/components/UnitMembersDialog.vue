<template>
  <q-dialog :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" @show="load" @keyup.escape="close">
    <q-card style="min-width: 450px" data-testid="unit-members-dialog">
      <q-card-section>
        <div class="text-h6">{{ t('core.unit.members') }} - {{ unitCode }}</div>
      </q-card-section>
      <q-card-section>
        <div v-if="loading" class="text-center q-pa-md"><q-spinner size="32px" color="primary" /></div>
        <div v-else-if="!members.length" class="text-grey">{{ t('core.unit.noMembers') }}</div>
        <q-list v-else dense separator>
          <q-item v-for="m in members" :key="m.userId" data-testid="unit-member">
            <q-item-section>
              <q-item-label>
                <span data-testid="unit-member-label">{{ m.label }}</span>
                <q-badge v-if="m.userId === unit.ownerId" color="primary" class="q-ml-sm" :label="t('core.unit.ownerBadge')" />
                <q-badge v-if="m.userId === currentUserId" color="teal" class="q-ml-sm" :label="t('core.unit.youBadge')" />
              </q-item-label>
              <q-item-label v-if="m.resolved" caption>{{ m.userId }}</q-item-label>
            </q-item-section>
            <q-item-section v-if="canManage && m.userId !== unit.ownerId && m.userId !== currentUserId" side>
              <q-btn
                flat round dense size="sm" color="negative" icon="person_remove"
                :title="t('core.unit.removeMember')" data-testid="unit-member-remove"
                @click="confirmRemove(m)"
              />
            </q-item-section>
          </q-item>
        </q-list>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn
          v-if="canLeave" flat color="negative" icon="logout" :label="t('core.unit.leaveUnit')"
          data-testid="unit-leave" @click="confirmLeave"
        />
        <q-space />
        <q-btn flat :label="t('core.common.close')" @click="close" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { unitApi } from '../api/index.js'
import { unitMembers } from '../composables/useUserAccounts.js'
import { showApiError, notifySuccess, notifyInfo } from '../utils/notify.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** The unit row from the list (`unitId`, `code`, `ownerId`). */
  unitRow: { type: Object, default: () => ({}) },
  /** Whether the current user can manage the unit (owner, admin or manager). */
  canManage: { type: Boolean, default: false },
  /** Whether the current user can resolve accounts through the user API (admin or manager). */
  canResolve: { type: Boolean, default: false },
  currentUserId: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue', 'left', 'changed'])

const { t } = useI18n()
const $q = useQuasar()

const unit = ref({})
const members = ref([])
const loading = ref(false)

const unitCode = computed(() => unit.value.code || props.unitRow.code || '')
const canLeave = computed(() =>
  !!props.currentUserId &&
  props.currentUserId !== unit.value.ownerId &&
  (unit.value.memberIds || []).includes(props.currentUserId),
)

function close() {
  emit('update:modelValue', false)
}

async function load() {
  loading.value = true
  try {
    // The single-unit response has `members` (core 0.5.2) and the current `ownerId` and `memberIds`.
    const res = await unitApi.get(props.unitRow.unitId)
    unit.value = res.data?.data || {}
    members.value = await unitMembers(unit.value, { canResolve: props.canResolve })
  } catch (err) {
    members.value = []
    if (err?.response?.status === 404) {
      notifyInfo(t('core.common.alreadyDeleted'))
      close()
      emit('changed')
    } else {
      showApiError(err, t)
    }
  } finally {
    loading.value = false
  }
}

function confirm(message, onOk) {
  $q.dialog({
    title: t('core.common.confirm'),
    message,
    cancel: { flat: true, label: t('core.common.cancel') },
    ok: { flat: true, color: 'negative', label: t('core.common.ok') },
    persistent: true,
  }).onOk(onOk)
}

/** Remove a member. 404 means the user is no longer a member: refresh the list. */
function confirmRemove(member) {
  confirm(t('core.unit.removeMemberConfirm', { name: member.label }), async () => {
    try {
      await unitApi.removeMember(unit.value.unitId, member.userId)
      notifySuccess(t('core.unit.memberRemoved'))
    } catch (err) {
      if (err?.response?.status !== 404) {
        showApiError(err, t)
        return
      }
    }
    emit('changed')
    load()
  })
}

function confirmLeave() {
  confirm(t('core.unit.leaveConfirm', { name: unitCode.value }), async () => {
    try {
      await unitApi.removeMember(unit.value.unitId, props.currentUserId)
      notifySuccess(t('core.unit.leftUnit'))
    } catch (err) {
      if (err?.response?.status !== 404) {
        showApiError(err, t)
        return
      }
    }
    close()
    emit('left')
  })
}
</script>
