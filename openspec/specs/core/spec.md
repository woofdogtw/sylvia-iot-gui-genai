# core Specification

## Purpose
TBD - created by archiving change add-core-plugin. Update Purpose after archive.

## Requirements

### Requirement: Core Plugin Registration

The core plugin SHALL register with the shell as a builtin plugin under the `core` category.

#### Scenario: Plugin registers at boot

- **WHEN** the shell application initializes
- **THEN** the core plugin SHALL register with id `mfe-core`, name `Core`, category `core`
- **AND** the plugin SHALL provide routes for all 10 management pages and the Join Unit page
- **AND** the plugin SHALL provide menu items matching the simple-ui menu structure, plus Telemetry

#### Scenario: Menu items in Core category

- **WHEN** user opens the hamburger menu and expands the Core category
- **THEN** the following menu items SHALL appear in order: User, Client, Unit, Application, Network, Device, Device Route, Network Route, DL Data Buffer, Telemetry
- **AND** the Join Unit page SHALL NOT have a menu item

### Requirement: Common Page Layout

All core management pages SHALL follow a consistent layout pattern.

#### Scenario: Standard list page layout

- **WHEN** user navigates to any core management page
- **THEN** a toolbar SHALL display at the top with filter controls, search input, and action buttons (refresh, add, CSV export)
- **AND** the search input SHALL submit on Enter key press or by clicking a search icon button
- **AND** a paginated data table SHALL display below the toolbar
- **AND** each row SHALL have action buttons in order from left to right: delete (delete icon), edit (edit icon), detail (info icon); page-specific actions SHALL be placed before delete
- **AND** all date/time values SHALL be displayed in `YYYY/MM/DD hh:mm:ss` format using local time

#### Scenario: Responsive table display

- **WHEN** user views the data table on different screen sizes
- **THEN** the table SHALL adapt column visibility based on screen width
- **AND** essential columns (identifier, name) SHALL always be visible
- **AND** secondary columns SHALL hide on smaller screens

#### Scenario: Pagination

- **WHEN** the data table displays results
- **THEN** pagination controls SHALL appear below the table
- **AND** the default page size SHALL be 20 items
- **AND** the total count SHALL be fetched from the count API endpoint

#### Scenario: Add/Edit dialog

- **WHEN** user clicks the add or edit button
- **THEN** a modal dialog SHALL open with form fields
- **AND** required fields SHALL be validated before submission
- **AND** validation errors SHALL display inline
- **AND** validation SHALL be triggered immediately when the dialog opens, without waiting for user interaction
- **AND** the OK/Submit button SHALL be disabled until all validation rules pass; it SHALL re-enable as soon as the form becomes valid
- **AND** all text inputs except password fields SHALL be trimmed of leading/trailing whitespace
- **AND** JSON fields (e.g., Info) SHALL validate that input is a valid JSON object; empty input SHALL be submitted as `{}`
- **AND** pressing Enter SHALL trigger the OK/Submit action
- **AND** pressing Escape SHALL close the dialog (Cancel)
- **AND** for pages with a unit filter, the add dialog SHALL pre-fill the unit field with the currently selected unit from the toolbar (user may still change it)

#### Scenario: Detail dialog

- **WHEN** user clicks on a row or a detail button
- **THEN** a read-only dialog SHALL display the full details of the item, including fields not shown in the table (e.g., Info JSON, full timestamps, IDs)
- **AND** for client detail: admin SHALL see the owner's account name (resolved via user API); the client type (Public or Private) SHALL come from `credentials`, and no client secret SHALL be displayed (core does not return it after the one-time display)
- **AND** pressing Escape SHALL close the dialog

#### Scenario: Delete confirmation

- **WHEN** user clicks the delete button on a row
- **THEN** a confirmation dialog SHALL appear showing the item identifier
- **AND** the item SHALL only be deleted after user confirms
- **AND** pressing Enter SHALL trigger the confirm action
- **AND** pressing Escape SHALL close the dialog (Cancel)

#### Scenario: Delete of an already removed item

- **WHEN** the delete API responds `404`
- **THEN** the dialog SHALL close, an informational notification SHALL say that the item no longer exists, and the list SHALL refresh
- **AND** the error dialog SHALL NOT be shown

