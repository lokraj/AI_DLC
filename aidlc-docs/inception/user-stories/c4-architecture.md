# C4 Architecture: Yamaha Y-Connect Factory Integration Platform

---

## Level 1: System Context Diagram

Shows the system in its environment — who uses it and what external systems it interacts with.

```mermaid
C4Context
    title System Context Diagram - Yamaha Y-Connect Factory Integration Platform

    Person(operator, "Production Operator", "Scans motorcycles at final inspection station")
    Person(supervisor, "Production Supervisor", "Reviews duplicate exceptions and monitors progress")
    Person(admin, "System Administrator", "Configures system and manages data")
    Person(support, "Support Staff", "Troubleshoots pairing issues and retries uploads")

    System(yconnect_platform, "Y-Connect Factory Integration Platform", "Automates VIN-to-SCCU binding, validates data, generates export files, and uploads to Yamaha global cloud")

    System_Ext(yamaha_s3, "Yamaha AWS S3", "Global cloud storage for VIN mapping files")
    System_Ext(yamaha_backend, "Yamaha Y-Connect Backend", "Global database that processes uploaded mapping files")
    System_Ext(yconnect_app, "Y-Connect Mobile App", "Customer smartphone app that pairs with motorcycle via Bluetooth")

    Rel(operator, yconnect_platform, "Scans VIN, Engine, SCCU QR codes")
    Rel(supervisor, yconnect_platform, "Reviews exceptions, monitors progress")
    Rel(admin, yconnect_platform, "Configures system, manages users and models")
    Rel(support, yconnect_platform, "Searches records, retries uploads")
    Rel(yconnect_platform, yamaha_s3, "Uploads pipe-delimited .data files via boto3")
    Rel(yamaha_s3, yamaha_backend, "Automated import processing")
    Rel(yconnect_app, yamaha_backend, "Validates motorcycle pairing")
```

### Text Alternative - System Context

```
+------------------+     +-------------------+     +------------------+     +------------------+
| Production       |     | Production        |     | System           |     | Support          |
| Operator         |     | Supervisor        |     | Administrator    |     | Staff            |
+--------+---------+     +--------+----------+     +--------+---------+     +--------+---------+
         |                         |                         |                         |
         | Scans VIN/Engine/SCCU   | Reviews exceptions      | Configures system       | Searches/Retries
         v                         v                         v                         v
+--------------------------------------------------------------------------------------------------+
|                     Y-Connect Factory Integration Platform                                         |
|  Automates VIN-to-SCCU binding, validates, generates export files, uploads to Yamaha cloud        |
+----------------------------------+---------------------------------------------------------------+
                                   |
                                   | Uploads .data files (boto3)
                                   v
                      +---------------------------+
                      |    Yamaha AWS S3 Bucket    |
                      +------------+--------------+
                                   |
                                   | Automated import
                                   v
                      +---------------------------+
                      | Yamaha Y-Connect Backend  |
                      +------------+--------------+
                                   |
                                   | Validates pairing
                                   v
                      +---------------------------+
                      |  Y-Connect Mobile App     |
                      |  (Customer Smartphone)    |
                      +---------------------------+
```

---

## Level 2: Container Diagram

Shows the high-level technology choices and how containers communicate.

```mermaid
C4Container
    title Container Diagram - Y-Connect Factory Integration Platform

    Person(operator, "Operator", "Scans motorcycles")
    Person(supervisor, "Supervisor", "Reviews exceptions")
    Person(admin, "Admin", "System management")
    Person(support, "Support", "Troubleshooting")

    System_Boundary(platform, "Y-Connect Factory Integration Platform") {
        Container(spa, "Scanning Console SPA", "React", "Keyboard-only scanning interface with sound alerts")
        Container(api, "Backend REST API", "Django REST Framework, Python", "Handles scanning validation, decryption, CRUD operations, and user auth")
        Container(worker, "Background Worker", "Celery, Python", "Processes export jobs, S3 uploads, and scheduled tasks")
        Container(scheduler, "Task Scheduler", "Celery Beat", "Triggers scheduled export jobs at configured times")
        ContainerDb(db, "Application Database", "PostgreSQL 15+", "Stores VIN mappings, audit logs, model master, fiscal sequences, users")
        ContainerDb(redis, "Message Broker", "Redis", "Task queue for Celery workers")
        Container(nginx, "Reverse Proxy", "Nginx", "SSL termination, static file serving, request routing")
    }

    System_Ext(s3, "Yamaha AWS S3", "Cloud storage for mapping files")
    System_Ext(filesystem, "Local Filesystem", "Backup storage for exported files")

    Rel(operator, nginx, "HTTPS")
    Rel(supervisor, nginx, "HTTPS")
    Rel(admin, nginx, "HTTPS")
    Rel(support, nginx, "HTTPS")
    Rel(nginx, spa, "Serves static React app")
    Rel(nginx, api, "Proxies API requests to Gunicorn")
    Rel(spa, api, "REST API calls (JSON)")
    Rel(api, db, "Reads/Writes via Django ORM")
    Rel(api, redis, "Enqueues tasks")
    Rel(worker, redis, "Consumes tasks")
    Rel(worker, db, "Reads records for export, updates status")
    Rel(worker, s3, "Uploads .data files via boto3")
    Rel(worker, filesystem, "Writes backup files")
    Rel(scheduler, redis, "Schedules periodic tasks")
```

