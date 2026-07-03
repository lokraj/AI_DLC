# User Stories: Yamaha Y-Connect Factory Integration Platform

## Story Organization
- **Breakdown Approach**: User Journey-Based
- **Acceptance Criteria**: BDD-style (Given/When/Then)
- **Error Handling**: Separate stories per error scenario
- **Sizing**: T-shirt (S/M/L/XL)
- **Personas**: Rajesh (Operator), Sunita (Supervisor), Bikash (Admin), Anita (Support)

---

# Epic 1: Operator Scanning Journey

## US-1.1: Operator Login
**As** Rajesh (Operator),  
**I want to** log into the scanning console at the start of my shift,  
**So that** my scans are associated with my operator ID for audit tracking.

**Size**: S

**Acceptance Criteria**:
- Given I am at the scanning workstation, When I enter my username and password, Then I am authenticated and the scanning console loads
- Given I enter incorrect credentials, When I submit the login form, Then I see an error message and an audio alert plays
- Given I am logged in, When the session is active, Then my operator ID is attached to all scan records

---

## US-1.2: Frame Number (VIN) Scan
**As** Rajesh (Operator),  
**I want to** scan the motorcycle's frame number barcode,  
**So that** the VIN is captured and validated as the first step of binding.

**Size**: M

**Acceptance Criteria**:
- Given I am on the scanning console, When I scan a frame barcode, Then the Frame Number field is populated with the scanned value
- Given a valid Frame Number (17 or 25 alphanumeric characters), When validation runs, Then a success sound plays and cursor auto-focuses to Engine Number field
- Given an invalid Frame Number (not 17 or 25 characters), When validation runs, Then an error sound plays and the field is highlighted red with message "Invalid Frame Number length"
- Given a valid Frame Number, When it is captured, Then it is stored in the frontend state for the current transaction

---

## US-1.3: Engine Number Scan
**As** Rajesh (Operator),  
**I want to** scan the motorcycle's engine number barcode,  
**So that** the engine identifier is captured for internal tracking and audit.

**Size**: M

**Acceptance Criteria**:
- Given the Frame Number is already captured, When I scan the engine barcode, Then the Engine Number field is populated
- Given a valid Engine Number (alphanumeric, 17-25 characters), When validation runs, Then a success sound plays and cursor auto-focuses to SCCU QR field
- Given an invalid Engine Number (outside 17-25 character range), When validation runs, Then an error sound plays and the field is highlighted red
- Given a valid Engine Number, When stored, Then it is marked as internal-only (not included in export files)

---

## US-1.4: SCCU QR Code Scan
**As** Rajesh (Operator),  
**I want to** scan the SCCU device's QR code,  
**So that** the encrypted device string is sent for decryption and binding.

**Size**: M

**Acceptance Criteria**:
- Given Frame and Engine numbers are captured, When I scan the SCCU QR code, Then the 24-character encrypted string is captured
- Given a valid 24-character numeric string, When captured, Then it is immediately sent to the backend for decryption
- Given an invalid SCCU QR (not 24 numeric characters), When validation runs, Then an error sound plays and the field shows "Invalid SCCU QR format"
- Given successful backend decryption, When the response returns, Then the decrypted CCU ID and Passkey are displayed on screen

---

## US-1.5: Binding Confirmation
**As** Rajesh (Operator),  
**I want to** see a clear confirmation that the motorcycle and SCCU device are successfully bound,  
**So that** I know the record is saved and I can proceed to the next bike.

**Size**: S

**Acceptance Criteria**:
- Given all three scans are valid and decryption succeeded, When binding is confirmed, Then a success sound plays and a green confirmation banner appears
- Given binding is successful, When confirmed, Then the screen displays Frame No, CCU ID, and Model Name briefly
- Given binding is confirmed, When I am ready for the next bike, Then all fields reset automatically after 3 seconds (or on next scan)
- Given a binding failure occurs, When the error is returned, Then a failure sound plays and the error reason is displayed

---

## US-1.6: Continuous Scanning Flow
**As** Rajesh (Operator),  
**I want to** scan motorcycles continuously without interruption,  
**So that** I can maintain my production pace of 100-200 bikes per shift.

**Size**: S

