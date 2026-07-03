"""Tests for SCCU QR decryption engine."""
import pytest
from yconnect.services.decryption import decrypt_sccu, TRANSPOSITION_MAP


class TestDecryption:
    """Test the positional transposition decryption algorithm."""

    def test_valid_24_digit_decryption(self):
        """Test decryption with a known valid 24-character string."""
        # Create a known plaintext and encrypt it to verify round-trip
        original = '123456789012345678901234'  # 24 digits

        # Encrypt: place original[pos-1] at TRANSPOSITION_MAP[pos]-1
        encrypted = ['0'] * 24
        for orig_pos, enc_pos in TRANSPOSITION_MAP.items():
            encrypted[enc_pos - 1] = original[orig_pos - 1]
        encrypted_str = ''.join(encrypted)

        # Decrypt should recover the original
        result = decrypt_sccu(encrypted_str)
        assert result.success is True
        assert result.ccu_id == original[0:14]
        assert result.passkey == original[14:20]
        assert result.sccu_code == original[0:20]
        assert len(result.ccu_id) == 14
        assert len(result.passkey) == 6
        assert len(result.sccu_code) == 20

    def test_ccu_id_is_14_digits(self):
        """CCU ID must be exactly 14 digits."""
        # Use known plaintext where positions 1-14 are specific digits
        original = '111111111111112222223333'
        encrypted = self._encrypt(original)
        result = decrypt_sccu(encrypted)
        assert result.success is True
        assert result.ccu_id == '11111111111111'
        assert len(result.ccu_id) == 14

    def test_passkey_is_6_digits(self):
        """Passkey must be exactly 6 digits."""
        original = '111111111111112222223333'
        encrypted = self._encrypt(original)
        result = decrypt_sccu(encrypted)
        assert result.success is True
        assert result.passkey == '222222'
        assert len(result.passkey) == 6

    def test_dummy_digits_discarded(self):
        """Dummy digits (positions 21-24) should be discarded."""
        original = '111111111111112222229999'
        encrypted = self._encrypt(original)
        result = decrypt_sccu(encrypted)
        assert result.success is True
        assert '9999' not in result.sccu_code
        assert len(result.sccu_code) == 20

    def test_empty_input(self):
        result = decrypt_sccu('')
        assert result.success is False
        assert 'Empty' in result.error

    def test_none_input(self):
        result = decrypt_sccu(None)
        assert result.success is False

    def test_too_short(self):
        result = decrypt_sccu('12345678901234567890123')  # 23 chars
        assert result.success is False
        assert '24' in result.error

    def test_too_long(self):
        result = decrypt_sccu('1234567890123456789012345')  # 25 chars
        assert result.success is False
        assert '24' in result.error

    def test_non_numeric(self):
        result = decrypt_sccu('12345678901234567890123A')
        assert result.success is False
        assert 'numeric' in result.error

    def test_alphabetic_input(self):
        result = decrypt_sccu('abcdefghijklmnopqrstuvwx')
        assert result.success is False

    def test_transposition_map_completeness(self):
        """Ensure all 24 positions are mapped exactly once."""
        assert len(TRANSPOSITION_MAP) == 24
        assert set(TRANSPOSITION_MAP.keys()) == set(range(1, 25))
        assert set(TRANSPOSITION_MAP.values()) == set(range(1, 25))

    def _encrypt(self, original: str) -> str:
        """Helper: encrypt a 24-char string using the transposition map."""
        encrypted = ['0'] * 24
        for orig_pos, enc_pos in TRANSPOSITION_MAP.items():
            encrypted[enc_pos - 1] = original[orig_pos - 1]
        return ''.join(encrypted)
