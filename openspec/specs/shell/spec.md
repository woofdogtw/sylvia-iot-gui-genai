# shell Specification

## Purpose
TBD - created by archiving change add-shell-framework. Update Purpose after archive.

## Requirements

### Requirement: Main Layout Structure

The shell SHALL provide a responsive main layout with a title bar, navigation menu, and content area.

#### Scenario: Layout displays correctly on desktop

- **WHEN** user opens the application on a desktop browser
- **THEN** the layout SHALL display a title bar at the top
- **AND** a hamburger menu icon SHALL be visible in the title bar
- **AND** a content area SHALL occupy the remaining space
- **AND** user information or login button SHALL appear in the top-right corner

#### Scenario: Layout adapts to mobile devices

- **WHEN** user opens the application on a mobile device
- **THEN** the layout SHALL adapt to the smaller screen size
- **AND** the hamburger menu SHALL be accessible
- **AND** the content area SHALL be scrollable

### Requirement: Plugin System

The shell SHALL provide a plugin registry and loader for dynamically mounting and managing micro-frontend applications.

#### Scenario: Plugin registers successfully

- **WHEN** a micro-frontend plugin is loaded
- **THEN** the shell SHALL accept plugin registration with id, name, category, routes, and menuItems
- **AND** the plugin SHALL be added to the plugin registry
- **AND** the plugin routes SHALL be registered with Vue Router

#### Scenario: Plugin menu items appear in navigation

- **WHEN** a plugin registers with category 'core' and provides menuItems
- **THEN** the menu items SHALL appear under the 'Core' expandable section in the hamburger menu
- **AND** clicking a menu item SHALL navigate to the plugin's route

#### Scenario: Role-based menu item filtering

- **WHEN** a menu item specifies a `roles` array (e.g. `['admin', 'manager']`)
- **THEN** the menu item SHALL only be visible if the current user has at least one of the specified roles
- **AND** if the user navigates directly to a role-restricted route via URL, the router SHALL redirect to the home page

#### Scenario: Plugin route role restriction

- **WHEN** a plugin route specifies `meta.roles` (e.g. `['admin', 'dev']`)
- **THEN** the router guard SHALL check the current user's roles from the auth store
- **AND** users without a matching role SHALL be redirected to the home page

### Requirement: Hamburger Menu Navigation

The shell SHALL provide a hamburger menu with predefined categories and dynamic plugin entries.

#### Scenario: Menu shows default structure

- **WHEN** user opens the hamburger menu
- **THEN** the menu SHALL display 'Home' as the first item
- **AND** the menu SHALL display 'About' as the second item (after 'Home')
- **AND** the menu SHALL display expandable categories: Core, Data, Router, Applications, Networks
- **AND** the menu SHALL display 'Settings' as the last item

#### Scenario: Expandable category shows plugin items

- **WHEN** user clicks on the 'Core' category
- **THEN** the category SHALL expand
- **AND** all registered plugins with category='core' SHALL display their menu items

#### Scenario: Navigation to selected page

- **WHEN** user clicks a menu item
- **THEN** the application SHALL navigate to the corresponding route
- **AND** the hamburger menu SHALL close (on mobile)
- **AND** the current page title SHALL update in the title bar

### Requirement: Authentication Integration

The shell SHALL integrate with Sylvia-IoT OAuth2 authentication using the authorization code flow with PKCE (S256), and display user session state.

#### Scenario: Login request uses PKCE

- **WHEN** the user starts the login
- **THEN** the shell SHALL generate a random `state` and a `code_verifier` of 32 random bytes encoded as base64url without padding (43 characters), using `crypto.getRandomValues`
- **AND** the shell SHALL compute `code_challenge` as base64url(SHA-256(`code_verifier`)) without padding
- **AND** the shell SHALL store `state` and `code_verifier` together in `sessionStorage`
- **AND** the shell SHALL redirect to `/oauth2/auth` with `response_type=code`, `client_id`, `redirect_uri`, `state`, `code_challenge` and `code_challenge_method=S256` (and `scope` when configured)

#### Scenario: SHA-256 without Web Crypto

- **WHEN** `crypto.subtle` is not available (for example, plain HTTP on a LAN IP address)
- **THEN** the shell SHALL compute the code challenge with a JavaScript SHA-256 implementation
- **AND** the login SHALL work the same as in a secure context

#### Scenario: Token exchange sends the verifier

- **WHEN** the OAuth2 callback receives `code` and a `state` that matches the stored state
- **THEN** the shell SHALL send `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id` and the stored `code_verifier` to `/oauth2/token`
- **AND** the stored state and verifier SHALL be removed whether the exchange succeeds or fails

#### Scenario: Callback with an authorization error

