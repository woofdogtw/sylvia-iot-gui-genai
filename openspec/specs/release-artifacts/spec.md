# release-artifacts Specification

## Purpose

Defines the files that each GUI release publishes besides the SPA archive, so that deployments and security tools can rely on their names, formats and contents.

## Requirements

### Requirement: Software bill of materials

Each GitHub release SHALL publish `sbom.tar.xz`, which contains the software bill of materials of the release in CycloneDX and SPDX formats.

#### Scenario: SBOM files and formats

- **WHEN** a release is published for a version tag
- **THEN** `sbom.tar.xz` SHALL contain `sbom/sylvia-iot-gui-cyclonedx.json` (CycloneDX JSON) and `sbom/sylvia-iot-gui-spdx.json` (SPDX 2.3 JSON)
- **AND** `SHA256SUMS` of the release SHALL include `sbom.tar.xz`

#### Scenario: SBOM contents

- **WHEN** the SBOMs of a release are inspected
- **THEN** they SHALL list the npm packages of the release's lock file that are not development-only, with their versions and package URLs
- **AND** they SHALL include the workspace packages (`@sylvia-iot/shell`, `@sylvia-iot/shared` and the built-in plugins)
- **AND** they SHALL NOT list development-only packages (for example test, lint and E2E tools), nor files that are not packages (for example CI workflow files)
- **AND** the CycloneDX SBOM SHALL record the dependencies between the packages
- **AND** for each package from the npm registry, the CycloneDX SBOM SHALL give the download location and the SHA-512 checksum of the package from the lock file

#### Scenario: Valid SPDX document

- **WHEN** the SPDX SBOM is validated against the SPDX 2.3 JSON schema
- **THEN** it SHALL be valid
- **AND** its document name SHALL be `sylvia-iot-gui-<version>`, and it SHALL describe the `sylvia-iot-gui` package
- **AND** it SHALL list the same packages as the CycloneDX SBOM, with their package names including the scope (for example `@noble/hashes`)
- **AND** for each package from the npm registry it SHALL keep the download location, the checksum and the declared license given in the CycloneDX SBOM
- **AND** it SHALL record the dependencies between the packages