#### Scenario: CSV export

- **WHEN** user clicks the CSV export button
- **THEN** the CSV SHALL be fetched from the server with the `format=csv` and `limit=0` query parameters and the current filters, with Bearer token authentication
- **AND** filter parameters that are `undefined`, `null` or empty SHALL NOT be sent
- **AND** on browsers with the File System Access API (Chromium), the save-file picker SHALL open before the request is sent, and the response SHALL be streamed directly to the file with a progress indicator showing downloaded bytes; on a failed response, no partial file SHALL be kept
- **AND** on other browsers in a secure context (e.g. Firefox, Safari), the response SHALL be streamed to the browser's download manager through the shell's CSV download Service Worker
- **AND** otherwise the response SHALL fall back to Blob download (`URL.createObjectURL`)
- **AND** the exported file SHALL use UTF-8 encoding
- **AND** API errors SHALL be shown with the standard error display

#### Scenario: Error display

- **WHEN** an API call fails
- **THEN** a Quasar dialog SHALL appear with a title showing the localized error code label from the `apiError.*` i18n translations in the shared package (or a generic error title if the code is unknown)
- **AND** the dialog body SHALL display the raw `message` string from the API error response (`error.response.data.message`), falling back to `HTTP {status}: {statusText}` when no message is present, or to `error.message` when there is no response
- **AND** the dialog SHALL persist until the user explicitly dismisses it by clicking OK
- **AND** the shared labels SHALL include `err_broker_not_unit_owner` and `err_broker_invite_invalid`

### Requirement: Role-Based Access Control

The core plugin SHALL restrict page access and operations based on the current user's roles obtained from the `/auth/api/v1/auth/tokeninfo` API, and on unit ownership. The roles object contains boolean fields: `admin`, `manager`, `service`, `dev`.

#### Scenario: User page requires admin or manager role

- **WHEN** a user without `admin: true` or `manager: true` attempts to access the User page
- **THEN** the page SHALL NOT be accessible and the menu item SHALL be hidden

#### Scenario: Client page requires admin or dev role

- **WHEN** a user without `admin: true` or `dev: true` attempts to access the Client page
- **THEN** the page SHALL NOT be accessible and the menu item SHALL be hidden

#### Scenario: Telemetry page requires admin role

- **WHEN** a user without `admin: true` attempts to access the Telemetry page
- **THEN** the page SHALL NOT be accessible and the menu item SHALL be hidden

#### Scenario: Menu visibility matches role

- **WHEN** the Core category menu renders
- **THEN** menu items SHALL only appear for pages the current user has permission to access based on their tokeninfo roles

#### Scenario: Unit members have read-only access

- **WHEN** a user who is a member but not the owner of a unit (and is neither admin nor manager) views the unit or its resources (applications, networks, devices, device routes, network routes, DL data buffers)
- **THEN** the data SHALL be displayed
- **AND** add, edit, delete and send-data actions for that unit's resources SHALL be hidden
- **AND** the add dialogs SHALL only offer units the user can manage (owned units, or all units for admin/manager)

#### Scenario: Server rejects a write by a non-owner

- **WHEN** a write API responds `400 err_broker_not_unit_owner`
- **THEN** the standard error display SHALL show the localized label for that code

### Requirement: User Management Page

The core plugin SHALL provide a user management page for administering user accounts. This page requires the `admin` or `manager` role.

#### Scenario: User list display

- **WHEN** admin or manager navigates to the User page
- **THEN** the table SHALL display columns: Account, Name, Roles, Status, Created, Modified
- **AND** Status SHALL show "Verified" when `verifiedAt` is set, or "Unverified, expires <expiredAt>" otherwise
- **AND** users SHALL be searchable by account name

#### Scenario: User detail shows verification

- **WHEN** admin or manager opens the detail dialog of a user
- **THEN** the dialog SHALL show the verified time, or for unverified users the expiry time with a note that unverified users cannot log in and are deleted some time after they expire

#### Scenario: Create user (admin only)

- **WHEN** admin clicks the add button
- **THEN** a dialog SHALL display with fields: Account (required), Password (required), Name, Info (JSON)
- **AND** account SHALL validate against pattern `[A-Za-z0-9][A-Za-z0-9-_]*`
- **AND** the add button SHALL be hidden for manager role

