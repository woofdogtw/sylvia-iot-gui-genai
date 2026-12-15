# Spec Delta

## MODIFIED Requirements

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
