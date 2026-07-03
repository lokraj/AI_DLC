"""Celery tasks for automated pipeline operations."""
import logging
import os

from celery import shared_task
from django.conf import settings
from django.utils import timezone

from yconnect.models import ExportJob, ExportJobStatus
from yconnect.services import export_service, s3_upload
from yconnect.services.audit import log_action

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=0)
def task_export_daily(self, user_id: int):
    """
    Complete automated pipeline:
    1. Fetch all validated records
    2. Group by model
    3. Generate pipe-delimited .data files
    4. Upload each file to AWS S3 (5 retries)
    5. Mark records as Exported
    """
    logger.info(f'Export task started by user {user_id}')

    # Step 1-3: Generate export files (grouped by model)
    result = export_service.trigger_export(user_id)

    if result['status'] == 'no_records':
        logger.info('No records to export')
        return {'status': 'no_records', 'message': 'No validated records to export'}

    if result['status'] != 'generated':
        logger.error(f'Export generation failed: {result}')
        return {'status': 'error', 'message': str(result)}

    # Step 4: Upload each generated file to S3
    basecode = settings.BASE_CODE
    environment = getattr(settings, 'S3_ENVIRONMENT', 'production')
    upload_results = []

    for job_info in result['jobs']:
        job_id = job_info['job_id']
        filepath = job_info['filepath']
        filename = job_info['filename']

        logger.info(f'Uploading {filename} to S3 ({environment})...')

        upload_result = s3_upload.upload_to_yamaha(
            filepath=filepath,
            filename=filename,
            basecode=basecode,
            environment=environment,
        )

        if upload_result.success:
            # Step 5: Mark job as uploaded and records as Exported
            export_service.mark_job_uploaded(job_id, upload_result.s3_path)
            log_action(
                action_type='File_Export',
                table_name='upload_jobs',
                row_id=job_id,
                performed_by=user_id,
                new_value={'filename': filename, 's3_path': upload_result.s3_path},
            )
            upload_results.append({
                'job_id': job_id,
                'filename': filename,
                'status': 'Uploaded',
                's3_path': upload_result.s3_path,
            })
            logger.info(f'Upload successful: {filename} → {upload_result.s3_path}')
        else:
            export_service.mark_job_failed(job_id, upload_result.error)
            upload_results.append({
                'job_id': job_id,
                'filename': filename,
                'status': 'Failed',
                'error': upload_result.error,
            })
            logger.error(f'Upload failed: {filename} — {upload_result.error}')

    return {
        'status': 'completed',
        'total_records': result['total_records'],
        'jobs': upload_results,
    }


@shared_task(bind=True, max_retries=0)
def task_upload_retry(self, job_id: int, user_id: int):
    """Retry a failed S3 upload."""
    try:
        job = ExportJob.objects.get(pk=job_id, status=ExportJobStatus.FAILED)
    except ExportJob.DoesNotExist:
        return {'error': 'Job not found or not in failed state'}

    basecode = job.basecode
    filename = job.filename
    filepath = os.path.join(settings.LOCAL_BACKUP_DIR, basecode, filename)

    if not os.path.exists(filepath):
        return {'error': f'Local file not found: {filepath}'}

    log_action(
        action_type='Upload_Retry',
        table_name='upload_jobs',
        row_id=job_id,
        performed_by=user_id,
    )

    environment = getattr(settings, 'S3_ENVIRONMENT', 'production')
    result = s3_upload.upload_to_yamaha(filepath, filename, basecode, environment)

    if result.success:
        export_service.mark_job_uploaded(job_id, result.s3_path)
        logger.info(f'Retry upload successful: {filename}')
        return {'status': 'Uploaded', 's3_path': result.s3_path}
    else:
        export_service.mark_job_failed(job_id, result.error)
        return {'status': 'Failed', 'error': result.error}


@shared_task
def task_deadline_check():
    """Periodic task: check if upload deadline (04:30 UTC) is approaching."""
    deadline_str = settings.UPLOAD_DEADLINE_UTC
    hour, minute = map(int, deadline_str.split(':'))

    now = timezone.now()
    deadline_today = now.replace(hour=hour, minute=minute, second=0, microsecond=0)

    # Check if today's export was done
    today = now.date()
    uploaded_today = ExportJob.objects.filter(
        status=ExportJobStatus.UPLOADED,
        generated_at__date=today,
    ).exists()

    if uploaded_today:
        return {'status': 'ok', 'message': 'Upload completed for today'}

    time_remaining = (deadline_today - now).total_seconds()

    if time_remaining < 0:
        logger.critical('DEADLINE MISSED: No upload completed today')
        return {'status': 'deadline_missed'}
    elif time_remaining <= 1800:
        logger.warning('Upload deadline in less than 30 minutes!')
        return {'status': 'urgent'}
    elif time_remaining <= 7200:
        logger.warning('Upload deadline approaching (< 2 hours)')
        return {'status': 'warning'}

    return {'status': 'ok'}