#### Scenario: Edit user (admin)

- **WHEN** admin clicks the edit button on a user row
- **THEN** a dialog SHALL display with fields: Password, Name, Roles (checkboxes), Info (JSON), Disable toggle
- **AND** role checkboxes SHALL include: admin, manager, service, dev
- **AND** roles that the user does not have SHALL be shown unchecked, not indeterminate
- **AND** for an unverified user, a "Mark as verified" toggle SHALL be shown; when it is on, the PATCH request SHALL include `verifiedAt` set to the current time in RFC 3339 format

#### Scenario: Edit user (manager)

- **WHEN** manager clicks the edit button on a user row
- **THEN** a dialog SHALL display with fields: Password, Name, Info (JSON), Disable toggle only
- **AND** roles checkboxes and the verification toggle SHALL NOT be shown
- **AND** the disable toggle SHALL only be available for users with service or user roles (not admin or manager)

#### Scenario: Edit user bound to external accounts

- **WHEN** admin or manager opens the edit dialog of a user
- **THEN** the dialog SHALL request `GET /coremgr/api/v1/user/{userId}/identity`
- **AND** when the response lists bindings, a note next to the Password field SHALL say that the account was created with an external account and name the providers (for example "google"), and that a password set here lets the user log in without the provider
- **AND** the Password field SHALL stay available
- **AND** when the request fails (for example core older than 0.6.1), the dialog SHALL work as for a user without bindings and SHALL NOT show an error

#### Scenario: Delete user (admin only)

- **WHEN** admin clicks the delete button on a user row
- **THEN** a confirmation dialog SHALL show the user account
- **AND** the dialog SHALL warn that all units owned by the user, including all of their resources and message broker accounts, will be deleted, and that the user will be removed from the members of other units
- **AND** upon confirmation the user SHALL be deleted via API
- **AND** if the API fails, the dialog SHALL stay open with the error and a Retry button that calls the same API again
- **AND** the delete button SHALL be hidden for manager role

#### Scenario: Remove user from all units

- **WHEN** admin or manager clicks "Remove from all units" in a user's detail dialog and confirms
- **THEN** `DELETE /coremgr/api/v1/unit/member/{userId}` SHALL be called
- **AND** units owned by the user SHALL NOT be affected

### Requirement: Client Management Page

The core plugin SHALL provide a client management page for OAuth2 client administration. This page requires the `admin` or `dev` role.

#### Scenario: Client list display

- **WHEN** admin or dev navigates to the Client page
- **THEN** the table SHALL display columns: Client ID, Name, Type (Public/Private), Created
- **AND** the Type SHALL be Private when the client's `credentials` is `true`, and Public otherwise
- **AND** admin SHALL see clients from all users; dev SHALL see only their own

#### Scenario: Create client

- **WHEN** admin or dev clicks the add button
- **THEN** a dialog SHALL display with fields: Name (required), Redirect URIs (required, comma-separated), Scopes (comma-separated), Image URL, Credentials toggle (public/private)
- **AND** admin SHALL see an additional User field with autocomplete search (debounce 500ms, user list API with `contains` parameter, limit 10 results) to specify which user owns the client
- **AND** the `userId` SHALL be sent inside the `data` object of the POST request body
- **AND** if credentials is enabled, the one-time secret dialog SHALL open with `clientSecret` from the create response

#### Scenario: Edit client

- **WHEN** admin or dev clicks the edit button on a client row
- **THEN** a dialog SHALL display with fields: Name, Redirect URIs, Scopes, Image URL
- **AND** admin SHALL see a read-only User field displaying the owner's account name (resolved via user API)
- **AND** for clients whose `credentials` is `true`, a "Regenerate Secret" button SHALL be available

#### Scenario: Regenerate secret

- **WHEN** admin or dev clicks "Regenerate Secret" in the edit dialog
- **THEN** a confirmation dialog SHALL warn that the current secret stops working immediately and that services using it must be updated
- **AND** only after the user confirms SHALL `PATCH /client/{clientId}` be called with `regenSecret: true`
- **AND** on success the one-time secret dialog SHALL open with `clientSecret` from the response
- **AND** the edit dialog SHALL stay open with its unsaved changes
- **AND** on cancel nothing SHALL be sent

