# Spec Delta

## MODIFIED Requirements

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
