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
- **THEN** a dialog SHALL open displaying the current user's account (read-only) and editable fields: Name, Password, Info (JSON)
- **AND** the account field SHALL be displayed as read-only text (not an input field)
- **AND** the Password field SHALL be optional; if left empty it SHALL NOT be included in the API request
- **AND** the Info field SHALL validate as a valid JSON object; empty input SHALL be submitted as `{}`
- **AND** pressing Enter SHALL trigger the save action
- **AND** pressing Escape SHALL close the dialog
- **AND** upon successful save, the dialog SHALL close and the shell SHALL refresh tokeninfo to update the displayed user name in the header
- **AND** the profile SHALL be updated via coremgr `PATCH /api/v1/user/{userId}` using the current user's userId from tokeninfo

## ADDED Requirements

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
