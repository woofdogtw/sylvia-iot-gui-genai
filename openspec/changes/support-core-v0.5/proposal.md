## Why

Sylvia-IoT core 0.5.0 was released on 2026-12-04 and the GUI no longer works against it: every OAuth2 client must now use PKCE (S256), so login fails, and the E2E CI (which always downloads the latest core release) is broken for the same reason. Core 0.5 also changes unit member semantics and error codes, and adds features that need GUI screens (unit invitations, joining units, member removal, unverified users, telemetry settings, message format, WAN route metric). At the same time, all dependencies and CI tooling should move to their latest stable versions, and the CSV export has confirmed bugs and holds the whole file in memory on Firefox.

## What Changes

### Core 0.5 compatibility (breaking on the server side)
- **PKCE (S256)** in the shell OAuth2 flow: generate `code_verifier` (32 random bytes, base64url) and `code_challenge` (base64url SHA-256, no padding); send them to `/oauth2/auth` and `/oauth2/token`; keep the verifier in `sessionStorage` keyed by `state`. Use `crypto.subtle` when available and fall back to `@noble/hashes` SHA-256 when it is not (plain HTTP on a LAN IP, a common sylvia-router setup).
- **OAuth2 callback error handling**: handle `?error=&error_description=` before the state check (the auth server does not echo `state` on PKCE errors); require a matching `state` on success; use `crypto.getRandomValues` for `state`.
- **Return to the original page after login** so that a join link opened while logged out lands on the join page.
- **`.github/scripts/patch-oauth2-client.sh`**: add PKCE parameters so the E2E setup can get a token from core 0.5.
- **Unit member permissions**: members can read unit resources; only the owner, admin and manager can modify them. Hide add/edit/delete actions for non-owner members, and show the new `err_broker_not_unit_owner` error.
- **DELETE of a missing resource now returns 404**: treat it as an error (refresh the list) instead of success.
- New API error labels: `err_broker_not_unit_owner`, `err_broker_invite_invalid`.

### New features
- **Application and network `format`** (`json` | `protobuf`, default `json`): select field in add/edit dialogs, shown in the list and detail dialogs.
- **Unit invitations** (owner/admin/manager): create (expiry and max uses; the code is shown only once with a copy button and a ready-to-share join link), list, and revoke.
- **Join unit** page (`/core/unit-join`, any logged-in user): reads `#code=` from the link, asks the user to confirm before calling `POST /unit/join`, and allows manual code entry.
- **Unit members**: a Members dialog with accounts and names from `members` of `GET /unit/{unitId}` (core 0.5.2; user IDs when not available), remove member (owner/admin/manager), leave unit (non-owner members), and a Members field in the admin/manager edit dialog. Changing the owner (admin/manager) keeps the old owner as a member; the dialog says so.
- **Unverified users**: show the verification status and expiry in the user list and detail; admin can verify a user (`verifiedAt` = now); the delete confirmation warns that owned units and all their resources are deleted too.
- **Telemetry settings page** (admin only, new Core menu item after DL Data Buffer): view and change `logFilter`, `apiSampleRatio`, `mqSampleRatio` and `mqPropagation` at `<coremgr origin>/telemetry`; explain that changes apply only to the process that receives the request and are lost on restart.
- **Operation data**: add an Error Code column to the list (the detail dialog already shows `errCode` and `errMessage`).
- **Router WAN**: route metric with an Auto/Manual choice in the edit dialog, shown on the card; PPPoE interfaces without an IP address on the WAN interface are shown as normal, not as disconnected.

### CSV export
- Fix: core pages export only the first 100 rows (no `limit=0`).
- Fix: `undefined` filter values are sent as the string `"undefined"` (e.g. `unit=undefined&contains=undefined`).
- Fix: on Chromium the save-file picker is opened after the fetch, so it can lose the user activation and silently fall back to an in-memory Blob; open the picker first.
- New: stream the download to disk on Firefox and Safari with a Service Worker that adds `Content-Disposition: attachment`, so the browser's download manager writes the file as it arrives. The Blob fallback remains for insecure contexts.
- Merge the two copies of `csv.js` (mfe-core, mfe-data) into `@sylvia-iot/shared`.

