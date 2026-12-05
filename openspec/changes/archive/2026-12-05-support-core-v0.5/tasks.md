## 1. Dependencies, Build and CI

- [x] 1.1 Upgrade all npm dependencies in `package.json` (root), `packages/shell/package.json` and `packages/mfe-router/package.json` to the latest stable versions (see proposal)
- [x] 1.2 Regenerate `package-lock.json` from scratch
- [x] 1.3 `quasar.config.js`: declare the `src`, `stores`, `layouts`, `pages` and `boot` aliases in `build.alias`
- [x] 1.4 `quasar.config.js`: `build.rollupOptions` → `build.rolldownOptions`; verify the built chunks still import `vue` through the import map
- [x] 1.5 Add `esbuild` as a devDependency of `packages/shell` (used by `scripts/inject-import-map.mjs`)
- [x] 1.6 Root `overrides`: `js-beautify` → `glob ^15.0.0`, `editorconfig ^4.0.3`; verify `npm audit` reports 0 vulnerabilities
- [x] 1.7 `Dockerfile`: `nginx:1.30.8-alpine-slim`
- [x] 1.8 CI (`build-test.yaml`, `release.yaml`): `ubuntu-26.04`, Node 26, `actions/checkout@v7`, `actions/setup-node@v7`, `GHR_VER` v0.18.6
- [x] 1.9 Root `package.json`: `engines.node` → `>= 24.15.0`
- [x] 1.10 Add `@noble/hashes` (latest stable) to `packages/shared` and run `npm install`
- [x] 1.11 Replace `quasar/wrappers` with the `define*` functions from `#q-app` in the shell boot files, router, store and `quasar.config.js`; add the `#q-app` alias to `vitest.config.js`; update test mocks; move `build.env` values to `build.defineEnv` and read `import.meta.env` (About page, router) instead of `process.env`
- [x] 1.12 Run lint, unit tests (shell, mfe-router) and the build

## 2. PKCE and Login Flow (shell)

- [x] 2.1 Add `packages/shared/src/utils/pkce.js` (`createPkcePair()`: `crypto.getRandomValues` verifier, `crypto.subtle` SHA-256 with a dynamically imported `@noble/hashes` fallback, base64url without padding) and export it
- [x] 2.2 `auth-store.js` `login()`: `crypto.getRandomValues` state, PKCE pair, store `{ state, verifier }` in `sessionStorage['oauth_pkce']`, send `code_challenge` and `code_challenge_method=S256`
- [x] 2.3 `auth-store.js` `handleCallback()`: require a matching state, send `code_verifier`, remove the stored entry on success and failure
- [x] 2.4 `OAuthCallbackPage.vue`: handle `error`/`error_description` before the state check; show errors with a "Log in again" button; i18n (en-US, zh-TW)
- [x] 2.5 Router guard: store `to.fullPath` in `sessionStorage['login_redirect']` when redirecting a logged-out user; after the callback, navigate to it (internal paths only) or to `home`; for routes with `meta.roles`, wait for the session restore (`authStore.whenReady()`) before checking roles
- [x] 2.6 `.github/scripts/patch-oauth2-client.sh`: generate a verifier and challenge with `openssl`; add `code_challenge` and `code_challenge_method=S256` to the login state and the authorize request, and `code_verifier` to the token request; fail on an empty session ID or code
- [x] 2.7 Unit tests: PKCE helper (RFC 7636 test vector, both SHA-256 paths, length and alphabet), auth store (parameters, storage, state mismatch, verifier sent), callback page (error first, missing state), return-to-path guard

## 3. Shared Error Labels, Permissions and DELETE 404 (core)

- [x] 3.1 Add `err_broker_not_unit_owner` and `err_broker_invite_invalid` labels to `packages/shared/src/i18n` (en-US, zh-TW)
- [x] 3.2 Add `useUnitPermission` composable (`canManageUnit(unit)` from roles, current user ID and `unit.ownerId`)
- [x] 3.3 Application, Network, Device, Device Route, Network Route and DL Data Buffer pages: hide add/edit/delete/send-data for units the user cannot manage; only offer manageable units in add dialogs
- [x] 3.4 Treat `404` on DELETE as "already removed" (notify and refresh) in all core pages
- [x] 3.5 Unit tests for `useUnitPermission`, action visibility and the DELETE 404 handling

## 4. Application and Network Format (core)

- [x] 4.1 `ApplicationPage.vue` and `NetworkPage.vue`: Format select in add (default `json`, always sent) and edit (sent only when changed) dialogs; Format column and detail row
- [x] 4.2 i18n (en-US, zh-TW) and unit tests

## 5. Unit Members, Invitations and Join (core)

