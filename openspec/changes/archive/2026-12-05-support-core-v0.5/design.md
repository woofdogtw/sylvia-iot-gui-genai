## Context

Sylvia-IoT core 0.5.0 (released 2026-12-04) requires PKCE for every OAuth2 client and changes several API behaviors. Core 0.5.2 (released 2026-12-05) adds `members` (user ID, account and name of each member) to the single-unit API (`GET /unit/{unitId}`). The GUI talks to coremgr (which wraps the auth and broker APIs under `/coremgr/api/v1`), data, and router. The API references are `sylvia-iot-coremgr/doc/api.md`, `sylvia-iot-broker/doc/api.md`, `sylvia-iot-auth/doc/api.md`, `sylvia-iot-data/doc/api.md` and `sylvia-router/doc/api.md` in the core repository; the core team confirmed the details below.

Current GUI state relevant to this change:
- `auth-store.js` sends a plain authorization code request (no PKCE) and generates `state` with `Math.random()`. A missing `state` passes the check.
- `OAuthCallbackPage.vue` ignores `?error=` and reports "No authorization code received".
- The router guard sends logged-out users to the welcome page and forgets the requested route.
- The unit spec lists a Members field in the edit dialog, but `UnitPage.vue` does not implement it.
- The operation detail dialog already shows `errCode` and `errMessage`.
- CSV export: `mfe-core/src/utils/csv.js` and `mfe-data/src/utils/csv.js` are near-identical copies. The core copy has no `limit=0` (only 100 rows are exported); `URLSearchParams` turns `undefined` filter values into the string `"undefined"`; the save-file picker opens after `await fetch()`.
- The dependency upgrade and build fixes are already done in the working tree (lint, 158 unit tests and the build pass).

## Goals / Non-Goals

**Goals:**
- Log in against core 0.5 in every deployment, including plain HTTP on a LAN IP.
- Cover every core 0.5 API change and new API that the GUI uses or should expose (except the ones listed under Non-Goals).
- Fix the CSV export bugs and stream downloads to disk on Firefox and Safari.
- Bring dependencies, tooling and CI to the latest stable versions; get E2E CI green against core 0.5.
- Keep the external plugin interface unchanged (version 0.1.3).

**Non-Goals:**
- Telemetry of services that the GUI has no base URL for (the broker in split deployments). The broker is not meant to be exposed, and the core CLI covers it.
- Owner-initiated ownership transfer (core only allows admin/manager to change `ownerId`).
- Undoing verification (core does not allow `verifiedAt: null`).
- Running against core 0.4.

## Decisions

### 1. PKCE helper in `@sylvia-iot/shared`
`shared/src/utils/pkce.js` exports `createPkcePair()` → `{ verifier, challenge }`:
- `verifier`: 32 bytes from `crypto.getRandomValues` (available in insecure contexts), base64url without padding (43 characters).
- `challenge`: base64url(SHA-256(verifier)) without padding. Use `crypto.subtle.digest('SHA-256', …)` when `crypto.subtle` exists; otherwise `sha256` from `@noble/hashes` (loaded with a dynamic `import()` so secure-context users do not download it).

**Why `@noble/hashes`**: zero dependencies, audited, actively maintained, tree-shakeable. **Alternative considered**: refuse to log in on insecure contexts and ask for HTTPS. Rejected because sylvia-router is commonly opened at `http://<LAN IP>`.

`login()` generates `state` with `crypto.getRandomValues` (16 bytes, hex), creates the PKCE pair, stores `{ state, verifier }` as JSON under `sessionStorage['oauth_pkce']` (replacing `oauth_state`), and redirects to `/oauth2/auth` with `code_challenge` and `code_challenge_method=S256`. `handleCallback(code, state)` requires `state` to equal the stored one, sends `code_verifier` to `/oauth2/token`, and removes the stored entry on success and on failure.

### 2. Callback order: error first, then state
The auth server redirects PKCE errors as `{redirect_uri}?error=invalid_request&error_description=…` without `state`. The callback page reads `error` first (from `window.location.search` or `route.query`, as for `code`) and shows the localized "login failed" message with `error_description`, plus a "Log in again" button. Only then does it require `code` and a matching `state`. A token exchange failure (`400 {"error":"invalid_request"}`) also offers "Log in again"; the same code is never retried.

