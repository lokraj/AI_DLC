# Application Components

## Architecture Overview

The system is organized as:
- **Backend**: Single Django app (`yconnect`) containing all models, views, services, and tasks
- **Frontend**: Single React SPA with route-based code splitting, serving all user roles
- **Communication**: REST API for mutations/CRUD + WebSocket for real-time scan feedback
- **Background**: Celery workers for export generation and S3 upload tasks

---

## Backend Components (Django App: `yconnect`)

### Component 1: Authentication & Authorization
| Attribute | Value |
|-----------|-------|
| **Purpose** | User authentication and role-based access control |
| **Responsibilities** | Login/logout, token management, role enforcement, session management |
| **Interfaces** | REST endpoints for auth + Django permission decorators |
| **Models Owned** | User (extended), Role |

---

### Component 2: Scanning Controller
| Attribute | Value |
|-----------|-------|
| **Purpose** | Handle barcode/QR scan input from operators |
| **Responsibilities** | Validate Frame Number, Engine Number, SCCU QR; orchestrate binding flow; send WebSocket feedback |
| **Interfaces** | REST endpoint for scan submission, WebSocket channel for real-time feedback |
| **Models Owned** | None (uses VINMapping via Binding Service) |

---

### Component 3: Decryption Engine
| Attribute | Value |
|-----------|-------|
| **Purpose** | Decrypt SCCU QR encrypted string using positional transposition |
| **Responsibilities** | Apply reverse transposition mapping, extract CCU ID + Passkey, validate output |
| **Interfaces** | Internal Python module (called by Scanning Controller and Support Controller) |
| **Models Owned** | None (stateless utility) |

---

### Component 4: Binding Service
| Attribute | Value |
|-----------|-------|
| **Purpose** | Create and manage VIN-to-SCCU mapping records |
| **Responsibilities** | Create binding record, enrich with model data, trigger duplicate checks, persist to database |
| **Interfaces** | Internal service (called by Scanning Controller) |
| **Models Owned** | VINMapping |

---

### Component 5: Validation Service
| Attribute | Value |
|-----------|-------|
| **Purpose** | Detect duplicate Frame Numbers and CCU IDs |
| **Responsibilities** | Query existing records for duplicates, flag exceptions, route to supervisor queue |
| **Interfaces** | Internal service (called by Binding Service) |
| **Models Owned** | None (reads VINMapping) |

---

### Component 6: Model Master Service
| Attribute | Value |
|-----------|-------|
| **Purpose** | Manage motorcycle model reference data and resolve VIN-to-model mapping |
| **Responsibilities** | CSV/Excel import, model lookup by VIN structure, CRUD for model entries |
| **Interfaces** | Internal service + REST endpoint for admin import |
| **Models Owned** | ModelMaster |

---

### Component 7: Supervisor Controller
| Attribute | Value |
|-----------|-------|
| **Purpose** | Provide exception review workflow for supervisors |
| **Responsibilities** | List exceptions, approve/reject/reassign records, update statuses |
| **Interfaces** | REST endpoints for CRUD on exception queue |
| **Models Owned** | None (updates VINMapping status) |

---

### Component 8: Export Service
| Attribute | Value |
|-----------|-------|
| **Purpose** | Generate pipe-delimited export files from validated records |
| **Responsibilities** | Fetch un-exported records, format per Yamaha spec, manage revision counter, trigger upload |
| **Interfaces** | REST endpoint for manual trigger + Celery task for scheduled execution |
| **Models Owned** | ExportJob, FiscalYear, RevisionCounter |

---

### Component 9: S3 Upload Service
| Attribute | Value |
|-----------|-------|
| **Purpose** | Upload generated files to Yamaha's AWS S3 bucket |
| **Responsibilities** | Authenticate with AWS, upload file, copy to backup path, retry on failure |
| **Interfaces** | Internal service (called by Export Service Celery task) |
| **Models Owned** | None (updates ExportJob status) |

---