- **WHEN** the callback URL contains an `error` parameter (with or without `state`)
- **THEN** the callback page SHALL show a login-failed message including `error_description` when present
- **AND** a button SHALL let the user start a new login
- **AND** the state check SHALL NOT be reported instead of the authorization error

#### Scenario: Callback with a missing or wrong state

- **WHEN** the callback URL contains `code` but `state` is missing or does not match the stored state
- **THEN** the token exchange SHALL NOT be attempted and an error SHALL be shown

#### Scenario: Token exchange fails

- **WHEN** `/oauth2/token` responds with an error
- **THEN** the callback page SHALL show the error and a button to start a new login
- **AND** the same authorization code SHALL NOT be retried

#### Scenario: Return to the requested page after login

- **WHEN** a logged-out user opens a protected route and then logs in
- **THEN** after a successful callback the shell SHALL navigate to the originally requested route (including its hash) instead of the home page
- **AND** only internal paths starting with `/` SHALL be accepted as the return target

#### Scenario: Reload a role-restricted page
- **WHEN** a logged-in user reloads or directly opens a route that requires roles (for example Telemetry, User or Client)
- **THEN** the router guard SHALL wait until the stored session is restored (user and roles loaded) before checking the roles
- **AND** the user SHALL stay on the page when they have a required role, and be sent home otherwise

#### Scenario: Authenticated user sees user info

- **WHEN** user is authenticated with valid tokens
- **THEN** the shell SHALL call /auth/api/v1/auth/tokeninfo to retrieve user data (account, name, roles)
- **AND** the user's display name (or account if name is empty) SHALL display in the top-right corner
- **AND** clicking the user name SHALL show a dropdown with a "Profile" option and a "Logout" option

#### Scenario: User profile dialog

- **WHEN** user clicks the "Profile" option in the user dropdown menu
- **THEN** the shell SHALL load the current user with coremgr `GET /api/v1/user` (the self route) and open a dialog displaying the account (read-only) and editable fields: Name, Password, Info (JSON)
- **AND** Name and Info SHALL be filled from that response, so that the stored Info is shown and kept
- **AND** the account field SHALL be displayed as read-only text (not an input field)
- **AND** the Password field SHALL be optional; if left empty it SHALL NOT be included in the API request
- **AND** the Info field SHALL validate as a valid JSON object; empty input SHALL be submitted as `{}`
- **AND** pressing Enter SHALL trigger the save action
- **AND** pressing Escape SHALL close the dialog
- **AND** the dialog title, field labels, buttons and messages SHALL be localized
- **AND** the profile SHALL be updated via coremgr `PATCH /api/v1/user` (the self route), which every logged-in user may call; the admin route `PATCH /api/v1/user/{userId}` SHALL NOT be used
- **AND** upon successful save, the dialog SHALL close and the shell SHALL refresh tokeninfo to update the displayed user name and roles

#### Scenario: Developer role toggle

- **WHEN** the profile dialog opens and `window.config.auth.selfDev` is `true`
- **THEN** a "Developer" toggle SHALL be shown, set from the user's `dev` role; when the flag is missing or not `true`, the toggle SHALL NOT be shown
- **AND** only when the toggle differs from the loaded value SHALL the save request include `roles`: the user's complete roles with `dev` set to the toggle value
- **AND** after a successful save the refreshed roles SHALL update the menus at once (for example the Client item appears or disappears)
- **AND** if the current route requires a role the user no longer has, the shell SHALL navigate home
- **AND** when the server responds `403` to a request with `roles`, the dialog SHALL stay open and an error SHALL say that the server does not allow users to change their developer role

#### Scenario: Profile of a user bound to external accounts

- **WHEN** the profile dialog opens
- **THEN** the shell SHALL request coremgr `GET /api/v1/user/identity`
- **AND** when the response lists bindings, the dialog SHALL list them read-only (provider, email, bound time) and SHALL hide the Password field with a note that the account logs in through the external provider
- **AND** when the request fails (for example core older than 0.6.1), the dialog SHALL work as for a user without bindings and SHALL NOT show an error

#### Scenario: Profile save errors

- **WHEN** saving the profile fails
- **THEN** the dialog SHALL stay open and the error SHALL be shown like other API errors (the localized error code label and the server message)
- **AND** a `403` for a request with a password SHALL add the explanation that accounts of external providers cannot set passwords

### Requirement: Welcome Screen

The shell SHALL provide a welcome/home screen as the default landing page.

#### Scenario: Unauthenticated user sees welcome screen

- **WHEN** an unauthenticated user visits the root URL
- **THEN** a welcome screen SHALL be displayed
- **AND** the screen SHALL provide a brief introduction to Sylvia-IoT
- **AND** a prominent 'Login' button SHALL be available

