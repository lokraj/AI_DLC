"""Audit service - records all system actions per spec Section 4.1 DDL."""
import logging
from yconnect.models import AuditLog

logger = logging.getLogger(__name__)


def log_action(
    action_type: str,
    table_name: str,
    row_id: int,
    performed_by: int,
    old_value: dict = None,
    new_value: dict = None,
) -> AuditLog:
    """Record an audit trail entry matching spec's audit_logs table."""
    entry = AuditLog.objects.create(
        action_type=action_type,
        table_name=table_name,
        row_id=row_id,
        performed_by=performed_by,
        old_value=old_value,
        new_value=new_value,
    )
    logger.info(f'Audit: {action_type} on {table_name}#{row_id} by user#{performed_by}')
    return entry