### Text Alternative - Container Diagram

```
+--------+  +------------+  +-------+  +---------+
|Operator|  |Supervisor  |  | Admin |  | Support |
+---+----+  +-----+------+  +---+---+  +----+----+
    |              |             |            |
    +--------------+-------------+------------+
                   |
                   v
         +------------------+
         |   Nginx          |
         |   (Reverse Proxy)|
         +--------+---------+
                  |
        +---------+---------+
        |                   |
        v                   v
+---------------+    +------------------+
| React SPA     |    | Django REST API   |
| (Scanning     |    | (Gunicorn)       |
|  Console)     |--->| - Auth           |
+---------------+    | - Scanning       |
                     | - Decryption     |
                     | - CRUD           |
                     +--------+---------+
                              |
                    +---------+---------+
                    |                   |
                    v                   v
           +---------------+    +-------------+
           | PostgreSQL 15+|    |   Redis     |
           | - VIN_Mappings|    | (Broker)    |
           | - Audit_Logs  |    +------+------+
           | - Model_Master|           |
           | - Users       |           v
           +---------------+    +-------------+
                                | Celery      |
                                | Worker      |
                                | - Export    |
                                | - S3 Upload |
                                +------+------+
                                       |
                              +--------+--------+
                              |                 |
                              v                 v
                     +---------------+  +---------------+
                     | AWS S3 Bucket |  | Local Backup  |
                     | (Yamaha)      |  | Filesystem    |
                     +---------------+  +---------------+
```

---

## Level 3: Component Diagram (Backend API)

Shows the internal components of the Django REST API container.

```mermaid
C4Component
    title Component Diagram - Django REST API

    Container_Boundary(api, "Django REST API") {
        Component(auth, "Auth Module", "Django Auth + DRF TokenAuth", "User authentication and role-based access control")
        Component(scanning, "Scanning Controller", "DRF ViewSet", "Handles VIN, Engine, and SCCU scan input and validation")
        Component(decryption, "Decryption Engine", "Python Module", "Positional transposition algorithm for SCCU QR decryption")
        Component(binding, "Binding Service", "Django Service", "Creates VIN-to-SCCU mapping records with model enrichment")
        Component(validation, "Validation Service", "Django Service", "Duplicate detection for Frame Number and CCU ID")
        Component(supervisor, "Supervisor Controller", "DRF ViewSet", "Exception review: approve, reject, reassign")
        Component(export_api, "Export Controller", "DRF ViewSet", "Manual export trigger and export status endpoints")
        Component(admin_ctrl, "Admin Controller", "DRF ViewSet", "Model Master import, record editing, system config")
        Component(support_ctrl, "Support Controller", "DRF ViewSet", "Search records, decrypt CCU IDs, retry uploads")
        Component(model_master, "Model Master Service", "Django Service", "CSV import and VIN-to-model resolution")
        Component(audit, "Audit Service", "Django Service", "Records all actions to Audit_Logs table")
    }

    ContainerDb(db, "PostgreSQL", "Database")
    ContainerDb(redis, "Redis", "Message Broker")

    Rel(scanning, decryption, "Sends encrypted SCCU string")
    Rel(scanning, binding, "Sends validated scan data")
    Rel(binding, validation, "Checks duplicates")
    Rel(binding, model_master, "Resolves model details")
    Rel(binding, audit, "Logs binding event")
    Rel(validation, supervisor, "Routes exceptions")
    Rel(supervisor, audit, "Logs review actions")
    Rel(export_api, redis, "Enqueues export task")
    Rel(admin_ctrl, model_master, "Triggers CSV import")
    Rel(support_ctrl, decryption, "Decrypts for display")
    Rel(auth, db, "Validates credentials")
    Rel(binding, db, "Writes VIN_Mappings")
    Rel(audit, db, "Writes Audit_Logs")
    Rel(model_master, db, "Reads/Writes Model_Master")
```

### Text Alternative - Component Diagram (Backend API)

