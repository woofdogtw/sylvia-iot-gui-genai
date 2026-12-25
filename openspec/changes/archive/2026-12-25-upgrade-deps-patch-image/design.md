# Design

## Context

See proposal.md (Why) for the failing audit.

**Current state:**
- The `Dockerfile` copies `packages/shell/dist/spa` into `nginx:1.30.9-alpine-slim`; nothing else is installed.
- `release.yaml` builds and pushes `ghcr.io/woofdogtw/sylvia-iot-gui:<version>` for every tag.
- The daily audit scans the image of the latest release:
  - `trivy image --scanners vuln --pkg-types os --ignore-unfixed --exit-code 1`;
  - `npm audit --omit=dev --package-lock-only` for the lock file.
- `release.yaml` installs Syft with `curl … /syft/main/install.sh | sh` and runs `syft .` on the checkout after `npm ci` and the build, for `sbom/sylvia-iot-gui-spdx.json` and `sbom/sylvia-iot-gui-cyclonedx.json`.
- On 2026-12-25 the nginx image tags (`1.30.9-alpine-slim`, `stable-alpine-slim`, `1.31.11-alpine-slim`) all date from 2026-12-12, so changing the tag does not help.

## Goals / Non-Goals

**Goals:**
- The v0.1.6 image passes the daily audit.
- Later releases keep picking up Alpine fixes without waiting for nginx to rebuild its image.

**Non-Goals:**
- Rebuilding or replacing the 0.1.5 image. Only the latest release is audited, and the deployment moves to 0.1.6.
- Moving to nginx mainline (1.31) or to another base image.
- Changing the audit workflow. It audits the lock file with `npm audit`, not the SBOM.
- An SBOM of the Docker image. Core publishes none either; the daily trivy scan covers the Alpine packages.

## Decisions

1. **`RUN apk upgrade --no-cache` in the `Dockerfile`.**
   - It upgrades the packages of the base image to the fixed versions in the Alpine repository at build time. `--no-cache` leaves no index in the image.
   - A test image built this way on 2026-12-25 had 0 advisories with the audit's trivy options, still ran nginx 1.30.9, and started normally.
   - *Alternative:* wait for nginx to rebuild its image. Rejected: the date is unknown, and the audit fails every day until then.
   - *Alternative:* pin each fixed package version. Rejected: the pins would need updating for every new advisory.

2. **Upgrade the npm dependencies within the current majors.**
   - Run `npm update`, and raise the declared ranges to the installed versions, so that a fresh install cannot resolve the older ones.
   - No major version is available for the runtime dependencies.

3. **CycloneDX with `@cyclonedx/cyclonedx-npm`, pinned as a development dependency.**
   - Release step: `npx cyclonedx-npm --omit dev --spec-version 1.6 --output-file …`, after `npm ci`. It reads the installed tree through `npm ls`.
   - CycloneDX 1.6 matches core (`CYCLONEDX_SPEC`).
   - As a development dependency, `package-lock.json` pins its version and integrity, and `npm audit` checks it. The release does not download a tool at run time.
   - **What `--omit dev` keeps:**
     - npm's own runtime tree, the same scope as `npm audit --omit=dev`. Every runtime package and the six workspace packages are in it.
     - Also `vite`, `esbuild`, `rolldown` and `sass-embedded`: `vue-router` 5 depends on `unplugin`, which has an optional peer dependency on `vite`, and npm counts an installed optional peer as a runtime package.
     - This errs on the side of listing too much; nothing that ships is missing.
   - *Alternative:* `npm sbom`. Rejected: with `--omit=dev` in this workspace layout it lists 41 packages and misses `vue`, `quasar`, `pinia`, `vue-router` and `@noble/hashes`.
   - *Alternative:* keep Syft, pinned. Rejected: it scans files rather than the npm tree. It lists non-package entries, and 95 optional packages that the lock file names but that are not installed (for example the `@esbuild/*` binaries of other platforms). It records dependencies for only 88 of 281 components.

4. **SPDX with a repository script: `.github/workflows/files/sbom/cdx2spdx.py`.**
   - Python standard library only, run with `python3 -I`. It reads the CycloneDX JSON and writes SPDX 2.3 JSON, so both formats list the same packages.
   - **Mapping:**
     - name with the scope (`group/name`), version and package URL;
     - download location and SHA-512 checksum from the `distribution` reference (the npm `resolved` and `integrity`);
     - homepage from `website`, originator from `author`, description and declared license;
     - the root component is `APPLICATION`, the others `LIBRARY`;
     - `DESCRIBES` for the root, and `DEPENDS_ON` from the CycloneDX `dependencies`.
   - **SPDX IDs:** made from the CycloneDX `bom-ref` with every character outside `[A-Za-z0-9.-]` replaced by `-`.
   - **Reproducible:** the document namespace contains a digest of the input, so the same input gives the same output.
   - A prototype on the 0.1.5 lock file:
     - it passed the SPDX 2.3 JSON schema;
     - it kept the download location, checksum and license of all 147 registry packages;
     - it wrote 259 `DEPENDS_ON` relationships;
     - two runs gave identical output.
   - *Alternative:* `syft convert`. Rejected: its output is valid, but it drops the download locations, checksums, homepages, originators and descriptions (core found the same), and it marks `convert` as experimental.
   - *Alternative:* `cyclonedx-cli convert`. Rejected: invalid SPDX IDs (`@` and `|`), no relationships and no `creators`, so the schema check fails. It also needs ICU or .NET's invariant mode.

5. **Verification.**
   - Unit tests, lint and the build cover the dependency upgrades. The core and data E2E suites against the current core deployment cover quasar 2.37 and vue-i18n 11.6.
   - The SBOM commands of `release.yaml` are run locally:
     - both files are checked against the release-artifacts spec, and the SPDX file against the SPDX 2.3 JSON schema;
     - a second run must give identical SPDX output.
   - The image is built locally from the new `Dockerfile`:
     - trivy runs with the audit's options;
     - the container serves `index.html` and the SPA files.

## Risks / Trade-offs

- [`apk upgrade` could upgrade a package in a way that breaks nginx] → The upgrade stays within the Alpine release of the base image (3.24), which only ships fixes. The local image is started and serves the SPA before the release.
- [The SPDX script is code to maintain] → It is short, uses no dependencies, and is checked by the schema validation in apply. If npm or the CycloneDX tools get a working SPDX output for workspaces, it can be replaced.
- [The SBOM lists build tools that `vue-router` pulls in through an optional peer] → The same as `npm audit --omit=dev`. A smaller list would need a custom filter that could drop shipped code.
- [Builds are not reproducible: the same commit can produce images with different package versions] → Accepted. The release image is built once per tag, and picking up fixes is the purpose of the change.
- [A new Alpine advisory makes the audit fail again after 0.1.6] → Intended: the audit then reports that a rebuild is needed. A release with no code change picks up the fix.

## Migration Plan

1. Merge and tag v0.1.6. The release workflow builds and pushes the image.
2. The next daily audit (or a manual run) checks v0.1.6 and passes.
3. Tell the core session, so that the deployment moves to GUI 0.1.6.
4. Rollback: the 0.1.5 image and release stay available.