### Dependencies, tooling and CI
- Upgrade all npm dependencies to the latest stable versions, including major bumps: `@quasar/app-vite` 2 → 3 (Vite 8 / Rolldown), `pinia` 3 → 4, `@quasar/extras` 1 → 2, `vitest` and `@vitest/coverage-v8` 4 → 5, `jsdom` 29 → 31.
- Required build fixes for `@quasar/app-vite` 3: declare the `src`, `stores`, `layouts`, `pages` and `boot` aliases explicitly; `build.rollupOptions` → `build.rolldownOptions`; add `esbuild` as an explicit devDependency of the shell (the post-build script imports it, and Vite 8 no longer brings it in).
- Replace the deprecated `quasar/wrappers` with the `define*` wrappers from `#q-app`. Read build-time values from `import.meta.env` (`build.defineEnv`) instead of `process.env`.
- Add `@noble/hashes` (latest stable) for the SHA-256 fallback.
- Root `overrides` to make `js-beautify` (via `@vue/test-utils`) use `glob ^15` and `editorconfig ^4`, which clears the `npm audit` findings.
- `engines.node`: `>= 22.0.0` → `>= 24.15.0` (Node 22 is end of life; jsdom 31 needs 24.15+).
- CI: runner `ubuntu-24.04` → `ubuntu-26.04`, Node 24 → 26 (current LTS), `actions/checkout` and `actions/setup-node` v6 → v7, `GHR_VER` v0.18.0 → v0.18.6.
- Dockerfile: `nginx:1.29.6-alpine-slim` (mainline) → `nginx:1.30.8-alpine-slim` (stable branch).
- Version 0.1.2 → 0.1.3 (the external plugin interface is unchanged, so sylvia-iot-mfe-examples works without changes).

## Capabilities

### New Capabilities

_(none — all new screens belong to existing capabilities)_

### Modified Capabilities

- `shell`: PKCE login, callback error handling, return to the original page after login, Service Worker file for CSV streaming.
- `core`: unit member permissions and screens, invitations, join page, application/network format, unverified users and user deletion warning, telemetry page, CSV export behavior, new error labels, menu order.
- `data`: operation list Error Code column; CSV export behavior shared with core.
- `router`: WAN route metric and PPPoE connection display.
- `dependencies`: new minimum versions and the build-tool requirements above.

## Impact

- `packages/shell`: `stores/auth-store.js`, `pages/OAuthCallbackPage.vue`, `router/index.js`, boot files and `quasar.config.js` (wrappers, aliases, rolldown), new `public/csv-download-sw.js`, `package.json`.
- `packages/shared`: new `utils/csv.js` (and `utils/pkce.js`), new error labels in `i18n`, exports in `index.js`.
- `packages/mfe-core`: `UnitPage.vue` (members, invitations), new `UnitJoinPage.vue` and `TelemetryPage.vue`, `UserPage.vue`, `ApplicationPage.vue`, `NetworkPage.vue`, all pages for owner-only actions and DELETE 404, `api/index.js`, `index.js`, i18n; remove `utils/csv.js`.
- `packages/mfe-data`: `OperationDataPage.vue`, CSV callers; remove `utils/csv.js`.
- `packages/mfe-router`: `WanPage.vue`, i18n.
- Unit tests and E2E tests for the changed and new screens; `.github/workflows/build-test.yaml` E2E file list.
- `.github/scripts/patch-oauth2-client.sh`, `.github/workflows/*.yaml`, `Dockerfile`, all `package.json` files, `package-lock.json`, `CHANGELOG.md`.
- **Compatibility**: requires core 0.5 (PKCE and the new APIs); member accounts need core 0.5.2, and on 0.5.0/0.5.1 the Members dialog shows user IDs. Running against core 0.4 is not a goal and is not tested. External plugins (`window.sylviaShell.httpClient`, import-mapped `vue` 3.5 and `quasar` 2.x) are unaffected.
