# Business Logic Model

## Process Flow 1: Scan-to-Binding Flow

**Trigger**: Operator submits 3 scans (Frame + Engine + SCCU QR)

```
START
  |
  v
[1] Validate Frame Number
  |-- FAIL --> Return error "Invalid Frame Number" + error sound
  |-- PASS --> Continue
  v
[2] Validate Engine Number
  |-- FAIL --> Return error "Invalid Engine Number" + error sound
  |-- PASS --> Continue
  v
[3] Validate SCCU QR
  |-- FAIL --> Return error "Invalid SCCU QR format" + error sound
  |-- PASS --> Continue
  v
[4] Decrypt SCCU QR (Positional Transposition)
  |-- FAIL --> Return error "Decryption failed" + error sound
  |-- PASS --> Extract CCU ID (14) + Passkey (6)
  v
[5] Check Duplicate Frame Number
  |-- DUPLICATE --> Flag record, set reason, continue to [7]
  |-- UNIQUE --> Continue
  v
[6] Check Duplicate CCU ID
  |-- DUPLICATE --> Flag record, set reason, continue to [7]
  |-- UNIQUE --> Continue
  v
[7] Resolve Model from VIN (Model Master lookup)
  |-- NOT FOUND --> Flag as MODEL_NOT_FOUND, route to supervisor
  |-- FOUND --> Attach model_code, model_name, model_year
  v
[8] Is record flagged as duplicate?
  |-- YES --> Set status=DUPLICATE_EXCEPTION, route to supervisor queue
  |-- NO --> Set status=VALIDATED
  v
[9] Persist VINMapping record to database
  v
[10] Log to AuditLog (action_type=SCAN_BINDING or DUPLICATE_FLAGGED)
  v
[11] Push result to operator via WebSocket
  |-- If VALIDATED: success sound + green confirmation
  |-- If DUPLICATE: warning toast + non-blocking notification
  v
END (Console auto-resets for next bike)
```

**Key Invariant**: Steps [5]-[8] NEVER block the operator. Even if duplicate detected, the record is saved and operator proceeds.

---

## Process Flow 2: Export Generation Flow

**Trigger**: Manual button click OR Celery Beat scheduled task

```
START
  |
  v
[1] Create ExportJob record (status=IN_PROGRESS)
  v
[2] Fetch records WHERE status='VALIDATED' AND export_job_id IS NULL
  |-- EMPTY --> Set job status=NO_RECORDS, return "Nothing to export"
  |-- HAS RECORDS --> Continue
  v
[3] Lock fetched records (SELECT FOR UPDATE to prevent concurrent export)
  v
[4] Get active FiscalYear
  |-- NOT FOUND --> FAIL "No active fiscal year configured"
  v
[5] Get/Increment RevisionCounter (atomic)
  |-- OVERFLOW (>99) --> Log warning, wrap to 00
  v
[6] Generate filename: {BaseCode}_{localtime_YYYYMMDDHHmmss}_{RevisionNo:02d}.data
  v
[7] Build header row (field names, pipe-delimited, padded to spec widths)
  v
[8] For each record:
  |  Build data row: |{blank_12}|{sccu_code_20}|{model_code_6}|{model_name_20}|{model_year_4}|{frame_no_25}|
  v
[9] Write file to temp location (UTF-8, LF line endings)
  v
[10] Save local backup copy to /backups/{BaseCode}/
  v
[11] Record FileBackup metadata (filename, path, SHA-256 hash, count)
  v
[12] Upload to S3 destination: y-mc-prd-common/VIN_MAP_IF/{BaseCode}/{filename}
  |-- FAIL (after 3 retries) --> Set job status=UPLOAD_FAILED, alert Support, END
  |-- SUCCESS --> Continue
  v
[13] Copy to S3 backup: y-mc-prd-common/backup/{BaseCode}/{filename}
  |-- FAIL --> Log warning (non-critical), continue
  v
[14] Update all included records: status=EXPORTED, export_job_id=job.id, exported_at=now
  v
[15] Update ExportJob: status=COMPLETED, uploaded_at=now
  v
[16] Log to AuditLog (action_type=EXPORT_GENERATED + UPLOAD_SUCCESS)
  v
END
```

---

## Process Flow 3: Supervisor Review Flow

**Trigger**: Supervisor clicks Approve/Reject/Reassign on exception record

### Approve Flow
```
START
  |
  v
[1] Verify user has SUPERVISOR or ADMIN role
  |-- UNAUTHORIZED --> Return 403
  v
[2] Verify record status = DUPLICATE_EXCEPTION
  |-- WRONG STATUS --> Return error "Record not in reviewable state"
  v
[3] Validate reason is provided (mandatory)
  |-- MISSING --> Return error "Reason required"
  v
[4] Find conflicting record (same frame_no or ccu_id with status VALIDATED/EXPORTED)
  v
[5] Mark conflicting record as SUPERSEDED
  v
[6] Update current record: status=VALIDATED, supervisor_id=current_user, validated_at=now
  v
[7] Log to AuditLog (action_type=EXCEPTION_APPROVED)
  v
END
```

