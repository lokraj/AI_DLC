# Domain Entities

## Entity Relationship Overview

```
+------------------+       +------------------+       +------------------+
|    User          |       |  VINMapping      |       |  ModelMaster     |
|  (All Roles)     |------>|  (Core Record)   |<------|  (Reference)     |
+------------------+       +--------+---------+       +------------------+
                                    |
                           +--------+--------+
                           |                 |
                    +------+------+   +------+------+
                    |  AuditLog   |   |  ExportJob  |
                    |  (History)  |   |  (Batch)    |
                    +-------------+   +------+------+
                                             |
                                      +------+------+
                                      | FileBackup  |
                                      | (Archive)   |
                                      +-------------+

+------------------+       +------------------+
|  FiscalYear      |------>| RevisionCounter  |
|  (Config)        |       |  (Sequence)      |
+------------------+       +------------------+

+------------------+
|  SystemConfig    |
|  (Key-Value)     |
+------------------+
```

---

## Entity 1: VINMapping (Core Business Object)

**Purpose**: Represents a single motorcycle-to-SCCU device binding

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique record identifier |
| frame_no | CharField(25) | Not null, indexed | Vehicle Identification Number (VIN) |
| engine_no | CharField(25) | Not null | Engine block identifier |
| encrypted_sccu | CharField(24) | Not null | Original encrypted QR string (preserved for audit) |
| ccu_id | CharField(14) | Not null, indexed | Decrypted 14-digit CCU ID |
| passkey | CharField(6) | Not null | Decrypted 6-digit Passkey |
| sccu_code | CharField(20) | Not null | Concatenated CCU ID + Passkey |
| model_code | CharField(6) | Nullable | Resolved model code (e.g., BDG100) |
| model_name | CharField(20) | Nullable | Resolved model name (e.g., MTN155-A) |
| model_year | CharField(4) | Nullable | Resolved model year (e.g., 2026) |
| status | CharField(20) | Not null, indexed | Current record status (see Status Enum) |
| operator_id | ForeignKey(User) | Not null | Operator who performed the scan |
| supervisor_id | ForeignKey(User) | Nullable | Supervisor who reviewed (if exception) |
| assigned_to | ForeignKey(User) | Nullable | Operator assigned for re-scan (if reassigned) |
| export_job_id | ForeignKey(ExportJob) | Nullable | Export batch this record belongs to |
| scanned_at | DateTimeField | Auto (creation) | Timestamp of original scan |
| validated_at | DateTimeField | Nullable | Timestamp when validated |
| exported_at | DateTimeField | Nullable | Timestamp when exported |
| metadata | JSONField | Default {} | Flexible field for additional context |
| duplicate_reason | CharField(100) | Nullable | Reason for duplicate flagging |
| review_notes | TextField | Nullable | Supervisor notes on review |

### Status Enum
| Status | Description | Transitions From | Transitions To |
|--------|-------------|-----------------|----------------|
| `VALIDATED` | Passed all checks, ready for export | (initial) | EXPORTED, DUPLICATE_EXCEPTION |
| `DUPLICATE_EXCEPTION` | Flagged for supervisor review | VALIDATED | VALIDATED, REJECTED, REASSIGNED |
| `REJECTED` | Rejected by supervisor | DUPLICATE_EXCEPTION | (terminal) |
| `REASSIGNED` | Sent back to operator for re-scan | DUPLICATE_EXCEPTION | VALIDATED |
| `EXPORTED` | Included in export file and uploaded | VALIDATED | (terminal) |
| `SUPERSEDED` | Replaced by newer approved record | VALIDATED, EXPORTED | (terminal) |
| `MODEL_NOT_FOUND` | VIN could not be resolved to model | (initial) | VALIDATED (after manual fix) |

### State Transition Diagram

```
                    +---> EXPORTED (terminal)
                    |
(scan) ---> VALIDATED ---+---> DUPLICATE_EXCEPTION --+--> VALIDATED (re-approved)
                    |                                +--> REJECTED (terminal)
                    |                                +--> REASSIGNED --> VALIDATED
                    |
                    +---> MODEL_NOT_FOUND ---> VALIDATED (after admin fix)
                    
VALIDATED/EXPORTED ---> SUPERSEDED (when duplicate approved over it)
```

