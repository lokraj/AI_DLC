# Business Rules

## BR-1: Input Validation Rules

### BR-1.1: Frame Number (VIN) Validation
| Rule | Specification |
|------|--------------|
| Length | Exactly 17 OR exactly 25 characters |
| Character Set | Alphanumeric only (A-Z, 0-9) |
| Case | Case-insensitive input, stored as uppercase |
| Uniqueness | Must be unique in active records (checked post-submission) |

### BR-1.2: Engine Number Validation
| Rule | Specification |
|------|--------------|
| Length | Minimum 17, Maximum 25 characters |
| Character Set | Alphanumeric only (A-Z, 0-9) |
| Case | Case-insensitive input, stored as uppercase |
| Uniqueness | Not enforced (same engine may appear if reassigned) |

### BR-1.3: SCCU QR Code Validation
| Rule | Specification |
|------|--------------|
| Length | Exactly 24 characters |
| Character Set | Numeric only (0-9) |
| Format | Raw encrypted string from QR scanner |

---

## BR-2: Decryption Rules

### BR-2.1: Positional Transposition Mapping
The encrypted 24-character string is decoded by mapping each position back to its original position.

**Mapping Table** (1-based indexing):

| Original Position | Source from Encrypted Position |
|-------------------|-------------------------------|
| 1 | 8 |
| 2 | 15 |
| 3 | 21 |
| 4 | 1 |
| 5 | 13 |
| 6 | 18 |
| 7 | 7 |
| 8 | 23 |
| 9 | 3 |
| 10 | 14 |
| 11 | 11 |
| 12 | 2 |
| 13 | 17 |
| 14 | 20 |
| 15 | 9 |
| 16 | 22 |
| 17 | 24 |
| 18 | 6 |
| 19 | 16 |
| 20 | 4 |
| 21 | 10 |
| 22 | 19 |
| 23 | 5 |
| 24 | 12 |

### BR-2.2: Extraction Rules
| Component | Original Positions | Length | Purpose |
|-----------|-------------------|--------|---------|
| CCU ID | 1-14 | 14 digits | Device identifier |
| Passkey | 15-20 | 6 digits | Pairing passkey |
| Dummy | 21-24 | 4 digits | Discarded (verification only) |
| SCCU Code | 1-20 | 20 digits | CCU ID + Passkey (exported) |

### BR-2.3: Decryption Validation
- Output CCU ID must be exactly 14 numeric digits
- Output Passkey must be exactly 6 numeric digits
- If any extracted component contains non-numeric characters, decryption failed

---

## BR-3: Duplicate Detection Rules

### BR-3.1: Frame Number Duplicate Check
| Rule | Specification |
|------|--------------|
| Scope | All records with status IN ('VALIDATED', 'EXPORTED') |
| Match | Exact match on frame_no field |
| Action | Flag new record as 'DUPLICATE_EXCEPTION' with reason "Frame Number already bound" |
| Blocking | NON-BLOCKING — operator continues scanning |

### BR-3.2: CCU ID Duplicate Check
| Rule | Specification |
|------|--------------|
| Scope | All records with status IN ('VALIDATED', 'EXPORTED') |
| Match | Exact match on ccu_id field |
| Action | Flag new record as 'DUPLICATE_EXCEPTION' with reason "CCU ID already bound to another vehicle" |
| Blocking | NON-BLOCKING — operator continues scanning |

### BR-3.3: Duplicate Priority
- If BOTH Frame Number AND CCU ID are duplicates, flag with reason "Both Frame Number and CCU ID already bound"
- A single record can only have one active duplicate flag

### BR-3.4: Exclusion from Duplicate Check
Records with these statuses are excluded from duplicate checks:
- `REJECTED` (supervisor rejected, no longer active)
- `SUPERSEDED` (replaced by newer approved record)
- `REASSIGNED` (pending re-scan, not yet re-validated)

---

## BR-4: Supervisor Review Rules

