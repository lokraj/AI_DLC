# Services & Orchestration

## Service Layer Overview

The system uses a layered service architecture within a single Django app:

```
Controllers (DRF ViewSets/Views)  →  Services (Business Logic)  →  Models (Data Access)
         ↕                                    ↕
   WebSocket Handler                    Celery Tasks
```

---

## Service 1: Scan Orchestration Service

**Purpose**: Coordinates the complete scan-to-binding flow

**Trigger**: Operator submits 3 scans (Frame + Engine + SCCU QR)

**Orchestration Flow**:
1. Receive scan data from Scanning Controller
2. Validate all three inputs
3. Call Decryption Engine with SCCU QR string
4. Call Binding Service to create mapping record
5. Call Model Master Service to enrich with model details
6. Call Validation Service to check duplicates
7. If valid → persist as 'Validated' + call Audit Service
8. If duplicate → flag and route to Supervisor + call Audit Service
9. Push result to operator via WebSocket Handler

**Error Handling**:
- Validation failure → return error immediately via WebSocket
- Decryption failure → return error with "Invalid SCCU QR" message
- Model not found → flag record, route to supervisor
- Database error → retry once, then return error

---

## Service 2: Export Orchestration Service

**Purpose**: Coordinates daily file generation, upload, and backup

**Trigger**: Manual button click (Operator/Admin) OR Celery Beat schedule

**Orchestration Flow**:
1. Create ExportJob record with status 'In Progress'
2. Call Export Service to fetch all un-exported validated records
3. Call Export Service to get next revision number
4. Call Export Service to generate filename
5. Call Export Service to build header + data rows → write file
6. Call Backup Service to save local copy + record metadata
7. Call S3 Upload Service to upload to destination path
8. Call S3 Upload Service to copy to backup path
9. Call Export Service to mark records as 'Exported'
10. Update ExportJob status to 'Completed'
11. Call Audit Service to log export event

**Error Handling**:
- No records to export → set job status 'No Records', return message
- File generation failure → set job status 'Failed', log error
- S3 upload failure → retry 3x with backoff, then set status 'Upload Failed'
- Partial failure → records remain 'Validated' for next export attempt

---

## Service 3: Supervisor Review Service

**Purpose**: Manages the exception review workflow

**Trigger**: Supervisor action (approve/reject/reassign)

**Orchestration Flow (Approve)**:
1. Validate supervisor has permission
2. Update record status: 'Duplicate Exception' → 'Validated'
3. Mark conflicting record as 'Superseded' (if applicable)
4. Call Audit Service to log approval

**Orchestration Flow (Reject)**:
1. Validate supervisor has permission
2. Update record status: 'Duplicate Exception' → 'Rejected'
3. Call Audit Service to log rejection with reason

**Orchestration Flow (Reassign)**:
1. Validate supervisor has permission
2. Update record status: 'Duplicate Exception' → 'Reassigned'
3. Associate with target operator for re-scan
4. Call Audit Service to log reassignment

---

## Service 4: Admin Configuration Service

**Purpose**: Manages system-wide settings and data imports

**Trigger**: Admin actions via Admin Panel

**Orchestration Flows**:

**Model Master Import**:
1. Validate file format (CSV/Excel)
2. Parse rows and validate each entry
3. Upsert into ModelMaster table
4. Call Audit Service to log import summary

**Record Edit**:
1. Verify record status is 'Validated' (not 'Exported')
2. Capture original values
3. Apply edits
4. Call Audit Service with before/after payload

**System Config Update**:
1. Validate config key and value
2. Update SystemConfig table
3. If export schedule changed → update Celery Beat schedule
4. Call Audit Service to log config change

---

## Service 5: Support Search Service

**Purpose**: Provides record lookup and upload retry for support staff

**Trigger**: Support staff search or retry action

**Orchestration Flow (Search)**:
1. Parse search criteria (frame_no, engine_no, date range)
2. Query VINMapping with filters
3. For detail view: call Decryption Engine to display CCU ID
4. Call Audit Service to log data access

**Orchestration Flow (Retry Upload)**:
1. Locate ExportJob with status 'Upload Failed'
2. Verify file exists on local disk
3. Call S3 Upload Service to retry
4. Update ExportJob status on success
5. Call Audit Service to log retry result

---

## Celery Task Definitions

| Task Name | Schedule | Service Called | Purpose |
|-----------|----------|---------------|---------|
| `task_export_daily` | Configurable (Celery Beat) | Export Orchestration Service | Automatic scheduled export |
| `task_upload_retry` | On-demand | S3 Upload Service | Manual retry via Support console |
| `task_deadline_check` | Every 30 minutes | Notification Service | Check deadline proximity, send alerts |

---

## WebSocket Channel Design

| Channel | Purpose | Subscribers | Publishers |
|---------|---------|-------------|-----------|
| `scan.{operator_id}` | Real-time scan feedback | Scanning Console (operator) | Scan Orchestration Service |
| `notifications.{role}` | System notifications | Dashboard views | Deadline check task, Export task |

---

## API Endpoint Summary

### REST Endpoints

| Endpoint | Method | Controller | Purpose |
|----------|--------|-----------|---------|
| `/api/auth/login/` | POST | Auth | User login |
| `/api/auth/logout/` | POST | Auth | User logout |
| `/api/auth/me/` | GET | Auth | Get current user |
| `/api/scan/submit/` | POST | Scanning | Submit 3-scan data |
| `/api/supervisor/exceptions/` | GET | Supervisor | List exception queue |
| `/api/supervisor/exceptions/{id}/approve/` | POST | Supervisor | Approve record |
| `/api/supervisor/exceptions/{id}/reject/` | POST | Supervisor | Reject record |
| `/api/supervisor/exceptions/{id}/reassign/` | POST | Supervisor | Reassign record |
| `/api/supervisor/summary/` | GET | Supervisor | Daily progress summary |
| `/api/export/trigger/` | POST | Export | Manual export trigger |
| `/api/export/status/{id}/` | GET | Export | Export job status |
| `/api/admin/users/` | GET/POST | Admin | List/create users |
| `/api/admin/users/{id}/` | PUT/DELETE | Admin | Update/deactivate user |
| `/api/admin/config/` | GET/PUT | Admin | System configuration |
| `/api/admin/models/import/` | POST | Admin | Import Model Master CSV |
| `/api/admin/records/{id}/edit/` | PUT | Admin | Edit pre-export record |
| `/api/support/search/` | GET | Support | Search mapping records |
| `/api/support/records/{id}/` | GET | Support | Record detail with decryption |
| `/api/support/retry/{job_id}/` | POST | Support | Retry failed upload |
| `/api/support/failed-uploads/` | GET | Support | List failed uploads |

### WebSocket Endpoints

| Endpoint | Purpose |
|----------|---------|
| `ws/scan/{operator_id}/` | Real-time scan feedback |
| `ws/notifications/` | System-wide notifications |
