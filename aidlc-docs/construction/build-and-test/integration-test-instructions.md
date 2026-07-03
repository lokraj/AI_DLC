# Integration Test Instructions

## Purpose
Test interactions between components to ensure the complete scan-to-upload pipeline works end-to-end within the system.

## Setup Integration Test Environment

### 1. Start Full Stack
```bash
docker compose up -d
docker compose exec gunicorn python manage.py migrate
docker compose exec gunicorn python manage.py seed_config
```

### 2. Create Test Users
```bash
docker compose exec gunicorn python manage.py shell -c "
from yconnect.models import User, Role
User.objects.create_user('operator1', 'test@test.com', 'testpass123', role=Role.OPERATOR, full_name='Test Operator')
User.objects.create_user('supervisor1', 'sup@test.com', 'testpass123', role=Role.SUPERVISOR, full_name='Test Supervisor')
User.objects.create_user('admin1', 'admin@test.com', 'testpass123', role=Role.ADMIN, full_name='Test Admin')
User.objects.create_user('support1', 'support@test.com', 'testpass123', role=Role.SUPPORT, full_name='Test Support')
"
```

### 3. Seed Model Master Data
```bash
docker compose exec gunicorn python manage.py shell -c "
from yconnect.models import ModelMaster
ModelMaster.objects.create(model_code='BDG100', model_name='MTN155-A', model_year='2026', vin_pattern='MDX')
ModelMaster.objects.create(model_code='BCR100', model_name='YZF-R15', model_year='2026', vin_pattern='ME1')
"
```

### 4. Create Active Fiscal Year
```bash
docker compose exec gunicorn python manage.py shell -c "
from yconnect.models import FiscalYear
from datetime import date
FiscalYear.objects.create(start_date=date(2026, 4, 1), end_date=date(2027, 3, 31), is_active=True)
"
```

---

## Integration Test Scenarios

### Scenario 1: Complete Scan-to-Binding Flow
**Tests**: Scanning Controller → Decryption → Binding → Validation → Model Resolution → Database

```bash
# Login as operator
TOKEN=$(curl -s -X POST http://localhost/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"operator1","password":"testpass123"}' | jq -r '.access')

# Submit a scan (use a known encrypted string)
curl -s -X POST http://localhost/api/scan/submit/ \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"frame_no":"MDX12345678901234567","engine_no":"ENG12345678901234567","sccu_qr":"123456789012345678901234"}'
```

**Expected**: HTTP 200 with `success: true`, `status: VALIDATED`, model resolved to `BDG100/MTN155-A`

### Scenario 2: Duplicate Detection Flow
**Tests**: Scanning Controller → Validation → Supervisor Queue

```bash
# Submit same frame_no again
curl -s -X POST http://localhost/api/scan/submit/ \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"frame_no":"MDX12345678901234567","engine_no":"ENG99999999999999999","sccu_qr":"987654321098765432109876"}'
```

**Expected**: HTTP 200 with `success: true`, `status: DUPLICATE_EXCEPTION`, `is_duplicate: true`

### Scenario 3: Supervisor Review Flow
**Tests**: Supervisor Controller → Status Update → Audit Log

```bash
# Login as supervisor
SUP_TOKEN=$(curl -s -X POST http://localhost/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"supervisor1","password":"testpass123"}' | jq -r '.access')

# List exceptions
curl -s http://localhost/api/supervisor/exceptions/ \
  -H "Authorization: Bearer $SUP_TOKEN"

# Approve the duplicate (replace {id} with actual ID)
curl -s -X POST http://localhost/api/supervisor/exceptions/{id}/approve/ \
  -H "Authorization: Bearer $SUP_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason":"Intentional re-assignment of SCCU device"}'
```

**Expected**: HTTP 200, record status changes to `VALIDATED`

### Scenario 4: Export Generation Flow
**Tests**: Export Service → File Builder → Revision Counter → Local Backup

```bash
# Trigger export
curl -s -X POST http://localhost/api/export/trigger/ \
  -H "Authorization: Bearer $TOKEN"

# Wait 5 seconds for Celery to process
sleep 5

# Check export job status
curl -s http://localhost/api/export/status/1/ \
  -H "Authorization: Bearer $TOKEN"

# Verify local backup file exists
docker compose exec gunicorn ls -la /app/backups/MAW/
```

**Expected**: Export job created, file generated in `/app/backups/MAW/`, filename matches pattern `MAW_YYYYMMDDHHMMSS_00.data`

### Scenario 5: Export File Format Validation
```bash
# Read the generated file
docker compose exec gunicorn cat /app/backups/MAW/$(ls /app/backups/MAW/ | head -1)
```

**Expected**:
- First line is header with padded field names
- Data rows start and end with `|`
- Each row has exactly 6 fields
- Field widths: 12 + 20 + 6 + 20 + 4 + 25 = 87 chars of content per row
- File is UTF-8 with LF line endings

### Scenario 6: Support Search & Retry Flow
**Tests**: Support Controller → Search → Decryption Display

```bash
# Login as support
SUPPORT_TOKEN=$(curl -s -X POST http://localhost/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"support1","password":"testpass123"}' | jq -r '.access')

# Search by frame number
curl -s "http://localhost/api/support/search/?frame_no=MDX" \
  -H "Authorization: Bearer $SUPPORT_TOKEN"

# Get record detail with decrypted CCU ID
curl -s http://localhost/api/support/records/1/ \
  -H "Authorization: Bearer $SUPPORT_TOKEN"
```

**Expected**: Search returns matching records, detail includes decrypted `ccu_id` and `passkey`

### Scenario 7: Admin Model Import
```bash
# Login as admin
ADMIN_TOKEN=$(curl -s -X POST http://localhost/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"admin1","password":"testpass123"}' | jq -r '.access')

# Create a test CSV
echo "model_code,model_name,model_year,vin_pattern
XYZ100,TestModel,2026,TEST" > /tmp/models.csv

# Import
curl -s -X POST http://localhost/api/admin/models/import/ \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "file=@/tmp/models.csv"
```

**Expected**: HTTP 200, `success: true`, `added_count: 1`

### Scenario 8: Role-Based Access Control
```bash
# Operator trying to access admin endpoint (should fail)
curl -s http://localhost/api/admin/config/ \
  -H "Authorization: Bearer $TOKEN"
```

**Expected**: HTTP 403 Forbidden

---

## Cleanup
```bash
docker compose down -v  # Remove containers and volumes
```
