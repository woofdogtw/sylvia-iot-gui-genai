# CHANGELOG

## 0.1.5 - 2026-12-18

Works with Sylvia-IoT core 0.6.0 and later; the Developer toggle and external accounts need core 0.6.1. External plugins (`window.sylviaShell.httpClient`, import-mapped `vue` and `quasar`) are not affected.

### Added

- **Self dev role**: Users turn the developer role on or off by themselves when the server enables `auth.selfDev`.
  - **shell**:
    - Add the Developer toggle to the profile, shown only when `window.config.auth.selfDev` is `true`. The default `config.js` has `selfDev: false`; set it together with the server's `auth.selfDev`.
    - Send `roles` only when the toggle changed, so that saving the name or Info still works when the server does not allow it.
    - Refresh the menus after saving, and go home when the current page needs the removed role.
    - Explain a `403` for the role change.
- **External accounts**: Show the external account bindings (OIDC) of users.
  - **shell**: List the bindings in the profile (provider, email, bound time), and hide Password for users with bindings, who cannot set one. Explain a `403` for the password.
  - **mfe-core**: Note the providers next to Password in the edit dialog of users.
  - Both read the bindings from coremgr and show nothing with core 0.6.0, which has no such API.

### Changed

- **Profile dialog**:
  - **shell**: Move the dialog into the `ProfileDialog` component. It loads the user from `GET /coremgr/api/v1/user` before showing the form, and shows API errors with their localized title instead of "Failed to update profile". Its labels and buttons are localized.
- **API error helpers**:
  - **shared**: Add `describeApiError()` and `showApiError()`, moved from mfe-core. `showApiError()` takes an optional explanation that is added to the message.
  - **mfe-core**: Re-export them from `utils/notify.js`.
- **Dependencies**: Upgrade to the latest stable versions.
  - Runtime: `pinia` ^4.1.0→^4.1.1, `vue-i18n` ^11.5.1→^11.5.2, `vue-router` ^5.7.1→^5.7.3.
- **Tests**: The WAN page unit tests unmount their pages, which kept polling into the next test and made it fail under load.

### Fixed

- **Profile**:
  - **shell**:
    - Saving failed with `403` for users who are not administrators, because the profile used the administrator route `PATCH /coremgr/api/v1/user/{userId}`. It now uses `PATCH /coremgr/api/v1/user`.
    - Saving erased Info, because the form was filled from the token information, which has no Info. It is now filled from `GET /coremgr/api/v1/user`.
- **User roles**: The edit dialog of administrators showed roles that the user does not have as undetermined instead of unchecked.
  - **mfe-core**: Show them unchecked.

## 0.1.4 - 2026-12-16

Requires Sylvia-IoT core 0.6 or later (use 0.1.3 with core 0.5). External plugins (`window.sylviaShell.httpClient`, import-mapped `vue` and `quasar`) are not affected.

### Changed

- **One-time client secrets**: Core 0.6 returns a client secret only when a private client is created or its secret is regenerated, and stores only its hash.
  - **mfe-core**:
    - Show the secret right after creating a private client or regenerating its secret, in a dialog with copy buttons and a warning that it is shown only once. Only the Close button closes the dialog.
    - Ask for confirmation before regenerating a secret, because the current one stops working at once, and keep the edit dialog open with its unsaved changes.
    - Show the client type from `credentials`, and no longer show the secret in the detail dialog.
    - Warn when the server returns no secret (core older than 0.6).
- **Dependencies**: Upgrade to the latest stable versions.
  - Runtime: `@noble/hashes` ^2.4.0→^2.5.0, `vue-i18n` ^11.4.25→^11.5.1, `vue-router` ^5.6.1→^5.7.1.
  - Development: `@playwright/test` ^1.65.2→^1.66.0, `eslint` ^10.16.0→^10.17.0, `jsdom` ^31.0.1→^31.3.0.