### BR-4.1: Approve Action
| Rule | Specification |
|------|--------------|
| Permission | SUPERVISOR or ADMIN role only |
| Effect | Changes record status from DUPLICATE_EXCEPTION → VALIDATED |
| Side Effect | If conflicting record exists, marks it as SUPERSEDED |
| Audit | Logs approval with supervisor ID, timestamp, reason |
| Requirement | Reason field is mandatory |

### BR-4.2: Reject Action
| Rule | Specification |
|------|--------------|
| Permission | SUPERVISOR or ADMIN role only |
| Effect | Changes record status from DUPLICATE_EXCEPTION → REJECTED |
| Side Effect | Original (non-duplicate) record remains unchanged |
| Audit | Logs rejection with supervisor ID, timestamp, reason |
| Requirement | Reason field is mandatory |

### BR-4.3: Reassign Action
| Rule | Specification |
|------|--------------|
| Permission | SUPERVISOR or ADMIN role only |
| Effect | Changes record status from DUPLICATE_EXCEPTION → REASSIGNED |
| Side Effect | Sets assigned_to field to target operator |
| Audit | Logs reassignment with supervisor ID, target operator, reason |
| Requirement | Target operator must be active, reason is mandatory |

---

## BR-5: Model Resolution Rules

### BR-5.1: VIN-to-Model Matching
| Rule | Specification |
|------|--------------|
| Method | Match VIN against vin_pattern in ModelMaster table |
| Matching | Prefix match (vin_pattern is a prefix of the frame_no) |
| Priority | Longest matching pattern wins (most specific match) |
| Failure | If no match found, flag record as MODEL_NOT_FOUND |

### BR-5.2: Model Master Import
| Rule | Specification |
|------|--------------|
| Format | CSV or Excel file with columns: model_code, model_name, model_year, vin_pattern |
| Behavior | Upsert — update if model_code exists, insert if new |
| Validation | All 4 fields required, model_code max 6 chars, model_name max 20 chars |
| Deactivation | Models not in import file are NOT deactivated (manual process) |

---

## BR-6: Export File Rules

### BR-6.1: Record Selection
| Rule | Specification |
|------|--------------|
| Criteria | status = 'VALIDATED' AND export_job_id IS NULL |
| Ordering | By scanned_at timestamp (oldest first) |
| Locking | Records are locked during export to prevent concurrent export |

### BR-6.2: File Format
| Rule | Specification |
|------|--------------|
| Encoding | UTF-8 |
| Line Endings | Unix (LF only, no CR) |
| Delimiter | Pipe character `|` |
| Row Format | `|{field1}|{field2}|{field3}|{field4}|{field5}|{field6}|` (leading + trailing pipes) |
| Header | First row contains field names in same pipe format |

### BR-6.3: Field Specifications
| # | Field | Pad | Align | Fill | Content |
|---|-------|-----|-------|------|---------|
| 1 | Production No Key | 12 chars | Left | Spaces | Always blank (12 spaces) |
| 2 | SCCU Code | 20 chars | Left | Spaces | CCU ID (14) + Passkey (6) |
| 3 | Model Code | 6 chars | Left | Spaces | From ModelMaster |
| 4 | Model Name | 20 chars | Left | Spaces | From ModelMaster |
| 5 | Model Year | 4 chars | Left | Spaces | From ModelMaster |
| 6 | Frame No | 25 chars | Left | Spaces | VIN |

### BR-6.4: File Naming
| Component | Format | Example |
|-----------|--------|---------|
| BaseCode | From SystemConfig | `MAW` |
| DateTime | YYYYMMDDHHmmss (local time) | `20260630210707` |
| RevisionNo | Two-digit zero-padded | `00` |
| Extension | `.data` | `.data` |
| **Full** | `{BaseCode}_{DateTime}_{RevisionNo}.data` | `MAW_20260630210707_00.data` |

### BR-6.5: Header Row Format
```
|Production No Key|SCCU Code           |Model Code|Model Name          |Model Year|Frame No                 |
```
(Each field name padded to its specified width)

---

## BR-7: Revision Counter Rules

