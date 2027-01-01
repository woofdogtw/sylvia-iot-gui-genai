## MODIFIED Requirements

### Requirement: Runtime dependencies at stable major versions
The shell application SHALL use the latest stable major versions of its core runtime dependencies at the time of the upgrade. All existing user-facing behaviors (authentication, routing, i18n, plugin loading) SHALL remain unchanged after the upgrade, except for the changes described in other capabilities.

#### Scenario: Declared dependency versions
- **WHEN** the workspace `package.json` files are inspected
- **THEN** the shell SHALL depend on pinia `^4.1.1`, vue-router `^5.7.7`, vue-i18n `^11.7.3`, quasar `^2.37.0`, `@quasar/extras` `^2.1.0` and the build tool `@quasar/app-vite` `^3.11.0` (Vite 8 with Rolldown)
- **AND** the SHA-256 fallback for PKCE SHALL use `@noble/hashes` (latest stable)
- **AND** the minimum Node.js version (`engines.node`) SHALL be `>= 24.15.0`

#### Scenario: Application loads with upgraded dependencies
- **WHEN** the shell SPA is built and served
- **THEN** the application SHALL initialize successfully with no console errors from pinia, vue-router, or vue-i18n

#### Scenario: Locale switching works after vue-i18n upgrade
- **WHEN** the user changes the language in Settings
- **THEN** the UI SHALL immediately switch to the selected language with no errors

#### Scenario: Route navigation works after vue-router upgrade
- **WHEN** the user navigates between pages (Home, About, Settings, plugin pages)
- **THEN** all routes SHALL resolve correctly and auth guards SHALL enforce login as before

#### Scenario: Plugin registration works after pinia upgrade
- **WHEN** the shell boots and registers built-in and external plugins
- **THEN** all plugins SHALL appear in the sidebar menu under their respective categories

### Requirement: No known vulnerabilities in installed dependencies
`npm audit` SHALL report no known vulnerabilities after `npm ci`, except advisories in development-only packages for which no fixed version exists. When an upstream package pins a vulnerable version of a dependency that it only uses in code the project never runs, an `overrides` entry in the root `package.json` MAY force the fixed version, as long as lint, unit tests and the build still pass.

#### Scenario: Audit after install
- **WHEN** `npm ci` and then `npm audit` are run at the repository root
- **THEN** `npm audit` SHALL report 0 vulnerabilities, or only advisories in development-only packages that have no fixed version
- **AND** the CHANGELOG section of the release SHALL list each of those packages, its advisories and why it does not affect the release files
- **AND** each of them SHALL be checked again at the next dependency upgrade

#### Scenario: Audit of runtime dependencies
- **WHEN** `npm ci` and then `npm audit --omit=dev` are run at the repository root
- **THEN** `npm audit` SHALL report 0 vulnerabilities, without exceptions