- **E2E**: The client tests create their own private client (core 0.6 deployments no longer seed one), and check the shown secret with a `client_credentials` token request before and after regenerating it.
- **Docker**: nginx base image updated from `1.30.8-alpine-slim` to `1.30.9-alpine-slim`.

### Fixed

- **Client secrets**: The secret dialog after creating or regenerating never opened, because it read `secret` instead of `clientSecret` from the response.
  - **mfe-core**: Read `clientSecret`.

## 0.1.3 - 2026-12-05

Requires Sylvia-IoT core 0.5 or later. External plugins (`window.sylviaShell.httpClient`, import-mapped `vue` and `quasar`) are not affected.

### Added

- **PKCE login**: Log in with OAuth2 PKCE (S256), which core 0.5 requires for every client.
  - **shared**: Add `createPkcePair()` and `createState()`. SHA-256 falls back to `@noble/hashes` when Web Crypto is not available (plain HTTP on a LAN IP).
  - **shell**:
    - Send `code_challenge` with the authorization request and `code_verifier` with the token request.
    - Show errors of the authorization server (`?error=`) with a "Log in again" button.
    - Return to the requested page after login (for example, a unit join link).
- **Unit invitations and members**: Unit owners invite users with invitation codes or join links, and members can see each other and leave units.
  - **shared**: Add the labels of `err_broker_not_unit_owner` and `err_broker_invite_invalid`.
  - **mfe-core**:
    - Add the Members dialog with accounts and names from `members` of `GET /unit/{unitId}` (core 0.5.2; user IDs otherwise), removing members and leaving units, and the Members field in the edit dialog of administrators and managers.
    - Add the Invitations dialog to create (expiry and max uses; the one-time code and join link with copy buttons), list and revoke invitations.
    - Add the Join Unit page (`#/core/unit-join#code=...`), which joins only after the user confirms.
- **Message format**: Applications and networks have a message format (`json` or `protobuf`).
  - **mfe-core**: Add the Format field to the add and edit dialogs, the list and the detail of applications and networks.
- **User verification**: Show and verify unverified users.
  - **mfe-core**: Add the verification status, "Mark as verified" (administrators), the owned-units warning and Retry when deleting a user, and "Remove from all units".
- **Telemetry settings**: Administrators change the log filter, the sampling ratios and the propagation of the process that serves coremgr.
  - **mfe-core**: Add the Telemetry page (administrators only).
- **Operation error codes**: Show error codes of failed operations.
  - **mfe-data**: Add the Error Code column to the operation data page.
- **WAN route metric**: Show and set the route metric of WAN interfaces.
  - **mfe-router**: Show the metric on WAN cards and set it automatically or manually in the edit dialog.

### Changed

- **Unit permissions**: Members who are not the unit owner see unit resources read-only.
  - **mfe-core**: Hide the add, edit, delete and send-data actions of units that the user cannot manage.
- **Deleting missing items**: Deleting an item that no longer exists (404) refreshes the list instead of showing an error.
  - **mfe-core**: Apply to all core management pages.
- **PPPoE WAN status**: PPPoE WAN interfaces are not shown as disconnected, because their address is on the PPP interface.
  - **mfe-router**: Show a neutral PPPoE status with a hint, and trim the PPPoE user name.
- **WAN status refresh**: Addresses that DHCP or PPPoE assign some time after a save appear without pressing Refresh.
  - **mfe-router**: Refresh the WAN page every 5 seconds in the background, like the Dashboard and WWAN pages.
- **CSV export**: One shared export for core and data pages, which streams large files to disk.
  - **shared**: Add `exportCsv()`. Chromium opens the save-file picker before the request and keeps no partial file on errors; Firefox and Safari stream through the browser's download manager with a Service Worker; other cases use a Blob download. An expired access token is refreshed first.
  - **shell**: Add the Service Worker `csv-download-sw.js` and provide fresh access tokens to downloads.
  - **mfe-core**, **mfe-data**: Use the shared export instead of their own copies.