#### Scenario: Authenticated user sees dashboard

- **WHEN** an authenticated user visits the root URL or clicks 'Home' in the menu
- **THEN** a home/dashboard screen SHALL be displayed
- **AND** the screen MAY show quick links to common tasks or recent activities

### Requirement: Settings Page

The shell SHALL provide a settings page for user preferences including language and theme selection.

#### Scenario: Access settings page

- **WHEN** user clicks 'Settings' in the hamburger menu
- **THEN** the settings page SHALL be displayed
- **AND** language selection SHALL be available
- **AND** theme (light/dark) selection SHALL be available

#### Scenario: Change language

- **WHEN** user selects a different language from the settings
- **THEN** the entire application UI SHALL update to the selected language
- **AND** the selection SHALL be persisted in localStorage
- **AND** all loaded micro-frontend plugins SHALL reflect the language change (via Quasar i18n)

#### Scenario: Change theme

- **WHEN** user toggles between light and dark theme
- **THEN** the application SHALL switch to the selected theme immediately
- **AND** all Quasar components SHALL adapt to the new theme
- **AND** the selection SHALL be persisted in localStorage

### Requirement: Internationalization (i18n)

The shell SHALL support multiple languages using Quasar's i18n system.

#### Scenario: Default language selection

- **WHEN** user first accesses the application
- **AND** no language preference is saved in localStorage
- **THEN** the default language SHALL be determined from browser settings or default to English
- **AND** all UI text SHALL display in the detected language
- **AND** the language selector SHALL reflect the same detected language

#### Scenario: Language packs loaded

- **WHEN** the application initializes
- **THEN** language packs for supported languages SHALL be available
- **AND** at minimum, English (en-US) SHALL be supported

#### Scenario: Shared API error messages

- **WHEN** the backend returns an error response with an error code
- **THEN** the shared package SHALL provide localized human-readable messages for known Sylvia-IoT API error codes
- **AND** translations SHALL be available in all supported locales (en-US, zh-TW)
- **AND** the error code keys SHALL match the backend error codes (e.g. err_param, err_perm, err_broker_unit_not_exist)
- **Reference**: https://github.com/woofdogtw/sylvia-iot-simple-ui/blob/main/src/i18n/en-us.json (apiError section)
- **Reference**: https://github.com/woofdogtw/sylvia-iot-simple-ui/blob/main/src/i18n/zh-tw.json (apiError section)

### Requirement: Theming System

The shell SHALL support light and dark themes using Quasar's dark mode.

#### Scenario: Default theme on desktop

- **WHEN** user first accesses the application on a desktop browser
- **AND** no theme preference is saved in localStorage
- **THEN** the theme SHALL default to light mode

#### Scenario: Default theme on mobile

- **WHEN** user first accesses the application on a mobile device (touch-primary)
- **AND** no theme preference is saved in localStorage
- **THEN** the theme SHALL default to dark mode

#### Scenario: Saved theme preference

- **WHEN** user accesses the application
- **AND** a theme preference exists in localStorage
- **THEN** the saved preference SHALL be applied regardless of device type

#### Scenario: Theme persistence

- **WHEN** user changes the theme
- **THEN** the selection SHALL persist across browser sessions
- **AND** reopening the application SHALL apply the saved theme

### Requirement: Header Widgets

The shell SHALL provide a header widget area for plugins to register small utility components.

#### Scenario: Plugin registers header widget

- **WHEN** a plugin provides a headerWidget configuration
- **THEN** the widget SHALL appear in the title bar to the left of the user info area
- **AND** multiple widgets SHALL be displayed in registration order

#### Scenario: Header widget displays current time

- **WHEN** a plugin registers a clock widget
- **THEN** the current time SHALL be visible in the header
- **AND** the time SHALL update automatically

### Requirement: Plugin Interface Contract

The shell SHALL define and document a clear plugin interface as a public API contract.

#### Scenario: Plugin interface documentation

- **WHEN** a developer wants to create a micro-frontend plugin
- **THEN** documentation SHALL clearly specify required and optional fields
- **AND** the interface SHALL include: id (required), name (required), category (required), routes (optional), menuItems (optional), headerWidgets (optional)

#### Scenario: Plugin interface validation

- **WHEN** a plugin attempts to register
- **THEN** the shell SHALL validate that required fields are present
- **AND** if validation fails, an error SHALL be logged
- **AND** the plugin SHALL not be registered

### Requirement: Global State Management

The shell SHALL provide a global Pinia store for authentication state and application settings.

#### Scenario: Authentication state available globally

- **WHEN** any component needs to check authentication status
- **THEN** the auth store SHALL provide reactive access to authentication state
- **AND** state SHALL include: isAuthenticated, user info, and token status

#### Scenario: Settings state available globally

