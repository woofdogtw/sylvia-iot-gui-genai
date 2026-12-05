import { describe, it, expect } from 'vitest'
import { ref, computed } from 'vue'
import { useUnitPermission } from '@sylvia-iot/mfe-core/src/composables/useUnitPermission.js'

function rolesCtx({ admin = false, manager = false, userId = 'me' } = {}) {
  const roles = ref({ admin, manager })
  return {
    roles,
    userId: ref(userId),
    isAdminOrManager: computed(() => !!roles.value.admin || !!roles.value.manager),
  }
}

const OWNED = { unitId: 'u1', ownerId: 'me' }
const MEMBER_ONLY = { unitId: 'u2', ownerId: 'someone' }

describe('useUnitPermission', () => {
  it('should let the owner manage the unit', () => {
    const { canManageUnit } = useUnitPermission(rolesCtx())
    expect(canManageUnit(OWNED)).toBe(true)
  })

  it('should not let a member who is not the owner manage the unit', () => {
    const { canManageUnit } = useUnitPermission(rolesCtx())
    expect(canManageUnit(MEMBER_ONLY)).toBe(false)
    expect(canManageUnit(null)).toBe(false)
  })

  it('should not match an empty user ID', () => {
    const { canManageUnit } = useUnitPermission(rolesCtx({ userId: '' }))
    expect(canManageUnit({ unitId: 'u3', ownerId: '' })).toBe(false)
  })

  it('should let admin and manager manage every unit', () => {
    for (const ctx of [rolesCtx({ admin: true }), rolesCtx({ manager: true })]) {
      const { canManageUnit, canManageUnitId } = useUnitPermission(ctx)
      expect(canManageUnit(MEMBER_ONLY)).toBe(true)
      expect(canManageUnitId('unknown')).toBe(true)
      expect(canManageUnitId(null)).toBe(true)
    }
  })

  it('should look up units by ID', () => {
    const { setUnits, canManageUnitId } = useUnitPermission(rolesCtx())
    setUnits([OWNED, MEMBER_ONLY])
    expect(canManageUnitId('u1')).toBe(true)
    expect(canManageUnitId('u2')).toBe(false)
    expect(canManageUnitId('unknown')).toBe(false)
    // Public networks (no unit) belong to admin and manager.
    expect(canManageUnitId(null)).toBe(false)
  })

  it('should filter manageable units', () => {
    const { manageableUnits } = useUnitPermission(rolesCtx())
    expect(manageableUnits([OWNED, MEMBER_ONLY])).toEqual([OWNED])
  })
})