### Reject Flow
```
START --> Verify role --> Verify status --> Validate reason
  --> Update record: status=REJECTED, supervisor_id=current_user
  --> Log AuditLog (EXCEPTION_REJECTED) --> END
```

### Reassign Flow
```
START --> Verify role --> Verify status --> Validate reason + target operator
  --> Verify target operator is active
  --> Update record: status=REASSIGNED, assigned_to=target_operator
  --> Log AuditLog (EXCEPTION_REASSIGNED) --> END
```

---

## Process Flow 4: Model Master Import Flow

**Trigger**: Admin uploads CSV/Excel file

```
START
  |
  v
[1] Validate file format (CSV with columns: model_code, model_name, model_year, vin_pattern)
  |-- INVALID FORMAT --> Return error with specific issues
  v
[2] Parse all rows
  v
[3] For each row:
  |  [3a] Validate: model_code (max 6 chars), model_name (max 20 chars),
  |        model_year (4 chars), vin_pattern (max 25 chars)
  |  [3b] If valid: add to valid_rows list
  |  [3c] If invalid: add to errors list with row number and reason
  v
[4] If errors exist:
  |-- Return summary: "X rows valid, Y rows invalid" + error details
  |-- Do NOT import any rows (all-or-nothing for data integrity)
  v
[5] For each valid row:
  |  Upsert: IF model_code exists THEN update ELSE insert
  v
[6] Log to AuditLog (action_type=MODEL_IMPORTED, payload={added, updated, filename})
  v
[7] Return ImportResult: {added_count, updated_count, total_rows}
  v
END
```

---

## Process Flow 5: Record Edit Flow (Admin)

**Trigger**: Admin edits a pre-export record

```
START
  |
  v
[1] Verify user has ADMIN role
  |-- UNAUTHORIZED --> Return 403
  v
[2] Fetch record by ID
  |-- NOT FOUND --> Return 404
  v
[3] Verify record status = VALIDATED
  |-- status = EXPORTED --> Return error "Cannot edit exported records"
  |-- status = REJECTED --> Return error "Cannot edit rejected records"
  v
[4] Capture original field values (before snapshot)
  v
[5] Apply field changes
  v
[6] If frame_no or ccu_id changed:
  |  Re-run duplicate checks on new values
  |  If duplicate found: flag again as DUPLICATE_EXCEPTION
  v
[7] Save updated record
  v
[8] Log to AuditLog (action_type=RECORD_EDITED, payload={before, after})
  v
END
```

---

## Process Flow 6: Upload Retry Flow (Support)

**Trigger**: Support staff clicks "Retry Upload" for a failed job

```
START
  |
  v
[1] Verify user has SUPPORT or ADMIN role
  v
[2] Fetch ExportJob by ID
  |-- NOT FOUND --> Return 404
  v
[3] Verify job status = UPLOAD_FAILED
  |-- WRONG STATUS --> Return error "Job is not in failed state"
  v
[4] Verify local file exists at FileBackup.file_path
  |-- MISSING --> Return error "Local file not found, cannot retry"
  v
[5] Attempt S3 upload (same retry logic: 3 attempts, exponential backoff)
  |-- FAIL --> Update retry_count, keep status UPLOAD_FAILED, return error
  |-- SUCCESS --> Continue
  v
[6] Copy to S3 backup path
  v
[7] Update ExportJob: status=COMPLETED, uploaded_at=now
  v
[8] Update all related VINMapping records: status=EXPORTED, exported_at=now
  v
[9] Determine if upload is late (current time > deadline)
  |-- LATE --> Log as "Late Upload" in audit
  v
[10] Log to AuditLog (action_type=UPLOAD_RETRY + UPLOAD_SUCCESS)
  v
END
```

---

## Process Flow 7: Deadline Monitoring Flow

**Trigger**: Celery periodic task (every 30 minutes)

```
START
  |
  v
[1] Get UPLOAD_DEADLINE_UTC from SystemConfig
  v
[2] Calculate time remaining until deadline
  v
[3] Check if today's export has been completed
  |-- YES (COMPLETED job exists for today) --> No action needed, END
  |-- NO --> Continue
  v
[4] Time remaining assessment:
  |-- > 2 hours --> No notification
  |-- <= 2 hours --> Push YELLOW warning to Supervisor WebSocket
  |-- <= 30 minutes --> Push RED urgent warning to Supervisor + Support WebSocket
  |-- Past deadline --> Push CRITICAL alert to Supervisor + Support + Admin
  v
END
```

---

## Concurrency Considerations

### Critical Sections
1. **Revision Counter Increment**: Use `SELECT FOR UPDATE` to prevent two concurrent exports getting the same number
2. **Record Locking During Export**: Lock fetched records to prevent concurrent export jobs from including the same records
3. **Duplicate Check + Insert**: Potential race condition if two operators scan same frame simultaneously — mitigated by database unique constraint on (frame_no, status) where status IN ('VALIDATED', 'EXPORTED')

### Atomic Operations
- Export job: File generation + record status update must be atomic (database transaction)
- Supervisor approve: Status change + supersede conflicting record must be atomic
- Revision counter: Increment + read must be atomic