#### Scenario: One-time secret dialog

- **WHEN** the one-time secret dialog opens after creating a private client or regenerating its secret
- **THEN** it SHALL show the secret in plain text in a read-only field with a copy-to-clipboard button, and the client ID
- **AND** a warning SHALL say that the secret is shown only once, cannot be retrieved later, and must be regenerated if lost
- **AND** the dialog SHALL close only through its Close button; clicking outside it or pressing Escape SHALL NOT close it
- **AND** after it closes the secret SHALL NOT be kept in the page state

#### Scenario: Delete client

- **WHEN** admin or dev clicks the delete button on a client row
- **THEN** a confirmation dialog SHALL show the client as `Name (ID)` format (or just ID if name is empty)
- **AND** upon confirmation the client SHALL be deleted via API
- **AND** a client SHALL NOT be able to delete itself

### Requirement: Unit Management Page

The core plugin SHALL provide a unit management page for organizational unit administration. A unit represents an organizational entity (company, department, team). All broker resources (applications, networks, devices, routes, buffers) are managed per unit. Admin/manager can see all units; normal users see only units they own or are members of.

#### Scenario: Unit list display

- **WHEN** user navigates to the Unit page
- **THEN** the table SHALL display columns: Code, Name, Owner (admin/manager only, resolved to account name via user API with caching), Created
- **AND** the Owner column SHALL only be visible to admin/manager roles
- **AND** units SHALL be searchable/filterable by code
- **AND** the toolbar SHALL include a "Join unit" button that opens the Join Unit page

#### Scenario: Unit row actions

- **WHEN** the unit list renders
- **THEN** every row SHALL have a Members action
- **AND** rows of units the user can manage (owner, admin, manager) SHALL have an Invitations action, and the edit and delete actions
- **AND** rows of units where the user is only a member SHALL NOT have the Invitations, edit or delete actions

#### Scenario: Create unit

- **WHEN** user clicks the add button
- **THEN** a dialog SHALL display with fields: Code (required), Name, Owner (admin/manager only, autocomplete search with debounce 500ms, user list API with `contains` parameter, limit 10 results), Info (JSON)
- **AND** code SHALL validate against pattern `[A-Za-z0-9][A-Za-z0-9-_]*`

#### Scenario: Edit unit

- **WHEN** user clicks the edit button on a unit row
- **THEN** a dialog SHALL display with fields: Name, Owner (admin/manager only, autocomplete search same as add dialog), Members (admin/manager only, multi-select with the same user autocomplete, sent as `memberIds`), Info (JSON)
- **AND** when the owner is changed, the dialog SHALL note that the previous owner stays a member of the unit

#### Scenario: Delete unit

- **WHEN** user clicks the delete button on a unit row
- **THEN** a confirmation dialog SHALL warn that all associated devices, routes, and buffers will be deleted
- **AND** upon confirmation the unit SHALL be deleted via API

### Requirement: Application Management Page

The core plugin SHALL provide an application management page. Admin/manager can see all applications; normal users must select a unit and can only see their own unit's applications.

#### Scenario: Application list display

- **WHEN** user navigates to the Application page
- **THEN** the table SHALL display columns: Code, Name, Unit, Protocol, Format, Created
- **AND** Format SHALL display `JSON` or `Protocol Buffers` (a missing value SHALL display as `JSON`)
- **AND** a unit filter dropdown SHALL be visible for ALL roles
- **AND** admin/manager SHALL have an "All Units" option (default) to see all applications across units
- **AND** normal users SHALL have their first unit auto-selected and see only their unit's applications

#### Scenario: Create application

- **WHEN** user clicks the add button
- **THEN** a dialog SHALL display with fields: Code (required), Unit (required, dropdown), Host URI (required), Name, Format (select: JSON or Protocol Buffers, default JSON), TTL (ms, AMQP only), Queue Length (AMQP only), Info (JSON)
- **AND** code SHALL validate against pattern `[A-Za-z0-9][A-Za-z0-9-_]*` and be lowercase-transformed
- **AND** Host URI SHALL validate as a valid URI with `amqp://`, `amqps://`, `mqtt://`, or `mqtts://` scheme
- **AND** TTL and Queue Length SHALL validate as non-negative integers (0 = unlimited)
- **AND** the request SHALL include `format` (`json` or `protobuf`)
- **AND** upon success the generated one-time password SHALL be displayed in a result dialog
- **AND** the password SHALL be masked by default (dots) with a visibility toggle (eye icon) to reveal
- **AND** a copy-to-clipboard button SHALL be provided for the password

