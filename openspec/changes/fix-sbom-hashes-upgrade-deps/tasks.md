# Tasks

## 1. Dependencies

- [ ] 1.1 Run `npm update` and raise the declared ranges to the installed versions: `vue` `^3.5.49`, `vue-i18n` `^11.7.3` (root and shell), plus any newer release found at this time. Verify:
  - `npm outdated` lists nothing;
  - `npm audit --omit=dev` reports 0 vulnerabilities;
  - `npm audit` reports only the `html-minifier-terser` advisories (design decision 4).
- [ ] 1.2 Run lint, the unit tests and the build. Verify: all pass, and `dist/spa` contains the import map and `csv-download-sw.js`.

## 2. CI and Docker

- [ ] 2.1 Re-check the CI actions, `GHR_VER`, `TRIVY_VER`, `LCOV_BADGE_VER`, the Node version and the nginx stable image, and update them if anything is newer. Verify: the versions match the latest releases.
- [ ] 2.2 `build-test.yaml`: in the three E2E jobs, replace `npx -y serve packages/shell/dist/spa -l 9000 &` with `python3 -m http.server 9000 --directory packages/shell/dist/spa &`; download `lcov_badge_generator` with `curl -fsSLO` (design decision 3). Verify: the E2E suites pass locally against the SPA served by `http.server`, and in the pull-request CI.
- [ ] 2.3 If the nginx image or the Alpine packages changed, build a local image and check it with the audit's trivy options. Verify: 0 advisories; remove the image afterwards.

## 3. Release SBOM

- [ ] 3.1 `release.yaml`: add a "Generate CycloneDX SBOM" step right after `npm ci` that runs `./node_modules/.bin/cyclonedx-npm --omit dev --spec-version 1.6 --output-reproducible`, with a comment on the order (design decision 1). Keep the SPDX conversion and the archive in "Generate SBOM". Verify, by running the release steps locally in their order (`npm ci`, the SBOM step, the build, the conversion):
  - every CycloneDX component from the npm registry has a SHA-512 hash, and every such SPDX package has a checksum;
  - the package sets are the same as in the 0.1.6 SBOM, apart from the upgraded versions;
  - the SPDX file passes the SPDX 2.3 JSON schema;
  - a second run gives identical files.

## 4. Version and Documentation

- [ ] 4.1 Bump the version to `0.1.7` in `package.json` (root), `packages/shell`, `packages/shared` and `packages/mfe-example`, and add a `0.1.7` section to `CHANGELOG.md`:
  - the SBOM checksums;
  - the CI changes;
  - the dependency upgrades;
  - the `html-minifier-terser` advisories that remain in the development dependencies.

  Verify: `npm install` changes only the version fields in the lockfile.

## Workflow follow-up

- User review of the implementation, then commit-2 (ask first).
- Archive the change, then commit-3 (ask first).
- The user pushes, PR, merge, tag v0.1.7. Then download `sbom.tar.xz` of the release and check the hashes, and run the audit workflow manually.
