# Unit Test Execution

## Run Unit Tests

### 1. Execute All Backend Unit Tests
```bash
# Via Docker
docker compose exec gunicorn pytest tests/ -v --tb=short

# Local development
cd backend
source venv/bin/activate
pytest tests/ -v --tb=short
```

### 2. Execute with Coverage Report
```bash
pytest tests/ --cov=yconnect --cov-report=term-missing --cov-report=html
```

**Coverage report location**: `backend/htmlcov/index.html`

### 3. Run Specific Test Modules
```bash
# Decryption algorithm tests
pytest tests/test_decryption.py -v

# Export file format tests
pytest tests/test_export.py -v

# Binding flow tests
pytest tests/test_binding.py -v

# API endpoint tests
pytest tests/test_views.py -v
```

## Expected Results

| Test Module | Tests | Expected |
|-------------|-------|----------|
| test_decryption.py | 11 | All pass — validates positional transposition algorithm |
| test_export.py | 12 | All pass — validates Yamaha file format compliance |
| test_binding.py | ~8 | All pass — validates scan-to-binding flow |
| test_validation.py | ~6 | All pass — validates duplicate detection |
| test_views.py | ~15 | All pass — validates REST API endpoints |
| test_models.py | ~10 | All pass — validates model constraints |
| test_s3_upload.py | ~6 | All pass — validates retry logic (mocked S3) |
| test_consumers.py | ~4 | All pass — validates WebSocket consumers |

**Total expected**: ~72 tests, 0 failures
**Target coverage**: ≥ 80% for core services (decryption, binding, export, validation)

## Critical Test Cases

### Decryption Engine (MUST PASS)
- ✅ Known plaintext round-trip (encrypt → decrypt = original)
- ✅ CCU ID extraction is exactly 14 digits
- ✅ Passkey extraction is exactly 6 digits
- ✅ Transposition map is complete (all 24 positions unique)
- ✅ Invalid inputs rejected (too short, too long, non-numeric)

### Export File Format (MUST PASS)
- ✅ Leading and trailing pipes on every row
- ✅ Exactly 6 pipe-delimited fields per row
- ✅ Field widths match Yamaha specification exactly
- ✅ Production No Key is always 12 blank spaces
- ✅ Filename format: `{BaseCode}_{14-digit-datetime}_{2-digit-revision}.data`
- ✅ Revision number is zero-padded (00-99)

### Duplicate Detection (MUST PASS)
- ✅ Duplicate Frame Number detected across active records
- ✅ Duplicate CCU ID detected across active records
- ✅ Rejected/Superseded records excluded from checks
- ✅ Detection is non-blocking (record still saved)

## Frontend Tests
```bash
cd frontend
npm test -- --watchAll=false
```

**Note**: Frontend tests are minimal (component rendering). Primary validation is through backend API tests and integration tests.

## Fix Failing Tests

1. Review test output — identify which assertion failed
2. Check the corresponding service code in `backend/yconnect/services/`
3. Fix the logic error
4. Rerun the specific test: `pytest tests/test_<module>.py::<TestClass>::<test_method> -v`
5. Once fixed, rerun full suite to verify no regressions