### 3. Return to the requested page after login
The router guard stores `to.fullPath` in `sessionStorage['login_redirect']` before it redirects a logged-out user to the welcome page. After a successful callback the page navigates to the stored path (only if it starts with `/` and is not the callback route), otherwise to `home`, and removes the key. This is required for join links and is useful for any deep link. For routes with `meta.roles`, the guard waits for the session restore that `boot/axios.js` starts (`authStore.whenReady()`) when the user is not loaded yet; otherwise a reload or direct link of a role-restricted page (Telemetry, and the existing User and Client pages) was sent home before the roles arrived.

### 4. `#q-app` wrappers
Replace `import { boot | route | store | configure } from 'quasar/wrappers'` with `import { defineBoot | defineRouter | defineStore | defineConfig } from '#q-app'` (shell boot files, router, store, `quasar.config.js`). In app-vite 3, `#q-app` is an alias of `@quasar/app-vite`, whose root export is the wrappers module; the `#q-app/wrappers` path from app-vite 2 no longer resolves. Add the same `'#q-app': '@quasar/app-vite'` alias to `vitest.config.js` and update the test mocks. App-vite 3 also no longer replaces `process.env.*` in app code (it becomes `{}`): `build.env` now only configures dotenv files. Move the build-time values to `build.defineEnv` and read them, like the router mode and base (`QUASAR_SERVER`, `QUASAR_VUE_ROUTER_MODE`, `QUASAR_VUE_ROUTER_BASE`), from `import.meta.env`; otherwise the About page shows an empty frontend name and version.