**Acceptance Criteria**:
- Given a binding is complete, When the confirmation displays, Then the console auto-resets for the next motorcycle within 3 seconds
- Given the system encounters a duplicate, When flagged, Then scanning is NOT blocked — the record is routed to supervisor and I continue to the next bike
- Given the system is processing a previous scan, When I start a new Frame scan, Then the new transaction begins independently

---

## US-1.7: Manual Export Trigger
**As** Rajesh (Operator),  
**I want to** trigger the daily export manually at the end of my shift,  
**So that** all validated records are compiled and uploaded to Yamaha.

**Size**: S

**Acceptance Criteria**:
- Given I am logged in as an Operator, When I click the "Export" button, Then the system initiates the export job for all un-exported validated records
- Given the export is triggered, When processing begins, Then a progress indicator shows the export status
- Given the export completes successfully, When finished, Then a success message displays with the filename and record count

---

# Epic 2: Decryption & Binding Engine

## US-2.1: SCCU QR Decryption
**As** the system,  
**I want to** decrypt the 24-character SCCU QR string using positional transposition,  
**So that** the real CCU ID and Passkey are extracted for binding.

**Size**: L

**Acceptance Criteria**:
- Given a 24-character encrypted numeric string, When decryption executes, Then the positional transposition algorithm reconstructs the original 24-digit layout
- Given the original layout is reconstructed, When extraction runs, Then digits 1-14 are returned as CCU ID (14 characters)
- Given the original layout is reconstructed, When extraction runs, Then digits 15-20 are returned as Passkey (6 characters)
- Given the original layout is reconstructed, When extraction runs, Then digits 21-24 (dummy) are discarded
- Given the decryption succeeds, When the SCCU Code is assembled, Then it equals CCU ID + Passkey = 20-character string

---

## US-2.2: Model Details Enrichment
**As** the system,  
**I want to** resolve the Model Code, Model Name, and Model Year from the VIN,  
**So that** the mapping record is complete with motorcycle identification details.

**Size**: M

**Acceptance Criteria**:
- Given a valid Frame Number (VIN), When model resolution runs, Then the system looks up the Model Master data in PostgreSQL
- Given a matching model is found, When enrichment completes, Then Model Code (6 chars), Model Name (up to 20 chars), and Model Year (4 chars) are appended to the record
- Given no matching model is found, When resolution fails, Then the record is flagged with "Model Not Found" error and routed to supervisor

---

## US-2.3: Duplicate Frame Number Detection
**As** the system,  
**I want to** check if a Frame Number has already been bound,  
**So that** duplicate motorcycle mappings are prevented.

**Size**: M

**Acceptance Criteria**:
- Given a new binding record, When duplicate check runs on Frame Number, Then the database is queried for existing records with the same Frame Number
- Given a duplicate Frame Number is found, When detection completes, Then the record is flagged with status 'Duplicate Exception'
- Given a duplicate is detected, When flagged, Then the record is routed to the Supervisor Review queue
- Given a duplicate is detected, When the operator is notified, Then scanning is NOT blocked — operator can proceed to next bike

---

## US-2.4: Duplicate CCU ID Detection
**As** the system,  
**I want to** check if a CCU ID has already been bound to another motorcycle,  
**So that** one SCCU device is never mapped to multiple vehicles.

**Size**: M

**Acceptance Criteria**:
- Given a new binding record with decrypted CCU ID, When duplicate check runs, Then the database is queried for existing records with the same CCU ID
- Given a duplicate CCU ID is found, When detection completes, Then the record is flagged with status 'Duplicate Exception'
- Given a duplicate CCU ID is detected, When flagged, Then the record is routed to the Supervisor Review queue with reason "CCU ID already bound"
- Given a duplicate is detected, When the operator is notified, Then scanning is NOT blocked

---

# Epic 3: Supervisor Review Journey

## US-3.1: View Exception Queue
**As** Sunita (Supervisor),  
**I want to** see all flagged duplicate/exception records in a review dashboard,  
**So that** I can quickly assess and resolve data conflicts.

**Size**: M

**Acceptance Criteria**:
- Given I am logged in as Supervisor, When I open the Review Dashboard, Then I see a list of all records with status 'Duplicate Exception'
- Given there are exception records, When displayed, Then each shows Frame Number, CCU ID, timestamp, operator name, and reason for flagging
- Given there are exception records, When displayed, Then they are sorted by timestamp (newest first)
- Given there are no exception records, When I open the dashboard, Then a "No pending exceptions" message is displayed