#### Scenario: Edit application

- **WHEN** user clicks the edit button on an application row
- **THEN** a dialog SHALL display with fields: Host URI, Name, Format, TTL (AMQP only), Queue Length (AMQP only), Password, Info (JSON)
- **AND** the Password field SHALL always be visible
- **AND** the Password field SHALL be optional when Host URI is not changed, and required when Host URI is changed
- **AND** if Password is empty on submit, it SHALL NOT be included in the PATCH API request body
- **AND** `format` SHALL only be included in the PATCH request body when it was changed
- **AND** Host URI SHALL validate as a valid URI with `amqp://`, `amqps://`, `mqtt://`, or `mqtts://` scheme
- **AND** TTL and Queue Length SHALL validate as non-negative integers (0 = unlimited)

#### Scenario: Application detail shows format

- **WHEN** user opens the detail dialog of an application
- **THEN** the dialog SHALL show the message format that the broker uses to send data to the application

#### Scenario: Application queue stats

- **WHEN** user clicks the stats button on an application row
- **THEN** a dialog SHALL display queue statistics for three queues (uldata, dldataResp, dldataResult): consumers, message count, publish rate, delivery rate
- **AND** the statistics SHALL auto-refresh every second via a timer
- **AND** the timer SHALL start when the dialog opens and stop when the dialog closes (using the dialog `@hide` event to ensure cleanup regardless of how the dialog is dismissed)

#### Scenario: Send downlink data

- **WHEN** user clicks the send data button on an application row
- **THEN** a dialog SHALL display with fields: Device (required, dropdown showing network address), Payload (optional, may be empty), Payload Type (dropdown: hex or text, default hex)
- **AND** when Payload Type is hex, the Payload SHALL validate as hexadecimal characters only (0-9, A-F, a-f) with even length
- **AND** when Payload Type is text, the frontend SHALL convert the text to hexadecimal encoding before sending to the API

#### Scenario: Delete application

- **WHEN** user clicks the delete button on an application row
- **THEN** a confirmation dialog SHALL show the application code
- **AND** upon confirmation the application SHALL be deleted via API

### Requirement: Network Management Page

The core plugin SHALL provide a network management page. Admin/manager can see all networks (including public networks with `unitId: null`); normal users must select a unit and can only see their own unit's networks.

#### Scenario: Network list display

- **WHEN** user navigates to the Network page
- **THEN** the table SHALL display columns: Code, Name, Unit, Protocol, Format, Created
- **AND** Format SHALL display `JSON` or `Protocol Buffers` (a missing value SHALL display as `JSON`)
- **AND** a unit filter dropdown SHALL be visible for ALL roles
- **AND** admin/manager SHALL have an "All Units" option (default) to see all networks across units (including public networks)
- **AND** normal users SHALL have their first unit auto-selected and see only their unit's networks

#### Scenario: Create network

- **WHEN** user clicks the add button
- **THEN** a dialog SHALL display with fields: Code (required), Unit (dropdown), Host URI (required), Name, Format (select: JSON or Protocol Buffers, default JSON), TTL (ms, AMQP only), Queue Length (AMQP only), Info (JSON)
- **AND** code SHALL validate against pattern `[A-Za-z0-9][A-Za-z0-9-_]*` and be lowercase-transformed
- **AND** Host URI SHALL validate as a valid URI with `amqp://`, `amqps://`, `mqtt://`, or `mqtts://` scheme
- **AND** TTL and Queue Length SHALL validate as non-negative integers (0 = unlimited)
- **AND** the request SHALL include `format` (`json` or `protobuf`)
- **AND** admin/manager SHALL be able to set Unit to empty to create a public network
- **AND** normal users SHALL be required to select a unit
- **AND** upon success the generated one-time password SHALL be displayed in a result dialog
- **AND** the password SHALL be masked by default (dots) with a visibility toggle (eye icon) to reveal
- **AND** a copy-to-clipboard button SHALL be provided for the password

