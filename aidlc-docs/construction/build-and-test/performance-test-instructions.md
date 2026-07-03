# Performance Test Instructions

## Purpose
Validate the system handles the expected daily volume of ~400 motorcycle scans with acceptable response times.

## Performance Requirements
| Metric | Target | Rationale |
|--------|--------|-----------|
| Scan-to-binding response | < 500ms (p95) | Operator workflow speed |
| UI response (local validation) | < 200ms | Instant feedback requirement |
| Export file generation | < 60 seconds for 400 records | Daily batch completion |
| S3 upload | < 30 seconds per file | Before deadline |
| Concurrent operators | 4-6 simultaneous | Factory shift capacity |
| Daily throughput | 400+ scans/day | Production requirement |

## Setup Performance Test Environment

### 1. Deploy Full Stack
```bash
docker compose up -d
# Run migrations and seed data
docker compose exec gunicorn python manage.py migrate
docker compose exec gunicorn python manage.py seed_config
```

### 2. Seed Test Data
```bash
docker compose exec gunicorn python manage.py shell -c "
from yconnect.models import User, Role, ModelMaster, FiscalYear
from datetime import date

# Create test operators
for i in range(6):
    User.objects.create_user(f'perf_op_{i}', f'op{i}@test.com', 'testpass', role=Role.OPERATOR, full_name=f'PerfOp {i}')

# Create model master entries
ModelMaster.objects.create(model_code='BDG100', model_name='MTN155-A', model_year='2026', vin_pattern='MDX')
ModelMaster.objects.create(model_code='BCR100', model_name='YZF-R15', model_year='2026', vin_pattern='ME1')

# Create fiscal year
FiscalYear.objects.create(start_date=date(2026, 4, 1), end_date=date(2027, 3, 31), is_active=True)
"
```

## Performance Tests

### Test 1: Single Scan Latency
Measure response time for a single scan submission.

```bash
# Get auth token
TOKEN=$(curl -s -X POST http://localhost/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"perf_op_0","password":"testpass"}' | jq -r '.access')

# Measure single scan time (repeat 10 times)
for i in $(seq 1 10); do
  FRAME="MDX$(printf '%017d' $RANDOM$RANDOM)"
  ENGINE="ENG$(printf '%017d' $RANDOM$RANDOM)"
  SCCU=$(printf '%024d' $RANDOM$RANDOM$RANDOM)
  
  time curl -s -X POST http://localhost/api/scan/submit/ \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"frame_no\":\"${FRAME:0:25}\",\"engine_no\":\"${ENGINE:0:25}\",\"sccu_qr\":\"${SCCU:0:24}\"}" > /dev/null
done
```

**Target**: Each request < 500ms

### Test 2: Sustained Throughput (400 Scans)
Simulate a full day's scanning volume.

```bash
# Script: simulate 400 scans
for i in $(seq 1 400); do
  FRAME="MDX$(printf '%020d' $i)"
  ENGINE="ENG$(printf '%020d' $i)"
  SCCU=$(printf '%024d' $((i * 1000000000000)))"
  
  curl -s -X POST http://localhost/api/scan/submit/ \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"frame_no\":\"${FRAME:0:25}\",\"engine_no\":\"${ENGINE:0:25}\",\"sccu_qr\":\"${SCCU:0:24}\"}" > /dev/null
  
  # Simulate ~2 scans per second (realistic operator pace)
  sleep 0.5
done

echo "400 scans complete"
```

**Target**: All 400 scans succeed with no errors, average < 500ms each

### Test 3: Concurrent Operators
Simulate 4 operators scanning simultaneously.

```bash
# Run 4 parallel loops (each simulating 100 scans)
for op in 0 1 2 3; do
  (
    TOKEN=$(curl -s -X POST http://localhost/api/auth/login/ \
      -H "Content-Type: application/json" \
      -d "{\"username\":\"perf_op_${op}\",\"password\":\"testpass\"}" | jq -r '.access')
    
    for i in $(seq 1 100); do
      FRAME="MDX${op}$(printf '%019d' $i)"
      ENGINE="ENG${op}$(printf '%019d' $i)"
      SCCU="$(printf '%024d' $((op * 10000 + i)))"
      
      curl -s -X POST http://localhost/api/scan/submit/ \
        -H "Authorization: Bearer $TOKEN" \
        -H "Content-Type: application/json" \
        -d "{\"frame_no\":\"${FRAME:0:25}\",\"engine_no\":\"${ENGINE:0:25}\",\"sccu_qr\":\"${SCCU:0:24}\"}" > /dev/null
      sleep 0.5
    done
    echo "Operator $op complete"
  ) &
done
wait
echo "All operators complete"
```

**Target**: No timeouts, no 5xx errors, all records saved correctly

### Test 4: Export File Generation Performance
After loading 400 records, measure export time.

```bash
time curl -s -X POST http://localhost/api/export/trigger/ \
  -H "Authorization: Bearer $TOKEN"

# Wait and check
sleep 10
curl -s http://localhost/api/export/status/1/ \
  -H "Authorization: Bearer $TOKEN" | jq '.status,.record_count'
```

**Target**: 400-record export file generated in < 60 seconds

### Test 5: Database Query Performance
```bash
docker compose exec postgres psql -U yconnect_user -d yconnect -c "
EXPLAIN ANALYZE SELECT * FROM vin_mappings WHERE status = 'VALIDATED' AND export_job_id IS NULL ORDER BY scanned_at;
"
```

**Target**: Query execution < 100ms with 10,000 records

## Results Analysis

### Check Prometheus Metrics
- Navigate to Grafana: http://localhost:3000
- Review `yconnect_scan_duration_seconds` histogram
- Check p50, p95, p99 latencies
- Verify no error spikes during load

### Check Resource Usage
```bash
docker stats --no-stream
```

**Expected**: No service exceeding its memory limit, CPU within allocated limits

## Performance Optimization (If Needed)

| Bottleneck | Solution |
|-----------|----------|
| Slow DB queries | Add indexes, optimize ORM queries |
| High memory on gunicorn | Reduce workers or increase limits |
| Celery task backlog | Increase worker concurrency |
| Redis connection timeout | Increase connection pool size |
| Slow model resolution | Cache ModelMaster in Redis |