- [x] 5.1 `api/index.js`: get unit (single, with `members`), invite create/list/delete, join, remove member, remove user from all units
- [x] 5.2 `UnitPage.vue`: Members and Invitations row actions; hide edit/delete for units the user cannot manage; "Join unit" toolbar button
- [x] 5.3 Members dialog: load `GET /unit/{unitId}` on open; list `members` (owner and "you" marked, account and name); user ID when `account` is `null` or `members` is missing, with the user API fallback for admin/manager; remove member, leave unit
- [x] 5.4 Edit dialog (admin/manager): Members multi-select (`memberIds`); note that the previous owner stays a member when the owner changes
- [x] 5.5 Invitations dialog: list ("created by" from `members`, then the user API for admin/manager, then the user ID), revoke, create form (expiry presets, max uses 1–1000), one-time result dialog with code, join link and copy buttons
- [x] 5.6 `UnitJoinPage.vue` and route `core-unit-join` (no menu item): read `#code=` from `route.hash`, confirm before `POST /unit/join`, manual entry, success navigation, `err_broker_invite_invalid` handling
- [x] 5.7 i18n (en-US, zh-TW) and unit tests

## 6. Users (core)

- [x] 6.1 `UserPage.vue`: Status column and verification details in the detail dialog
- [x] 6.2 Edit dialog (admin, unverified user): "Mark as verified" toggle sending `verifiedAt` (current time, RFC 3339)
- [x] 6.3 Delete dialog: owned-units warning; keep the dialog open with a Retry button on failure
- [x] 6.4 Detail dialog (admin/manager): "Remove from all units" with confirmation
- [x] 6.5 i18n (en-US, zh-TW) and unit tests

## 7. Telemetry Page (core)

- [x] 7.1 `TelemetryPage.vue`, route `core-telemetry` (`meta.roles: ['admin']`) and admin-only menu item after DL Data Buffer
- [x] 7.2 Derive the URL from the coremgr origin (`<origin>/telemetry`); GET on load; PATCH with only changed fields; validation of the ratios (0–1); scope and restart notice
- [x] 7.3 i18n (en-US, zh-TW) and unit tests

## 8. Operation Data and Router WAN

- [x] 8.1 `OperationDataPage.vue`: Error Code column (hidden on small screens); i18n
- [x] 8.2 `WanPage.vue`: metric Auto/Manual in the edit dialog (1–4294967295), metric on the card (`Auto (100 + index)` when not set), trim the PPPoE username
- [x] 8.3 `WanPage.vue`: neutral PPPoE status when `conn4.address` is empty
- [x] 8.4 i18n (en-US, zh-TW) and unit tests (mfe-router)
- [x] 8.5 `WanPage.vue`: refresh the WAN list every 5 seconds in the background (silent errors, stop on unmount), so delayed address changes after a save appear; unit tests

## 9. CSV Export

- [x] 9.1 Add `packages/shared/src/utils/csv.js` (`exportCsv(url, filename, params)`): drop `undefined`/`null`/empty params, add `format=csv` and `limit=0`, refresh an expired token first
- [x] 9.2 Strategy 1 (Chromium): open `showSaveFilePicker` before the fetch; stream with progress; abort the writable stream on a failed response
- [x] 9.3 Strategy 2: `packages/shell/public/csv-download-sw.js` (intercepts only `__csv-download__/<id>`, fetches with the token, `Content-Disposition: attachment`, reports the status over a `MessageChannel`, 60-second expiry) and the page-side registration and hidden-iframe trigger in a secure context
- [x] 9.4 Strategy 3: Blob fallback
- [x] 9.5 Switch all core and data pages to the shared `exportCsv`; remove `mfe-core/src/utils/csv.js` and `mfe-data/src/utils/csv.js`
- [x] 9.6 Unit tests: parameter cleanup, strategy selection, picker-before-fetch order, Service Worker message protocol and response headers

## 10. Version and Documentation

- [x] 10.1 Bump the version to `0.1.3` in `package.json` (root), `packages/shell`, `packages/shared` and `packages/mfe-example`
- [x] 10.2 Add a `0.1.3` section to `CHANGELOG.md` (core 0.5 required; PKCE; new screens; CSV fixes; dependency and CI upgrades)
- [x] 10.3 Update the README if it mentions the Node.js version or the login flow

## 11. Verification

- [x] 11.1 `npm run lint` — no errors
- [x] 11.2 Unit tests — shell and mfe-router pass; coverage does not drop
- [x] 11.3 `npm run build` — succeeds; import map and `csv-download-sw.js` present in `dist/spa`
- [x] 11.4 `npm audit` — 0 vulnerabilities
- [x] 11.5 Start core 0.5 locally (`/sylvia-iot-services start`) and run `patch-oauth2-client.sh`; it must succeed
- [x] 11.6 Add E2E tests: login with PKCE, unit invitation → join (second user) → members (the owner sees the second user's account) → leave, format field, user verification, telemetry page, CSV download (Chromium and Firefox)
- [x] 11.7 Run the core E2E suites (Chromium and Firefox) and the data suite against core 0.5
- [x] 11.8 Start sylvia-router locally (`/sylvia-iot-services start --bin router`) and run the router E2E suite (including WAN metric)
- [x] 11.9 Update the E2E file list in `.github/workflows/build-test.yaml` for new spec files
- [x] 11.10 Manual check: log in through `http://<LAN IP>` (no `crypto.subtle`) and export a CSV there (Blob fallback) — checked in Chrome and Edge on the Windows host through the WSL IP (Firefox: covered by the insecure-context E2E test)
