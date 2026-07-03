# Build Instructions

## Prerequisites
- **Docker**: Docker Engine 24+ and Docker Compose v2
- **Node.js**: 20.x (for local frontend development only)
- **Python**: 3.12+ (for local backend development only)
- **OS**: Ubuntu 22.04 LTS (production), any OS with Docker (development)
- **RAM**: Minimum 4GB available for Docker
- **Disk**: 5GB free space

## Build Steps

### Option A: Full Docker Build (Recommended)

#### 1. Clone and Configure
```bash
cd /home/ec2-user/environment/yamaha-yconnect
cp .env.example .env
# Edit .env with actual values (DB password, S3 credentials, etc.)
```

#### 2. Build All Containers
```bash
docker compose build
```

**Expected output**: All 13 service images built successfully (~5-10 min first build)

#### 3. Start All Services
```bash
docker compose up -d
```

#### 4. Run Database Migrations
```bash
docker compose exec gunicorn python manage.py migrate
```

#### 5. Seed Initial Configuration
```bash
docker compose exec gunicorn python manage.py seed_config
```

#### 6. Create Admin Superuser
```bash
docker compose exec gunicorn python manage.py createsuperuser
```

#### 7. Verify All Services Running
```bash
docker compose ps
```

**Expected**: All 13 containers running with status `Up (healthy)` or `Up`

#### 8. Verify Health Check
```bash
curl http://localhost/api/health/
```

**Expected**: `{"status": "healthy", "timestamp": "..."}`

---

### Option B: Local Development Build

#### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements-dev.txt

# Start PostgreSQL and Redis locally or via docker-compose
export DB_HOST=localhost
export DB_NAME=yconnect
export DB_USER=yconnect_user
export DB_PASSWORD=changeme
export REDIS_URL=redis://localhost:6379/0

python manage.py migrate
python manage.py seed_config
python manage.py createsuperuser
python manage.py runserver 0.0.0.0:8000
```

#### Frontend
```bash
cd frontend
npm install
npm start
```

**Frontend dev server**: http://localhost:3000 (proxies API to :8000)

#### Celery Worker (separate terminal)
```bash
cd backend
source venv/bin/activate
celery -A yconnect worker --loglevel=info
```

#### Celery Beat (separate terminal)
```bash
cd backend
source venv/bin/activate
celery -A yconnect beat --loglevel=info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

---

## Build Artifacts
| Artifact | Location | Purpose |
|----------|----------|---------|
| Backend Docker image | `yconnect-api:latest` | Django + services |
| Frontend build | `frontend/build/` | Static React SPA |
| Database schema | PostgreSQL (via migrations) | 9 tables |

## Troubleshooting

### Docker Build Fails with "no space"
```bash
docker system prune -a  # Remove unused images/containers
```

### PostgreSQL Connection Refused
- Verify `postgres` container is healthy: `docker compose ps postgres`
- Check logs: `docker compose logs postgres`
- Ensure `DB_HOST=postgres` in `.env` (not localhost when running in Docker)

### Frontend Build Fails
- Verify Node.js 20.x: `node --version`
- Clean install: `rm -rf frontend/node_modules && cd frontend && npm ci`

### Celery Not Picking Up Tasks
- Verify Redis is running: `docker compose ps redis`
- Check Celery logs: `docker compose logs celery-worker`
- Ensure `CELERY_BROKER_URL` points to the correct Redis instance
