# Tasks

## 1. Dependencies and Build

- [x] 1.1 Run `npm update`. Raise the declared ranges to the installed versions: `vue-router` `^5.7.1`, `vue-i18n` `^11.5.1` (root and shell), `@noble/hashes` `^2.5.0`, `@playwright/test`, `eslint`, `jsdom`. Verify: `npm outdated` lists nothing and `npm audit` reports 0 vulnerabilities.
- [x] 1.2 Check the `esbuild` install script that npm 11.21 blocks. Verify: `npm run build` succeeds after a clean `npm ci`. If it does not, approve the script and record the reason in the CHANGELOG.
- [x] 1.3 `Dockerfile`: `nginx:1.30.8-alpine-slim` → `nginx:1.30.9-alpine-slim`. Verify: `docker build` succeeds and the image serves `index.html`.
- [x] 1.4 Run lint, unit tests (shell, mfe-router) and the build. Verify: all pass, and `dist/spa` still contains the import map and `csv-download-sw.js`.

## 2. One-Time Client Secret (core)

- [x] 2.1 Add `packages/mfe-core/src/components/ClientSecretDialog.vue` (design decisions 1–3):
  - a persistent dialog with no Escape close;
  - a warning banner;
  - read-only client ID and secret fields with copy icons;
  - a Close button that emits `update:modelValue`;
  - `data-testid` on the dialog, secret field and Close button.

  Verify: lint passes.
- [x] 2.2 `ClientPage.vue`, create:
  - Read `res.data.data.clientSecret` and open `ClientSecretDialog` with the new client ID.
  - When a secret was requested but none was returned, show a warning notification (design decision 6).
  - Remove the old inline secret dialog and its state.

  Verify: covered by the E2E test in 2.6.
- [x] 2.3 `ClientPage.vue`, regenerate:
  - Show a confirmation dialog first.
  - On OK, send `PATCH` with `regenSecret: true`, open `ClientSecretDialog` with `clientSecret`, and keep the edit dialog open.
  - Refresh the list.
  - Cancel sends nothing.

  Verify: covered by the E2E test in 2.6.
- [x] 2.4 `ClientPage.vue`, type:
  - The Type column, the detail Type field and the "Regenerate Secret" button use `credentials === true`.
  - Remove the secret row and its visibility state from the detail dialog.

  Verify: covered by the E2E test in 2.6.
- [x] 2.5 i18n (`en-US`, `zh-TW`): add the secret-dialog title and warning, the regenerate confirmation, and the "no secret returned" warning; remove unused keys. Verify: no missing-key warnings in the browser console on the Client page in both languages.
- [x] 2.6 Rewrite `packages/shell/e2e/client.spec.js` so it no longer depends on the seeded `private` client. Cover:
  - Create a public client: no secret dialog.
  - Create a private client: the secret dialog shows the secret, Escape does not close it, and Close does. A `client_credentials` token request with the secret returns 200. The list shows Private. The detail has no secret.
  - Regenerate: cancelling keeps the old secret working. Confirming shows a new secret; the new secret gets 200 and the old one an error. The edit dialog is still open.
  - The current client has no delete button.
  - Delete the clients it created, also in `afterAll`.

  Verify: passes against core 0.6 (task 3.2).

## 3. Version, Documentation and Verification

- [x] 3.1 Bump the version to `0.1.4` in `package.json` (root), `packages/shell`, `packages/shared` and `packages/mfe-example`. Add a `0.1.4` section to `CHANGELOG.md` with:
  - first level: the topic; second level: the module, as in 0.1.3;
  - core 0.6 required;
  - the one-time secret dialog and the regenerate confirmation;
  - the dependency updates.

  Verify: `npm install` updates the lockfile versions with no other changes.
- [x] 3.2 Build core 0.6 from `~/rust/sylvia-iot-core` (uncommitted, still being verified) and start it with the deployment scripts. Ask the user first: port 1080 and the `sylvia-*` containers may be in use by the core session. Run the core E2E suites (Chromium and Firefox) and the data suite. Verify: all pass, including the new client tests.
- [x] 3.3 Manual check on the Client page over plain HTTP through the LAN IP: the copy icon copies the secret (the `execCommand` fallback). Verify: the pasted value equals the shown secret.

## Workflow follow-up

- User review of the implementation, then commit-2 (ask first).
- Archive the change, then commit-3 (ask first).
- Merge the PR after core 0.6 is released and the deployment seeds are updated. CI E2E uses the latest core release.
- After tagging v0.1.4, bump `SYLVIA_IOT_GUI_VERSION` in the deployment repo.