---

## US-3.2: Approve Exception Record
**As** Sunita (Supervisor),  
**I want to** approve a flagged record to override the duplicate check,  
**So that** legitimate re-scans or intentional replacements are saved as valid mappings.

**Size**: M

**Acceptance Criteria**:
- Given I am viewing an exception record, When I click "Approve", Then the record status changes from 'Duplicate Exception' to 'Validated'
- Given I approve a record, When the status updates, Then the previous conflicting record is marked as 'Superseded'
- Given I approve a record, When saved, Then an audit log entry records my supervisor ID, timestamp, and approval reason
- Given I approve a record, When complete, Then the record becomes eligible for the next daily export

---

## US-3.3: Reject Exception Record
**As** Sunita (Supervisor),  
**I want to** reject a flagged record that appears to be a scanning error,  
**So that** incorrect data does not enter the export pipeline.

**Size**: S

**Acceptance Criteria**:
- Given I am viewing an exception record, When I click "Reject", Then I am prompted to enter a rejection reason
- Given I provide a reason and confirm, When rejected, Then the record status changes to 'Rejected'
- Given a record is rejected, When saved, Then it is excluded from export and an audit log entry is created
- Given a record is rejected, When complete, Then the original (non-duplicate) record remains unchanged

---

## US-3.4: Reassign Exception Record
**As** Sunita (Supervisor),  
**I want to** reassign a flagged record back to an operator for re-scanning,  
**So that** the operator can physically verify and re-scan the correct motorcycle.

**Size**: M

**Acceptance Criteria**:
- Given I am viewing an exception record, When I click "Reassign", Then I can select an operator to reassign to
- Given I reassign a record, When saved, Then the record status changes to 'Reassigned' and appears in the operator's pending queue
- Given a record is reassigned, When the operator re-scans, Then the new scan data replaces the flagged record
- Given I reassign a record, When complete, Then an audit log entry records the reassignment with supervisor ID and reason

---

## US-3.5: Monitor Daily Progress
**As** Sunita (Supervisor),  
**I want to** see a summary of today's scanning progress,  
**So that** I can track production pace and identify issues early.

**Size**: S

**Acceptance Criteria**:
- Given I am on the Supervisor Dashboard, When I view the summary, Then I see total bikes scanned today, validated count, exception count, and exported count
- Given the export deadline is approaching, When less than 2 hours remain, Then a warning indicator is displayed
- Given the daily export has completed, When I check status, Then I see the export result (success/failure) with filename and record count

---

# Epic 4: Export & Upload Journey

## US-4.1: Daily File Generation
**As** the system,  
**I want to** compile all validated, un-exported records into a pipe-delimited data file,  
**So that** Yamaha's global database receives the day's motorcycle-SCCU mappings.

**Size**: XL

**Acceptance Criteria**:
- Given there are records with status='Validated' and not yet exported, When the export job runs, Then a pipe-delimited UTF-8 file with Unix line endings (LF) is generated
- Given the file is generated, When the header row is written, Then it contains field names for all 6 fields
- Given the file is generated, When data rows are written, Then each row follows the format: `|{Prod_No_Key}|{SCCU_Code}|{Model_Code}|{Model_Name}|{Model_Year}|{Frame_No}|`
- Given the file is generated, When Production No Key field is written, Then it is blank (12-char space)
- Given the file is generated, When the filename is created, Then it follows: `{BaseCode}_{YYYYMMDDHHmmss}_{RevisionNo}.data` (local time, 2-digit zero-padded revision)

---

## US-4.2: Revision Counter Management
**As** the system,  
**I want to** maintain a sequential revision counter per BaseCode per fiscal year,  
**So that** each export file has a unique, incrementing identifier.

**Size**: M

**Acceptance Criteria**:
- Given a new export is triggered, When the filename is generated, Then the revision counter increments by 1 from the last value
- Given the fiscal year has just started, When the first export runs, Then the revision counter starts at 00
- Given the revision counter reaches 99, When the next export runs, Then the system handles overflow appropriately (error or roll to 00 with warning)
- Given the fiscal year is configurable, When the configured start date arrives, Then the counter resets to 00

---

