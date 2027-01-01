# Proposal

## Why

The release SBOM of 0.1.6 has no package checksums: none of the 121 CycloneDX components has a hash, and none of the SPDX packages has a checksum.

- `cyclonedx-npm` takes each package's `integrity` from `npm ls --long`.
- `npm ls` reads the integrity from `node_modules/.package-lock.json`, but only while that file is newer than everything in `node_modules`.
- `release.yaml` generates the SBOM after the build. The Vite build creates `node_modules/.vite`, so npm no longer uses that file and reads each package's own `package.json`, which has no integrity.
- The local test of 0.1.6 generated the SBOM before building, so it did not show this. mfe-examples 0.1.3 generates its SBOMs before the build, and its release has a hash for every package.

The `release-artifacts` spec requires the SPDX file to keep the checksums given in the CycloneDX file, but does not require the CycloneDX file to have them. So 0.1.6 met the letter of the spec, but not its intent.

The release also runs the tool with `npx cyclonedx-npm`. If the local binary were missing, npx would download the unscoped npm package `cyclonedx-npm`, which is not the CycloneDX tool. Today it is a placeholder against dependency confusion. In the same way, the E2E jobs run `npx -y serve`, which downloads the latest `serve` package on every run, unpinned.

Dependencies also have new releases:
- runtime: patch and minor releases of `vue` and `vue-i18n`;
- development: fixes for the glob and minimatch advisories (GHSA-w4g8-mp59-hhc3, GHSA-p9q2-3w37-w9wr).

## What Changes

- **Release SBOM** (`release.yaml`):
  - Generate the CycloneDX SBOM right after `npm ci`, before the build. The SPDX conversion stays in the "Generate SBOM" step.
  - Run the tool as `./node_modules/.bin/cyclonedx-npm`, so that a missing binary fails the job instead of downloading a package.
  - File names and contents stay the same, plus a SHA-512 hash for each package from the npm registry.
- **CI** (`build-test.yaml`):
  - Serve the SPA for the E2E tests with `python3 -m http.server` (on the runner already), instead of downloading `serve` with `npx -y`.
  - Download the coverage badge tool with `curl -fsSLO` instead of `curl -kLO`, which skips TLS certificate checks.
  - The actions, Node 26, `GHR_VER`, `TRIVY_VER` and `LCOV_BADGE_VER` are already the latest releases; apply re-checks them.
- **Docker image**: `nginx:1.30.9-alpine-slim` is still the latest stable image, and the `apk upgrade` from 0.1.6 stays. The daily audit of the 0.1.6 image passes. apply re-checks this.
- **Dependencies** (state on 2027-01-01; apply re-checks it):
  - runtime: `vue` ^3.5.48 → ^3.5.49, `vue-i18n` ^11.6.0 → ^11.7.3 (root and shell);
  - development: lock file update, which fixes glob and minimatch.
- **Remaining development advisories**: `html-minifier-terser` 7.2.0, used by `@quasar/app-vite` to minify `index.html` at build time, has 8 advisories published on 2026-12-30 (1 high). No version has a fix, including the latest (8.0.0), and `@quasar/app-vite` 3.11.0 is the latest release. It only processes the repository's own `index.html` at build time and is not shipped, so it is accepted and recorded in the CHANGELOG. The `dependencies` spec requires `npm audit` of all dependencies to report 0, so it gets an exception for this case (development-only, no fixed version, recorded).
- **Version**: 0.1.6 → 0.1.7. The external plugin interface does not change, so sylvia-iot-mfe-examples is not affected.
- **CHANGELOG**: the SBOM fix, the CI changes and the dependency upgrades.

## Capabilities

### New Capabilities

_(none)_

### Modified Capabilities

- `release-artifacts`: the CycloneDX SBOM SHALL give the download location and checksum of each package from the npm registry ("Software bill of materials").
- `dependencies`: new minimum version of `vue-i18n` in "Runtime dependencies at stable major versions".
- `dependencies`: "No known vulnerabilities in installed dependencies" allows advisories in development-only packages that have no fixed version, when the CHANGELOG records them. `npm audit --omit=dev` must still report 0.

## Impact

- **Files**:
  - `.github/workflows/release.yaml` and `.github/workflows/build-test.yaml`;
  - the `package.json` files and `package-lock.json`;
  - `CHANGELOG.md`.
- **Release SBOM**: same files and packages, with hashes and checksums.
- **Compatibility**: no change to the GUI's behavior, its configuration or the external plugin interface.