### BR-7.1: Counter Behavior
| Rule | Specification |
|------|--------------|
| Scope | Per BaseCode, per Fiscal Year |
| Range | 0 to 99 (two-digit zero-padded in filename) |
| Increment | +1 each time an export file is successfully generated |
| Reset | Resets to 0 when new fiscal year starts |
| Concurrency | Atomic increment with database-level SELECT FOR UPDATE |

### BR-7.2: Overflow Handling
| Rule | Specification |
|------|--------------|
| At 99 | Next export generates warning alert to Admin |
| At 99 | Counter wraps to 00 with audit log entry "Revision counter overflow" |

---

## BR-8: S3 Upload Rules

### BR-8.1: Upload Paths
| Path Type | Template | Example |
|-----------|----------|---------|
| Destination | `{prefix}{BaseCode}/{filename}` | `y-mc-prd-common/VIN_MAP_IF/MAW/MAW_20260630210707_00.data` |
| Backup | `{backup_prefix}{BaseCode}/{filename}` | `y-mc-prd-common/backup/MAW/MAW_20260630210707_00.data` |

### BR-8.2: Retry Logic
| Rule | Specification |
|------|--------------|
| Max Retries | 3 attempts |
| Backoff | Exponential: 5s, 15s, 45s |
| Retry Conditions | Network timeout, connection error, 5xx server error |
| No Retry | Authentication failure (403), bucket not found (404) |
| After All Retries | Set ExportJob status to 'UPLOAD_FAILED', alert Support |

### BR-8.3: Upload Deadline
| Rule | Specification |
|------|--------------|
| Deadline | 04:30 UTC / 13:30 JST daily |
| Warning (Yellow) | 2 hours before deadline |
| Warning (Red) | 30 minutes before deadline |
| Missed | Alert after deadline if no successful upload today |
| Late Upload | Allowed — logged as "Late Upload" in audit |

---

## BR-9: Record Edit Rules

### BR-9.1: Edit Permissions
| Rule | Specification |
|------|--------------|
| Who | ADMIN role only |
| When | Only if record status = 'VALIDATED' (not yet exported) |
| Block | Records with status 'EXPORTED' cannot be edited |
| Fields | frame_no, engine_no, ccu_id, passkey, model_code, model_name, model_year |

### BR-9.2: Edit Audit
| Rule | Specification |
|------|--------------|
| Before | Capture original field values |
| After | Capture new field values |
| Log | AuditLog entry with action_type='RECORD_EDITED', payload contains before/after |

---

## BR-10: Access Control Rules

### BR-10.1: Role-Permission Matrix
| Permission | Operator | Supervisor | Admin | Support |
|-----------|----------|-----------|-------|---------|
| Scanning Console | ✅ | ❌ | ✅ | ❌ |
| Manual Export Trigger | ✅ | ❌ | ✅ | ❌ |
| Exception Review | ❌ | ✅ | ✅ | ❌ |
| Daily Summary | ❌ | ✅ | ✅ | ❌ |
| Model Master Import | ❌ | ❌ | ✅ | ❌ |
| Record Edit | ❌ | ❌ | ✅ | ❌ |
| User Management | ❌ | ❌ | ✅ | ❌ |
| System Config | ❌ | ❌ | ✅ | ❌ |
| Search Records | ❌ | ❌ | ✅ | ✅ |
| View Decrypted CCU | ❌ | ❌ | ✅ | ✅ |
| Retry Upload | ❌ | ❌ | ✅ | ✅ |

---

## BR-11: Fiscal Year Rules

### BR-11.1: Configuration
| Rule | Specification |
|------|--------------|
| Format | Start date and end date (configurable) |
| Overlap | No overlapping fiscal years allowed |
| Gap | No gaps between consecutive fiscal years recommended (warning only) |
| Active | Exactly one fiscal year active at any time |

### BR-11.2: Year Transition
| Rule | Specification |
|------|--------------|
| Detection | System checks current date against active fiscal year bounds |
| Counter Reset | Revision counter resets to 0 on new fiscal year |
| Records | Records are NOT affected by fiscal year change (only counter resets) |