## US-4.3: AWS S3 Upload
**As** the system,  
**I want to** upload the generated data file to Yamaha's S3 bucket,  
**So that** Yamaha's global Y-Connect database receives the mapping data.

**Size**: L

**Acceptance Criteria**:
- Given a data file is generated, When upload initiates, Then boto3 signs the transfer with secure credentials from settings
- Given upload is in progress, When the file is transmitted, Then it is placed at `y-mc-prd-common/VIN_MAP_IF/{BaseCode}/`
- Given upload succeeds, When confirmed, Then a backup copy is placed at `y-mc-prd-common/backup/{BaseCode}/`
- Given upload succeeds, When complete, Then all included records are marked as status='Exported'
- Given upload fails, When a transient error occurs, Then the system retries up to 3 times with exponential backoff

---

## US-4.4: Local Backup Storage
**As** the system,  
**I want to** save a local copy of each exported file and record metadata in the database,  
**So that** files can be recovered even if cloud access is lost.

**Size**: M

**Acceptance Criteria**:
- Given a data file is generated, When backup runs, Then the file is saved to the local filesystem at `/backups/{BaseCode}/`
- Given a file is backed up locally, When metadata is recorded, Then the database stores: filename, file path, record count, generation timestamp, upload status, and file hash
- Given a backup exists, When queried, Then the system can retrieve the file by filename or date range

---

## US-4.5: Automatic Scheduled Export
**As** Bikash (Admin),  
**I want to** configure an automatic export schedule,  
**So that** the system exports daily without requiring manual operator intervention.

**Size**: M

**Acceptance Criteria**:
- Given I am an Admin, When I configure the export schedule, Then I can set a specific time (HH:MM in local time) for automatic daily export
- Given a schedule is configured, When the configured time arrives, Then Celery Beat triggers the export job automatically
- Given the automatic export runs, When complete, Then a notification is sent to the Supervisor dashboard
- Given the automatic export fails, When retry is exhausted, Then an alert is sent to Admin and Support staff

---

# Epic 5: Admin Management Journey

## US-5.1: Model Master CSV Import
**As** Bikash (Admin),  
**I want to** import motorcycle model data from a CSV/Excel file,  
**So that** the system can resolve Model Code, Name, and Year from VIN structures.

**Size**: L

**Acceptance Criteria**:
- Given I am logged in as Admin, When I navigate to Model Master management, Then I see an import interface with file upload
- Given I upload a valid CSV/Excel file, When import processes, Then new model records are added to the Model Master table
- Given I upload a file with existing model codes, When import processes, Then existing records are updated (upsert behavior)
- Given I upload an invalid file (wrong format/columns), When validation runs, Then an error message lists the specific issues found
- Given import succeeds, When complete, Then a summary shows records added, updated, and any skipped with reasons

---

## US-5.2: Manual Record Edit (Pre-Export)
**As** Bikash (Admin),  
**I want to** edit a mapping record that has not yet been exported,  
**So that** operator scanning errors can be corrected before data reaches Yamaha.

**Size**: M

**Acceptance Criteria**:
- Given I am logged in as Admin, When I search for a record with status='Validated', Then I can select it for editing
- Given I am editing a record, When I modify fields, Then I can change Frame No, Engine No, or SCCU-related fields
- Given I save edits, When the record is updated, Then an audit log entry records the original values, new values, admin ID, and timestamp
- Given a record has status='Exported', When I attempt to edit, Then the system blocks the edit with message "Cannot edit exported records"

---

## US-5.3: System Configuration - BaseCode
**As** Bikash (Admin),  
**I want to** configure the plant BaseCode identifier,  
**So that** export files are named correctly for the factory's identity.

**Size**: S

**Acceptance Criteria**:
- Given I am in system settings, When I set the BaseCode, Then it is stored and used in all subsequent file naming
- Given I change the BaseCode, When saved, Then the change takes effect for the next export (does not affect previous files)
- Given a BaseCode is set, When an export runs, Then the filename uses the configured BaseCode (e.g., 'MAW' or 'ACI')

---

## US-5.4: System Configuration - Fiscal Year
**As** Bikash (Admin),  
**I want to** configure the fiscal year start and end dates,  
**So that** revision counters reset correctly at the fiscal year boundary.

**Size**: M

