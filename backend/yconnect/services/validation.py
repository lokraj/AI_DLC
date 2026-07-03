"""Validation service for duplicate detection."""
import logging
from dataclasses import dataclass
from typing import Optional
from django.db.models import Q
from yconnect.models import VINMapping, MappingStatus

logger = logging.getLogger(__name__)

ACTIVE_STATUSES = [MappingStatus.VALIDATED, MappingStatus.EXPORTED]


@dataclass
class DuplicateCheckResult:
    """Result of duplicate check."""
    is_duplicate: bool
    reason: str = ''
    conflicting_record_id: Optional[int] = None


def check_duplicate_frame(frame_no: str) -> DuplicateCheckResult:
    """Check if a Frame Number already exists in active records."""
    existing = VINMapping.objects.filter(
        frame_no=frame_no,
        status__in=ACTIVE_STATUSES,
    ).first()

    if existing:
        return DuplicateCheckResult(
            is_duplicate=True,
            reason='Frame Number already bound',
            conflicting_record_id=existing.id,
        )
    return DuplicateCheckResult(is_duplicate=False)


def check_duplicate_ccu(ccu_id: str) -> DuplicateCheckResult:
    """Check if a CCU ID already exists in active records."""
    existing = VINMapping.objects.filter(
        ccu_id=ccu_id,
        status__in=ACTIVE_STATUSES,
    ).first()

    if existing:
        return DuplicateCheckResult(
            is_duplicate=True,
            reason='CCU ID already bound to another vehicle',
            conflicting_record_id=existing.id,
        )
    return DuplicateCheckResult(is_duplicate=False)


def check_duplicates(frame_no: str, ccu_id: str) -> DuplicateCheckResult:
    """Run both duplicate checks. Returns first duplicate found."""
    frame_check = check_duplicate_frame(frame_no)
    if frame_check.is_duplicate:
        ccu_check = check_duplicate_ccu(ccu_id)
        if ccu_check.is_duplicate:
            return DuplicateCheckResult(
                is_duplicate=True,
                reason='Both Frame Number and CCU ID already bound',
                conflicting_record_id=frame_check.conflicting_record_id,
            )
        return frame_check

    ccu_check = check_duplicate_ccu(ccu_id)
    if ccu_check.is_duplicate:
        return ccu_check

    return DuplicateCheckResult(is_duplicate=False)
