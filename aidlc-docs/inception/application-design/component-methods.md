# Component Methods

Method signatures for each component. Detailed business rules will be defined in Functional Design (CONSTRUCTION phase).

---

## Authentication & Authorization

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `login(username, password)` | str, str | TokenResponse | Authenticate user and return token |
| `logout(token)` | str | void | Invalidate session token |
| `get_current_user(token)` | str | User | Retrieve authenticated user details |
| `check_permission(user, permission)` | User, str | bool | Verify role-based permission |
| `create_user(data)` | UserCreateDTO | User | Create new user with role (admin only) |
| `update_user(user_id, data)` | int, UserUpdateDTO | User | Modify user details/role |
| `deactivate_user(user_id)` | int | void | Deactivate user account |

---

## Scanning Controller

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `submit_scan(frame_no, engine_no, sccu_qr)` | str, str, str | ScanResultDTO | Process complete 3-scan submission |
| `validate_frame_number(frame_no)` | str | ValidationResult | Validate VIN format (17 or 25 chars, alphanumeric) |
| `validate_engine_number(engine_no)` | str | ValidationResult | Validate engine number (17-25 chars, alphanumeric) |
| `validate_sccu_qr(sccu_qr)` | str | ValidationResult | Validate SCCU QR (24 numeric chars) |

---

## Decryption Engine

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `decrypt_sccu(encrypted_string)` | str(24) | DecryptionResult | Apply positional transposition and extract CCU ID + Passkey |
| `get_ccu_id(decrypted)` | str(24) | str(14) | Extract 14-digit CCU ID from positions 1-14 |
| `get_passkey(decrypted)` | str(24) | str(6) | Extract 6-digit Passkey from positions 15-20 |
| `build_sccu_code(ccu_id, passkey)` | str(14), str(6) | str(20) | Concatenate CCU ID + Passkey |

---

## Binding Service

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `create_binding(frame_no, engine_no, ccu_id, passkey, operator_id)` | str, str, str, str, int | VINMapping | Create mapping record |
| `enrich_with_model(mapping)` | VINMapping | VINMapping | Resolve and attach model details |
| `finalize_binding(mapping)` | VINMapping | VINMapping | Persist validated binding to database |

---

## Validation Service

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `check_duplicate_frame(frame_no)` | str | DuplicateCheckResult | Query DB for existing Frame Number |
| `check_duplicate_ccu(ccu_id)` | str | DuplicateCheckResult | Query DB for existing CCU ID |
| `flag_as_duplicate(mapping, reason)` | VINMapping, str | VINMapping | Set status to 'Duplicate Exception' |
| `route_to_supervisor(mapping)` | VINMapping | void | Add record to supervisor review queue |

---

## Model Master Service

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `import_csv(file)` | UploadedFile | ImportResult | Parse and upsert model data from CSV/Excel |
| `resolve_model(frame_no)` | str | ModelMaster | Look up model by VIN pattern |
| `list_models(filters)` | dict | list[ModelMaster] | List model entries with optional filters |
| `update_model(model_code, data)` | str, dict | ModelMaster | Update existing model entry |

---

## Supervisor Controller

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `list_exceptions(filters)` | dict | list[VINMapping] | Get all records with 'Duplicate Exception' status |
| `approve_record(mapping_id, reason)` | int, str | VINMapping | Override duplicate, set to 'Validated' |
| `reject_record(mapping_id, reason)` | int, str | VINMapping | Reject record, set to 'Rejected' |
| `reassign_record(mapping_id, operator_id, reason)` | int, int, str | VINMapping | Send back to operator for re-scan |
| `get_daily_summary()` | void | DailySummaryDTO | Get counts: scanned, validated, exceptions, exported |

---

## Export Service

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `trigger_export(triggered_by)` | int | ExportJob | Initiate export job (manual or scheduled) |
| `generate_file(job)` | ExportJob | str(filepath) | Fetch records, format rows, write file |
| `build_row(mapping)` | VINMapping | str | Format single record as pipe-delimited row |
| `build_header()` | void | str | Generate header row with field names |
| `generate_filename(base_code, revision)` | str, int | str | Build filename per naming convention |
| `get_next_revision(base_code)` | str | int | Increment and return next revision number |
| `mark_records_exported(mapping_ids, job_id)` | list[int], int | void | Update record statuses to 'Exported' |

---

## S3 Upload Service

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `upload_file(filepath, destination_key)` | str, str | UploadResult | Upload file to S3 destination path |
| `copy_to_backup(filepath, backup_key)` | str, str | UploadResult | Copy file to S3 backup path |
| `retry_upload(job_id)` | int | UploadResult | Retry failed upload for given export job |
| `test_connection()` | void | bool | Verify S3 credentials and bucket access |

---

## Backup Service

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `save_local_copy(filepath, base_code)` | str, str | str(backup_path) | Copy file to local backup directory |
| `record_metadata(job, backup_path, file_hash)` | ExportJob, str, str | FileBackup | Store backup metadata in database |
| `get_backup_by_filename(filename)` | str | FileBackup | Retrieve backup record |
| `list_backups(date_range)` | tuple(date, date) | list[FileBackup] | List backups within date range |

---

## Support Controller

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `search_records(query)` | SearchQueryDTO | list[VINMapping] | Search by frame_no, engine_no, or date range |
| `get_record_detail(mapping_id)` | int | VINMappingDetailDTO | Get full record with decrypted CCU ID display |
| `retry_upload(job_id)` | int | UploadResult | Manually retry failed S3 upload |
| `list_failed_uploads()` | void | list[ExportJob] | Get all export jobs with upload status 'Failed' |

---

## Admin Controller

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `get_system_config()` | void | dict | Get all system configuration values |
| `update_config(key, value)` | str, str | SystemConfig | Update a configuration value |
| `edit_record(mapping_id, data)` | int, dict | VINMapping | Edit pre-export mapping record |
| `configure_fiscal_year(start, end)` | date, date | FiscalYear | Set fiscal year boundaries |
| `configure_export_schedule(time)` | str(HH:MM) | void | Set automatic export trigger time |
| `import_model_master(file)` | UploadedFile | ImportResult | Delegate to Model Master Service |

---

## Audit Service

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `log_action(action_type, record_id, user_id, payload)` | str, int, int, dict | AuditLog | Record an auditable action |
| `get_audit_trail(record_id)` | int | list[AuditLog] | Get all actions for a specific record |
| `get_user_actions(user_id, date_range)` | int, tuple | list[AuditLog] | Get all actions by a user in period |

---

## WebSocket Handler

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `connect(user)` | User | void | Establish WebSocket connection for operator |
| `disconnect()` | void | void | Clean up connection |
| `send_scan_result(result)` | ScanResultDTO | void | Push decryption/binding result to client |
| `send_notification(message)` | NotificationDTO | void | Push system notification (deadline warnings, etc.) |
