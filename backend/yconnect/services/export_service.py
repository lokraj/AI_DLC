"""Export service - generates pipe-delimited data files per Yamaha spec.

File format from spec Section 6:
- Pipe-delimited, UTF-8, Unix LF line breaks
- Row: |{Prod_No_Key}|{SCCU_Code}|{Model_Code}|{Model_Name}|{Model_Year}|{Frame_No}|
- Prod_No_Key: 12 chars, blank (empty spaces)
- Filename: {BaseCode}_{YYYYMMDDHHMMSS}_{RevisionNo:02d}.data
- RevisionNo: Per model_code per fiscal year (parallel sequences)
"""
import os
import logging
from datetime import datetime
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from yconnect.models import (
    VINMapping, MappingStatus, ExportJob, ExportJobStatus,
    FiscalSequenceCounter,
)

logger = logging.getLogger(__name__)


def get_current_fiscal_year() -> str:
    """Get current fiscal year string (e.g., '2026-2027'). Nepal FY: Jul-Jul or configurable."""
    now = datetime.now()
    # Default: April-March fiscal year (Japanese standard)
    if now.month >= 4:
        return f"{now.year}-{now.year + 1}"
    else:
        return f"{now.year - 1}-{now.year}"


def get_next_revision(model_code: str) -> int:
    """Get and increment the revision counter for a model in current fiscal year."""
    fiscal_year = get_current_fiscal_year()
    with transaction.atomic():
        counter, created = FiscalSequenceCounter.objects.select_for_update().get_or_create(
            fiscal_year=fiscal_year,
            model_code=model_code,
            defaults={'current_val': 0},
        )
        if not created:
            counter.current_val += 1
        counter.save()
        return counter.current_val


def generate_filename(basecode: str, model_code: str) -> str:
    """Generate filename: {BaseCode}_{YYYYMMDDHHMMSS}_{RevisionNo:02d}.data"""
    revision = get_next_revision(model_code)
    dt_str = datetime.now().strftime('%Y%m%d%H%M%S')
    return f"{basecode}_{dt_str}_{revision:02d}.data"


def build_row(mapping: VINMapping) -> str:
    """Build a single row per Yamaha spec.
    Row format: |{Prod_No_Key}|{SCCU_Code}|{Model_Code}|{Model_Name}|{Model_Year}|{Frame_No}|
    
    From spec example: |00000003545588422960|RGA21|MTN155-A|2026|ME1RG6862R0053232|
    Note: The example in spec appears to omit the blank Prod_No_Key, showing SCCU first.
    We follow the 6-field spec exactly with blank first field.
    """
    prod_no_key = ' ' * 12  # Always blank
    sccu_code = (mapping.sccu_code or '').ljust(20)[:20]
    model_code = (mapping.model_code or '').ljust(6)[:6]
    model_name = (mapping.model_name or '').ljust(20)[:20]
    model_year = (mapping.model_year or '').ljust(4)[:4]
    frame_no = (mapping.frame_no or '').ljust(25)[:25]

    return f"|{prod_no_key}|{sccu_code}|{model_code}|{model_name}|{model_year}|{frame_no}|"


def trigger_export(user_id: int) -> dict:
    """
    Main export pipeline: fetch validated records, group by model, generate files, return job info.
    Per spec: model-wise parallel exports with fiscal year revision counters.
    """
    basecode = settings.BASE_CODE
    backup_dir = settings.LOCAL_BACKUP_DIR

    # Fetch all un-exported validated records
    with transaction.atomic():
        records = VINMapping.objects.select_for_update().filter(
            status=MappingStatus.VALIDATED,
            export_job__isnull=True,
        ).order_by('model_code', 'scanned_at')

        record_list = list(records)

        if not record_list:
            return {'status': 'no_records', 'message': 'No validated records to export'}

        # Group by model_code for parallel model-wise exports
        model_groups = {}
        for rec in record_list:
            mc = rec.model_code or 'UNKNOWN'
            if mc not in model_groups:
                model_groups[mc] = []
            model_groups[mc].append(rec)

        jobs_created = []

        for model_code, model_records in model_groups.items():
            # Generate filename with model-specific revision
            filename = generate_filename(basecode, model_code)

            # Build file content
            lines = []
            for rec in model_records:
                lines.append(build_row(rec))

            content = '\n'.join(lines) + '\n'

            # Write file locally
            os.makedirs(os.path.join(backup_dir, basecode), exist_ok=True)
            filepath = os.path.join(backup_dir, basecode, filename)
            with open(filepath, 'w', encoding='utf-8', newline='') as f:
                f.write(content)

            # Get the revision number used
            fiscal_year = get_current_fiscal_year()
            counter = FiscalSequenceCounter.objects.get(
                fiscal_year=fiscal_year, model_code=model_code
            )

            # Create ExportJob record
            job = ExportJob.objects.create(
                filename=filename,
                basecode=basecode,
                model_code=model_code,
                revision_no=counter.current_val,
                records_count=len(model_records),
                status=ExportJobStatus.PENDING,
            )

            # Link records to this job
            record_ids = [r.id for r in model_records]
            VINMapping.objects.filter(id__in=record_ids).update(export_job=job)

            jobs_created.append({
                'job_id': job.id,
                'filename': filename,
                'model_code': model_code,
                'records_count': len(model_records),
                'filepath': filepath,
            })

            logger.info(f"Export file generated: {filename} ({len(model_records)} records, model={model_code})")

    return {
        'status': 'generated',
        'jobs': jobs_created,
        'total_records': len(record_list),
    }


def mark_job_uploaded(job_id: int, response_metadata: str = ''):
    """Mark an export job as uploaded."""
    job = ExportJob.objects.get(pk=job_id)
    job.status = ExportJobStatus.UPLOADED
    job.uploaded_at = timezone.now()
    job.response_metadata = response_metadata
    job.save()

    # Mark all linked records as Exported
    VINMapping.objects.filter(export_job=job).update(status=MappingStatus.EXPORTED)


def mark_job_failed(job_id: int, error: str):
    """Mark an export job as failed."""
    job = ExportJob.objects.get(pk=job_id)
    job.status = ExportJobStatus.FAILED
    job.retry_count += 1
    job.response_metadata = error
    job.save()
