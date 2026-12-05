import { userApi } from '../api/index.js'

/**
 * Display label of a user: `account (name)`, or `account` without a name.
 * @param {{ account?: string | null, name?: string | null }} user
 * @returns {string}
 */
export function userLabel(user) {
  if (!user?.account) {
    return ''
  }
  return user.account + (user.name ? ` (${user.name})` : '')
}

/** Labels resolved through the user API (admin/manager only), shared by all core pages. */
const cache = new Map()

/**
 * Resolve a user ID to its label through the user API (only admin and manager can call it).
 * Failures resolve to the user ID and are cached as well.
 *
 * @param {string} userId
 * @returns {Promise<string>}
 */
export async function resolveUserLabel(userId) {
  if (!userId) {
    return ''
  }
  if (!cache.has(userId)) {
    cache.set(userId, userApi.get(userId)
      .then((res) => userLabel(res.data?.data) || userId)
      .catch(() => userId))
  }
  return cache.get(userId)
}

/** Clear the cache (tests). */
export function clearUserLabelCache() {
  cache.clear()
}

/**
 * Members of a unit from `GET /unit/{unitId}`, in `memberIds` order, with a display label.
 *
 * Core 0.5.2 returns `members: [{ userId, account, name }]`; `account` and `name` are `null`
 * until the member creates, joins or views a unit. Older cores have no `members`. In both cases
 * the label is the user ID, except that admin and manager resolve it through the user API.
 *
 * @param {object} unit - The unit from `GET /unit/{unitId}`.
 * @param {{ canResolve: boolean }} options - Whether the user API can be used (admin/manager).
 * @returns {Promise<Array<{ userId: string, account: string | null, name: string | null, label: string, resolved: boolean }>>}
 */
export async function unitMembers(unit, { canResolve }) {
  const byId = new Map((unit?.members || []).map((m) => [m.userId, m]))
  const ids = unit?.memberIds?.length ? unit.memberIds : [...byId.keys()]
  return Promise.all(ids.map(async (userId) => {
    const m = byId.get(userId) || { userId, account: null, name: null }
    const label = userLabel(m)
    if (label) {
      return { ...m, label, resolved: true }
    }
    if (canResolve) {
      const resolved = await resolveUserLabel(userId)
      return { ...m, label: resolved, resolved: resolved !== userId }
    }
    return { ...m, label: userId, resolved: false }
  }))
}
