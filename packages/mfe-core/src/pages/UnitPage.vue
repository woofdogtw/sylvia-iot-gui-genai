<template>
  <q-page padding>
    <!-- Toolbar -->
    <div class="row q-mb-md q-gutter-sm items-center">
      <q-input
        v-model="searchText"
        :placeholder="t('core.common.search')"
        dense
        outlined
        class="col-auto"
        style="min-width: 200px"
        @keyup.enter="onSearch"
      >
        <template #append>
          <q-icon name="search" class="cursor-pointer" @click="onSearch" />
        </template>
      </q-input>
      <q-space />
      <q-btn flat round icon="refresh" :title="t('core.common.refresh')" @click="refresh" />
      <q-btn flat round icon="group_add" :title="t('core.unit.joinUnit')" data-testid="unit-join-button" @click="router.push({ name: 'core-unit-join' })" />
      <q-btn flat round icon="add" :title="t('core.common.add')" @click="openAddDialog" />
      <q-btn flat round icon="download" :title="t('core.common.exportCsv')" @click="onExportCsv" />
    </div>

    <!-- Data Table -->
    <q-table
      :rows="rows"
      :columns="columns"
      :loading="loading"
      v-model:pagination="pagination"
      row-key="unitId"
      :visible-columns="visibleColumns"
      :no-data-label="t('core.common.noData')"
      @request="onRequest"
    >
      <template #body-cell-actions="props">
        <q-td :props="props" auto-width>
          <q-btn flat round dense icon="group" size="sm" :title="t('core.unit.members')" @click="openMembersDialog(props.row)" />
          <q-btn v-if="canManageUnit(props.row)" flat round dense icon="person_add" size="sm" :title="t('core.unit.invitations')" @click="openInvitesDialog(props.row)" />
          <q-btn v-if="canManageUnit(props.row)" flat round dense icon="delete" size="sm" color="negative" @click="openDeleteDialog(props.row)" />
          <q-btn v-if="canManageUnit(props.row)" flat round dense icon="edit" size="sm" @click="openEditDialog(props.row)" />
          <q-btn flat round dense icon="info" size="sm" @click="openDetailDialog(props.row)" />
        </q-td>
      </template>
    </q-table>

    <!-- Add Dialog -->
    <q-dialog v-model="showAdd" @show="onAddDialogShow" @keyup.enter="submitAdd" @keyup.escape="showAdd = false">
      <q-card style="min-width: 400px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.add') }}</div>
        </q-card-section>
        <q-card-section>
          <q-form ref="addFormRef" greedy>
            <q-input
              v-model="addForm.code"
              :label="t('core.unit.code')"
              :rules="[ruleRequired, ruleCode]"
              dense
              outlined
              class="q-mb-sm"
            />
            <q-input
              v-model="addForm.name"
              :label="t('core.unit.name')"
              dense
              outlined
              class="q-mb-sm"
            />
            <q-select
              v-if="isAdminOrManager"
              v-model="addForm.ownerId"
              :label="t('core.unit.owner')"
              :options="userOptions"
              use-input
              input-debounce="500"
              emit-value
              map-options
              dense
              outlined
              clearable
              class="q-mb-sm"
              @filter="onFilterUsers"
            />
            <q-input
              v-model="addForm.info"
              :label="t('core.unit.info')"
              :rules="[ruleJson]"
              type="textarea"
              dense
              outlined
              autogrow
            />
          </q-form>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.cancel')" @click="showAdd = false" />
          <q-btn flat color="primary" :label="t('core.common.ok')" :disable="!isAddFormValid" @click="submitAdd" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Edit Dialog -->
    <q-dialog v-model="showEdit" @keyup.enter="submitEdit" @keyup.escape="showEdit = false">
      <q-card style="min-width: 400px">
        <q-card-section>
          <div class="text-h6">{{ t('core.common.edit') }}</div>
        </q-card-section>
        <q-card-section>
          <q-form ref="editFormRef" greedy>
            <q-input
              v-model="editForm.name"
              :label="t('core.unit.name')"
              dense
              outlined
              class="q-mb-sm"
            />
            <q-select
              v-if="isAdminOrManager"
              v-model="editForm.ownerId"
              :label="t('core.unit.owner')"
              :options="userOptions"
              use-input
              input-debounce="500"
              emit-value
              map-options
              dense
              outlined
              clearable
              class="q-mb-sm"
              @filter="onFilterUsers"
            />
            <div v-if="ownerChanged" class="text-caption text-grey-8 q-mb-sm" data-testid="unit-owner-change-note">
              {{ t('core.unit.ownerChangeNote') }}
            </div>
            <q-select
              v-if="isAdminOrManager"
              v-model="editForm.memberIds"
              :label="t('core.unit.members')"
              :options="memberOptions"
              multiple
              use-chips
              use-input
              input-debounce="500"
              emit-value
              map-options
              dense
              outlined
              class="q-mb-sm"
              data-testid="unit-edit-members"
              @filter="onFilterMembers"
            />
            <q-input
              v-model="editForm.info"
              :label="t('core.unit.info')"
              :rules="[ruleJson]"
              type="textarea"
              dense
              outlined
              autogrow
            />
          </q-form>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.cancel')" @click="showEdit = false" />
          <q-btn flat color="primary" :label="t('core.common.ok')" @click="submitEdit" />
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
            <q-item>
              <q-item-section>
                <q-item-label caption>{{ t('core.unit.code') }}</q-item-label>
                <q-item-label>{{ detailItem.code }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>{{ t('core.unit.name') }}</q-item-label>
                <q-item-label>{{ detailItem.name || '-' }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item v-if="isAdminOrManager">
              <q-item-section>
                <q-item-label caption>{{ t('core.unit.owner') }}</q-item-label>
                <q-item-label>{{ resolvedOwner || detailItem.ownerId || '-' }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>{{ t('core.unit.info') }}</q-item-label>
                <q-item-label style="white-space: pre-wrap">{{ formatJson(detailItem.info) }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>{{ t('core.common.created') }}</q-item-label>
                <q-item-label>{{ formatTime(detailItem.createdAt) }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>{{ t('core.common.modified') }}</q-item-label>
                <q-item-label>{{ formatTime(detailItem.modifiedAt) }}</q-item-label>
              </q-item-section>
            </q-item>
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
          <div>{{ t('core.common.deleteConfirm', { name: deleteItem.code }) }}</div>
          <div class="text-negative q-mt-sm">{{ t('core.unit.deleteWarn') }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('core.common.cancel')" @click="showDelete = false" />
          <q-btn flat color="negative" :label="t('core.common.delete')" @click="submitDelete" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <UnitMembersDialog
      v-model="showMembers"
      :unit-row="membersUnit"
      :can-manage="canManageUnit(membersUnit)"
      :can-resolve="isAdminOrManager"
      :current-user-id="userId"
      @left="refresh"
      @changed="refresh"
    />
    <UnitInvitationsDialog v-model="showInvites" :unit-row="invitesUnit" :can-resolve="isAdminOrManager" />
  </q-page>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { useListPage } from '../composables/useListPage.js'
import { useRoles } from '../composables/useRoles.js'
import { useShellRouter } from '../composables/useShellRouter.js'
import { useUnitPermission } from '../composables/useUnitPermission.js'
import { resolveUserLabel, unitMembers, userLabel } from '../composables/useUserAccounts.js'
import UnitMembersDialog from '../components/UnitMembersDialog.vue'
import UnitInvitationsDialog from '../components/UnitInvitationsDialog.vue'
import { unitApi, userApi } from '../api/index.js'
import { validateCode, validateJsonObject, parseJsonInfo, trimValue } from '../utils/validate.js'
import { coremgrUrl } from '@sylvia-iot/shared'
import { exportCsv } from '@sylvia-iot/shared/utils/csv.js'
import { showApiError, notifySuccess, runDelete } from '../utils/notify.js'
import { formatTime } from '../utils/format.js'

const { t } = useI18n()
const $q = useQuasar()
const { router } = useShellRouter()
const roles = useRoles()
const { isAdminOrManager, userId } = roles
const { canManageUnit } = useUnitPermission(roles)

const columns = computed(() => [
  { name: 'code', label: t('core.unit.code'), field: 'code', align: 'left', sortable: true },
  { name: 'name', label: t('core.unit.name'), field: 'name', align: 'left', sortable: true },
  { name: 'ownerId', label: t('core.unit.owner'), field: 'ownerDisplay', align: 'left' },
  { name: 'createdAt', label: t('core.common.created'), field: 'createdAtStr', align: 'left', sortable: true },
  { name: 'actions', label: '', field: 'actions', align: 'right' },
])

const visibleColumns = computed(() => {
  const cols = ['code', 'name', 'actions']
  if ($q.screen.gt.sm) {
    if (isAdminOrManager.value) cols.push('ownerId')
    cols.push('createdAt')
  }
  return cols
})

// Resolve owner IDs to account names for the table (admin/manager, shared cache)
async function resolveOwnerColumns(rowsRef) {
  await roles.whenLoaded()
  if (!isAdminOrManager.value || !rowsRef.value.length) return
  await Promise.all(rowsRef.value.filter((r) => r.ownerId).map(async (row) => {
    row.ownerDisplay = await resolveUserLabel(row.ownerId)
  }))
}

const {
  rows, loading, pagination, filterParams, fetchData, onRequest, refresh,
} = useListPage({
  apiList: unitApi.list,
  apiCount: unitApi.count,
  mapRow: (row) => ({ ...row, createdAtStr: formatTime(row.createdAt), ownerDisplay: row.ownerId || '' }),
  postFetch: resolveOwnerColumns,
})

const searchText = ref('')
function onSearch() {
  filterParams.contains = trimValue(searchText.value) || undefined
  refresh()
}

function formatJson(val) {
  if (!val || (typeof val === 'object' && Object.keys(val).length === 0)) return '{}'
  return typeof val === 'string' ? val : JSON.stringify(val, null, 2)
}

function ruleRequired(val) {
  return !!val || t('core.validate.required')
}
function ruleCode(val) {
  const result = validateCode(val)
  return result === true ? true : t(result)
}
function ruleJson(val) {
  const result = validateJsonObject(val)
  return result === true ? true : t(result)
}

// ── User autocomplete for admin/manager ──
const userOptions = ref([])

function onFilterUsers(val, update) {
  const needle = val.trim()
  if (!needle) {
    update(() => { userOptions.value = [] })
    return
  }
  userApi.list({ contains: needle, limit: 10 }).then((res) => {
    update(() => {
      userOptions.value = (res.data?.data || []).map((u) => ({
        label: u.account + (u.name ? ` (${u.name})` : ''),
        value: u.userId,
      }))
    })
  }).catch(() => {
    update(() => { userOptions.value = [] })
  })
}

const resolvedOwner = ref('')

async function resolveOwner(ownerId) {
  resolvedOwner.value = ownerId ? await resolveUserLabel(ownerId) : ''
}

// ── Members multi-select for admin/manager (edit dialog) ──
const memberLabels = ref(new Map())
const memberSearchResults = ref([])
const memberOptions = computed(() => {
  const selected = (editForm.value.memberIds || []).map((id) => ({ label: memberLabels.value.get(id) || id, value: id }))
  const others = memberSearchResults.value.filter((o) => !(editForm.value.memberIds || []).includes(o.value))
  return [...selected, ...others]
})

function onFilterMembers(val, update) {
  const needle = val.trim()
  if (!needle) {
    update(() => { memberSearchResults.value = [] })
    return
  }
  userApi.list({ contains: needle, limit: 10 }).then((res) => {
    update(() => {
      memberSearchResults.value = (res.data?.data || []).map((u) => {
        const label = userLabel(u) || u.userId
        memberLabels.value.set(u.userId, label)
        return { label, value: u.userId }
      })
    })
  }).catch(() => {
    update(() => { memberSearchResults.value = [] })
  })
}

const ownerChanged = computed(() =>
  isAdminOrManager.value && !!editingUnit.value && !!editForm.value.ownerId &&
  editForm.value.ownerId !== editingUnit.value.ownerId,
)

// ── Add ──
const showAdd = ref(false)
const addFormRef = ref(null)
const addForm = ref({ code: '', name: '', ownerId: null, info: '' })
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
  addForm.value = { code: '', name: '', ownerId: null, info: '' }
  userOptions.value = []
  showAdd.value = true
}

async function submitAdd() {
  const valid = await addFormRef.value?.validate()
  if (!valid) return
  try {
    const data = { code: trimValue(addForm.value.code) }
    const name = trimValue(addForm.value.name)
    if (name) data.name = name
    if (addForm.value.ownerId) data.ownerId = addForm.value.ownerId
    data.info = parseJsonInfo(addForm.value.info)
    await unitApi.create(data)
    notifySuccess(t('core.common.createSuccess'))
    showAdd.value = false
    refresh()
  } catch (err) {
    showApiError(err, t)
  }
}

// ── Edit ──
const showEdit = ref(false)
const editFormRef = ref(null)
const editForm = ref({ name: '', ownerId: '', memberIds: [], info: '' })
const originalMemberIds = ref([])
const editingUnit = ref(null)

async function openEditDialog(row) {
  editingUnit.value = row
  editForm.value = {
    name: row.name || '',
    ownerId: row.ownerId || null,
    memberIds: [...(row.memberIds || [])],
    info: row.info ? JSON.stringify(row.info, null, 2) : '',
  }
  originalMemberIds.value = [...(row.memberIds || [])]
  userOptions.value = []
  memberSearchResults.value = []
  if (isAdminOrManager.value) {
    if (row.ownerId) {
      await resolveOwner(row.ownerId)
      userOptions.value = [{ label: resolvedOwner.value, value: row.ownerId }]
    }
    // The current members, with accounts from the single-unit response.
    try {
      const res = await unitApi.get(row.unitId)
      const unit = res.data?.data || {}
      const members = await unitMembers(unit, { canResolve: true })
      memberLabels.value = new Map(members.map((m) => [m.userId, m.label]))
      editForm.value.memberIds = [...(unit.memberIds || [])]
      originalMemberIds.value = [...(unit.memberIds || [])]
    } catch {
      memberLabels.value = new Map()
    }
  }
  showEdit.value = true
}

async function submitEdit() {
  const valid = await editFormRef.value?.validate()
  if (!valid) return
  try {
    const data = { name: trimValue(editForm.value.name) }
    if (isAdminOrManager.value && editForm.value.ownerId) {
      data.ownerId = editForm.value.ownerId
    }
    // Only admin/manager can change members (the server ignores `memberIds` from owners).
    if (isAdminOrManager.value && !sameIds(editForm.value.memberIds, originalMemberIds.value)) {
      data.memberIds = [...editForm.value.memberIds]
    }
    data.info = parseJsonInfo(editForm.value.info)
    await unitApi.update(editingUnit.value.unitId, data)
    notifySuccess(t('core.common.updateSuccess'))
    showEdit.value = false
    refresh()
  } catch (err) {
    showApiError(err, t)
  }
}

function sameIds(a, b) {
  const sa = new Set(a || [])
  const sb = new Set(b || [])
  return sa.size === sb.size && [...sa].every((id) => sb.has(id))
}

// ── Members / Invitations ──
const showMembers = ref(false)
const membersUnit = ref({})
function openMembersDialog(row) { membersUnit.value = row; showMembers.value = true }

const showInvites = ref(false)
const invitesUnit = ref({})
function openInvitesDialog(row) { invitesUnit.value = row; showInvites.value = true }

// ── Detail ──
const showDetail = ref(false)
const detailItem = ref({})
async function openDetailDialog(row) {
  detailItem.value = row
  showDetail.value = true
  await resolveOwner(row.ownerId)
}

// ── Delete ──
const showDelete = ref(false)
const deleteItem = ref({})
function openDeleteDialog(row) { deleteItem.value = row; showDelete.value = true }

async function submitDelete() {
  await runDelete(() => unitApi.delete(deleteItem.value.unitId), t, () => { showDelete.value = false; refresh() })
}

async function onExportCsv() {
  try {
    await exportCsv(coremgrUrl('/api/v1/unit/list'), 'units.csv', filterParams)
  } catch (err) {
    showApiError(err, t)
  }
}

onMounted(fetchData)
</script>
