# Code Generation Plan: Y-Connect Factory Integration Platform

## Unit Context
- **Unit Name**: yconnect-platform (single unit)
- **Workspace Root**: `/home/ec2-user/environment/yamaha-yconnect`
- **Project Type**: Greenfield
- **Tech Stack**: Django 5.x + React 18 + PostgreSQL 15 + Celery + Redis + Docker Compose
- **Code Location**: Workspace root (NEVER in aidlc-docs/)

## Stories Covered
All 28 stories across 8 epics (US-1.1 through US-8.5)

---

## Project Structure

```
/home/ec2-user/environment/yamaha-yconnect/
├── docker-compose.yml
├── docker-compose.dev.yml
├── Dockerfile
├── .env.example
├── README.md
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   ├── yconnect/
│   │   ├── __init__.py
│   │   ├── settings.py
│   │   ├── urls.py
│   │   ├── wsgi.py
│   │   ├── asgi.py
│   │   ├── celery.py
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── views.py
│   │   ├── permissions.py
│   │   ├── consumers.py
│   │   ├── routing.py
│   │   ├── tasks.py
│   │   ├── admin.py
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── decryption.py
│   │   │   ├── binding.py
│   │   │   ├── validation.py
│   │   │   ├── model_master.py
│   │   │   ├── export_service.py
│   │   │   ├── s3_upload.py
│   │   │   ├── backup.py
│   │   │   └── audit.py
│   │   ├── management/
│   │   │   └── commands/
│   │   │       └── seed_config.py
│   │   └── migrations/
│   └── tests/
│       ├── __init__.py
│       ├── test_decryption.py
│       ├── test_binding.py
│       ├── test_validation.py
│       ├── test_export.py
│       ├── test_s3_upload.py
│       ├── test_views.py
│       ├── test_models.py
│       └── test_consumers.py
├── frontend/
│   ├── package.json
│   ├── public/
│   │   └── index.html
│   └── src/
│       ├── index.js
│       ├── App.js
│       ├── api/
│       │   └── client.js
│       ├── hooks/
│       │   └── useWebSocket.js
│       ├── components/
│       │   ├── Login.jsx
│       │   ├── ScanningConsole.jsx
│       │   ├── SupervisorDashboard.jsx
│       │   ├── AdminPanel.jsx
│       │   ├── SupportConsole.jsx
│       │   └── common/
│       │       ├── ProtectedRoute.jsx
│       │       └── SoundFeedback.jsx
│       ├── context/
│       │   └── AuthContext.jsx
│       └── utils/
│           └── sounds.js
├── nginx/
│   └── nginx.conf
├── prometheus/
│   ├── prometheus.yml
│   └── alert_rules.yml
├── grafana/
│   └── dashboards/
│       └── yconnect-overview.json
└── alertmanager/
    └── alertmanager.yml
```

---

## Generation Steps

### Step 1: Project Setup & Configuration Files
- [x] Create `docker-compose.yml` (all 13 services)
- [x] Create `docker-compose.dev.yml` (development overrides)
- [x] Create `Dockerfile` (multi-stage: backend + frontend build)
- [x] Create `.env.example` (all environment variables with placeholders)
- [x] Create `README.md` (setup instructions)

### Step 2: Django Project Initialization
- [x] Create `backend/requirements.txt` (production dependencies)
- [x] Create `backend/requirements-dev.txt` (test/dev dependencies)
- [x] Create `backend/manage.py`
- [x] Create `backend/yconnect/__init__.py`
- [x] Create `backend/yconnect/settings.py` (full Django settings with all integrations)
- [x] Create `backend/yconnect/celery.py` (Celery app configuration)
- [x] Create `backend/yconnect/wsgi.py`
- [x] Create `backend/yconnect/asgi.py` (Django Channels ASGI)

### Step 3: Database Models
- [x] Create `backend/yconnect/models.py` (all 9 entities: User, VINMapping, AuditLog, ModelMaster, ExportJob, FileBackup, FiscalYear, RevisionCounter, SystemConfig)
- [x] Covers: Domain entities, status enums, constraints, relationships

### Step 4: Core Services - Decryption Engine
- [x] Create `backend/yconnect/services/decryption.py` (positional transposition algorithm)
- [x] Covers: US-2.1 (SCCU QR Decryption), BR-2 rules

### Step 5: Core Services - Validation & Binding
- [x] Create `backend/yconnect/services/validation.py` (duplicate detection)
- [x] Create `backend/yconnect/services/binding.py` (scan orchestration, model enrichment)
- [x] Create `backend/yconnect/services/model_master.py` (CSV import, VIN resolution)
- [x] Covers: US-2.2, US-2.3, US-2.4, BR-3, BR-5 rules

### Step 6: Core Services - Export & Upload
- [x] Create `backend/yconnect/services/export_service.py` (file generation, revision counter)
- [x] Create `backend/yconnect/services/s3_upload.py` (boto3 upload with retry)
- [x] Create `backend/yconnect/services/backup.py` (local backup + metadata)
- [x] Create `backend/yconnect/services/audit.py` (audit logging service)
- [x] Covers: US-4.1-4.5, BR-6, BR-7, BR-8 rules