#### Scenario: Edit network

- **WHEN** user clicks the edit button on a network row
- **THEN** a dialog SHALL display with fields: Host URI, Name, Format, TTL (AMQP only), Queue Length (AMQP only), Password, Info (JSON)
- **AND** the Password field SHALL always be visible
- **AND** the Password field SHALL be optional when Host URI is not changed, and required when Host URI is changed
- **AND** if Password is empty on submit, it SHALL NOT be included in the PATCH API request body
- **AND** `format` SHALL only be included in the PATCH request body when it was changed
- **AND** Host URI SHALL validate as a valid URI with `amqp://`, `amqps://`, `mqtt://`, or `mqtts://` scheme
- **AND** TTL and Queue Length SHALL validate as non-negative integers (0 = unlimited)

#### Scenario: Network detail shows format

- **WHEN** user opens the detail dialog of a network
- **THEN** the dialog SHALL show the message format that the broker uses to send data to the network

#### Scenario: Network queue stats

- **WHEN** user clicks the stats button on a network row
- **THEN** a dialog SHALL display queue statistics for the dldata queue: consumers, message count, publish rate, delivery rate
- **AND** the statistics SHALL auto-refresh every second via a timer
- **AND** the timer SHALL start when the dialog opens and stop when the dialog closes (using the dialog `@hide` event to ensure cleanup regardless of how the dialog is dismissed)

#### Scenario: Send uplink data

- **WHEN** user clicks the send data button on a network row
- **THEN** a dialog SHALL display with fields: Device (required, dropdown showing network address), Payload (optional, may be empty), Payload Type (dropdown: hex or text, default hex)
- **AND** when Payload Type is hex, the Payload SHALL validate as hexadecimal characters only (0-9, A-F, a-f) with even length
- **AND** when Payload Type is text, the frontend SHALL convert the text to hexadecimal encoding before sending to the API

#### Scenario: Delete network

- **WHEN** user clicks the delete button on a network row
- **THEN** a confirmation dialog SHALL show the network code
- **AND** upon confirmation the network SHALL be deleted via API

### Requirement: Device Management Page

The core plugin SHALL provide a device management page. Admin/manager can see all devices; normal users must select a unit first to see their unit's devices.

#### Scenario: Device list display

- **WHEN** user navigates to the Device page
- **THEN** the table SHALL display columns: Network, Address, Name, Profile, Created
- **AND** a unit filter dropdown SHALL be visible for ALL roles
- **AND** admin/manager SHALL have an "All Units" option (default) to see all devices across units
- **AND** normal users SHALL have their first unit auto-selected and see only their unit's devices
- **AND** devices SHALL be searchable by name

#### Scenario: Create device

- **WHEN** user clicks the add button
- **THEN** a dialog SHALL display with fields: Unit (required, dropdown), Network (required, dropdown), Network Address (required), Profile, Name, Info (JSON)
- **AND** network dropdown SHALL update based on selected unit

#### Scenario: Edit device

- **WHEN** user clicks the edit button on a device row
- **THEN** a dialog SHALL display with fields: Network, Network Address, Profile, Name, Info (JSON)

#### Scenario: Delete device

- **WHEN** user clicks the delete button on a device row
- **THEN** a confirmation dialog SHALL warn that associated routes and buffers will be deleted
- **AND** upon confirmation the device SHALL be deleted via API

### Requirement: Device Route Management Page

The core plugin SHALL provide a device route management page. Admin/manager can see all device routes; normal users must select a unit first.

#### Scenario: Device route list display

- **WHEN** user navigates to the Device Route page
- **THEN** the table SHALL display columns: Application Code, Network Code, Network Address, Created
- **AND** a unit filter dropdown SHALL be visible for ALL roles
- **AND** admin/manager SHALL have an "All Units" option (default) to see all device routes across units
- **AND** normal users SHALL have their first unit auto-selected and see only their unit's device routes

#### Scenario: Create device route

- **WHEN** user clicks the add button
- **THEN** a dialog SHALL display with fields: Unit (dropdown), Application (required, dropdown), Device (required, dropdown)
- **AND** application and device dropdowns SHALL filter based on selected unit

#### Scenario: Delete device route