- **Build**: `@quasar/app-vite` 3 (Vite 8 with Rolldown).
  - **shell**: Explicit directory aliases, `build.rolldownOptions`, `esbuild` as a direct devDependency, the `define*` wrappers from `#q-app` instead of the deprecated `quasar/wrappers`, and build-time values from `import.meta.env` (`build.defineEnv`).
- **Dependencies**: Upgrade to the latest stable versions.
  - **engines**: Minimum Node.js requirement updated from `>= 22.0.0` to `>= 24.15.0`.
  - Runtime: `@quasar/extras` ^1.17.0→^2.1.0, `axios` ^1.13.6→^1.22.0, `pinia` ^3.0.4→^4.1.0, `quasar` ^2.18.7→^2.36.0, `vue` ^3.5.30→^3.5.47, `vue-i18n` ^11.3.0→^11.4.25, `vue-router` ^5.0.4→^5.6.1; new `@noble/hashes` ^2.4.0.
  - Development: `@playwright/test` ^1.58.2→^1.65.2, `@quasar/app-vite` ^2.5.2→^3.10.4, `@vitejs/plugin-vue` ^6.0.5→^6.1.1, `@vitest/coverage-v8` ^4.1.0→^5.1.2, `@vue/test-utils` ^2.4.6→^2.6.0, `eslint` ^10.0.3→^10.16.0, `eslint-plugin-vue` ^10.8.0→^10.13.0, `jsdom` ^29.0.1→^31.0.1, `vitest` ^4.1.0→^5.1.2.
  - `overrides` for `glob` and `editorconfig` of `js-beautify`, so that `npm audit` reports no vulnerabilities.
- **CI**: `ubuntu-26.04`, Node.js 26, `actions/checkout` v6→v7, `actions/setup-node` v6→v7 and `ghr` v0.18.0→v0.18.6. The OAuth2 client patch script uses PKCE, and E2E tests cover PKCE login, unit invitations and members, user verification, telemetry and CSV downloads. `genhtml` ignores the line categories that lcov 2.4 (`ubuntu-26.04`) cannot assign to `@vitest/coverage-v8` 5 reports, and the coverage report is also generated on pull requests.
- **Docker**: nginx base image updated from `1.29.6-alpine-slim` to `1.30.8-alpine-slim`.

### Fixed

- **CSV export**: Exports were incomplete or used wrong URLs.
  - **mfe-core**: Exports had only the first 100 rows (no `limit=0`).
  - **mfe-core**, **mfe-data**: Empty filters were sent as `undefined` (for example, `unit=undefined`).
  - **mfe-data**: Exports used the coremgr base URL instead of the data service URL.
- **Login and routing**:
  - **shell**: A callback without `state` passed the OAuth2 state check.
  - **shell**: Reloading or directly opening a role-restricted page (for example User or Client) went to the home page before the roles of the user were loaded.

## 0.1.2 - 2026-03-21

### Changed

- **CI**: Upgrade Node.js from 22 to 24 (Active LTS) across all CI jobs
- **CI**: Upgrade GitHub Actions — `actions/checkout` v4→v6, `actions/setup-node` v4→v6, `actions/upload-artifact` v4→v7
- **CI**: Upgrade Docker Actions — `setup-qemu-action` v3→v4, `setup-buildx-action` v3→v4, `login-action` v3→v4, `metadata-action` v5→v6, `build-push-action` v6→v7
- **CI**: Upgrade `ghr` from v0.17.0 to v0.18.0
- **CI**: Release archive renamed from `sylvia-iot-gui-<version>.tar.xz` to `sylvia-iot-gui.tar.xz` (fixed filename; version available in `VERSION` asset)
- **Docker**: nginx base image updated from `1.29.5-alpine-slim` to `1.29.6-alpine-slim`
- **engines**: Minimum Node.js requirement updated from `>= 18.0.0` to `>= 22.0.0`
- **deps**: `quasar` ^2.18.6→^2.18.7, `vue` ^3.5.29→^3.5.30, `vue-i18n` ^11.2.8→^11.3.0, `vue-router` ^5.0.3→^5.0.4
- **deps**: `@quasar/app-vite` ^2.4.1→^2.5.2, `@vitejs/plugin-vue` ^6.0.4→^6.0.5, `@vitest/coverage-v8` ^4.0.18→^4.1.0, `eslint` ^10.0.2→^10.0.3, `jsdom` ^28.1.0→^29.0.1, `vitest` ^4.0.18→^4.1.0
- **test**: E2E about page version assertion now reads dynamically from `package.json`

