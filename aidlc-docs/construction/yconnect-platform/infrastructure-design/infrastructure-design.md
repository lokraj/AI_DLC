# Infrastructure Design

## Deployment Target
- **Host**: Local Ubuntu Server (22.04 LTS)
- **Resources**: 4 CPU, 8GB RAM (dedicated)
- **Orchestration**: Docker Compose
- **Monitoring**: Prometheus + Grafana + Alertmanager

---

## Docker Compose Service Architecture

```
+----------------------------------------------------------------------+
|                         Docker Compose Stack                           |
|                                                                       |
|  +----------+    +-----------+    +-----------+                       |
|  |  nginx   |--->| gunicorn  |    |  daphne   |                       |
|  |  :80/443 |    | (Django)  |    | (Channels)|                       |
|  +----+-----+    |  :8000    |    |  :8001    |                       |
|       |          +-----------+    +-----------+                       |
|       |               |                |                              |
|       |          +----+----------------+----+                         |
|       |          |         |                |                         |
|       |          v         v                v                         |
|       |    +---------+ +--------+    +-----------+                    |
|       |    |postgres | | redis  |    |  celery   |                    |
|       |    | :5432   | | :6379  |    |  worker   |                    |
|       |    +---------+ +--------+    +-----------+                    |
|       |                    |         +-----------+                    |
|       |                    +-------->| celery    |                    |
|       |                              | beat      |                    |
|       |                              +-----------+                    |
|       |                                                               |
|       |    +-----------+  +-----------+  +-----------+               |
|       |    |prometheus |  |  grafana  |  |alertmanager|              |
|       +--->|  :9090    |  |  :3000    |  |  :9093    |              |
|            +-----------+  +-----------+  +-----------+               |
+----------------------------------------------------------------------+
```

---

## Service Definitions

### 1. nginx (Reverse Proxy)
| Attribute | Value |
|-----------|-------|
| Image | `nginx:1.25-alpine` |
| Ports | `80:80`, `443:443` |
| Purpose | SSL termination, static file serving, route HTTP to Gunicorn, route WS to Daphne |
| Volumes | `./nginx/nginx.conf:/etc/nginx/nginx.conf`, `./frontend/build:/usr/share/nginx/html`, `./nginx/ssl:/etc/nginx/ssl` |
| Depends On | gunicorn, daphne |

**Routing Rules**:
- `/api/*` → Gunicorn (:8000)
- `/ws/*` → Daphne (:8001)
- `/static/*` → Local static files
- `/*` → React SPA (index.html fallback)
- `/metrics` → Prometheus (internal only)
- `/grafana` → Grafana (:3000)

### 2. gunicorn (Django HTTP API)
| Attribute | Value |
|-----------|-------|
| Image | Custom `yconnect-api:latest` |
| Internal Port | 8000 |
| Workers | 3 (2 * CPU + 1, but constrained by 4 CPU / shared with other services) |
| Worker Class | `sync` |
| Command | `gunicorn yconnect.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 120` |
| Depends On | postgres, redis |
| Health Check | `GET /api/health/` |

### 3. daphne (Django Channels WebSocket)
| Attribute | Value |
|-----------|-------|
| Image | Custom `yconnect-api:latest` (same image) |
| Internal Port | 8001 |
| Command | `daphne -b 0.0.0.0 -p 8001 yconnect.asgi:application` |
| Depends On | postgres, redis |
| Purpose | WebSocket connections for real-time scan feedback |

### 4. postgres (Database)
| Attribute | Value |
|-----------|-------|
| Image | `postgres:15-alpine` |
| Internal Port | 5432 |
| Volume | `postgres_data:/var/lib/postgresql/data` |
| Configuration | `max_connections=100`, `shared_buffers=1GB`, `work_mem=16MB` |
| Backup | Daily pg_dump via cron inside container |

### 5. redis (Message Broker + Channel Layer)
| Attribute | Value |
|-----------|-------|
| Image | `redis:7-alpine` |
| Internal Port | 6379 |
| Volume | `redis_data:/data` |
| Configuration | `maxmemory 512mb`, `maxmemory-policy allkeys-lru` |
| Purpose | Celery broker + Django Channels layer + cache |

### 6. celery-worker (Background Tasks)
| Attribute | Value |
|-----------|-------|
| Image | Custom `yconnect-api:latest` (same image) |
| Command | `celery -A yconnect worker --loglevel=info --concurrency=2` |
| Depends On | postgres, redis |
| Purpose | Export generation, S3 upload, retry tasks |

### 7. celery-beat (Task Scheduler)
| Attribute | Value |
|-----------|-------|
| Image | Custom `yconnect-api:latest` (same image) |
| Command | `celery -A yconnect beat --loglevel=info --scheduler django_celery_beat.schedulers:DatabaseScheduler` |
| Depends On | postgres, redis |
| Purpose | Scheduled export triggers, deadline monitoring (every 30 min) |

### 8. prometheus (Metrics Collection)
| Attribute | Value |
|-----------|-------|
| Image | `prom/prometheus:latest` |
| Internal Port | 9090 |
| Volume | `./prometheus/prometheus.yml:/etc/prometheus/prometheus.yml` |
| Scrape Targets | gunicorn (/metrics), daphne (/metrics), celery (flower), postgres (exporter), redis (exporter), node (exporter) |