```
+------------------------------------------------------------------+
|                    Django REST API (Gunicorn)                      |
|                                                                   |
|  +------------------+    +---------------------+                  |
|  | Auth Module      |    | Scanning Controller |                  |
|  | (Login, Roles)   |    | (VIN/Engine/SCCU)   |                  |
|  +------------------+    +---------+-----------+                  |
|                                    |                              |
|                          +---------+---------+                    |
|                          |                   |                    |
|                          v                   v                    |
|                 +----------------+   +------------------+         |
|                 | Decryption     |   | Binding Service  |         |
|                 | Engine         |   | (Map VIN<->SCCU) |         |
|                 | (Transposition)|   +--------+---------+         |
|                 +----------------+            |                   |
|                                     +--------+--------+          |
|                                     |        |        |          |
|                                     v        v        v          |
|                          +----------+ +------+--+ +--------+     |
|                          |Validation| |Model    | | Audit  |     |
|                          |Service   | |Master   | | Service|     |
|                          |(Dupe     | |Service  | |        |     |
|                          | Check)   | |(Resolve)| |        |     |
|                          +----+-----+ +---------+ +--------+     |
|                               |                                  |
|                               v                                  |
|  +------------------+  +------------------+  +----------------+  |
|  | Supervisor Ctrl  |  | Export Controller|  | Support Ctrl   |  |
|  | (Review Queue)   |  | (Trigger Export) |  | (Search/Retry) |  |
|  +------------------+  +------------------+  +----------------+  |
|                                                                   |
|  +------------------+                                             |
|  | Admin Controller |                                             |
|  | (Config/Import)  |                                             |
|  +------------------+                                             |
+------------------------------------------------------------------+
         |                    |                    |
         v                    v                    v
  +-------------+      +----------+        +-------------+
  | PostgreSQL  |      |  Redis   |        | Celery      |
  | (Data Store)|      | (Queue)  |        | (Workers)   |
  +-------------+      +----------+        +-------------+
```

---

## Level 3: Component Diagram (Celery Worker)

Shows the internal components of the Background Worker container.

```mermaid
C4Component
    title Component Diagram - Celery Worker

    Container_Boundary(worker, "Celery Worker") {
        Component(export_task, "Export Task", "Celery Task", "Fetches validated records and generates pipe-delimited data file")
        Component(file_builder, "File Builder", "Python Module", "Constructs file rows per Yamaha spec with header and pipe delimiters")
        Component(revision_mgr, "Revision Manager", "Python Module", "Manages fiscal-year sequential revision counter per BaseCode")
        Component(s3_uploader, "S3 Uploader", "boto3 Client", "Uploads files to Yamaha S3 with retry logic")
        Component(backup_mgr, "Backup Manager", "Python Module", "Saves local file copy and records metadata in DB")
        Component(scheduler_task, "Scheduled Trigger", "Celery Beat Task", "Fires export at configured time")
    }

    ContainerDb(db, "PostgreSQL", "Database")
    ContainerDb(redis, "Redis", "Task Queue")
    System_Ext(s3, "AWS S3", "Yamaha Cloud")
    System_Ext(fs, "Local Filesystem", "Backup Storage")

    Rel(scheduler_task, export_task, "Triggers at scheduled time")
    Rel(export_task, db, "Fetches validated records")
    Rel(export_task, file_builder, "Passes records for formatting")
    Rel(export_task, revision_mgr, "Gets next revision number")
    Rel(file_builder, s3_uploader, "Passes generated file")
    Rel(s3_uploader, s3, "Uploads .data file")
    Rel(file_builder, backup_mgr, "Passes file for backup")
    Rel(backup_mgr, fs, "Writes file to disk")
    Rel(backup_mgr, db, "Records file metadata")
    Rel(export_task, db, "Updates record status to Exported")
    Rel(redis, export_task, "Delivers task message")
```

### Text Alternative - Component Diagram (Celery Worker)

```
+------------------------------------------------------------------+
|                       Celery Worker                                |
|                                                                   |
|  +---------------------+                                          |
|  | Scheduled Trigger   |  (Celery Beat fires at configured time)  |
|  +----------+----------+                                          |
|             |                                                     |
|             v                                                     |
|  +---------------------+    +--------------------+                |
|  | Export Task         |--->| Revision Manager   |                |
|  | (Fetch validated    |    | (Sequential counter|                |
|  |  records)           |    |  per BaseCode/FY)  |                |
|  +----------+----------+    +--------------------+                |
|             |                                                     |
|             v                                                     |
|  +---------------------+                                          |
|  | File Builder        |                                          |
|  | (Pipe-delimited     |                                          |
|  |  formatting per     |                                          |
|  |  Yamaha spec)       |                                          |
|  +----------+----------+                                          |
|             |                                                     |
|     +-------+-------+                                             |
|     |               |                                             |
|     v               v                                             |
|  +-----------+  +---------------+                                 |
|  |S3 Uploader|  |Backup Manager |                                 |
|  |(boto3,    |  |(Local file +  |                                 |
|  | retry x3) |  | DB metadata)  |                                 |
|  +-----+-----+  +-------+-------+                                |
|        |                 |                                         |
+------------------------------------------------------------------+
         |                 |
         v                 v
+---------------+  +---------------+
| AWS S3 Bucket |  | Local Disk +  |
| (Yamaha)      |  | PostgreSQL    |
+---------------+  +---------------+
```

