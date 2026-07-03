"""S3 Upload Engine - per spec Section 7.

Upload to Yamaha's AWS S3 with:
- Staging: y-mc-stg-common/VIN_MAP_IF/{BaseCode}/  +  y-mc-stg-common/backup/{BaseCode}/
- Production: y-mc-prd-common/VIN_MAP_IF/{BaseCode}/  +  y-mc-prd-common/backup/{BaseCode}/
- Retry: exponential backoff, max 5 attempts
- Alert: if cutoff (04:30 UTC) approaches within 30 minutes
"""
import logging
import time
from dataclasses import dataclass
from typing import Optional

import boto3
from botocore.exceptions import ClientError, EndpointConnectionError, ConnectTimeoutError
from django.conf import settings

logger = logging.getLogger(__name__)

MAX_RETRIES = 5
BACKOFF_BASE = 5  # seconds: 5, 10, 20, 40, 80


@dataclass
class UploadResult:
    success: bool
    s3_path: str = ''
    error: str = ''
    retry_count: int = 0


def _get_s3_client():
    return boto3.client(
        's3',
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name=settings.AWS_S3_REGION,
    )


def upload_file(filepath: str, bucket: str, key: str) -> UploadResult:
    """Upload file to S3 with exponential backoff retry (max 5 attempts)."""
    client = _get_s3_client()

    for attempt in range(MAX_RETRIES):
        try:
            client.upload_file(filepath, bucket, key)
            logger.info(f'S3 upload success: s3://{bucket}/{key}')
            return UploadResult(success=True, s3_path=f's3://{bucket}/{key}', retry_count=attempt)
        except (EndpointConnectionError, ConnectTimeoutError) as e:
            delay = BACKOFF_BASE * (2 ** attempt)
            logger.warning(f'S3 upload attempt {attempt+1}/{MAX_RETRIES} failed (retryable): {e}. Retry in {delay}s')
            if attempt < MAX_RETRIES - 1:
                time.sleep(delay)
        except ClientError as e:
            status_code = e.response.get('ResponseMetadata', {}).get('HTTPStatusCode', 0)
            if status_code >= 500:
                delay = BACKOFF_BASE * (2 ** attempt)
                logger.warning(f'S3 upload attempt {attempt+1} failed (HTTP {status_code}). Retry in {delay}s')
                if attempt < MAX_RETRIES - 1:
                    time.sleep(delay)
            else:
                # Non-retryable (403, 404, etc.)
                logger.error(f'S3 upload failed (non-retryable HTTP {status_code}): {e}')
                return UploadResult(success=False, error=f'HTTP {status_code}: {str(e)}', retry_count=attempt)
        except Exception as e:
            logger.error(f'S3 upload unexpected error: {e}')
            return UploadResult(success=False, error=str(e), retry_count=attempt)

    return UploadResult(success=False, error=f'Failed after {MAX_RETRIES} retries', retry_count=MAX_RETRIES)


def upload_to_yamaha(filepath: str, filename: str, basecode: str, environment: str = 'production') -> UploadResult:
    """
    Upload file to Yamaha S3 destination + backup paths.
    
    Environment:
    - 'staging': y-mc-stg-common
    - 'production': y-mc-prd-common
    """
    if environment == 'staging':
        bucket = 'y-mc-stg-common'
    else:
        bucket = 'y-mc-prd-common'

    # Upload to destination
    dest_key = f'VIN_MAP_IF/{basecode}/{filename}'
    result = upload_file(filepath, bucket, dest_key)

    if result.success:
        # Also upload to backup
        backup_key = f'backup/{basecode}/{filename}'
        backup_result = upload_file(filepath, bucket, backup_key)
        if not backup_result.success:
            logger.warning(f'Backup upload failed (non-critical): {backup_result.error}')

    return result


def test_connection() -> bool:
    """Test S3 connectivity."""
    try:
        client = _get_s3_client()
        client.head_bucket(Bucket=settings.AWS_S3_BUCKET)
        return True
    except Exception as e:
        logger.error(f'S3 connection test failed: {e}')
        return False