### 9. grafana (Dashboards)
| Attribute | Value |
|-----------|-------|
| Image | `grafana/grafana:latest` |
| Internal Port | 3000 |
| Volume | `grafana_data:/var/lib/grafana`, `./grafana/dashboards:/etc/grafana/provisioning/dashboards` |
| Data Source | Prometheus |

### 10. alertmanager (Alerting)
| Attribute | Value |
|-----------|-------|
| Image | `prom/alertmanager:latest` |
| Internal Port | 9093 |
| Volume | `./alertmanager/alertmanager.yml:/etc/alertmanager/alertmanager.yml` |
| Alerts | Upload deadline missed, service down, high error rate, disk space low |

### 11. node-exporter (Host Metrics)
| Attribute | Value |
|-----------|-------|
| Image | `prom/node-exporter:latest` |
| Purpose | CPU, memory, disk, network metrics from host |

### 12. postgres-exporter (DB Metrics)
| Attribute | Value |
|-----------|-------|
| Image | `prometheuscommunity/postgres-exporter:latest` |
| Purpose | PostgreSQL connection pool, query performance, table sizes |

### 13. redis-exporter (Cache Metrics)
| Attribute | Value |
|-----------|-------|
| Image | `oliver006/redis_exporter:latest` |
| Purpose | Redis memory usage, connected clients, queue depth |

---

## Volume Definitions

| Volume | Purpose | Persistence |
|--------|---------|-------------|
| `postgres_data` | PostgreSQL data files | Persistent (critical) |
| `redis_data` | Redis AOF persistence | Persistent (recoverable) |
| `grafana_data` | Grafana dashboards and state | Persistent (non-critical) |
| `./backups` | Local file backups | Host-mounted (critical) |
| `./logs` | Application log files | Host-mounted |

---

## Network Configuration

| Network | Purpose | Services |
|---------|---------|----------|
| `frontend` | External-facing (Nginx) | nginx |
| `backend` | Internal API communication | nginx, gunicorn, daphne, postgres, redis, celery-worker, celery-beat |
| `monitoring` | Metrics collection | prometheus, grafana, alertmanager, node-exporter, postgres-exporter, redis-exporter |

**Port Exposure** (host → container):
- `80:80` — HTTP (Nginx)
- `443:443` — HTTPS (Nginx)
- `3000:3000` — Grafana (optional, can restrict to localhost)
- No other ports exposed to host

---

## Environment Variables

### Application (.env file)
```
# Django
DJANGO_SECRET_KEY=<generated-secret>
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=localhost,<server-ip>

# Database
DB_NAME=yconnect
DB_USER=yconnect_user
DB_PASSWORD=<secure-password>
DB_HOST=postgres
DB_PORT=5432

# Redis
REDIS_URL=redis://redis:6379/0
CHANNEL_LAYER_REDIS=redis://redis:6379/1

# Celery
CELERY_BROKER_URL=redis://redis:6379/0
CELERY_RESULT_BACKEND=redis://redis:6379/0

# AWS S3
AWS_ACCESS_KEY_ID=<yamaha-provided>
AWS_SECRET_ACCESS_KEY=<yamaha-provided>
AWS_S3_REGION=ap-northeast-1
AWS_S3_BUCKET=y-mc-prd-common

# Application Config
BASE_CODE=MAW
LOCAL_BACKUP_DIR=/app/backups
UPLOAD_DEADLINE_UTC=04:30
```

---

## Resource Allocation (4 CPU, 8GB RAM)

| Service | CPU Limit | Memory Limit | Notes |
|---------|-----------|--------------|-------|
| nginx | 0.25 | 256MB | Lightweight proxy |
| gunicorn | 1.0 | 1.5GB | 3 workers, main API load |
| daphne | 0.5 | 512MB | WebSocket connections |
| postgres | 1.0 | 2GB | Database workload |
| redis | 0.25 | 512MB | Broker + cache |
| celery-worker | 0.5 | 1GB | Export/upload tasks |
| celery-beat | 0.1 | 128MB | Scheduler (minimal) |
| prometheus | 0.2 | 512MB | Metrics storage |
| grafana | 0.1 | 256MB | Dashboard rendering |
| alertmanager | 0.05 | 64MB | Alert routing |
| exporters | 0.05 | 128MB | Metrics collection |
| **Total** | **4.0** | **6.9GB** | ~1GB headroom for OS |

---

## Health Checks

| Service | Endpoint/Command | Interval | Timeout |
|---------|-----------------|----------|---------|
| gunicorn | `GET /api/health/` | 30s | 10s |
| daphne | `GET /ws/health/` | 30s | 10s |
| postgres | `pg_isready -U yconnect_user` | 10s | 5s |
| redis | `redis-cli ping` | 10s | 5s |
| celery-worker | `celery -A yconnect inspect ping` | 60s | 30s |

---

## Alerting Rules

| Alert | Condition | Severity | Notification |
|-------|-----------|----------|-------------|
| UploadDeadlineMissed | No successful upload today AND time > 04:30 UTC | Critical | Email + Dashboard |
| ServiceDown | Any container unhealthy > 5 min | Critical | Email + Dashboard |
| HighErrorRate | API 5xx rate > 5% for 5 min | Warning | Dashboard |
| DiskSpaceLow | Host disk usage > 85% | Warning | Dashboard |
| ExportJobFailed | ExportJob status=FAILED or UPLOAD_FAILED | High | Email + Dashboard |
| DatabaseConnectionPoolExhausted | Active connections > 80 | Warning | Dashboard |
