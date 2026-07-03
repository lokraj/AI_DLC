# Deployment Architecture

## Deployment Strategy

### Initial Deployment
1. Provision Ubuntu 22.04 LTS server (4 CPU, 8GB RAM)
2. Install Docker Engine + Docker Compose
3. Clone project repository
4. Configure `.env` file with production values
5. Build custom Docker image (`yconnect-api`)
6. Run `docker compose up -d`
7. Run database migrations: `docker compose exec gunicorn python manage.py migrate`
8. Create superuser: `docker compose exec gunicorn python manage.py createsuperuser`
9. Collect static files: `docker compose exec gunicorn python manage.py collectstatic`
10. Verify all services healthy: `docker compose ps`

### Update Deployment
1. Pull latest code
2. Rebuild image: `docker compose build`
3. Run migrations (if any): `docker compose exec gunicorn python manage.py migrate`
4. Rolling restart: `docker compose up -d --no-deps gunicorn daphne celery-worker celery-beat`
5. Verify health checks pass

---

## Directory Structure (Host)

```
/opt/yconnect/
├── docker-compose.yml
├── Dockerfile
├── .env                          # Production environment variables (not in git)
├── .env.example                  # Template for environment variables
├── nginx/
│   ├── nginx.conf                # Nginx configuration
│   └── ssl/                      # SSL certificates
│       ├── cert.pem
│       └── key.pem
├── prometheus/
│   ├── prometheus.yml            # Prometheus scrape config
│   └── alert_rules.yml          # Alert rule definitions
├── grafana/
│   └── dashboards/
│       ├── yconnect-overview.json
│       ├── scanning-metrics.json
│       └── export-metrics.json
├── alertmanager/
│   └── alertmanager.yml          # Alert routing config
├── backups/                      # Local file backups (host-mounted volume)
│   └── MAW/                      # Per BaseCode
│       ├── MAW_20260630210707_00.data
│       └── ...
├── logs/                         # Application logs (host-mounted)
│   ├── gunicorn/
│   ├── daphne/
│   ├── celery/
│   └── nginx/
└── src/                          # Application source code
    ├── manage.py
    ├── requirements.txt
    ├── yconnect/                  # Django project
    │   ├── settings.py
    │   ├── urls.py
    │   ├── wsgi.py
    │   ├── asgi.py
    │   ├── celery.py
    │   ├── models.py
    │   ├── views.py
    │   ├── serializers.py
    │   ├── services/
    │   ├── tasks.py
    │   ├── consumers.py
    │   ├── routing.py
    │   └── ...
    └── frontend/                 # React SPA source
        ├── package.json
        ├── src/
        └── build/                # Production build (served by Nginx)
```

---

## Nginx Configuration Summary

```
# Key routing rules:
location /api/ {
    proxy_pass http://gunicorn:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}

location /ws/ {
    proxy_pass http://daphne:8001;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}

location /static/ {
    alias /usr/share/nginx/html/static/;
}

location / {
    root /usr/share/nginx/html;
    try_files $uri $uri/ /index.html;  # SPA fallback
}
```

---

## Database Backup Strategy

| Type | Frequency | Retention | Method |
|------|-----------|-----------|--------|
| Full pg_dump | Daily at 01:00 UTC | 30 days | Cron job in postgres container |
| WAL archiving | Continuous | 7 days | PostgreSQL built-in |
| Backup location | `/opt/yconnect/db_backups/` | Host filesystem | Mounted volume |

### Backup Script (runs daily via cron)
```bash
#!/bin/bash
BACKUP_DIR=/backups/db
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
pg_dump -U yconnect_user yconnect | gzip > $BACKUP_DIR/yconnect_$TIMESTAMP.sql.gz
# Remove backups older than 30 days
find $BACKUP_DIR -name "*.sql.gz" -mtime +30 -delete
```

---

## SSL/TLS Configuration

