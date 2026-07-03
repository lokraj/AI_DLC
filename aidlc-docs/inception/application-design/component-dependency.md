# Component Dependencies

## Dependency Matrix

| Component | Depends On | Depended By |
|-----------|-----------|-------------|
| Auth & Authorization | User model, Django Auth | All Controllers |
| Scanning Controller | Decryption Engine, Binding Service, WebSocket Handler | React Scanning Console |
| Decryption Engine | (none — stateless) | Scanning Controller, Support Controller |
| Binding Service | Validation Service, Model Master Service, Audit Service | Scanning Controller |
| Validation Service | VINMapping model | Binding Service |
| Model Master Service | ModelMaster model | Binding Service, Admin Controller |
| Supervisor Controller | Audit Service, VINMapping model | React Supervisor Dashboard |
| Export Service | VINMapping model, RevisionCounter, FiscalYear, Backup Service, S3 Upload Service, Audit Service | Celery Task, Export Controller |
| S3 Upload Service | boto3, SystemConfig (credentials) | Export Service, Support Controller |
| Backup Service | FileBackup model, Local filesystem | Export Service |
| Support Controller | Decryption Engine, VINMapping model, S3 Upload Service, Audit Service | React Support Console |
| Admin Controller | Model Master Service, SystemConfig, Audit Service | React Admin Panel |
| Audit Service | AuditLog model | All services and controllers |
| WebSocket Handler | Django Channels, Redis | Scanning Controller |

---

## Communication Patterns

### Synchronous (Direct Call)

```
Scanning Controller
    |---> Decryption Engine (function call)
    |---> Binding Service (function call)
              |---> Validation Service (function call)
              |---> Model Master Service (function call)
              |---> Audit Service (function call)
    |---> WebSocket Handler (push result)

Supervisor Controller
    |---> VINMapping model (ORM query)
    |---> Audit Service (function call)

Admin Controller
    |---> Model Master Service (function call)
    |---> SystemConfig model (ORM query)
    |---> Audit Service (function call)

Support Controller
    |---> Decryption Engine (function call)
    |---> VINMapping model (ORM query)
    |---> S3 Upload Service (function call)
    |---> Audit Service (function call)
```

### Asynchronous (Celery Task Queue)

```
Export Controller / Celery Beat
    |---> Redis (enqueue task)
              |---> Celery Worker
                        |---> Export Service (generate file)
                        |---> S3 Upload Service (upload)
                        |---> Backup Service (local copy)
                        |---> Audit Service (log)
```

### Real-Time (WebSocket)

```
Django Channels (Redis backing)
    |---> scan.{operator_id} channel
              |---> Scanning Console (React, receives results)
    |---> notifications.{role} channel
              |---> All role-based dashboards (React, receives alerts)
```

---

## Data Flow Diagram

```
+------------------+          +------------------+
|  Barcode Scanner |          |   React SPA      |
|  (USB HID)       |--------->|   (Browser)      |
+------------------+          +--------+---------+
                                       |
                              REST POST | WebSocket
                                       v
                              +------------------+
                              |   Nginx          |
                              +--------+---------+
                                       |
                    +------------------+------------------+
                    |                                     |
                    v                                     v
           +----------------+                   +------------------+
           | Django REST    |                   | Django Channels  |
           | (Gunicorn)     |                   | (Daphne/ASGI)   |
           +-------+--------+                   +--------+---------+
                   |                                     |
                   v                                     v
           +----------------+                   +------------------+
           | Service Layer  |                   | WebSocket        |
           | (Orchestration)|                   | Consumers        |
           +-------+--------+                   +------------------+
                   |
        +----------+----------+----------+
        |          |          |          |
        v          v          v          v
  +---------+ +--------+ +--------+ +--------+
  |Decryption| |Binding| |Validate| |Model   |
  |Engine    | |Service| |Service | |Master  |
  +---------+ +--------+ +--------+ +--------+
                   |
                   v
           +----------------+
           |  PostgreSQL    |
           |  (VINMapping,  |
           |   AuditLog,    |
           |   ModelMaster) |
           +----------------+
                   ^
                   |
           +----------------+
           | Celery Worker  |
           +-------+--------+
                   |
        +----------+----------+
        |          |          |
        v          v          v
  +---------+ +--------+ +--------+
  |Export    | |S3      | |Backup  |
  |Service  | |Upload  | |Service |
  +---------+ +--------+ +--------+
                   |          |
                   v          v
           +----------+ +----------+
           | AWS S3   | | Local    |
           | (Yamaha) | | Disk     |
           +----------+ +----------+
```

---

## Technology Dependencies

| Component | External Libraries / Frameworks |
|-----------|-------------------------------|
| Django REST API | Django 5.x, djangorestframework, django-cors-headers |
| WebSocket | django-channels, channels-redis, daphne |
| Background Tasks | celery, redis, django-celery-beat |
| S3 Upload | boto3, botocore |
| Database | psycopg2-binary, django ORM |
| CSV/Excel Import | openpyxl, csv (stdlib) |
| Auth | djangorestframework-simplejwt (or TokenAuthentication) |
| React SPA | react, react-router-dom, axios |
| Sound Alerts | Web Audio API (browser native) |
| Deployment | Docker, docker-compose, nginx, gunicorn |

---

## Design Constraints

1. **Single Django App**: All backend code in one `yconnect` app to keep it simple for the team size
2. **Single React SPA**: One build artifact, route-based code splitting for performance
3. **WebSocket for scan feedback only**: REST for all other operations (simpler to maintain)
4. **Celery for async only**: Export/upload tasks run asynchronously; scanning flow is synchronous except for WebSocket push
5. **No microservices**: All services run in the same process (Gunicorn) — appropriate for 400 bikes/day throughput
6. **Audit everywhere**: Every state change logged — compliance requirement for Yamaha

---

## Circular Dependency Check

**Result**: No circular dependencies detected.

- All services have clear directional flow
- Audit Service is a leaf dependency (called by many, depends on nothing except its own model)
- Decryption Engine is stateless with no dependencies
- Controllers only call services (never call other controllers)
- Services only call other services downward (no upward calls)