---

## Entity 2: AuditLog

**Purpose**: Immutable record of all system actions for compliance

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique log entry ID |
| action_type | CharField(50) | Not null, indexed | Type of action performed |
| record_id | Integer | Nullable, indexed | Related VINMapping ID (if applicable) |
| user_id | ForeignKey(User) | Not null | User who performed the action |
| timestamp | DateTimeField | Auto | When the action occurred |
| payload | JSONField | Not null | Full context of the action (before/after values) |
| context | CharField(100) | Nullable | Additional context description |
| ip_address | GenericIPAddressField | Nullable | Client IP for security audit |

### Action Types
| Action Type | Triggered By | Payload Contents |
|-------------|-------------|------------------|
| `SCAN_BINDING` | Operator scan | frame_no, engine_no, ccu_id, model resolved |
| `DUPLICATE_FLAGGED` | System (auto) | reason, conflicting_record_id |
| `EXCEPTION_APPROVED` | Supervisor | record_id, reason, superseded_record_id |
| `EXCEPTION_REJECTED` | Supervisor | record_id, reason |
| `EXCEPTION_REASSIGNED` | Supervisor | record_id, assigned_to, reason |
| `RECORD_EDITED` | Admin | record_id, field_changes (before/after) |
| `EXPORT_GENERATED` | System/Operator | job_id, filename, record_count |
| `UPLOAD_SUCCESS` | System | job_id, s3_path, file_size |
| `UPLOAD_FAILED` | System | job_id, error_message, retry_count |
| `UPLOAD_RETRY` | Support | job_id, triggered_by |
| `MODEL_IMPORTED` | Admin | file_name, added_count, updated_count |
| `CONFIG_CHANGED` | Admin | key, old_value, new_value |
| `USER_CREATED` | Admin | username, role |
| `USER_DEACTIVATED` | Admin | username |
| `DATA_ACCESSED` | Support | record_id, fields_viewed |

---

## Entity 3: ModelMaster

**Purpose**: Reference data for motorcycle model resolution from VIN

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique model ID |
| model_code | CharField(6) | Not null, unique indexed | Product code (e.g., BDG100) |
| model_name | CharField(20) | Not null | User-friendly name (e.g., MTN155-A) |
| model_year | CharField(4) | Not null | Production year |
| vin_pattern | CharField(25) | Not null, indexed | VIN pattern/prefix for matching |
| is_active | BooleanField | Default True | Whether this model is currently in production |
| created_at | DateTimeField | Auto | When imported |
| updated_at | DateTimeField | Auto | Last update timestamp |

---

## Entity 4: ExportJob

**Purpose**: Tracks each export file generation and upload attempt

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique job ID |
| filename | CharField(100) | Not null | Generated filename (e.g., MAW_20260630210707_00.data) |
| base_code | CharField(10) | Not null | Plant BaseCode used |
| revision_no | IntegerField | Not null | Revision number used (0-99) |
| status | CharField(20) | Not null, indexed | Job status |
| record_count | IntegerField | Default 0 | Number of records in this export |
| file_size_bytes | IntegerField | Nullable | Generated file size |
| generated_at | DateTimeField | Nullable | When file was generated |
| uploaded_at | DateTimeField | Nullable | When successfully uploaded to S3 |
| s3_destination_path | CharField(200) | Nullable | S3 destination key |
| s3_backup_path | CharField(200) | Nullable | S3 backup key |
| error_message | TextField | Nullable | Error details if failed |
| retry_count | IntegerField | Default 0 | Number of upload retries attempted |
| triggered_by | ForeignKey(User) | Not null | User who triggered (or system for scheduled) |
| fiscal_year_id | ForeignKey(FiscalYear) | Not null | Fiscal year this export belongs to |

### Export Job Status Enum
| Status | Description |
|--------|-------------|
| `IN_PROGRESS` | File generation started |
| `GENERATED` | File created, upload pending |
| `UPLOADING` | S3 upload in progress |
| `COMPLETED` | Upload successful |
| `UPLOAD_FAILED` | Upload failed after all retries |
| `NO_RECORDS` | No records to export |
| `FAILED` | File generation failed |

