# Design

## Context

See proposal.md (Why) for the core 0.6 API changes.

`packages/mfe-core/src/pages/ClientPage.vue` already has:
- a secret dialog that is masked by default and has a visibility toggle;
- a `regenerateSecret()` function.

Both read `res.data.data.secret`. That field has never existed: core 0.5 returned only `clientId` from POST and `204` from PATCH, so neither dialog ever opened. In practice, the detail dialog was the only place to read a secret.

`UnitInvitationsDialog.vue` (core 0.5 work) already has a one-time result dialog: `persistent`, a warning banner, read-only fields with copy icons, and a Close button. Its E2E tests use `data-testid`.

`mfe-core` has no unit tests; its behavior is covered by the Playwright E2E specs in `packages/shell/e2e/`.

## Goals / Non-Goals

**Goals:**
- No client secret can be lost silently: when the server returns a secret, the user sees it and is told to copy it.
- An accidental click cannot destroy a working secret: regeneration needs confirmation.

**Non-Goals:**
- Compatibility with core 0.5. GUI 0.1.3 stays the version for core 0.5.
- Downloading the secret as a file, or showing it again later (core cannot).
- Changes to the CSV export: core renames the column, and the GUI downloads the CSV unchanged.

## Decisions

1. **A separate `ClientSecretDialog.vue` component in `packages/mfe-core/src/components/`.** It replaces the inline secret dialog of `ClientPage.vue`.
   - Props: `modelValue`, `clientId`, `secret`.
   - It copies the look of the invitation result dialog: `persistent`, a `bg-warning` banner, read-only `q-input` fields with copy icons, and a Close button.
   - A separate component keeps `ClientPage.vue` (already ~500 lines) from growing, and both create and regenerate use it.
   - *Alternative:* keep the dialog inline. Rejected: create and regenerate would share page state for the secret, which makes clearing it harder to get right.

2. **Show the secret in plain text, without a mask toggle.**
   - The dialog exists only so that the user copies the value. Some users copy by selecting the text, which a mask prevents.
   - The secret is visible only until the user closes the dialog.
   - *Alternative:* masked by default, like the old dialog. Rejected: it adds a click to every use and protects only against shoulder surfing for a few seconds.

3. **`persistent` dialog without Escape or backdrop close.**
   - Closing the dialog by mistake loses the secret forever.
   - The Close button is the only way out. It clears the secret (`secret` is set back to `''` in the page) so that it does not stay in memory or in Vue devtools.

4. **Confirm before regenerating, and keep the edit dialog open.**
   - Use `$q.dialog({ cancel: true, persistent: true })` with a warning that the current secret stops working immediately.
   - The edit dialog stays open under the secret dialog. Quasar stacks dialogs, so the user's unsaved edits survive.
   - Today the page closes the edit dialog after a regeneration and loses those edits.
   - The list refreshes after a successful regeneration, because `modifiedAt` changes.

5. **Read only `credentials` for the type.**
   - Use `row.credentials === true`, with no fallback to `clientSecret`; see Non-Goals.
   - The CSV export and the API responses of core 0.6 no longer have `clientSecret`.

6. **A missing `clientSecret` in a successful response is reported, not ignored.**
   - Case: `credentials` was requested (or `regenSecret` was sent) and the response has no `clientSecret`. This happens, for example, when the GUI runs against core 0.5.
   - The page shows a warning notification that the server did not return a secret.
   - The success notification and the list refresh still happen.
   - This keeps the failure visible instead of looking like a success.

7. **E2E proves that the displayed secret is the real one.**
   - `client.spec.js` creates a private client and reads the secret from the dialog.
   - It then calls `POST /auth/oauth2/token` with `grant_type=client_credentials` and HTTP Basic credentials, through Playwright's `request`, and expects `200`.
   - After a regeneration, the old secret gets an error and the new one works.
   - Two checks stay at the API level, because that is the only way to see what the server returns: that the list shows Private, and that the detail has no secret.
   - The spec removes its clients in `afterAll`.
   - It no longer depends on the seeded `private` client, which the core 0.6 deployment seeds remove.

8. **Dependencies.**
   - Run `npm update`, and raise the declared ranges to the installed versions:
     - `vue-router` `^5.7.1`, `vue-i18n` `^11.5.1`, `@noble/hashes` `^2.5.0`;
     - dev tools: `@playwright/test`, `eslint`, `jsdom`.
   - Dockerfile: `nginx:1.30.8-alpine-slim` → `nginx:1.30.9-alpine-slim`, the stable branch.
   - CI actions are already at their latest major versions.
   - npm 11.21 blocks install scripts by default (`esbuild` postinstall). The task checks that the build still works without the script before deciding whether to approve it in `package.json`.

## Risks / Trade-offs

- [A user closes the dialog before copying] → The warning banner and the Close-only dialog make this deliberate. The secret can always be regenerated.
- [The CI E2E runs against the latest core release (0.5.x until 0.6 is released), so the client tests fail on CI until then] → Run E2E locally against core 0.6 built from `~/rust/sylvia-iot-core`. Open the PR, or at least merge it, after core 0.6 and the deployment seeds are released.
- [`copyToClipboard` needs `navigator.clipboard` or `execCommand`; on plain HTTP with a LAN IP, only `execCommand` works] → Quasar's helper already falls back to it. The plain-text field still allows a manual copy.
- [GUI 0.1.3 users on core 0.6 cannot see new secrets] → The CHANGELOG notes that core 0.6 requires GUI 0.1.4.

## Migration Plan

1. Release core 0.6 and update the deployment repo; this happens outside this repo.
2. Merge this change, tag v0.1.4, and bump `SYLVIA_IOT_GUI_VERSION` in the deployment repo.
3. Rollback: GUI 0.1.3 together with core 0.5.x.
