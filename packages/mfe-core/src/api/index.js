import { api, coremgrUrl } from '@sylvia-iot/shared'

const BASE = '/api/v1'

/**
 * Create standard CRUD API functions for a given resource.
 * @param {string} resource - Resource name (e.g. 'user', 'unit')
 * @returns {object} API functions: list, count, get, create, update, delete
 */
function createCrudApi(resource) {
  return {
    list(params) {
      return api.get(coremgrUrl(`${BASE}/${resource}/list`), { params })
    },
    count(params) {
      return api.get(coremgrUrl(`${BASE}/${resource}/count`), { params })
    },
    get(id) {
      return api.get(coremgrUrl(`${BASE}/${resource}/${id}`))
    },
    create(data) {
      return api.post(coremgrUrl(`${BASE}/${resource}`), { data })
    },
    update(id, data) {
      return api.patch(coremgrUrl(`${BASE}/${resource}/${id}`), { data })
    },
    delete(id) {
      return api.delete(coremgrUrl(`${BASE}/${resource}/${id}`))
    },
  }
}

// User API — expiredAt (create) and disable (update) are root-level fields
const userBase = createCrudApi('user')
export const userApi = {
  ...userBase,
  create(data, { expiredAt } = {}) {
    const body = { data }
    if (expiredAt !== undefined) body.expiredAt = expiredAt
    return api.post(coremgrUrl(`${BASE}/user`), body)
  },
  update(id, data, { disable } = {}) {
    const body = { data }
    if (disable !== undefined) body.disable = disable
    return api.patch(coremgrUrl(`${BASE}/user/${id}`), body)
  },
  /** External account bindings of a user (core 0.6.1). */
  identity(id) {
    return api.get(coremgrUrl(`${BASE}/user/${id}/identity`))
  },
}

// Client API — credentials (create) and regenSecret (update) are root-level fields
const clientBase = createCrudApi('client')
export const clientApi = {
  ...clientBase,
  create(data, { credentials } = {}) {
    const body = { data }
    if (credentials !== undefined) body.credentials = credentials
    return api.post(coremgrUrl(`${BASE}/client`), body)
  },
  update(id, data, { regenSecret } = {}) {
    const body = { data }
    if (regenSecret !== undefined) body.regenSecret = regenSecret
    return api.patch(coremgrUrl(`${BASE}/client/${id}`), body)
  },
}

// Unit API — `get` returns `members` (user IDs, accounts and names) since core 0.5.2
const unitBase = createCrudApi('unit')
export const unitApi = {
  ...unitBase,
  createInvite(unitId, { expiresIn, maxUses } = {}) {
    const data = {}
    if (expiresIn !== undefined) data.expiresIn = expiresIn
    if (maxUses !== undefined) data.maxUses = maxUses
    return api.post(coremgrUrl(`${BASE}/unit/${unitId}/invite`), { data })
  },
  listInvites(unitId) {
    return api.get(coremgrUrl(`${BASE}/unit/${unitId}/invite/list`))
  },
  deleteInvite(unitId, inviteId) {
    return api.delete(coremgrUrl(`${BASE}/unit/${unitId}/invite/${inviteId}`))
  },
  join(code) {
    return api.post(coremgrUrl(`${BASE}/unit/join`), { data: { code } })
  },
  removeMember(unitId, userId) {
    return api.delete(coremgrUrl(`${BASE}/unit/${unitId}/member/${userId}`))
  },
  // Remove the user from the members of all units (units owned by the user are not changed).
  removeUserFromAllUnits(userId) {
    return api.delete(coremgrUrl(`${BASE}/unit/member/${userId}`))
  },
}

// Application API
const appBase = createCrudApi('application')
export const applicationApi = {
  ...appBase,
  stats(applicationId) {
    return api.get(coremgrUrl(`${BASE}/application/${applicationId}/stats`))
  },
  sendDlData(applicationId, data) {
    return api.post(coremgrUrl(`${BASE}/application/${applicationId}/dldata`), { data })
  },
}

// Network API
const netBase = createCrudApi('network')
export const networkApi = {
  ...netBase,
  stats(networkId) {
    return api.get(coremgrUrl(`${BASE}/network/${networkId}/stats`))
  },
  sendUlData(networkId, data) {
    return api.post(coremgrUrl(`${BASE}/network/${networkId}/uldata`), { data })
  },
}

// Device API
export const deviceApi = createCrudApi('device')

// Device Route API (no get/update — immutable)
const drBase = createCrudApi('device-route')
export const deviceRouteApi = {
  list: drBase.list,
  count: drBase.count,
  create: drBase.create,
  delete: drBase.delete,
}

// Network Route API (no get/update — immutable)
const nrBase = createCrudApi('network-route')
export const networkRouteApi = {
  list: nrBase.list,
  count: nrBase.count,
  create: nrBase.create,
  delete: nrBase.delete,
}

// DL Data Buffer API (read-only — no create/update)
const dlBase = createCrudApi('dldata-buffer')
export const dlDataBufferApi = {
  list: dlBase.list,
  count: dlBase.count,
  delete: dlBase.delete,
}

/**
 * URL of the telemetry API: `/telemetry` at the root of the process that serves coremgr (not under
 * `/coremgr`). `window.config.coremgr.baseUrl` may be relative to the page.
 * @returns {string}
 */
export function telemetryUrl() {
  const base = new URL(window.config?.coremgr?.baseUrl || '/', window.location.href)
  return new URL('/telemetry', base).toString()
}

// Telemetry API (admin only): settings of the process that receives the request
export const telemetryApi = {
  get() {
    return api.get(telemetryUrl())
  },
  update(data) {
    return api.patch(telemetryUrl(), { data })
  },
}