**Acceptance Criteria**:
- Given I am in system settings, When I configure fiscal year, Then I can set a start date and end date
- Given the fiscal year changes, When the new start date arrives, Then the revision counter resets to 00
- Given I configure a new fiscal year, When saved, Then the system validates there are no gaps or overlaps with previous fiscal years

---

## US-5.5: User Account Management
**As** Bikash (Admin),  
**I want to** create, modify, and deactivate user accounts with role assignments,  
**So that** only authorized personnel access the system with appropriate permissions.

**Size**: M

**Acceptance Criteria**:
- Given I am logged in as Admin, When I create a new user, Then I can assign a role (Operator, Supervisor, Admin, Support)
- Given I create a user, When saved, Then the user can log in with the credentials I set
- Given I deactivate a user, When saved, Then that user can no longer log in but their historical records remain
- Given I modify a user's role, When saved, Then their access permissions change immediately

---

# Epic 6: Support Staff Journey

## US-6.1: Search Mapping Records
**As** Anita (Support Staff),  
**I want to** search mapping records by Frame Number, Engine Number, or date range,  
**So that** I can quickly find relevant records when troubleshooting pairing issues.

**Size**: M

**Acceptance Criteria**:
- Given I am logged in as Support, When I enter a Frame Number in the search field, Then matching records are displayed
- Given I am logged in as Support, When I enter an Engine Number, Then matching records are displayed
- Given I am logged in as Support, When I select a date range, Then all records within that range are displayed
- Given search results are returned, When displayed, Then each record shows Frame No, Engine No, CCU ID, Model Name, status, and timestamp
- Given no results match, When search completes, Then a "No records found" message is displayed

---

## US-6.2: Decrypt CCU ID for Troubleshooting
**As** Anita (Support Staff),  
**I want to** view the decrypted CCU ID and Passkey for a specific record,  
**So that** I can verify the correct SCCU pairing when customers report Bluetooth issues.

**Size**: S

**Acceptance Criteria**:
- Given I am viewing a search result, When I click "View Details", Then the full decrypted CCU ID (14 digits) and Passkey (6 digits) are displayed
- Given I view decrypted details, When displayed, Then the information is formatted clearly for phone/email communication to dealers
- Given I access decryption details, When viewed, Then an audit log records who accessed the data and when

---

## US-6.3: Manual Upload Retry
**As** Anita (Support Staff),  
**I want to** manually retry a failed S3 upload,  
**So that** network outages near the deadline don't permanently block data delivery.

**Size**: M

**Acceptance Criteria**:
- Given an export file exists with upload status='Failed', When I view it in the support console, Then a "Retry Upload" button is visible
- Given I click "Retry Upload", When the upload initiates, Then the system attempts S3 upload with the existing file
- Given retry succeeds, When complete, Then the upload status changes to 'Uploaded' and a success message displays
- Given retry fails again, When the error occurs, Then the error details are displayed and the file remains available for future retry
- Given a retry succeeds after the deadline, When uploaded, Then the system logs it as "Late Upload" for reporting

---

# Epic 7: System Setup & Onboarding

## US-7.1: Initial Model Master Import
**As** Bikash (Admin),  
**I want to** perform the first-time import of the Model Master data,  
**So that** the system can resolve motorcycle models from VIN structures from day one.

**Size**: M

**Acceptance Criteria**:
- Given the system is freshly deployed, When I navigate to Model Master, Then the table is empty with a prompt to import
- Given I upload the initial CSV, When import completes, Then all model entries are available for VIN resolution
- Given the import succeeds, When I verify, Then I can see all imported models listed with Code, Name, and Year

---

## US-7.2: Configure Plant Identity
**As** Bikash (Admin),  
**I want to** configure the plant's BaseCode and initial fiscal year settings on first use,  
**So that** the system generates correct filenames and tracks revisions properly.

**Size**: S

**Acceptance Criteria**:
- Given the system is freshly deployed, When I open system settings, Then I am guided to configure BaseCode and fiscal year
- Given I set BaseCode to 'MAW', When saved, Then all future exports use 'MAW' in filenames
- Given I set fiscal year dates, When saved, Then the revision counter initializes at 00 for the current period

---

## US-7.3: Create Initial User Accounts
**As** Bikash (Admin),  
**I want to** create user accounts for all operators, supervisors, and support staff,  
**So that** each team member can access their appropriate system interface.