---

## Level 4: Code Diagram (Decryption Engine)

Shows the internal logic of the positional transposition decryption algorithm.

### Decryption Algorithm Flow

```
Input: 24-character encrypted numeric string (from SCCU QR code)

Step 1: Create empty 24-position array (original)

Step 2: Apply reverse transposition mapping:
   Original[1]  = Encrypted[8]
   Original[2]  = Encrypted[15]
   Original[3]  = Encrypted[21]
   Original[4]  = Encrypted[1]
   Original[5]  = Encrypted[13]
   Original[6]  = Encrypted[18]
   Original[7]  = Encrypted[7]
   Original[8]  = Encrypted[23]
   Original[9]  = Encrypted[3]
   Original[10] = Encrypted[14]
   Original[11] = Encrypted[11]
   Original[12] = Encrypted[2]
   Original[13] = Encrypted[17]
   Original[14] = Encrypted[20]
   Original[15] = Encrypted[9]
   Original[16] = Encrypted[22]
   Original[17] = Encrypted[24]
   Original[18] = Encrypted[6]
   Original[19] = Encrypted[16]
   Original[20] = Encrypted[4]
   Original[21] = Encrypted[10]
   Original[22] = Encrypted[19]
   Original[23] = Encrypted[5]
   Original[24] = Encrypted[12]

Step 3: Extract components:
   CCU ID  = Original[1..14]  (14 digits)
   Passkey = Original[15..20] (6 digits)
   Dummy   = Original[21..24] (4 digits, discarded)

Step 4: Output SCCU Code = CCU ID + Passkey (20 characters)
```

---

## Deployment Diagram

```
+----------------------------------------------------------+
|                Local Ubuntu Server                         |
|                                                           |
|  +-----------------------------------------------------+ |
|  |              Docker Compose Stack                     | |
|  |                                                      | |
|  |  +----------+     +-------------------+             | |
|  |  |  Nginx   |---->| Gunicorn (Django) |             | |
|  |  | :80/:443 |     | :8000             |             | |
|  |  +----------+     +-------------------+             | |
|  |       |                    |                         | |
|  |       |            +-------+-------+                 | |
|  |       |            |               |                 | |
|  |       v            v               v                 | |
|  |  +---------+  +-----------+  +-----------+          | |
|  |  | React   |  |PostgreSQL |  |   Redis   |          | |
|  |  | Static  |  |   :5432   |  |   :6379   |          | |
|  |  | Files   |  +-----------+  +-----+-----+          | |
|  |  +---------+                       |                 | |
|  |                                    v                 | |
|  |                              +-----------+           | |
|  |                              |  Celery   |           | |
|  |                              |  Worker   |           | |
|  |                              +-----------+           | |
|  |                              +-----------+           | |
|  |                              |Celery Beat|           | |
|  |                              | Scheduler |           | |
|  |                              +-----------+           | |
|  +-----------------------------------------------------+ |
|                                                           |
|  +---------------------+                                  |
|  | /backups/{BaseCode}/ |  (Local file backups)           |
|  +---------------------+                                  |
+----------------------------------------------------------+
              |
              | boto3 (HTTPS)
              v
    +-------------------+
    |  AWS S3 (Yamaha)  |
    |  y-mc-prd-common/ |
    +-------------------+
```

---

## Data Flow Summary

| Flow | Source | Destination | Protocol | Data |
|------|--------|-------------|----------|------|
| Scan Input | Barcode Scanner → React SPA | Browser event | USB HID | Raw barcode string |
| Scan Validation | React SPA → Django API | REST/JSON | Frame No, Engine No, SCCU QR |
| Decryption | Django API internal | Function call | 24-char encrypted → 20-char SCCU Code |
| Record Storage | Django API → PostgreSQL | Django ORM | VIN_Mapping record |
| Export Trigger | API/Celery Beat → Redis → Worker | Task queue | Export job parameters |
| File Generation | Worker → Local filesystem | File I/O | Pipe-delimited .data file |
| S3 Upload | Worker → AWS S3 | HTTPS (boto3) | .data file binary |
| Backup | Worker → Local disk + PostgreSQL | File I/O + ORM | File copy + metadata |