### 5. Unit permission composable
`mfe-core/src/composables/useUnitPermission.js` combines `useRoles()` with the current user ID (from tokeninfo, `userId`) and exposes `canManageUnit(unit)` = admin || manager || `unit.ownerId === userId`. Resource pages (application, network, device, device route, network route, DL data buffer) already load the user's units for the unit filter. They build a `unitId → unit` map from that list and:
- hide the Add button when the selected unit cannot be managed (and keep only manageable units in the add dialog's unit dropdown),
- hide edit/delete (and send-data on applications/networks) for rows whose unit cannot be managed.

The `err_broker_not_unit_owner` label is still added to the shared error labels, because the server is the source of truth (for example, after the owner changes).

### 6. DELETE returns 404 for missing resources
Core 0.5 returns 404 instead of 204 when the resource is already gone (or the caller is not a member). The shared delete handling (`useListPage` or each page's `submitDelete`) treats 404 on DELETE as "already removed": close the dialog, show an informational notification, and refresh the list. Other errors keep the existing error dialog.

### 7. Unit members, invitations and join
- **Row actions on the unit list**, placed before delete/edit/detail like the existing extra actions: Members (`group`, everyone who can see the unit) and Invitations (`person_add`, when `canManageUnit`).
- **Members dialog**: on open, calls `GET /unit/{unitId}` and lists its `members` (in `memberIds` order) with the owner marked and the current user marked "you". Each row shows the account and name from `members`. When `account` is `null` (the member has not created, joined or viewed a unit since core 0.5.2) or the field is missing (core 0.5.0/0.5.1), the row shows the user ID; admin/manager then resolve the account through the user API with the existing cache. The unit list and CSV do not contain `members`, so the dialog always uses the single-unit response, which also refreshes `ownerId` and `memberIds`. Opening the dialog is a "view", so core records the current user's own account at the same time. Remove buttons appear when `canManageUnit` (never for the owner). Non-owner members get a "Leave unit" button that calls `DELETE /unit/{unitId}/member/{selfId}` and refreshes the unit list.
- **Edit dialog (admin/manager)**: a Members multi-select using the same user autocomplete as Owner, sent as `memberIds`. Owners do not get this field: the server silently ignores `memberIds` from owners. When the owner changes, the dialog notes that the previous owner stays as a member.
- **Invitations dialog**: a list (`inviteId`, created, expires, created by, uses = `remainingUses`/`maxUses`; "created by" is shown as the account from the unit's `members` when the creator is a member, otherwise resolved through the user API for admin/manager, otherwise the user ID) with a revoke button, and a create form: expiry select (1 hour, 1 day, 7 days by default, 30 days → `expiresIn` seconds) and max uses (integer 1–1000, default 1). After creating, a result dialog shows the code and a join link, each with a copy button, and a warning that the code is shown only once.
- **Join link**: `${origin}${pathname}#/core/unit-join#code=<code>`. In hash history the part after the second `#` becomes `route.hash`, so the code stays out of the server request and the query string. The join page (route `core-unit-join`, no menu item) reads `route.hash`, shows the code and a Join button, and calls `POST /unit/join` only after the user clicks it (link scanners and prefetch never trigger it). Without a code it shows an input for manual entry. The Unit page toolbar gets a "Join unit" button that opens the same page. After joining, the page notifies and navigates to the Unit page. `err_broker_invite_invalid` gets a localized label.

### 8. Users
- List: a Status column (`Verified` / `Unverified, expires <date>`); detail: `verifiedAt` and `expiredAt`, with a note that unverified users are deleted some time after they expire (the retention is configured on the server, 30 days by default).
- Edit (admin, unverified user only): a "Mark as verified" toggle that sends `verifiedAt` = the current time in RFC 3339.
- Delete confirmation: warns that all units owned by the user, including their resources and message-broker accounts, are deleted, and that the user is removed from other units. If the request fails after the user was deleted in auth, the dialog stays open with the error and a Retry button that calls the same API again.
- Detail dialog (admin/manager): "Remove from all units" (`DELETE /unit/member/{userId}`) with confirmation.

### 9. Telemetry page
Route `core-telemetry` (`meta.roles: ['admin']`), menu item after DL Data Buffer (`monitor_heart` icon, admin only). The URL is `new URL('/telemetry', new URL(window.config.coremgr.baseUrl, window.location.href))`, which is the root of the process that serves coremgr (shared by all services in `sylvia-iot-core` and `sylvia-router`). The page loads with `GET`, edits `logFilter` (text), `apiSampleRatio` and `mqSampleRatio` (numbers 0–1, step 0.01) and `mqPropagation` (toggle), and sends `PATCH` with only the changed fields (Save is disabled when nothing changed). A banner explains that changes apply only to the process that received the request (one replica behind a load balancer) and are lost on restart.

### 10. Application and network format
A `Format` select (`JSON` → `json`, `Protocol Buffers` → `protobuf`) in the add dialog (default `json`, always sent) and the edit dialog (sent only when changed; changing only the format does not reconnect). A Format column in the list (hidden on small screens) and a Format row in the detail dialog. Missing values display as JSON.

### 11. Operation data
Add an Error Code column (`errCode`, empty for successful operations, hidden on small screens).

### 12. Router WAN
- Edit dialog: a Metric mode (Auto / Manual) and, for Manual, an integer field 1–4294967295. Manual sends `metric`; Auto omits it, and the server falls back to the automatic value. Opening the dialog selects Manual when `conf.metric` is present.
- Card: shows the metric as `<n>` (manual) or `Auto (<100 + index>)`, where the index follows the order of the WAN list.
- PPPoE: when `conf.type` is `pppoe` and `conn4.address` is empty, the card shows a neutral `PPPoE` badge with a hint that the address is on the PPP interface, not the grey "Disconnected" badge. `username` is trimmed before sending.
- Refresh: the page reloads the WAN list every 5 seconds in the background (no spinner; errors are silent and the next poll retries), like the Dashboard and WWAN pages, so addresses that DHCP or PPPoE assign some time after a save appear without pressing Refresh. The first load and the Refresh button still show the spinner and errors. Polling stops when the page is left.

### 13. CSV export in `@sylvia-iot/shared`
`shared/src/utils/csv.js` exports `exportCsv(url, filename, params)`; the core and data pages pass full URLs built with `coremgrUrl()` and `dataUrl()`. It removes `undefined`, `null` and empty-string params, always adds `format=csv` and `limit=0`, and makes sure the access token is fresh (refreshing through the auth store when it has expired) before downloading. Strategies, in order:
1. **`showSaveFilePicker`** (Chromium): open the picker first, while the click's user activation is still valid, then fetch and stream to the file with the existing progress notification. If the response is not OK, abort the writable stream (no partial file) and show the error.
2. **Service Worker** (`navigator.serviceWorker` available and `window.isSecureContext`; Firefox, Safari): register `csv-download-sw.js` (in `shell/public/`, served from the app root, scope = app base) on first use. The page sends `{ id, url, token, filename }` to the worker over a `MessageChannel`, then points a hidden iframe at `<base>__csv-download__/<id>`. The worker's fetch handler intercepts only that path, fetches the real URL with the `Authorization` header, and returns `new Response(upstream.body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': "attachment; filename=\"…\"; filename*=UTF-8''…" } })`. The browser's download manager then writes the file as it streams. The worker reports the upstream status back over the port so the page can show API errors (in that case the worker answers the iframe with `204` and no download starts). Pending entries expire after 60 seconds.
3. **Blob** (insecure contexts, no Service Worker support): the current behavior.

**Alternatives considered**: putting the token in the query string (core does not support it, and tokens would end up in logs); a server-side one-time download token (needs a core change); using the Service Worker for Chromium too (simpler, but drops the in-page progress, so the picker is kept).

The worker does not cache anything and ignores every request outside `__csv-download__/`, so it does not change how the app loads.

### 14. Dependencies and build
Already applied in the working tree and verified (lint, unit tests, build): the versions in the proposal; explicit aliases in `quasar.config.js` (app-vite 3 keeps only `@` and `#q-app`); `build.rolldownOptions.external = ['vue']` (the build still emits `import … from "vue"`, verified in 26 chunks); `esbuild` as a shell devDependency for `scripts/inject-import-map.mjs`; root `overrides` for `js-beautify`'s `glob`/`editorconfig` (they are used only by js-beautify's CLI, which `@vue/test-utils` never loads; `npm audit` reports 0 vulnerabilities). `package-lock.json` was regenerated from scratch, so transitive dependencies are current too. Remaining: `@noble/hashes`, `engines.node` `>= 24.15.0`, and the `#q-app` wrapper migration.

