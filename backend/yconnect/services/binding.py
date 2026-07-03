"""Binding service - Steps 5-9 of the workflow.

Step 5: Decrypt SCCU QR
Step 6: Create binding (frame + engine + SCCU)
Step 7: Validate (duplicates, missing data)
Step 8: Enrich with model details
Step 9: Save to database

Per spec Section 5.2: If duplicate Frame No or CCU ID exists, 
system does NOT freeze. It saves with 'Duplicate Exception' status
and routes to supervisor queue.
"""
import logging
from dataclasses import dataclass
from typing import Optional


from yconnect.models import VINMapping, MappingStatus, ModelMaster
from yconnect.services.decryption import decrypt_sccu
from yconnect.services.audit import log_action

logger = logging.getLogger(__name__)


@dataclass
class BindingResult:
    success: bool
    mapping_id: Optional[int] = None
    status: str = ''
    ccu_id: str = ''
    passkey: str = ''
    sccu_code: str = ''
    model_code: str = ''
    model_name: str = ''
    model_year: str = ''
    error: str = ''
    is_duplicate: bool = False
    duplicate_reason: str = ''


def create_binding(frame_no: str, engine_no: str, sccu_qr: str, operator_id: int) -> BindingResult:
    """
    Execute Steps 5-9 of the workflow:
    5. Decrypt QR
    6. Match motorcycle + SCCU
    7. Check for mistakes
    8. Pull model info
    9. Save record
    """

    # STEP 5: Decrypt SCCU QR Code
    decryption = decrypt_sccu(sccu_qr)
    if not decryption.success:
        return BindingResult(success=False, error=f'QR Decryption failed: {decryption.error}')

    # STEP 8: Pull model details (do before duplicate check for complete record)
    model = resolve_model(frame_no)
    model_code = model.model_code if model else ''
    model_name = model.model_name if model else ''
    model_year = model.model_year if model else ''

    # STEP 7: Check for duplicates (frame_no and ccu_id)
    duplicate_reason = ''
    is_duplicate = False

    existing_frame = VINMapping.objects.filter(
        frame_no=frame_no.upper()
    ).exclude(status=MappingStatus.REJECTED).first()

    if existing_frame:
        is_duplicate = True
        duplicate_reason = 'Frame number already mapped to another SCCU'

    existing_ccu = VINMapping.objects.filter(
        ccu_id=decryption.ccu_id
    ).exclude(status=MappingStatus.REJECTED).first()

    if existing_ccu:
        is_duplicate = True
        if duplicate_reason:
            duplicate_reason += '; CCU ID already used for another bike'
        else:
            duplicate_reason = 'SCCU already used for another bike'

    # STEP 6 + 9: Create and save binding record
    status = MappingStatus.DUPLICATE_EXCEPTION if is_duplicate else MappingStatus.VALIDATED

    mapping = VINMapping(
        frame_no=frame_no.upper(),
        engine_no=engine_no.upper(),
        raw_sccu_qr=sccu_qr,
        ccu_id=decryption.ccu_id,
        passkey=decryption.passkey,
        sccu_code=decryption.sccu_code,
        model_code=model_code,
        model_name=model_name,
        model_year=model_year,
        operator_id=operator_id,
        status=status,
    )
    mapping.save()

    # Log audit
    log_action(
        action_type='Scan_Register',
        table_name='vin_mappings',
        row_id=mapping.id,
        performed_by=operator_id,
        new_value={
            'frame_no': mapping.frame_no,
            'ccu_id': decryption.ccu_id,
            'status': status,
            'is_duplicate': is_duplicate,
            'model_found': model is not None,
        },
    )

    return BindingResult(
        success=True,
        mapping_id=mapping.id,
        status=status,
        ccu_id=decryption.ccu_id,
        passkey=decryption.passkey,
        sccu_code=decryption.sccu_code,
        model_code=model_code,
        model_name=model_name if model_name else '⚠️ Model not found',
        model_year=model_year,
        is_duplicate=is_duplicate,
        duplicate_reason=duplicate_reason,
    )


def resolve_model(frame_no: str) -> Optional[ModelMaster]:
    """Resolve model from VIN using prefix matching (longest match wins)."""
    frame_upper = frame_no.upper()
    all_models = ModelMaster.objects.filter(is_active=True)
    best_match = None
    best_length = 0
    for model in all_models:
        if frame_upper.startswith(model.vin_pattern.upper()) and len(model.vin_pattern) > best_length:
            best_match = model
            best_length = len(model.vin_pattern)
    return best_match
