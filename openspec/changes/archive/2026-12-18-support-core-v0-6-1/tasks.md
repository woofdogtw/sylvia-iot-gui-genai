# Tasks

## 1. Dependencies, CI and Docker

- [x] 1.1 Run `npm update` and raise the declared ranges to the installed versions: `pinia` `^4.1.1`, `vue-i18n` `^11.5.2` (root and shell), `vue-router` `^5.7.3`, plus any newer release found at this time. Verify: `npm outdated` lists nothing and `npm audit` reports 0 vulnerabilities.
- [x] 1.2 Re-check the CI actions (`actions/*`, `docker/*`, `JamesIves/github-pages-deploy-action`), `GHR_VER`, the Node version and the nginx stable image, and update `.github/workflows/*.yaml` and `Dockerfile` if anything is newer. Verify: the versions match the latest releases; if the Dockerfile changes, `docker build` succeeds and the image serves `index.html`.
- [x] 1.3 Run lint, unit tests (shell, mfe-router) and the build. Verify: all pass, and `dist/spa` contains the import map and `csv-download-sw.js`.

## 2. Shared API Error Helpers

- [x] 2.1 Move `describeApiError()` and `showApiError()` to `packages/shared/src/utils/api-error.js`, export them from the package index, and re-export them from `packages/mfe-core/src/utils/notify.js` (design decision 5). Verify: `shell/src/__tests__/core/notify.test.js` passes unchanged and lint passes.

## 3. Profile Dialog (shell)

- [x] 3.1 Add `packages/shell/src/components/ProfileDialog.vue` and open it from `MainLayout.vue` (remove the inline dialog):
  - Load `GET /coremgr/api/v1/user` and `GET /coremgr/api/v1/user/identity` in parallel with a spinner.
  - If the user cannot be loaded, show the API error and close. An identity failure counts as no bindings.
  - Fill Name and Info from the user response.
  - Save with `PATCH /coremgr/api/v1/user`.
  - Localize the title, labels, buttons and messages.

  Verify: unit tests for loading, load failure, identity failure and the PATCH path/body.
- [x] 3.2 Developer toggle (design decisions 3–4):
  - Show it only when `window.config.auth.selfDev === true`.
  - Send `roles: { ...loadedRoles, dev }` only when the toggle changed.
  - After a save, call `fetchTokenInfo()` and go home when the current route's `meta.roles` no longer matches.

  Verify: unit tests for the hidden toggle (flag missing/false), no `roles` when unchanged, `roles` when changed, and the redirect.
- [x] 3.3 External account bindings: list them read-only (provider, email, bound time) and hide Password with a note when there are any. Verify: unit test with a mocked binding.
- [x] 3.4 Errors: use the shared `showApiError()`. For a 403, add the self-dev explanation when the request had `roles`, else the external-account explanation when it had a password; the dialog stays open. Verify: unit tests for both 403 cases and a generic error.
- [x] 3.5 `packages/shell/public/js/config.js`: add `selfDev: false,` after `scopes: [],` in `auth`, with a comment (design decision 7). i18n (`en-US`, `zh-TW`) for all new texts. Verify: key sets of both locales match, and the build's `dist/spa/js/config.js` contains the line.

## 4. User Edit Dialog (mfe-core)

- [x] 4.1 Add `userApi.identity(userId)` (`GET /coremgr/api/v1/user/{userId}/identity`). When the edit dialog opens:
  - load the bindings, ignoring the responses for a dialog that has since been closed or reopened for another user;
  - show the external account note (providers) next to the Password field;
  - hide the note on failure, without showing an error.

  i18n in both locales. Verify: unit tests in `shell/src/__tests__/core/user-page.test.js` for the note, a failure and the stale-response guard.
- [x] 4.2 Show roles that the user does not have as unchecked instead of indeterminate (found in the manual check). Verify: unit test.

## 5. E2E

- [x] 5.1 Extend `packages/shell/e2e/profile.spec.js` (design decision 8):
  - create a normal user through the admin API;
  - log in as that user with the GUI flag rewritten by `page.route`;
  - turn Developer on: the Client menu appears and the Client page opens;
  - turn it off on the Client page: the user is sent home and the menu item is gone;
  - check that Info is shown and kept after a name-only save;
  - use mocked identity data for the profile list and hidden password, and for the admin note;
  - use mocked 403 responses for `roles` and password;
  - delete the user in `afterAll`.

  Verify: passes in Chromium and Firefox against core 0.6.1 (task 6.2).

## 6. Version, Documentation and Verification

- [x] 6.1 Bump the version to `0.1.5` in `package.json` (root), `packages/shell`, `packages/shared` and `packages/mfe-example`, and add a `0.1.5` section to `CHANGELOG.md`:
  - first level: the topic; second level: the module;
  - core 0.6.1 features (self dev role, external accounts);
  - fixed: profile save for non-admin users, and Info that was erased;
  - shared error helpers;
  - dependency updates.

  Verify: `npm install` changes only the version fields in the lockfile.
- [x] 6.2 When the first-stage deployment (core 0.6.1 with server `auth.selfDev`) is released, ask the user before using the local ports and containers. Then start it with the deployment scripts and run the core E2E suites (Chromium and Firefox) and the data suite. Verify: all pass, including the new profile tests.
- [x] 6.3 Manual check in a browser as a normal user against that deployment: the Developer toggle changes the menus, and Info survives a save. Verify: the user confirms.

## Workflow follow-up

- User review of the implementation, then commit-2 (ask first).
- Archive the change, then commit-3 (ask first).
- Merge the PR after the first-stage deployment is released (CI E2E uses the latest core release). Then tag v0.1.5 and tell the core session, so the second stage moves the deployment to GUI 0.1.5 and sets the `selfDev` flag.
