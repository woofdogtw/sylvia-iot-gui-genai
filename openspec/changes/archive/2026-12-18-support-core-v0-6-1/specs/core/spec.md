# Spec Delta

## MODIFIED Requirements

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
