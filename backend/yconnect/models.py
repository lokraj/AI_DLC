"""Database models for Y-Connect Factory Integration Platform."""
from django.db import models
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinLengthValidator, MaxLengthValidator, RegexValidator


class Role(models.TextChoices):
    OPERATOR = 'OPERATOR', 'Operator'
    SUPERVISOR = 'SUPERVISOR', 'Supervisor'
    ADMIN = 'ADMIN', 'Admin'
    SUPPORT = 'SUPPORT', 'Support'


class User(AbstractUser):
    """Extended user model with role-based access."""
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.OPERATOR)
    full_name = models.CharField(max_length=100)

    class Meta:
        db_table = 'users'

    def __str__(self):
        return f"{self.username} ({self.role})"


class MappingStatus(models.TextChoices):
    VALIDATED = 'Validated', 'Validated'
    DUPLICATE_EXCEPTION = 'Duplicate Exception', 'Duplicate Exception'
    EXPORTED = 'Exported', 'Exported'
    REJECTED = 'Rejected', 'Rejected'


class VINMapping(models.Model):
    """Core business object: motorcycle-to-SCCU device binding.
    Matches DDL: vin_mappings table from spec document.
    """
    frame_no = models.CharField(
        max_length=25,
        validators=[MinLengthValidator(17)],
        db_index=True,
    )
    engine_no = models.CharField(
        max_length=25,
        validators=[MinLengthValidator(17)],
    )
    raw_sccu_qr = models.CharField(
        max_length=24,
        validators=[
            MinLengthValidator(24),
            RegexValidator(r'^\d{24}$', 'Must be exactly 24 numeric digits'),
        ],
    )
    ccu_id = models.CharField(max_length=14, db_index=True)
    passkey = models.CharField(max_length=6)
    sccu_code = models.CharField(max_length=20)
    model_code = models.CharField(max_length=6)
    model_name = models.CharField(max_length=20)
    model_year = models.CharField(max_length=4)
    operator_id = models.IntegerField()
    scanned_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=20,
        choices=MappingStatus.choices,
        default=MappingStatus.VALIDATED,
        db_index=True,
    )
    supervisor_overridden = models.BooleanField(default=False)
    supervisor_id = models.IntegerField(null=True, blank=True)
    override_reason = models.TextField(blank=True, null=True)
    export_job = models.ForeignKey(
        'ExportJob', on_delete=models.SET_NULL, null=True, blank=True, related_name='mappings'
    )

    class Meta:
        db_table = 'vin_mappings'
        ordering = ['-scanned_at']
        indexes = [
            models.Index(fields=['status', 'export_job'], name='idx_status_export'),
            models.Index(fields=['frame_no', 'status'], name='idx_frame_status'),
            models.Index(fields=['ccu_id', 'status'], name='idx_ccu_status'),
        ]

    def __str__(self):
        return f"{self.frame_no} → {self.sccu_code} ({self.status})"


class AuditLog(models.Model):
    """Audit log trailing. Matches DDL: audit_logs table from spec."""

    class ActionType(models.TextChoices):
        SCAN_REGISTER = 'Scan_Register', 'Scan Register'
        SUPERVISOR_OVERRIDE = 'Supervisor_Override', 'Supervisor Override'
        FILE_EXPORT = 'File_Export', 'File Export'
        UPLOAD_RETRY = 'Upload_Retry', 'Upload Retry'
        DATA_CORRECTION = 'Data_Correction', 'Data Correction'
        RECORD_REJECTED = 'Record_Rejected', 'Record Rejected'

    action_type = models.CharField(max_length=50, choices=ActionType.choices)
    table_name = models.CharField(max_length=50)
    row_id = models.IntegerField()
    old_value = models.JSONField(null=True, blank=True)
    new_value = models.JSONField(null=True, blank=True)
    performed_by = models.IntegerField()
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'audit_logs'
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.action_type} on {self.table_name}#{self.row_id} at {self.timestamp}"


class ModelMaster(models.Model):
    """Reference data for motorcycle model resolution."""
    model_code = models.CharField(max_length=6, unique=True)
    model_name = models.CharField(max_length=20)
    model_year = models.CharField(max_length=4)
    vin_pattern = models.CharField(max_length=25, db_index=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'model_master'
        ordering = ['model_code']

    def __str__(self):
        return f"{self.model_code} - {self.model_name} ({self.model_year})"


class ExportJobStatus(models.TextChoices):
    PENDING = 'Pending', 'Pending'
    UPLOADED = 'Uploaded', 'Uploaded'
    FAILED = 'Failed', 'Failed'


class ExportJob(models.Model):
    """Tracks upload jobs. Matches DDL: upload_jobs table from spec."""
    filename = models.CharField(max_length=100, unique=True)
    basecode = models.CharField(max_length=4)
    model_code = models.CharField(max_length=6)
    revision_no = models.IntegerField()
    records_count = models.IntegerField()
    generated_at = models.DateTimeField(auto_now_add=True)
    uploaded_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20, choices=ExportJobStatus.choices, default=ExportJobStatus.PENDING
    )
    response_metadata = models.TextField(blank=True, null=True)
    retry_count = models.IntegerField(default=0)

    class Meta:
        db_table = 'export_jobs'
        ordering = ['-generated_at']

    def __str__(self):
        return f"{self.filename} ({self.status})"


class FiscalSequenceCounter(models.Model):
    """Fiscal-year parallel sequence counter per model. Matches DDL: fiscal_sequence_counters."""
    fiscal_year = models.CharField(max_length=9)  # e.g., '2026-2027'
    model_code = models.CharField(max_length=6)
    current_val = models.IntegerField(default=0)

    class Meta:
        db_table = 'fiscal_sequence_counters'
        unique_together = ('fiscal_year', 'model_code')

    def __str__(self):
        return f"{self.fiscal_year}/{self.model_code} Rev:{self.current_val:02d}"


class SystemConfig(models.Model):
    """Runtime configuration key-value store."""
    key = models.CharField(max_length=50, unique=True)
    value = models.TextField()
    description = models.CharField(max_length=200, blank=True, null=True)
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        db_table = 'system_config'

    def __str__(self):
        return f"{self.key} = {self.value}"
