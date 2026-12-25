# Tasks

## 1. Dependencies and CI

- [x] 1.1 Run `npm update` and raise the declared ranges to the installed versions:
  - runtime: `quasar` `^2.37.0`, `vue` `^3.5.48`, `vue-i18n` `^11.6.0` (root and shell), `vue-router` `^5.7.7`, `axios` `^1.23.0`, `@noble/hashes` `^2.5.1`;
  - development: `@quasar/app-vite` `^3.11.0`, `@vitejs/plugin-vue` `^6.1.2`, `@playwright/test` `^1.66.1`, `eslint-plugin-vue` `^10.14.0`;
  - plus any newer release found at this time.

  Verify: `npm outdated` lists nothing, and `npm audit` and `npm audit --omit=dev` report 0 vulnerabilities.
- [x] 1.2 Re-check the CI actions, `GHR_VER`, `TRIVY_VER`, the Node version and the nginx stable image, and update the workflows if anything is newer. Verify: the versions match the latest releases.
- [x] 1.3 Run lint, the unit tests and the build. Verify: all pass, and `dist/spa` contains the import map and `csv-download-sw.js`.

## 2. Docker Image

- [x] 2.1 Add `RUN apk upgrade --no-cache` to the `Dockerfile` after `FROM` (design decision 1), with a comment explaining it. Verify:
  - a local image built from `dist/spa` has 0 advisories with `trivy image --scanners vuln --pkg-types os --ignore-unfixed --exit-code 1`;
  - it reports nginx 1.30.9;
  - a container serves `index.html` and `js/config.js`.

  Remove the image and the container afterwards.

## 3. Release SBOM

- [x] 3.1 Add `@cyclonedx/cyclonedx-npm` (latest release, 7.0.1 on 2026-12-25) to the root `devDependencies`, and add `.github/workflows/files/sbom/cdx2spdx.py` (design decision 4). Verify:
  - `npm audit` reports 0 vulnerabilities;
  - the script has a short usage message and uses only the standard library.
- [x] 3.2 Replace the Syft step of `release.yaml`:
  - CycloneDX: `npx cyclonedx-npm --omit dev --spec-version 1.6`;
  - SPDX: `python3 -I .github/workflows/files/sbom/cdx2spdx.py` with the name and version;
  - the same file names in `sbom.tar.xz`.

  Verify, by running the step's commands locally:
  - both files meet the release-artifacts spec: every runtime package and workspace, no test, lint or E2E tools, and no workflow files;
  - the SPDX file passes the SPDX 2.3 JSON schema and keeps the download location, checksum and license of the registry packages;
  - a second run gives identical SPDX output.

## 4. Version and Documentation

- [x] 4.1 Bump the version to `0.1.6` in `package.json` (root), `packages/shell`, `packages/shared` and `packages/mfe-example`, and add a `0.1.6` section to `CHANGELOG.md`:
  - the image fix;
  - the SBOM tools;
  - the daily audit;
  - the dependency upgrades.

  Verify: `npm install` changes only the version fields in the lockfile.

## 5. Verification

- [x] 5.1 Ask the user before using the local ports and containers. Then start the current deployment (core 0.6.1) with the deployment scripts, and run the core E2E suites (Chromium and Firefox) and the data suite. Verify: all pass. Afterwards, stop the services and remove the `sylvia-*` containers.

## Workflow follow-up

- User review of the implementation, then commit-2 (ask first).
- Archive the change, then commit-3 (ask first).
- The user pushes, PR, merge, tag v0.1.6. Then run the audit workflow manually and check that it passes, and tell the core session, so that the deployment moves to GUI 0.1.6.