---

## Entity 5: FileBackup

**Purpose**: Metadata for locally backed-up export files

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique backup ID |
| export_job_id | ForeignKey(ExportJob) | Not null | Related export job |
| filename | CharField(100) | Not null | File name |
| file_path | CharField(500) | Not null | Absolute local filesystem path |
| file_hash | CharField(64) | Not null | SHA-256 hash for integrity verification |
| record_count | IntegerField | Not null | Number of records in file |
| generated_at | DateTimeField | Not null | When file was created |
| upload_status | CharField(20) | Not null | Mirror of export job upload status |

---

## Entity 6: FiscalYear

**Purpose**: Configurable fiscal year periods for revision counter management

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique fiscal year ID |
| start_date | DateField | Not null | Fiscal year start |
| end_date | DateField | Not null | Fiscal year end |
| is_active | BooleanField | Default False | Currently active fiscal year |
| created_at | DateTimeField | Auto | When configured |

### Constraints
- No overlapping date ranges allowed
- Exactly one fiscal year must be active at any time
- Start date must be before end date

---

## Entity 7: RevisionCounter

**Purpose**: Sequential file revision counter per BaseCode per fiscal year

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique counter ID |
| base_code | CharField(10) | Not null | Plant identifier |
| fiscal_year_id | ForeignKey(FiscalYear) | Not null | Associated fiscal year |
| current_value | IntegerField | Default 0 | Current counter value (0-99) |
| last_incremented_at | DateTimeField | Nullable | When last incremented |

### Constraints
- Unique together: (base_code, fiscal_year_id)
- Value range: 0 to 99 (two-digit zero-padded)
- Atomic increment (database-level locking to prevent race conditions)

---

## Entity 8: SystemConfig

**Purpose**: Runtime configuration key-value store

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique config ID |
| key | CharField(50) | Not null, unique | Configuration key |
| value | TextField | Not null | Configuration value |
| description | CharField(200) | Nullable | Human-readable description |
| updated_at | DateTimeField | Auto | Last modified |
| updated_by | ForeignKey(User) | Nullable | Who last changed it |

### Required Configuration Keys
| Key | Default | Description |
|-----|---------|-------------|
| `BASE_CODE` | `MAW` | Plant identifier for filenames |
| `EXPORT_SCHEDULE_TIME` | `null` | HH:MM local time for auto export (null = disabled) |
| `S3_BUCKET_NAME` | — | Yamaha S3 bucket name |
| `S3_ACCESS_KEY_ID` | — | AWS access key (encrypted at rest) |
| `S3_SECRET_ACCESS_KEY` | — | AWS secret key (encrypted at rest) |
| `S3_REGION` | `ap-northeast-1` | AWS region |
| `S3_DESTINATION_PREFIX` | `y-mc-prd-common/VIN_MAP_IF/` | Upload path prefix |
| `S3_BACKUP_PREFIX` | `y-mc-prd-common/backup/` | Backup path prefix |
| `LOCAL_BACKUP_DIR` | `/backups/` | Local backup directory path |
| `UPLOAD_DEADLINE_UTC` | `04:30` | Daily upload deadline (HH:MM UTC) |

---

## Entity 9: User (Extended Django User)

**Purpose**: System users with role-based access

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | Integer (PK) | Auto-increment | Unique user ID |
| username | CharField(150) | Not null, unique | Login username |
| password | CharField(128) | Not null | Hashed password (Django's make_password) |
| role | CharField(20) | Not null | User role (see Role Enum) |
| full_name | CharField(100) | Not null | Display name |
| is_active | BooleanField | Default True | Account active status |
| created_at | DateTimeField | Auto | Account creation date |
| last_login | DateTimeField | Nullable | Last successful login |

### Role Enum
| Role | Permissions |
|------|------------|
| `OPERATOR` | Scanning console, manual export trigger |
| `SUPERVISOR` | Review dashboard, approve/reject/reassign, daily summary |
| `ADMIN` | All permissions: config, user mgmt, model import, record edit |
| `SUPPORT` | Search console, decrypt view, upload retry |
