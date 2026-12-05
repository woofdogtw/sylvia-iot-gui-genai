import { ref } from 'vue'

/**
 * Unit-based write permissions (core 0.5): only the unit owner, admin and manager can modify a
 * unit and its resources; other members have read-only access.
 *
 * @param {ReturnType<import('./useRoles.js').useRoles>} rolesCtx - The page's `useRoles()` result.
 */
export function useUnitPermission(rolesCtx) {
  const { isAdminOrManager, userId } = rolesCtx

  /** Units the user can see, by unit ID (filled by `setUnits()`). */
  const unitMap = ref(new Map())

  /**
   * Whether the current user can manage the unit (owner, admin or manager).
   * @param {{ ownerId?: string } | null | undefined} unit
   */
  function canManageUnit(unit) {
    if (isAdminOrManager.value) {
      return true
    }
    return !!unit && !!userId.value && unit.ownerId === userId.value
  }

  /**
   * Whether the current user can manage the resources of a unit, by unit ID. Public networks
   * (`unitId: null`) can only be managed by admin and manager.
   * @param {string | null | undefined} unitId
   */
  function canManageUnitId(unitId) {
    if (isAdminOrManager.value) {
      return true
    }
    if (!unitId) {
      return false
    }
    return canManageUnit(unitMap.value.get(unitId))
  }

  /**
   * Remember the units from a unit list response.
   * @param {Array<{ unitId: string, ownerId: string }>} units
   */
  function setUnits(units) {
    unitMap.value = new Map((units || []).map((u) => [u.unitId, u]))
  }

  /**
   * Keep only the units the current user can manage.
   * @template T
   * @param {T[]} units
   * @returns {T[]}
   */
  function manageableUnits(units) {
    return (units || []).filter((u) => canManageUnit(u))
  }

  return {
    unitMap,
    canManageUnit,
    canManageUnitId,
    setUnits,
    manageableUnits,
  }
}