### Component 10: Backup Service
| Attribute | Value |
|-----------|-------|
| **Purpose** | Maintain local file backups and database metadata |
| **Responsibilities** | Save file to local disk, record metadata (filename, path, hash, count, timestamp) |
| **Interfaces** | Internal service (called by Export Service) |
| **Models Owned** | FileBackup |

---

### Component 11: Support Controller
| Attribute | Value |
|-----------|-------|
| **Purpose** | Provide search, decryption visibility, and manual retry for support staff |
| **Responsibilities** | Search records by Frame/Engine/date, display decrypted CCU IDs, trigger upload retry |
| **Interfaces** | REST endpoints for search and retry actions |
| **Models Owned** | None (reads VINMapping, ExportJob) |

---

### Component 12: Admin Controller
| Attribute | Value |
|-----------|-------|
| **Purpose** | System configuration, user management, and record editing |
| **Responsibilities** | CRUD for users, configure BaseCode/fiscal year/schedule, edit pre-export records |
| **Interfaces** | REST endpoints for admin operations |
| **Models Owned** | SystemConfig |

---

### Component 13: Audit Service
| Attribute | Value |
|-----------|-------|
| **Purpose** | Record all system actions for compliance and traceability |
| **Responsibilities** | Log binding events, supervisor actions, admin edits, export/upload events |
| **Interfaces** | Internal service (called by all other components) |
| **Models Owned** | AuditLog |

---

### Component 14: WebSocket Handler
| Attribute | Value |
|-----------|-------|
| **Purpose** | Provide real-time feedback channel for scanning console |
| **Responsibilities** | Maintain persistent connection per operator session, push decryption results and binding confirmations |
| **Interfaces** | Django Channels WebSocket consumer |
| **Models Owned** | None |

---

## Frontend Components (React SPA)

### Component 15: Scanning Console View
| Attribute | Value |
|-----------|-------|
| **Purpose** | Keyboard-only scanning interface for operators |
| **Responsibilities** | Capture scanner input, validate locally, submit to API, display results with sound alerts |
| **Route** | `/scan` |
| **Role Access** | Operator |

---

### Component 16: Supervisor Dashboard View
| Attribute | Value |
|-----------|-------|
| **Purpose** | Exception review and daily progress monitoring |
| **Responsibilities** | Display exception queue, provide approve/reject/reassign actions, show progress summary |
| **Route** | `/supervisor` |
| **Role Access** | Supervisor |

---

### Component 17: Admin Panel View
| Attribute | Value |
|-----------|-------|
| **Purpose** | System configuration and data management |
| **Responsibilities** | Model Master import, user management, system config, record editing |
| **Route** | `/admin` |
| **Role Access** | Admin |

---

### Component 18: Support Console View
| Attribute | Value |
|-----------|-------|
| **Purpose** | Record search, CCU decryption display, and manual upload retry |
| **Responsibilities** | Search interface, record detail with decrypted values, retry button |
| **Route** | `/support` |
| **Role Access** | Support |

---

### Component 19: Login View
| Attribute | Value |
|-----------|-------|
| **Purpose** | User authentication |
| **Responsibilities** | Username/password form, role-based redirect after login |
| **Route** | `/login` |
| **Role Access** | All |

---

## Database Models Summary

| Model | Key Fields | Purpose |
|-------|-----------|---------|
| VINMapping | frame_no, engine_no, ccu_id, passkey, model_code, model_name, model_year, status, operator_id, scanned_at, metadata (JSON) | Core mapping record |
| AuditLog | action_type, record_id, user_id, timestamp, payload (JSON), context | Compliance trail |
| ModelMaster | model_code, model_name, model_year, vin_pattern, is_active | Reference data |
| ExportJob | filename, status, record_count, generated_at, uploaded_at, revision_no, error_message | Export tracking |
| FileBackup | filename, file_path, file_hash, record_count, generated_at, upload_status | Backup metadata |
| FiscalYear | start_date, end_date, is_active | Fiscal period config |
| RevisionCounter | base_code, fiscal_year_id, current_value | Sequential counter |
| SystemConfig | key, value, description | Runtime configuration |
| User | username, password_hash, role, is_active, created_at | Extended Django user |