### Fixed

- **wwan**: Disconnect button and IP info now shown whenever SSID is non-empty (previously hidden when `conn4` had no address)
- **wwan**: AP scan list cleared before each poll update to prevent stale/duplicate entries
- **wwan**: Password dialog now submits on Enter when validation passes
- **wwan**: Connected AP is pinned to top of AP list and its Connect button is hidden
- **wwan**: System clock widget falls back to local device time when backend is unreachable, resuming backend time on recovery

## 0.1.1 - 2026-03-05

### Changed

- **Docker**: nginx base image updated from `1.27-alpine` to `1.29.5-alpine-slim`
- **deps**: `axios` ^1.13.5 → ^1.13.6, `eslint` ^10.0.0 → ^10.0.2, `vue` ^3.5.28 → ^3.5.29

## 0.1.0 - 2026-02-27

### Added

- **shell**: Main shell application built with Quasar Framework v2 + Vue 3 Composition API
  - OAuth2 authorization code flow with token refresh and 401 auto-retry
  - Hash-mode routing with `meta.requiresAuth` route guards
  - Hamburger menu with plugin category sections (core, data, router, applications, networks)
  - Dark mode toggle via Quasar Dark plugin
  - Settings page (language, theme)
  - About page displaying frontend name/version and core service version
  - i18n support: en-US (default) and zh-TW
  - Runtime configuration via `public/js/config.js` (modifiable post-build without rebuild)
- **shell**: External plugin loading via `window.config.plugins` URL array
  - ES module dynamic import with `Promise.allSettled` (failed loads are logged and skipped)
- **shell**: `window.sylviaShell.httpClient` global — pre-configured Axios instance exposed to external plugins (Bearer token injection + 401 auto-retry with refresh)
- **shell**: `vue` and `quasar` exposed as shared modules via import map — external plugins can use bare specifiers without bundling their own copies
- **shell**: `sylvia-locale-change` window event dispatched on locale switch — external plugins can listen to stay in sync with the shell's language setting
- **mfe-core**: Core management micro-frontend plugin
  - User, client, unit, application, network, device, device route, network route, and DL data buffer management pages
- **mfe-data**: Data micro-frontend plugin
  - Application uplink/downlink, network uplink/downlink, operation data, and data export pages
- **mfe-router**: Router micro-frontend plugin
  - Dashboard, WAN, LAN, WLAN, and WWAN management pages
  - Service info header widget showing router name and version
- **shared**: Shared package providing plugin interface contract, API clients, composables, and components
  - `validatePlugin()` for plugin registration validation
  - `api` Axios instance with auth interceptor and 401 retry logic
  - `coremgrUrl()`, `dataUrl()`, `routerUrl()` URL builders
  - `useAuth`, `useConfig` composables
- CI: GitHub Actions workflows for PR testing (lint, unit, E2E) and release (GitHub Releases + Docker Hub + GHCR)
  - Docker release produces semver tags: `x.y.z`, `x.y`, `x`, and `latest`
- Docker: multi-arch image (`linux/amd64`, `linux/arm64`) with router plugin excluded for container deployments (`VITE_INCLUDE_ROUTER=false`)