- **WHEN** user clicks the delete button on a device route row
- **THEN** a confirmation dialog SHALL show the route details
- **AND** upon confirmation the route SHALL be deleted via API
- **Note**: Device routes are immutable; there is no edit operation

### Requirement: Network Route Management Page

The core plugin SHALL provide a network route management page. Admin/manager can see all network routes; normal users must select a unit first.

#### Scenario: Network route list display

- **WHEN** user navigates to the Network Route page
- **THEN** the table SHALL display columns: Application Code, Network Code, Created
- **AND** a unit filter dropdown SHALL be visible for ALL roles
- **AND** admin/manager SHALL have an "All Units" option (default) to see all network routes across units
- **AND** normal users SHALL have their first unit auto-selected and see only their unit's network routes

#### Scenario: Create network route

- **WHEN** user clicks the add button
- **THEN** a dialog SHALL display with fields: Unit (dropdown), Application (required, dropdown), Network (required, dropdown)
- **AND** application and network dropdowns SHALL filter based on selected unit

#### Scenario: Delete network route

- **WHEN** user clicks the delete button on a network route row
- **THEN** a confirmation dialog SHALL show the route details
- **AND** upon confirmation the route SHALL be deleted via API
- **Note**: Network routes are immutable; there is no edit operation

### Requirement: DL Data Buffer Management Page

The core plugin SHALL provide a downlink data buffer management page. Admin/manager can see all buffer entries; normal users must select a unit first.

#### Scenario: DL data buffer list display

- **WHEN** user navigates to the DL Data Buffer page
- **THEN** the table SHALL display columns: Application Code, Device (Network Address), Created, Expired
- **AND** a unit filter dropdown SHALL be visible for ALL roles
- **AND** admin/manager SHALL have an "All Units" option (default) to see all buffer entries across units
- **AND** normal users SHALL have their first unit auto-selected and see only their unit's buffer entries

#### Scenario: Delete buffer entry

- **WHEN** user clicks the delete button on a buffer row
- **THEN** a confirmation dialog SHALL show the buffer details
- **AND** upon confirmation the buffer entry SHALL be deleted via API
- **Note**: Buffer entries are read-only (created by application downlink); there is no add or edit operation

### Requirement: Core Plugin i18n

The core plugin SHALL provide translations for all UI text in supported locales.

#### Scenario: English translations

- **WHEN** the locale is set to en-US
- **THEN** all core plugin labels, buttons, form fields, and messages SHALL display in English

#### Scenario: Traditional Chinese translations

- **WHEN** the locale is set to zh-TW
- **THEN** all core plugin labels, buttons, form fields, and messages SHALL display in Traditional Chinese
- **Reference**: https://github.com/woofdogtw/sylvia-iot-simple-ui/blob/main/src/i18n/zh-tw.json (for translation reference)

### Requirement: API Integration

The core plugin SHALL communicate with the Sylvia-IoT coremgr API for all data operations.

#### Scenario: API base URL from config

- **WHEN** the core plugin makes API calls
- **THEN** the base URL SHALL be read from `window.config.coremgr.baseUrl`
- **AND** all endpoints SHALL use the `/coremgr/api/v1/` prefix

#### Scenario: Authentication header

- **WHEN** the core plugin makes API calls
- **THEN** the Authorization header SHALL include the Bearer token from the auth store
- **AND** 401 responses SHALL trigger the shell's automatic token refresh and retry mechanism

### Requirement: Unit Members

The core plugin SHALL let users view the members of a unit, let the owner, admin and manager remove members, and let members leave a unit.

#### Scenario: View members

- **WHEN** user clicks the Members action on a unit row
- **THEN** `GET /coremgr/api/v1/unit/{unitId}` SHALL be called and a dialog SHALL list its `members` in order, marking the owner and the current user
- **AND** each entry SHALL show the member's `account` and `name`

#### Scenario: Member account not available

- **WHEN** a member's `account` is `null`, or the response has no `members` field (core before 0.5.2)
- **THEN** the entry SHALL show the user ID
- **AND** for admin and manager, the GUI SHALL resolve the account via the user API with caching

#### Scenario: Remove a member

