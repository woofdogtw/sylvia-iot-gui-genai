## MODIFIED Requirements

### Requirement: WAN Configuration Page
The WAN page SHALL display all WAN interfaces from `GET /router/api/v1/net/wan` as cards, each showing the interface ID, current configuration type (disable/ethernet/pppoe), the route metric, and active IPv4 connection info (address, gateway, DNS). Each card SHALL have an edit button that opens a configuration form. The form SHALL support switching between disable, ethernet (static or DHCP), and PPPoE modes with appropriate fields, and a route metric that is either automatic or set manually. When the type is PPPoE, both username and password fields SHALL be required (non-empty), and the username SHALL be trimmed before sending. Saving SHALL call `PUT /router/api/v1/net/wan/{wanId}`.

#### Scenario: Display multiple WAN interfaces
- **WHEN** the router has wan1 (ethernet/static) and wan2 (pppoe)
- **THEN** two cards are shown with their respective configurations and connection info

#### Scenario: Display the route metric
- **WHEN** a WAN configuration contains `metric`
- **THEN** the card shows that value
- **WHEN** a WAN configuration has no `metric`
- **THEN** the card shows "Auto" with the automatic value, which is 100 plus the interface's position in the WAN list (100 for the first, 101 for the second, and so on)

#### Scenario: PPPoE without an address on the WAN interface
- **WHEN** a WAN interface is configured as PPPoE and `conn4.address` is empty
- **THEN** the card shows a neutral PPPoE status with a hint that the address is on the PPP interface, not the "Disconnected" status

#### Scenario: Edit WAN to static ethernet
- **WHEN** the user selects ethernet > static and fills address/gateway/DNS
- **THEN** a PUT request is sent and the card refreshes with new settings

#### Scenario: Disable a WAN interface
- **WHEN** the user selects "disable" for a WAN interface
- **THEN** a PUT with `{ "data": { "type": "disable" } }` is sent

#### Scenario: PPPoE fields required
- **WHEN** the user selects PPPoE type and leaves username or password empty
- **THEN** an inline error is shown and the Save button is disabled until both fields are non-empty

#### Scenario: Manual route metric
- **WHEN** the user selects the manual metric mode and enters an integer from 1 to 4294967295
- **THEN** the PUT request includes `metric` with that value
- **AND** a value outside that range or not an integer shows an inline error and disables Save

#### Scenario: Automatic route metric
- **WHEN** the user selects the automatic metric mode
- **THEN** the PUT request does not include `metric`
- **AND** the edit dialog opens in manual mode with the current value when the configuration contains `metric`, and in automatic mode otherwise

#### Scenario: WAN edit form validation
- **WHEN** the user opens the WAN edit dialog
- **THEN** form validation SHALL run immediately on open
- **AND** the Save button SHALL be disabled until all visible validation rules pass
- **AND** when type is `ethernet/static`, the address (CIDR), gateway (IPv4), and DNS fields SHALL each be validated; the Save button SHALL be disabled if any rule fails
- **AND** when type is `disable`, `ethernet/dhcp`, or `pppoe`, no format validation rules apply to address, gateway and DNS
- **AND** when the metric mode is manual, the metric rule applies regardless of type
