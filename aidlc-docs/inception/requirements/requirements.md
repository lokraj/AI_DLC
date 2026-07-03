# Requirements Analysis: Yamaha Y-Connect Factory Integration Platform

## Intent Analysis Summary

| Attribute | Value |
|-----------|-------|
| **User Request** | Build a factory integration platform to automate motorcycle VIN-to-SCCU binding and upload to Yamaha's global Y-Connect database via AWS S3 |
| **Request Type** | New Project (Greenfield) |
| **Scope Estimate** | System-wide (Full-stack: React SPA + Django API + PostgreSQL + Celery + S3 Integration) |
| **Complexity Estimate** | Complex (multi-layer architecture, cryptographic decryption, scheduled jobs, external cloud integration, strict file formatting) |

---

## Functional Requirements

### FR-1: Scanning Console (React SPA)
- **FR-1.1**: Capture Frame Number (VIN) from barcode scanner with length validation (17 or 25 characters)
- **FR-1.2**: Capture Engine Number from barcode scanner with validation (alphanumeric, 17-25 characters)
- **FR-1.3**: Capture SCCU QR Code (24-character encrypted numeric string)
- **FR-1.4**: Auto-focus shift between input fields after successful scan
- **FR-1.5**: Instant sound alerts for success/failure feedback
- **FR-1.6**: Keyboard-only scanner flow (no mouse required)
- **FR-1.7**: Display decrypted CCU ID and Passkey after backend processing

### FR-2: SCCU Decryption Engine
- **FR-2.1**: Implement positional transposition algorithm to decrypt 24-character string
- **FR-2.2**: Extract 14-digit CCU ID (positions 1-14 of original)
- **FR-2.3**: Extract 6-digit Passkey (positions 15-20 of original)
- **FR-2.4**: Discard 4 dummy digits (positions 21-24 of original)
- **FR-2.5**: Decryption mapping:
  - Original digits 1-10 sourced from encrypted positions: [8, 15, 21, 1, 13, 18, 7, 23, 3, 14]
  - Original digits 11-20 sourced from encrypted positions: [11, 2, 17, 20, 9, 22, 24, 6, 16, 4]
  - Original digits 21-24 (dummy) sourced from encrypted positions: [10, 19, 5, 12]
- **FR-2.6**: Output SCCU Code = CCU ID (14 digits) + Passkey (6 digits) = 20-character string

### FR-3: Device-to-Motorcycle Binding
- **FR-3.1**: Create mapping record binding Frame No, Engine No, CCU ID, and Passkey
- **FR-3.2**: Enrich record with Model Code, Model Name, and Model Year from Model Master data
- **FR-3.3**: Model resolution based on VIN structure

### FR-4: Validation & Integrity Checks
- **FR-4.1**: Check for duplicate Frame Number in database
- **FR-4.2**: Check for duplicate CCU ID in database
- **FR-4.3**: Flag duplicate records with 'Duplicate Exception' status
- **FR-4.4**: Route flagged records to Supervisor Review queue (non-blocking to scan line)

### FR-5: Supervisor Review Dashboard
- **FR-5.1**: Display records flagged with 'Duplicate Exception'
- **FR-5.2**: Allow supervisor to approve/override flagged records
- **FR-5.3**: Provide approval workflow for exception handling

### FR-6: Database Record Storage
- **FR-6.1**: Store validated records in PostgreSQL 'VIN_Mappings' table with status='Validated'
- **FR-6.2**: Write JSON audit payload to 'Audit_Logs' table
- **FR-6.3**: Accumulate records under active fiscal year sequence
- **FR-6.4**: Track export status per record (Validated / Exported)

### FR-7: Daily File Generation (Export Engine)
- **FR-7.1**: Celery worker scheduled daily export job
- **FR-7.2**: Fetch all records with status='Validated' and not yet exported
- **FR-7.3**: Generate pipe-delimited UTF-8 file with Unix line endings (LF)
- **FR-7.4**: File format: 6 fields per row:
  - Field 1: Production No Key (char 12, blank)
  - Field 2: SCCU Code (char 20, decrypted CCU ID + Passkey)
  - Field 3: Model Code (char 6)
  - Field 4: Model Name (char 20)
  - Field 5: Model Year (char 4)
  - Field 6: Frame No/VIN (char 25)
- **FR-7.5**: Row format: `|{SCCU_Code}|{Model_Code}|{Model_Name}|{Model_Year}|{Frame_No}|`
- **FR-7.6**: File naming: `{BaseCode}_{DateTime}_{RevisionNo}.data`
- **FR-7.7**: Single sequential revision counter per BaseCode per fiscal year (two-digit zero-padded, increments each export)
- **FR-7.8**: First row is a header with field names