| Attribute | Value |
|-----------|-------|
| Protocol | TLS 1.2+ |
| Certificate | Self-signed (internal factory network) or Let's Encrypt if domain available |
| HTTP Redirect | All HTTP → HTTPS redirect via Nginx |
| HSTS | Enabled (internal network) |

---

## Logging Architecture

### Structured Logging (JSON format)
All application services output JSON-formatted logs:

```json
{
  "timestamp": "2026-07-01T12:00:00Z",
  "level": "INFO",
  "service": "gunicorn",
  "message": "Scan binding successful",
  "context": {
    "operator_id": 5,
    "frame_no": "MDXXXXXXXYYYYYYY",
    "request_id": "uuid-here"
  }
}
```

### Log Rotation
| Service | Max Size | Max Files | Rotation |
|---------|----------|-----------|----------|
| gunicorn | 100MB | 10 | Daily |
| daphne | 50MB | 5 | Daily |
| celery | 100MB | 10 | Daily |
| nginx | 100MB | 10 | Daily |

### Log Collection
- Docker logging driver: `json-file` with size limits
- Optional: Forward to Loki for Grafana log correlation (future enhancement)

---

## Prometheus Metrics

### Application Metrics (Django + Celery)
| Metric | Type | Description |
|--------|------|-------------|
| `yconnect_scans_total` | Counter | Total scans processed |
| `yconnect_scans_success` | Counter | Successful bindings |
| `yconnect_scans_duplicate` | Counter | Duplicates flagged |
| `yconnect_scan_duration_seconds` | Histogram | Scan-to-binding latency |
| `yconnect_exports_total` | Counter | Export jobs triggered |
| `yconnect_exports_success` | Counter | Successful exports |
| `yconnect_exports_failed` | Counter | Failed exports |
| `yconnect_upload_duration_seconds` | Histogram | S3 upload latency |
| `yconnect_records_pending_export` | Gauge | Records awaiting export |
| `yconnect_active_websockets` | Gauge | Active WebSocket connections |

### Infrastructure Metrics
- PostgreSQL: connections, query time, table sizes, dead tuples
- Redis: memory usage, connected clients, key count, command rate
- Host: CPU, memory, disk I/O, network

---

## Grafana Dashboards

### Dashboard 1: Y-Connect Overview
- Total scans today (counter)
- Successful bindings vs duplicates (pie chart)
- Records pending export (gauge)
- Export job status timeline
- Upload deadline countdown

### Dashboard 2: Scanning Performance
- Scan-to-binding latency (p50, p95, p99)
- Scans per minute (rate)
- Active WebSocket connections
- Error rate by type

### Dashboard 3: Export & Upload
- Export job history (success/fail timeline)
- S3 upload latency and retry count
- Records exported per day
- Deadline compliance history

### Dashboard 4: Infrastructure
- CPU, Memory, Disk usage
- PostgreSQL connection pool
- Redis memory and command rate
- Container health status

---

## Disaster Recovery

| Scenario | Recovery Plan | RTO |
|----------|--------------|-----|
| Container crash | Docker auto-restart policy: `unless-stopped` | < 30 seconds |
| Database corruption | Restore from latest pg_dump backup | < 1 hour |
| Disk failure | Restore from off-site backup (if configured) | 2-4 hours |
| Server failure | Re-deploy from Docker Compose on new server | 2-4 hours |
| S3 upload failure | Manual retry via Support console | < 5 minutes |
| Network outage | Retry automatically when connectivity restored | Variable |

---

## Security Hardening

| Area | Measure |
|------|---------|
| Containers | Run as non-root user, read-only filesystem where possible |
| Database | Strong password, no external port exposure |
| Redis | No external exposure, requirepass in production |
| .env file | chmod 600, not in version control |
| S3 credentials | Minimal IAM policy (PutObject only to specific paths) |
| Network | Only ports 80/443 exposed externally |
| Django | SECURE_SSL_REDIRECT, SESSION_COOKIE_SECURE, CSRF protection |
