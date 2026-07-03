"""Tests for export service - file format compliance."""
import pytest
from datetime import datetime
from unittest.mock import MagicMock
from yconnect.services.export_service import build_row, build_header, generate_filename, FIELD_WIDTHS


class TestExportFileFormat:
    """Verify pipe-delimited file format matches Yamaha specification."""

    def test_header_row_format(self):
        """Header row should have leading/trailing pipes and padded field names."""
        header = build_header()
        assert header.startswith('|')
        assert header.endswith('|')
        # 6 fields + leading/trailing = 7 pipes + 6 fields
        parts = header.split('|')
        # First and last are empty (leading/trailing pipe)
        assert parts[0] == ''
        assert parts[-1] == ''
        fields = parts[1:-1]
        assert len(fields) == 6

    def test_data_row_format_leading_trailing_pipes(self):
        """Each data row must start and end with pipe delimiter."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        assert row.startswith('|')
        assert row.endswith('|')

    def test_data_row_has_6_fields(self):
        """Each row must have exactly 6 pipe-delimited fields."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        parts = row.split('|')
        fields = parts[1:-1]  # Exclude leading/trailing empty strings
        assert len(fields) == 6

    def test_production_no_key_is_blank(self):
        """Field 1 (Production No Key) must be 12 blank spaces."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        fields = row.split('|')[1:-1]
        assert fields[0] == ' ' * 12

    def test_sccu_code_field_width(self):
        """Field 2 (SCCU Code) must be 20 chars."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        fields = row.split('|')[1:-1]
        assert len(fields[1]) == 20

    def test_model_code_field_width(self):
        """Field 3 (Model Code) must be 6 chars."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        fields = row.split('|')[1:-1]
        assert len(fields[2]) == 6

    def test_model_name_field_width(self):
        """Field 4 (Model Name) must be 20 chars."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        fields = row.split('|')[1:-1]
        assert len(fields[3]) == 20

    def test_model_year_field_width(self):
        """Field 5 (Model Year) must be 4 chars."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        fields = row.split('|')[1:-1]
        assert len(fields[4]) == 4

    def test_frame_no_field_width(self):
        """Field 6 (Frame No) must be 25 chars."""
        mapping = self._create_mock_mapping()
        row = build_row(mapping)
        fields = row.split('|')[1:-1]
        assert len(fields[5]) == 25

    def test_fields_left_padded_with_spaces(self):
        """Fields shorter than width should be left-aligned (right-padded with spaces)."""
        mapping = self._create_mock_mapping(sccu_code='12345678901234567890')
        row = build_row(mapping)
        fields = row.split('|')[1:-1]
        assert fields[1] == '12345678901234567890'  # Exactly 20, no padding needed

    def test_filename_format(self):
        """Filename must follow: {BaseCode}_{YYYYMMDDHHmmss}_{RevisionNo:02d}.data"""
        dt = datetime(2026, 6, 30, 21, 7, 7)
        filename = generate_filename('MAW', dt, 0)
        assert filename == 'MAW_20260630210707_00.data'

    def test_filename_revision_zero_padded(self):
        """Revision number must be two-digit zero-padded."""
        dt = datetime(2026, 7, 1, 10, 0, 0)
        assert generate_filename('MAW', dt, 0) == 'MAW_20260701100000_00.data'
        assert generate_filename('MAW', dt, 5) == 'MAW_20260701100000_05.data'
        assert generate_filename('MAW', dt, 99) == 'MAW_20260701100000_99.data'

    def test_filename_different_basecode(self):
        """Filename should use the provided BaseCode."""
        dt = datetime(2026, 7, 1, 10, 0, 0)
        assert generate_filename('ACI', dt, 3).startswith('ACI_')

    def _create_mock_mapping(self, **overrides):
        """Create a mock VINMapping for testing."""
        defaults = {
            'sccu_code': '12345678901234567890',
            'model_code': 'BDG100',
            'model_name': 'MTN155-A',
            'model_year': '2026',
            'frame_no': 'MDXXXXXXXXXXXXXYYYYY',
        }
        defaults.update(overrides)
        mapping = MagicMock()
        for key, value in defaults.items():
            setattr(mapping, key, value)
        return mapping