- **WHEN** any component needs to access user settings
- **THEN** the app settings store SHALL provide reactive access
- **AND** state SHALL include: locale, theme (isDark), and user preferences

### Requirement: Runtime Configuration

The shell SHALL provide a configuration file for runtime settings including backend service URLs and OAuth2 parameters.

#### Scenario: Configuration file loaded on startup

- **WHEN** the application initializes
- **THEN** a configuration file SHALL be loaded from public/js/config.js
- **AND** the configuration SHALL define backend service base URLs
- **AND** the configuration SHALL define OAuth2 parameters (client ID, redirect URI, scopes)

#### Scenario: Configuration contains external plugin URLs

- **WHEN** deployers want to load third-party plugins
- **THEN** config SHALL support an optional `plugins` array of URL strings
- **AND** each URL SHALL point to an ES module JS file with a default plugin export
- **AND** URLs MAY be relative paths (e.g. `/js/plugins/my-plugin.js`) or absolute URLs

#### Scenario: Configuration contains auth parameters

- **WHEN** developers need to configure OAuth2 authentication
- **THEN** config SHALL include: auth base URL, client ID, redirect URI, and scopes
- **AND** these parameters SHALL be used for OAuth2 authorization flow
- **AND** config MAY include `auth.selfDev` (boolean, default `false`); it SHALL match the server's `auth.selfDev` and controls whether the profile shows the Developer toggle
- **AND** the default `config.js` SHALL contain `selfDev: false` in `auth` with a comment explaining it

#### Scenario: Configuration contains service endpoints

- **WHEN** developers need to configure backend services
- **THEN** config SHALL include base URLs for: coremgr, data, router services
- **AND** config MAY include optional service endpoints for third-party integrations
- **AND** these URLs SHALL be accessible throughout the application

#### Scenario: Easy deployment configuration

- **WHEN** deploying to different environments (dev, staging, production)
- **THEN** only the config.js file needs to be modified
- **AND** no code changes or rebuilds are required

### Requirement: Monorepo Structure

The shell SHALL be organized as part of a monorepo with clear separation between shell, shared code, and micro-frontends.

#### Scenario: Directory structure

- **WHEN** the project is set up
- **THEN** the root SHALL contain a packages/ directory
- **AND** packages/shell/ SHALL contain the main shell application
- **AND** packages/shared/ SHALL contain shared utilities and components
- **AND** packages/mfe-*/ SHALL contain individual micro-frontend applications
- **AND** root package.json SHALL configure workspaces

### Requirement: About Page

The shell SHALL provide an About page displaying the frontend name and version, and the core backend service name and version.

#### Scenario: Authenticated user navigates to About

- **WHEN** an authenticated user clicks 'About' in the hamburger menu
- **THEN** the shell SHALL navigate to the `/about` route
- **AND** the About page SHALL display the frontend application name
- **AND** the About page SHALL display the frontend application version (injected at build time from package.json)

#### Scenario: Core service version displayed

- **WHEN** the About page loads
- **THEN** the shell SHALL fetch `GET /version` at the coremgr server origin
- **AND** the About page SHALL display the core service name and version from the response
- **AND** if the fetch fails or returns unexpected data, the service version section SHALL be hidden without displaying an error

#### Scenario: Unauthenticated user cannot access About

- **WHEN** an unauthenticated user navigates to the `/about` route directly
- **THEN** the router guard SHALL redirect them away from the About page

#### Scenario: About page text is localized

- **WHEN** the user has selected a language (en-US or zh-TW)
- **THEN** all static labels on the About page SHALL display in the selected language

### Requirement: CSV Download Service Worker

The shell SHALL ship a Service Worker file (`csv-download-sw.js`, served from the application root) that streams CSV exports to the browser's download manager on browsers without the File System Access API.

#### Scenario: Worker streams a registered download

- **WHEN** a page registers a download with the worker (ID, upstream URL, access token, file name) and then requests `<base>__csv-download__/<id>`
- **THEN** the worker SHALL fetch the upstream URL with `Authorization: Bearer <token>`
- **AND** respond with the upstream body and `Content-Disposition: attachment` with the file name (UTF-8 encoded), so the browser saves the file while it streams
- **AND** report the upstream HTTP status back to the page

#### Scenario: Upstream error

- **WHEN** the upstream response is not successful
- **THEN** no file SHALL be downloaded and the page SHALL be able to show the API error

#### Scenario: Worker does not affect other requests

- **WHEN** the application loads any other resource or calls any API
- **THEN** the worker SHALL NOT intercept, modify or cache the request

#### Scenario: Registered downloads expire

- **WHEN** a registered download is used, or is not used within 60 seconds
- **THEN** the worker SHALL discard it, including the access token