### Step 7: API Layer - Serializers & Permissions
- [x] Create `backend/yconnect/serializers.py` (all DRF serializers)
- [x] Create `backend/yconnect/permissions.py` (role-based permission classes)
- [x] Covers: BR-10 access control matrix

### Step 8: API Layer - Views (REST Endpoints)
- [x] Create `backend/yconnect/views.py` (all REST API viewsets/views)
- [x] Covers: All 21 REST endpoints from services.md

### Step 9: WebSocket Layer
- [x] Create `backend/yconnect/consumers.py` (Django Channels consumers)
- [x] Create `backend/yconnect/routing.py` (WebSocket URL routing)
- [x] Covers: US-1.5, US-1.6 (real-time scan feedback)

### Step 10: Celery Tasks
- [x] Create `backend/yconnect/tasks.py` (export task, deadline monitor, upload retry)
- [x] Covers: US-4.1, US-4.5, US-8.3, US-8.5

### Step 11: URL Configuration & Admin
- [x] Create `backend/yconnect/urls.py` (all URL patterns)
- [x] Create `backend/yconnect/admin.py` (Django admin for debugging)
- [x] Create `backend/yconnect/management/commands/seed_config.py` (initial config seeder)

### Step 12: Unit Tests - Backend
- [x] Create `backend/tests/test_decryption.py` (decryption algorithm tests with known vectors)
- [x] Create `backend/tests/test_binding.py` (binding flow tests)
- [x] Create `backend/tests/test_validation.py` (duplicate detection tests)
- [x] Create `backend/tests/test_export.py` (file generation format tests)
- [x] Create `backend/tests/test_s3_upload.py` (upload retry logic tests)
- [x] Create `backend/tests/test_views.py` (API endpoint tests)
- [x] Create `backend/tests/test_models.py` (model constraint tests)
- [x] Create `backend/tests/test_consumers.py` (WebSocket tests)

### Step 13: React Frontend - Setup & Auth
- [x] Create `frontend/package.json` (dependencies)
- [x] Create `frontend/public/index.html`
- [x] Create `frontend/src/index.js` (entry point)
- [x] Create `frontend/src/App.js` (routing with role-based access)
- [x] Create `frontend/src/context/AuthContext.jsx` (auth state management)
- [x] Create `frontend/src/api/client.js` (axios instance with token interceptor)
- [x] Create `frontend/src/components/common/ProtectedRoute.jsx`
- [x] Create `frontend/src/components/Login.jsx`
- [x] Covers: US-1.1, US-7.3

### Step 14: React Frontend - Scanning Console
- [x] Create `frontend/src/components/ScanningConsole.jsx` (main scanning UI)
- [x] Create `frontend/src/hooks/useWebSocket.js` (WebSocket hook)
- [x] Create `frontend/src/components/common/SoundFeedback.jsx` (audio alerts)
- [x] Create `frontend/src/utils/sounds.js` (sound generation utilities)
- [x] Covers: US-1.2, US-1.3, US-1.4, US-1.5, US-1.6, US-1.7

### Step 15: React Frontend - Dashboard Views
- [x] Create `frontend/src/components/SupervisorDashboard.jsx` (exception review + progress)
- [x] Create `frontend/src/components/AdminPanel.jsx` (config, users, model import, edit records)
- [x] Create `frontend/src/components/SupportConsole.jsx` (search, decrypt view, retry)
- [x] Covers: US-3.1-3.5, US-5.1-5.5, US-6.1-6.3

### Step 16: Infrastructure Configuration Files
- [x] Create `nginx/nginx.conf` (reverse proxy with WS support)
- [x] Create `prometheus/prometheus.yml` (scrape config)
- [x] Create `prometheus/alert_rules.yml` (alerting rules)
- [x] Create `grafana/dashboards/yconnect-overview.json` (basic dashboard)
- [x] Create `alertmanager/alertmanager.yml` (alert routing)

### Step 17: Documentation Summary
- [x] Create `aidlc-docs/construction/yconnect-platform/code/code-generation-summary.md`

---

## Story Traceability Matrix

| Step | Stories Covered |
|------|----------------|
| Step 3 | All (data models) |
| Step 4 | US-2.1 |
| Step 5 | US-2.2, US-2.3, US-2.4, US-5.1 |
| Step 6 | US-4.1, US-4.2, US-4.3, US-4.4, US-4.5 |
| Step 7-8 | US-3.1-3.5, US-5.2-5.5, US-6.1-6.3 |
| Step 9 | US-1.5, US-1.6 |
| Step 10 | US-4.5, US-8.3, US-8.5 |
| Step 13 | US-1.1, US-7.3 |
| Step 14 | US-1.2-1.7, US-8.1, US-8.2, US-8.4 |
| Step 15 | US-3.1-3.5, US-5.1-5.5, US-6.1-6.3, US-7.1-7.4 |
| Step 16 | Infrastructure (non-functional) |

---
