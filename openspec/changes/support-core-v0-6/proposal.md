# Proposal

## Why

Sylvia-IoT core 0.6 shows a client secret only once and stores only its hash:
- `POST /client` returns the secret of a private client.
- `PATCH /client/{clientId}` with `regenSecret` returns `200 { data: { clientSecret } }` instead of 204.
- `GET /client/{clientId}` and `GET /client/list` return `credentials: boolean` instead of `clientSecret`.

The Client page still works the core 0.5 way. It reads the secret from the detail dialog, decides Public/Private and whether to show "Regenerate Secret" from `clientSecret`, and reads the wrong field (`data.secret`) from the create and regenerate responses. Against core 0.6, every client shows as Public, the secret is never shown, and a new private client's secret is lost for good.

## What Changes

- **BREAKING (requires core 0.6)** The Client page reads `credentials` instead of `clientSecret` for:
  - the Type column and the Type field of the detail dialog;
  - whether the edit dialog offers "Regenerate Secret".
- After a private client is created, or its secret is regenerated, a dialog shows the secret from the response:
  - The secret is shown in plain text, with a copy button.
  - A warning says the secret is shown only once and cannot be retrieved later; if it is lost, it must be regenerated.
  - The dialog only closes through its Close button: backdrop clicks and Escape do not close it.
  - This follows the one-time invitation code dialog from core 0.5.
- "Regenerate Secret" asks for confirmation first, because the old secret stops working immediately.
- The detail dialog no longer shows a client secret (core 0.6 does not return it).
- The client CSV export needs no GUI change: core now names the column `credentials` instead of `clientSecret`.
- **E2E**: the client tests no longer rely on the seeded `private` client, which the core 0.6 deployment seeds remove. The tests create a private client and check the secret dialog and regeneration. They also check that the shown secret really works, with a `client_credentials` token request.
- **Dependencies**: upgrade to the latest stable versions. All are minor or patch updates:
  - `@noble/hashes` 2.4 → 2.5
  - `@playwright/test` 1.65 → 1.66
  - `eslint` 10.16 → 10.17
  - `jsdom` 31.0 → 31.3
  - `vue-i18n` 11.4 → 11.5
  - `vue-router` 5.6 → 5.7
  - CI actions and Docker base images are checked and updated as well.
- **Version**: 0.1.3 → 0.1.4. The external plugin interface is unchanged, so sylvia-iot-mfe-examples is not affected.

## Capabilities

### New Capabilities

_(none)_

### Modified Capabilities

- `core`:
  - Client Management Page: the type comes from `credentials`; secrets are shown once after create and regenerate; regenerate needs confirmation.
  - CRUD dialog conventions: the client detail no longer shows a secret.
- `dependencies`: new minimum versions of `vue-router` and `vue-i18n`.

## Impact

- **Code**:
  - `packages/mfe-core`:
    - `src/pages/ClientPage.vue`;
    - a new one-time secret dialog component (or an inline dialog);
    - `src/i18n/en-US.js` and `zh-TW.js`.
  - `packages/shell/e2e/client.spec.js`.
  - `package.json` files and `package-lock.json`.
  - `CHANGELOG.md`, and the CI workflow and Dockerfile if a newer version is available.
- **APIs**: coremgr `POST /client`, `PATCH /client/{clientId}`, `GET /client/list`, `GET /client/{clientId}` (core 0.6 response shapes).
- **Compatibility**:
  - GUI 0.1.4 requires core 0.6.
  - Against core 0.5, private clients show as Public and their secret cannot be viewed in the GUI anymore. Use GUI 0.1.3 with core 0.5.
  - GUI 0.1.3 against core 0.6 shows every client as Public and never shows a new secret.
- **CI**: the E2E jobs start the latest core release through the deployment repo. The client E2E tests pass only after core 0.6 is released and the deployment repo is updated. Until then, E2E runs locally against core 0.6 built from source.