## Risks / Trade-offs

- **Hash-in-hash join links** → some chat or mail clients may cut the URL at the second `#`. Mitigation: the result dialog also shows the bare code, and the join page accepts manual entry.
- **Service Worker download in Playwright Firefox** → service worker support in automated Firefox may differ from a normal browser. Mitigation: unit-test the message protocol and URL building; in E2E, assert the `download` event on Chromium and Firefox, and fall back to verifying the Blob path if Firefox automation does not support it (record the result in the tasks).
- **Service Worker scope** → a worker at the app root sees every fetch. Mitigation: it only responds to its own path and never calls `respondWith` for anything else.
- **Token in the worker** → the worker gets the access token for one request. It keeps it only in memory, deletes it after use or after 60 seconds, and only sends it to the URL the page provided.
- **Member accounts not recorded yet** → core 0.5.2 records a member's account only when that member creates, joins or views a unit, or when admin/manager set it, so members added before 0.5.2 show `null` until then. Mitigation: show the user ID for those rows (admin/manager resolve it through the user API).
- **Core 0.5.0/0.5.1** → no `members` field. The GUI still works; the Members dialog shows user IDs (accounts for admin/manager). CI always tests against the latest core release (0.5.2 or later).
- **E2E against core 0.5** → CI downloads the latest core release, so any later core release may change behavior. This is accepted, as before.
- **Large single PR** → reviewed in three commits (propose, apply, archive). Apply tasks are grouped so that each group can be tested on its own.

## Migration Plan

1. Commit 1: these OpenSpec artifacts (after review).
2. Implement the tasks; run lint, unit tests and the build; run E2E locally against core 0.5 (`/sylvia-iot-services start`, and `--bin router` for the router tests).
3. Commit 2: implementation (after review). Open the PR; CI E2E must pass against core 0.5.
4. Commit 3: archive the change (sync the delta specs into `openspec/specs/`).
5. After merge, tag `v0.1.3`.

Rollback: revert the PR. There is no data migration. A deployment rolled back to 0.1.2 cannot log in to core 0.5.

## Open Questions

- **Member account names for non-admin users** — resolved by core 0.5.2 (released 2026-12-05): `GET /unit/{unitId}` returns `members: [{userId, account, name}]` (`account` and `name` may be `null`) to the owner, members, admin and manager. Decision 7 uses it. No open questions remain.
