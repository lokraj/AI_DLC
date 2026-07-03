"""SCCU QR Code Decryption Engine - Positional Transposition Algorithm."""
import logging
from dataclasses import dataclass

logger = logging.getLogger(__name__)

# Positional transposition mapping (1-based index)
# Maps: original_position -> encrypted_source_position
TRANSPOSITION_MAP = {
    1: 8, 2: 15, 3: 21, 4: 1, 5: 13, 6: 18, 7: 7, 8: 23, 9: 3, 10: 14,
    11: 11, 12: 2, 13: 17, 14: 20, 15: 9, 16: 22, 17: 24, 18: 6, 19: 16, 20: 4,
    21: 10, 22: 19, 23: 5, 24: 12,
}


@dataclass
class DecryptionResult:
    """Result of SCCU QR decryption."""
    success: bool
    ccu_id: str = ''
    passkey: str = ''
    sccu_code: str = ''
    error: str = ''


def decrypt_sccu(encrypted_string: str) -> DecryptionResult:
    """
    Decrypt a 24-character SCCU QR encrypted numeric string.

    Applies positional transposition to reconstruct the original 24-digit layout,
    then extracts:
    - CCU ID: positions 1-14 (14 digits)
    - Passkey: positions 15-20 (6 digits)
    - Dummy: positions 21-24 (4 digits, discarded)

    Args:
        encrypted_string: 24-character numeric string from SCCU QR code

    Returns:
        DecryptionResult with CCU ID (14 chars) + Passkey (6 chars) = SCCU Code (20 chars)
    """
    # Validate input
    if not encrypted_string:
        return DecryptionResult(success=False, error='Empty input string')

    if len(encrypted_string) != 24:
        return DecryptionResult(
            success=False,
            error=f'Input must be 24 characters, got {len(encrypted_string)}'
        )

    if not encrypted_string.isdigit():
        return DecryptionResult(success=False, error='Input must contain only numeric digits')

    try:
        # Apply reverse transposition mapping
        original = [''] * 24
        for original_pos, encrypted_pos in TRANSPOSITION_MAP.items():
            # Convert from 1-based to 0-based indexing
            original[original_pos - 1] = encrypted_string[encrypted_pos - 1]

        original_string = ''.join(original)

        # Extract components
        ccu_id = original_string[0:14]   # Positions 1-14
        passkey = original_string[14:20]  # Positions 15-20
        # dummy = original_string[20:24]  # Positions 21-24 (discarded)

        # Validate extracted components
        if not ccu_id.isdigit() or len(ccu_id) != 14:
            return DecryptionResult(
                success=False,
                error=f'Decrypted CCU ID is invalid: {ccu_id}'
            )

        if not passkey.isdigit() or len(passkey) != 6:
            return DecryptionResult(
                success=False,
                error=f'Decrypted Passkey is invalid: {passkey}'
            )

        sccu_code = ccu_id + passkey

        logger.info(
            'SCCU decryption successful',
            extra={'ccu_id_prefix': ccu_id[:4] + '***', 'sccu_length': len(sccu_code)}
        )

        return DecryptionResult(
            success=True,
            ccu_id=ccu_id,
            passkey=passkey,
            sccu_code=sccu_code,
        )

    except (IndexError, ValueError) as e:
        logger.error(f'Decryption error: {e}')
        return DecryptionResult(success=False, error=f'Decryption algorithm error: {str(e)}')
