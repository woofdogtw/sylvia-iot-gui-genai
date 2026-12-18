# Design

## Context

See proposal.md (Why) for the core 0.6.1 features and the two profile bugs.

**Current code:**
- The profile dialog is inline in `packages/shell/src/layouts/MainLayout.vue`.
  - It fills Name and Info from `authStore.user`, which comes from `tokeninfo`: `userId`, `account`, `name`, `roles`, `clientId` and `scopes`, but no `info`.
  - It saves with `PATCH /coremgr/api/v1/user/{userId}`.
  - Errors show a hard-coded "Failed to update profile".
- Menus (`plugin-store`) and the router guard read `authStore.user.roles`. Auth reads `tokeninfo` roles from the database on every request, so a new `tokeninfo` call reflects a role change at once.
- `describeApiError()`/`showApiError()` live in `packages/mfe-core/src/utils/notify.js`. The shell cannot import mfe-core, but it already merges the shared `apiError.*` labels into its i18n.

**Core 0.6.1 behavior that shapes the design** (`sylvia-iot-auth/doc/api.md`, core commits 6ab7ccf3a and a47e9aa03):
- **`roles` in `PATCH /user`:** any `roles` in the body is rejected with `403 err_perm` ("cannot change roles by yourself") when `auth.selfDev` is off, even if `dev` does not change. Roles are checked before the password.
- **`password` in `PATCH /user`:** a password for a user with bindings is rejected with `403 err_perm` ("users of external accounts cannot set passwords").
- **coremgr routes:** coremgr forwards `GET`/`PATCH /api/v1/user`, `GET /api/v1/user/identity` and `GET /api/v1/user/{userId}/identity` unchanged.

## Goals / Non-Goals

**Goals:**
- Every logged-in user can edit their profile without losing data.
- The Developer toggle never breaks an ordinary save, even when the GUI flag and the server disagree.
- GUI 0.1.5 still works against core 0.6.0: no identity APIs, no `selfDev`.

**Non-Goals:**
- Adding or removing external account bindings (core has no such API).
- A binding column or filter in the user list (it would need one request per user, and core has no filter).
- Asking the server whether `selfDev` is enabled. The core session advised against changing the API for it; the GUI flag was chosen instead.
- The sign-up page and the OIDC login buttons, which are auth server pages.

## Decisions

1. **Extract the profile dialog into `packages/shell/src/components/ProfileDialog.vue`.**
   - `MainLayout.vue` only opens it.
   - The dialog grows from three fields to a loader, a toggle, a binding list and error handling. A component keeps the layout readable and makes the logic unit-testable.
   - *Alternative:* keep it inline. Rejected: the dialog could not be tested without mounting the whole layout.

2. **Load before showing.**
   - On open, the dialog requests `GET /coremgr/api/v1/user` and `GET /coremgr/api/v1/user/identity` in parallel, showing a spinner inside the dialog.
   - **If `GET /user` fails:** the dialog shows the API error and closes. A form filled from `tokeninfo` would save `info: {}` again, which is the bug being fixed.
   - **If the identity request fails:** it counts as "no bindings" (core 0.6.0 returns 404 there).

3. **Send `roles` only when the toggle changed.**
   - The dialog keeps the loaded `dev` value. When the toggle differs, the body gets `roles: { ...loadedRoles, dev: toggle }`; otherwise there is no `roles` key.
   - This is required, because core rejects any `roles` when `selfDev` is off. Without it, a deployment whose GUI flag is on but whose server is off could not even save a name.
   - `GET /user` returns `roles` only for users with special roles; a missing `roles` means `{}`.

4. **After a save, refresh and re-check the route.**
   - Call `authStore.fetchTokenInfo()`; the menus react through the store.
   - Then, if the current route's `meta.roles` no longer matches the user's roles, `router.replace({ name: 'home' })`. That route was reached through the guard, which does not run again by itself.

5. **One error display: move the helpers to `@sylvia-iot/shared`.**
   - Add `packages/shared/src/utils/api-error.js` with `describeApiError()` and `showApiError()`, exported from the package index. mfe-core's `notify.js` re-exports them, so its imports and tests do not change.
   - For a `403` the profile appends a localized explanation to the message:
     - if the request had `roles`: the server does not allow users to change their developer role;
     - else if it had a password: external accounts cannot set passwords.
   - The order follows core, which checks roles first.
   - *Alternative:* a separate helper in the shell. Rejected: two copies of the same error format.

6. **The admin/manager edit dialog loads bindings on open.**
   - `userApi.identity(userId)` is added to mfe-core's API.
   - The note shows only when the response belongs to the user whose dialog is still open: a guard against stale responses when dialogs are opened quickly one after another.
   - A failure hides the note and shows no error (decision 2).

7. **`config.js` default.** Add `selfDev: false,` after `scopes: [],` in `auth`, with a comment that it must match the server's `auth.selfDev`. The core session's deployment scripts sed this exact line.

8. **E2E strategy** (`packages/shell/e2e/profile.spec.js`; the server must have `auth.selfDev` on, which is true for the first-stage deployment):
   - **Self dev role:**
     - Create a normal user through the admin API and log in as that user.
     - Set the GUI flag by rewriting `js/config.js` with `page.route`.
     - Turn Developer on: the Client menu item appears, and the Client page opens.
     - Turn it off on the Client page: the user is sent home and the item disappears.
   - **Info is kept:**
     - Set the user's Info through the admin API.
     - The profile shows it.
     - After saving only the name, the API still returns it.
   - **Cases that need a provider or a different server config are mocked with `page.route`**, because E2E cannot create bindings without a real provider:
     - the identity response with a binding (profile list, hidden password; admin note);
     - a `403` to `PATCH /user` with `roles`;
     - a `403` with a password.
   - **Cleanup:** delete the test user in `afterAll`.
   - The existing admin-only profile tests stay.

9. **Unit tests (shell Vitest):**
   - `ProfileDialog`:
     - loads both requests;
     - `roles` only when changed;
     - hidden password with bindings;
     - identity failure;
     - load failure closes the dialog;
     - both 403 explanations;
     - flag missing or false hides the toggle.
   - `UserPage`: the note and the stale-response guard.
   - `shared`: `describeApiError` keeps its current tests through the mfe-core re-export.

10. **Dependencies.**
    - Run `npm update` and raise the ranges: `pinia` `^4.1.1`, `vue-i18n` `^11.5.2`, `vue-router` `^5.7.3`.
    - Re-check the CI actions, Node and the nginx image at implementation time; they were current on 2026-12-18.

## Risks / Trade-offs

- [The GUI flag and the server's `auth.selfDev` can disagree] → Decision 3 keeps ordinary saves working, and the 403 explanation tells the user what happened. The deployment changes both together.
- [CI E2E uses the latest core release, so the new tests fail until core 0.6.1 and the first-stage deployment are released] → Run E2E locally against that deployment when it is out, and merge after it is released (as with 0.1.4).
- [Mocked identity and 403 responses could drift from the real API] → The mocks copy the response shapes and messages from `api.md`. The real API is exercised by core's own tests.
- [Moving the error helpers changes an import path in mfe-core] → The re-export keeps every existing import working; external plugins use `window.sylviaShell.httpClient` and are not affected.

## Migration Plan

1. Core first stage: core 0.6.1 and the deployment with server `auth.selfDev`. GUI E2E runs here.
2. Merge, tag v0.1.5.
3. Core second stage: the deployment moves to GUI 0.1.5 and seds `selfDev: true` into the GUI `config.js`.
4. Rollback: GUI 0.1.4 still works with core 0.6.1. It has no toggle, it shows no bindings, and the profile bugs come back.
