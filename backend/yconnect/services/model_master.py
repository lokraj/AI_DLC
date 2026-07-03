"""Model Master service - CSV import and VIN-to-model resolution."""
import csv
import io
import logging
from dataclasses import dataclass
from typing import Optional

from openpyxl import load_workbook
from django.core.files.uploadedfile import UploadedFile

from yconnect.models import ModelMaster

logger = logging.getLogger(__name__)


@dataclass
class ImportResult:
    """Result of CSV/Excel import."""
    success: bool
    added_count: int = 0
    updated_count: int = 0
    total_rows: int = 0
    errors: list = None

    def __post_init__(self):
        if self.errors is None:
            self.errors = []


def resolve_model(frame_no: str) -> Optional[ModelMaster]:
    """
    Resolve model details from VIN using prefix matching.
    Returns the longest matching pattern (most specific match).
    """
    frame_upper = frame_no.upper()

    # Find all matching patterns and pick longest (most specific)
    matches = ModelMaster.objects.filter(
        is_active=True,
    ).extra(
        where=["%s LIKE vin_pattern || '%%'"],
        params=[frame_upper],
    ).order_by('-vin_pattern')

    # Fallback: manual prefix matching if extra() not supported
    if not matches.exists():
        all_models = ModelMaster.objects.filter(is_active=True)
        best_match = None
        best_length = 0
        for model in all_models:
            if frame_upper.startswith(model.vin_pattern.upper()) and len(model.vin_pattern) > best_length:
                best_match = model
                best_length = len(model.vin_pattern)
        return best_match

    return matches.first()


def import_csv(file: UploadedFile) -> ImportResult:
    """
    Import model master data from CSV or Excel file.
    Performs upsert: updates if model_code exists, inserts if new.
    All-or-nothing: if any row fails validation, no rows are imported.
    """
    errors = []
    rows = []

    try:
        if file.name.endswith(('.xlsx', '.xls')):
            rows = _parse_excel(file)
        else:
            rows = _parse_csv(file)
    except Exception as e:
        return ImportResult(success=False, errors=[f'File parsing error: {str(e)}'])

    if not rows:
        return ImportResult(success=False, errors=['No data rows found in file'])

    # Validate all rows first
    for i, row in enumerate(rows, start=2):  # Start at 2 (row 1 is header)
        row_errors = _validate_row(row, i)
        errors.extend(row_errors)

    if errors:
        return ImportResult(
            success=False,
            total_rows=len(rows),
            errors=errors,
        )

    # All valid — perform upsert
    added = 0
    updated = 0
    for row in rows:
        _, created = ModelMaster.objects.update_or_create(
            model_code=row['model_code'].strip().upper(),
            defaults={
                'model_name': row['model_name'].strip(),
                'model_year': row['model_year'].strip(),
                'vin_pattern': row['vin_pattern'].strip().upper(),
                'is_active': True,
            },
        )
        if created:
            added += 1
        else:
            updated += 1

    logger.info(f'Model Master import: {added} added, {updated} updated')

    return ImportResult(
        success=True,
        added_count=added,
        updated_count=updated,
        total_rows=len(rows),
    )


def _parse_csv(file: UploadedFile) -> list[dict]:
    """Parse CSV file into list of dicts."""
    content = file.read().decode('utf-8-sig')
    reader = csv.DictReader(io.StringIO(content))
    return list(reader)


def _parse_excel(file: UploadedFile) -> list[dict]:
    """Parse Excel file into list of dicts."""
    wb = load_workbook(file, read_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return []

    headers = [str(h).strip().lower().replace(' ', '_') for h in rows[0]]
    result = []
    for row in rows[1:]:
        if any(cell is not None for cell in row):
            result.append(dict(zip(headers, [str(c) if c else '' for c in row])))
    return result


def _validate_row(row: dict, row_num: int) -> list[str]:
    """Validate a single row."""
    errors = []
    required_fields = ['model_code', 'model_name', 'model_year', 'vin_pattern']

    for field in required_fields:
        if field not in row or not row[field].strip():
            errors.append(f'Row {row_num}: Missing required field "{field}"')

    if 'model_code' in row and len(row['model_code'].strip()) > 6:
        errors.append(f'Row {row_num}: model_code exceeds 6 characters')

    if 'model_name' in row and len(row['model_name'].strip()) > 20:
        errors.append(f'Row {row_num}: model_name exceeds 20 characters')

    if 'model_year' in row and len(row['model_year'].strip()) != 4:
        errors.append(f'Row {row_num}: model_year must be 4 characters')

    return errors
