# Proposal

## Why

Sylvia-IoT core 0.6.1 adds two user features that need GUI screens:
- **Self dev role:** when the server sets `auth.selfDev`, users can add or remove their own `dev` role with `PATCH /user`.
- **External accounts:** users can log in with OpenID Connect providers (for example Google). These users have no local password and cannot set one themselves. The new `GET /user/identity` and `GET /user/{userId}/identity` APIs (through coremgr) list the bindings.

The profile dialog also has two bugs, which matter more now that every user may need it:
- **403 for most users:** it saves with the admin-only `PATCH /coremgr/api/v1/user/{userId}`, so normal and dev users get 403.
- **Info is erased:** it fills Info from `tokeninfo`, which has no `info`, and then saves `info: {}`, which erases the user's info.

## What Changes

- **Profile dialog (shell)**:
  - **Fix**: Load the profile with `GET /coremgr/api/v1/user` and save it with `PATCH /coremgr/api/v1/user`, the self routes. Info then shows and keeps the stored value.
  - **Developer toggle**:
    - It is shown only when `window.config.auth.selfDev` is `true`; the default is hidden.
    - The complete `roles` with the new `dev` value are sent only when the toggle was changed: core rejects any `roles` with 403 when `auth.selfDev` is off.
    - After saving, the user and roles are refreshed, so the dev-only menus (for example Client) appear or disappear at once. A user who loses the role on a dev-only page is sent home.
  - **External accounts**: the bindings (provider, email, bound time) are listed read-only. When there are any, the Password field is hidden with a note that the account logs in through the provider.
  - **Errors**: shown like the rest of the GUI: a dialog with the localized error code and the server message. A clearer message is added for the two 403 cases: "the server does not allow changing the developer role" and "accounts of external providers cannot set passwords". The buttons and messages are localized; Cancel, OK and the failure message are hard-coded English today.
- **User edit dialog (mfe-core, admin and manager)**: for a user bound to external accounts, a note next to the Password field says the account was created with an external account (provider). The field stays, because setting a password is the rescue path after a provider is removed.
- **Shared**: move `describeApiError()`/`showApiError()` from mfe-core to `@sylvia-iot/shared`, so the shell shows API errors the same way. mfe-core keeps re-exporting them.
- **Runtime configuration**: the default `config.js` gets `selfDev: false` in `auth`, with a comment. The deployment repo seds it to `true` for the demo, together with the server's `auth.selfDev`.
- **Dependencies**: upgrade to the latest stable versions: `pinia` 4.1.1, `vue-i18n` 11.5.2, `vue-router` 5.7.3. CI actions, Node 26 and `nginx:1.30.9-alpine-slim` are already current; they are re-checked at implementation time.
- **Version**: 0.1.4 → 0.1.5. The external plugin interface is unchanged, so sylvia-iot-mfe-examples is not affected.

No GUI change is needed for sign-up and the "Log in with ..." buttons: they are pages of the auth server. Accounts created through OIDC are listed like any other user.

## Capabilities

### New Capabilities

_(none)_

### Modified Capabilities

- `shell`:
  - Authentication Integration: profile dialog uses the self routes; Developer toggle; external account bindings; error display.
  - Runtime Configuration: the `auth.selfDev` flag.
- `core`: User Management Page: the external account note in the edit dialog.
- `dependencies`: new minimum versions of `pinia`, `vue-router` and `vue-i18n`.

## Impact

- **Code**:
  - `packages/shell`:
    - the profile dialog (moved out of `src/layouts/MainLayout.vue` into a component);
    - `public/js/config.js`;
    - i18n;
    - unit tests;
    - `e2e/profile.spec.js`.
  - `packages/shared`: API error helpers.
  - `packages/mfe-core`:
    - `src/pages/UserPage.vue`;
    - `src/api/index.js`;
    - `src/utils/notify.js` (re-export);
    - i18n.
  - `package.json` files and `package-lock.json`.
  - `CHANGELOG.md`.
- **APIs** (coremgr): `GET`/`PATCH /api/v1/user`, `GET /api/v1/user/identity`, `GET /api/v1/user/{userId}/identity`.
- **Compatibility**:
  - With core 0.6.0, the identity APIs do not exist. The GUI treats a failed identity request as "no bindings", so the profile still works.
  - The Developer toggle stays hidden unless the flag is set.
- **Deployment**: the demo enables `auth.selfDev` on the server and the GUI flag. The core session makes this change at the release, after asking the user.
- **CI**: E2E runs against the latest released core. The new E2E needs core 0.6.1 with `auth.selfDev` on (the first-stage deployment release); until then it runs locally.