**Size**: S

**Acceptance Criteria**:
- Given I am the initial admin, When I create operator accounts, Then each operator can log in to the scanning console
- Given I create supervisor accounts, When saved, Then supervisors can access the review dashboard
- Given I create support accounts, When saved, Then support staff can access the search console
- Given all accounts are created, When users log in, Then they only see interfaces matching their role

---

## US-7.4: Configure AWS S3 Credentials
**As** Bikash (Admin),  
**I want to** configure the AWS S3 access credentials and bucket path,  
**So that** the system can securely upload files to Yamaha's cloud storage.

**Size**: S

**Acceptance Criteria**:
- Given I am in system settings, When I enter S3 credentials (access key, secret key, bucket name), Then they are stored securely
- Given credentials are configured, When I click "Test Connection", Then the system verifies S3 access and reports success/failure
- Given valid credentials are saved, When an export upload runs, Then it uses the configured credentials for authentication

---

# Epic 8: Error & Edge Case Scenarios

## US-8.1: Invalid Frame Number Scan
**As** Rajesh (Operator),  
**I want to** see a clear error when I accidentally scan a damaged or wrong barcode,  
**So that** I can immediately re-scan the correct barcode without confusion.

**Size**: S

**Acceptance Criteria**:
- Given I scan a barcode that produces fewer than 17 characters, When validation fails, Then an error sound plays and message shows "Frame Number too short (minimum 17 characters)"
- Given I scan a barcode that produces more than 25 characters, When validation fails, Then an error sound plays and message shows "Frame Number too long (maximum 25 characters)"
- Given a validation error occurs, When displayed, Then the field remains active for re-scanning without navigating away

---

## US-8.2: Invalid SCCU QR Scan
**As** Rajesh (Operator),  
**I want to** see a clear error when the SCCU QR code scan fails or is unreadable,  
**So that** I can attempt a re-scan or flag the SCCU device as defective.

**Size**: S

**Acceptance Criteria**:
- Given I scan a QR that produces non-numeric characters, When validation fails, Then error shows "SCCU QR must be numeric only"
- Given I scan a QR that is not 24 characters, When validation fails, Then error shows "SCCU QR must be exactly 24 digits"
- Given repeated scan failures on the same SCCU, When 3 attempts fail, Then the system suggests "Device may be defective — contact supervisor"

---

## US-8.3: Network Failure During Upload
**As** the system,  
**I want to** handle network failures gracefully during S3 upload,  
**So that** data is never lost and upload can be retried.

**Size**: M

**Acceptance Criteria**:
- Given an upload is in progress, When a network timeout occurs, Then the system retries up to 3 times with exponential backoff (5s, 15s, 45s)
- Given all retries are exhausted, When upload ultimately fails, Then the file status is set to 'Upload Failed' and an alert is sent to Support
- Given upload fails, When the file is preserved, Then it remains on local disk and in the database ready for manual retry
- Given upload fails near the deadline, When Support is alerted, Then the alert includes time remaining before deadline

---

## US-8.4: Duplicate Handling Without Blocking Production
**As** Rajesh (Operator),  
**I want** duplicate detection to never stop my scanning workflow,  
**So that** the assembly line maintains production pace regardless of data conflicts.

**Size**: S

**Acceptance Criteria**:
- Given I scan a Frame Number that already exists, When duplicate is detected, Then a brief warning toast appears but the console resets for next bike
- Given a duplicate is flagged, When I continue scanning, Then my next scan starts a fresh transaction immediately
- Given a duplicate occurs, When the record is routed to supervisor, Then no action is required from me as operator

---

## US-8.5: Export Deadline Pressure
**As** Sunita (Supervisor),  
**I want to** receive warnings when the upload deadline is approaching,  
**So that** I can ensure the export is triggered in time.

**Size**: S

**Acceptance Criteria**:
- Given the current time is within 2 hours of 04:30 UTC, When I view the dashboard, Then a yellow warning banner shows "Upload deadline approaching"
- Given the current time is within 30 minutes of 04:30 UTC, When I view the dashboard, Then a red urgent banner shows "Upload deadline imminent — ensure export is complete"
- Given the deadline has passed without a successful upload, When I view the dashboard, Then a critical alert shows "Deadline missed — contact support for manual retry"

---