- **WHEN** the owner, an admin or a manager clicks remove on a member other than the owner and confirms
- **THEN** `DELETE /coremgr/api/v1/unit/{unitId}/member/{userId}` SHALL be called and the member list SHALL refresh
- **AND** no remove action SHALL be shown for the owner

#### Scenario: Leave a unit

- **WHEN** a member who is not the owner clicks "Leave unit" and confirms
- **THEN** `DELETE /coremgr/api/v1/unit/{unitId}/member/{currentUserId}` SHALL be called
- **AND** the dialog SHALL close and the unit list SHALL refresh

### Requirement: Unit Invitations

The core plugin SHALL let the unit owner, admin and manager create, list and revoke invitation codes for a unit.

#### Scenario: List invitations

- **WHEN** a user who can manage the unit clicks the Invitations action on a unit row
- **THEN** a dialog SHALL list the active invitations from `GET /coremgr/api/v1/unit/{unitId}/invite/list` with: created time, expiry time, created by, and uses (`remainingUses` / `maxUses`)
- **AND** "created by" SHALL show the creator's account from the unit's `members` when available, otherwise the account resolved via the user API for admin and manager, otherwise the user ID

#### Scenario: Create an invitation

- **WHEN** the user creates an invitation
- **THEN** the form SHALL offer an expiry (1 hour, 1 day, 7 days, 30 days; default 7 days) sent as `expiresIn` in seconds, and max uses (integer 1 to 1000, default 1) sent as `maxUses`
- **AND** `POST /coremgr/api/v1/unit/{unitId}/invite` SHALL be called
- **AND** a result dialog SHALL show the code and a join link (`<app URL>#/core/unit-join#code=<code>`), each with a copy-to-clipboard button
- **AND** the result dialog SHALL warn that the code is shown only once and cannot be retrieved later

#### Scenario: Revoke an invitation

- **WHEN** the user clicks revoke on an invitation and confirms
- **THEN** `DELETE /coremgr/api/v1/unit/{unitId}/invite/{inviteId}` SHALL be called and the list SHALL refresh

### Requirement: Join Unit Page

The core plugin SHALL provide a page where any logged-in user joins a unit with an invitation code.

#### Scenario: Open a join link

- **WHEN** a logged-in user opens `#/core/unit-join#code=<code>`
- **THEN** the page SHALL show the code and a Join button
- **AND** the join API SHALL NOT be called until the user clicks Join

#### Scenario: Open a join link while logged out

- **WHEN** a logged-out user opens a join link and logs in
- **THEN** the user SHALL return to the join page with the code filled in

#### Scenario: Enter a code manually

- **WHEN** the page is opened without a code (for example, from the "Join unit" button on the Unit page)
- **THEN** the page SHALL show a code input, and the Join button SHALL be disabled while the input is empty

#### Scenario: Join succeeds

- **WHEN** the user clicks Join and `POST /coremgr/api/v1/unit/join` succeeds
- **THEN** a success notification SHALL be shown and the user SHALL be taken to the Unit page

#### Scenario: Invalid code

- **WHEN** the join API responds `400 err_broker_invite_invalid`
- **THEN** the error display SHALL explain that the code is wrong, expired, used up, or that the unit was deleted

### Requirement: Telemetry Settings Page

The core plugin SHALL provide an admin-only page to view and change the telemetry settings of the process that serves coremgr.

#### Scenario: Load settings

- **WHEN** an admin opens the Telemetry page
- **THEN** the page SHALL call `GET /telemetry` at the root of the coremgr origin (derived from `window.config.coremgr.baseUrl`, not under `/coremgr`)
- **AND** display `logFilter`, `apiSampleRatio`, `mqSampleRatio` and `mqPropagation`

#### Scenario: Change settings

- **WHEN** the admin changes one or more fields and clicks Save
- **THEN** `PATCH /telemetry` SHALL be sent with only the changed fields
- **AND** `apiSampleRatio` and `mqSampleRatio` SHALL validate as numbers from 0 to 1
- **AND** Save SHALL be disabled when nothing has changed or validation fails
- **AND** on `204` a success notification SHALL be shown and the settings SHALL be reloaded

#### Scenario: Scope of the change is explained

- **WHEN** the Telemetry page is displayed
- **THEN** the page SHALL explain that changes apply only to the process that receives the request (one replica when there are several) and are lost when that process restarts