### FR-8: AWS S3 Upload
- **FR-8.1**: Upload using boto3 with secure credentials
- **FR-8.2**: Destination path: `y-mc-prd-common/VIN_MAP_IF/{BaseCode}/`
- **FR-8.3**: Backup path: `y-mc-prd-common/backup/{BaseCode}/`
- **FR-8.4**: Also store local backup copy
- **FR-8.5**: Upload must complete before 04:30 UTC / 13:30 JST daily deadline
- **FR-8.6**: Retry logic for failed uploads

### FR-9: Support Search Console
- **FR-9.1**: Filter and search mappings by date, Frame Number, or Engine Number
- **FR-9.2**: Decrypt and display stored CCU ID for troubleshooting
- **FR-9.3**: Manual upload retry button for network outage recovery

### FR-10: Manual Edit Capability
- **FR-10.1**: Allow edits only before export (record status='Validated')
- **FR-10.2**: Restrict edit access to one designated admin user
- **FR-10.3**: Block edits on already-exported records

### FR-11: Configuration
- **FR-11.1**: BaseCode plant identifier configurable at runtime (defaults to 'MAW' or 'ACI')

---

## Clarified Implementation Details

| Area | Decision |
|------|----------|
| Engine Number Format | Alphanumeric, 17-25 characters (min 17, max 25) |
| Model Master Management | Imported from CSV/Excel periodically by admin |
| Fiscal Year | Configurable start/end date for each year |
| Export Trigger | Manual trigger by operator + configurable automatic schedule |
| Authentication | Simple username/password with role-based access (Django built-in auth) |
| Supervisor Actions | Approve, Reject, or Reassign (send back for re-scan) |
| Export File Structure | Single file containing all models, one shared revision counter per BaseCode |
| DateTime in Filename | YYYYMMDDHHmmss — 14 digits, local time |
| RevisionNo Format | Two-digit zero-padded (00, 01, 02... up to 99) |
| Pipe Delimiter Style | Leading and trailing pipes: `\|field1\|field2\|...\|fieldN\|` |
| Local Backup | Both local filesystem directory AND database record of file metadata |
| File Header | Yes — first row is a header with field names |
| Revision Counter Logic | Single sequential counter per BaseCode per fiscal year (NOT model-wise) |

### User Roles

| Role | Permissions |
|------|------------|
| Operator | Scan console access, manual export trigger |
| Supervisor | Review dashboard, approve/reject/reassign duplicates |
| Admin | All operator + supervisor permissions, manual record edits (pre-export only), Model Master CSV import, system configuration |
| Support Staff | Search console, decrypt CCU IDs for troubleshooting, manual upload retry |

---

## Non-Functional Requirements

### NFR-1: Performance
- **NFR-1.1**: Support ~400 motorcycle scans per day throughput
- **NFR-1.2**: Instant feedback on scanner input (< 200ms UI response)
- **NFR-1.3**: Daily export job completes before 04:30 UTC deadline

### NFR-2: Reliability
- **NFR-2.1**: S3 upload retry logic to handle transient network failures
- **NFR-2.2**: Local backup of all generated files
- **NFR-2.3**: Non-blocking error handling (scanning line never stops due to duplicates)

### NFR-3: Security
- **NFR-3.1**: Secure AWS credential management
- **NFR-3.2**: Admin-only edit permissions
- **NFR-3.3**: Audit trail for all transactions

### NFR-4: Deployment
- **NFR-4.1**: Containerized via Docker Compose
- **NFR-4.2**: Deployed on local Ubuntu Server
- **NFR-4.3**: Nginx reverse proxy + Gunicorn application server
- **NFR-4.4**: Redis broker for Celery

### NFR-5: Data Integrity
- **NFR-5.1**: UTF-8 encoding for all export files
- **NFR-5.2**: Unix line endings (LF) for export files
- **NFR-5.3**: Strict field length enforcement per Yamaha specification

---

## Technology Stack (Specified by User)

| Layer | Technology |
|-------|-----------|
| Frontend | React SPA (keyboard-only scanner flows, sound alerts) |
| Backend API | Python Django REST Framework |
| Database | PostgreSQL 15+ |
| Background Jobs | Celery + Redis broker |
| Cloud Upload | AWS S3 via boto3 |
| Deployment | Docker Compose, Nginx, Gunicorn, Ubuntu Server |

---

## Key Business Rules

1. **BaseCode**: Configurable plant identifier ('MAW' for Morang Auto Works Nepal, 'ACI' alternative)
2. **Duplicate Handling**: Non-blocking — flag and route to supervisor, never stop the line
3. **Manual Edits**: Only before export, only by designated admin
4. **Revision Sequences**: Model-wise parallel, fiscal-year counter (not daily reset)
5. **Engine Number**: Collected for internal tracking/audit only — NOT exported in S3 file
6. **Upload Deadline**: 04:30 UTC / 13:30 JST daily
