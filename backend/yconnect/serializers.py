"""DRF serializers for Y-Connect API."""
from rest_framework import serializers
from yconnect.models import (
    User, VINMapping, AuditLog, ModelMaster, ExportJob,
    SystemConfig, Role,
)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'full_name', 'role', 'is_active', 'last_login']
        read_only_fields = ['id', 'last_login']


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ['id', 'username', 'password', 'full_name', 'role']

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class ScanSubmitSerializer(serializers.Serializer):
    frame_no = serializers.CharField(min_length=17, max_length=25)
    engine_no = serializers.CharField(min_length=17, max_length=25)
    sccu_qr = serializers.RegexField(r'^\d{24}$', error_messages={
        'invalid': 'SCCU QR must be exactly 24 numeric digits'
    })

    def validate_frame_no(self, value):
        if not value.isalnum():
            raise serializers.ValidationError('Frame Number must be alphanumeric')
        if len(value) not in (17, 25):
            raise serializers.ValidationError('Frame Number must be 17 or 25 characters')
        return value.upper()

    def validate_engine_no(self, value):
        if not value.isalnum():
            raise serializers.ValidationError('Engine Number must be alphanumeric')
        return value.upper()


class VINMappingSerializer(serializers.ModelSerializer):
    operator_name = serializers.SerializerMethodField()
    

    class Meta:
        model = VINMapping
        fields = [
            'id', 'frame_no', 'engine_no', 'ccu_id', 'passkey', 'sccu_code',
            'model_code', 'model_name', 'model_year', 'status',
            'operator', 'operator_name', 'supervisor', 'supervisor_name',
            'scanned_at', 'validated_at', 'exported_at',
            'duplicate_reason', 'review_notes',
        ]
        read_only_fields = ['id', 'scanned_at', 'validated_at', 'exported_at']


class VINMappingEditSerializer(serializers.ModelSerializer):
    """Serializer for admin record editing (pre-export only)."""
    class Meta:
        model = VINMapping
        fields = ['frame_no', 'engine_no', 'ccu_id', 'passkey', 'sccu_code',
                  'model_code', 'model_name', 'model_year']


class ExceptionReviewSerializer(serializers.Serializer):
    reason = serializers.CharField(required=True, min_length=3)
    operator_id = serializers.IntegerField(required=False)  # For reassign


class ExportJobSerializer(serializers.ModelSerializer):
    triggered_by_name = serializers.CharField(source='triggered_by.full_name', read_only=True)

    class Meta:
        model = ExportJob
        fields = [
            'id', 'filename', 'base_code', 'revision_no', 'status',
            'record_count', 'file_size_bytes', 'generated_at', 'uploaded_at',
            's3_destination_path', 'error_message', 'retry_count',
            'triggered_by', 'triggered_by_name',
        ]


class ModelMasterSerializer(serializers.ModelSerializer):
    class Meta:
        model = ModelMaster
        fields = ['id', 'model_code', 'model_name', 'model_year', 'vin_pattern', 'is_active']




class SystemConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = SystemConfig
        fields = ['id', 'key', 'value', 'description', 'updated_at']


class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.full_name', read_only=True)

    class Meta:
        model = AuditLog
        fields = ['id', 'action_type', 'record_id', 'user', 'user_name',
                  'timestamp', 'payload', 'context']


class DailySummarySerializer(serializers.Serializer):
    total_scanned = serializers.IntegerField()
    validated = serializers.IntegerField()
    exceptions = serializers.IntegerField()
    exported = serializers.IntegerField()
    rejected = serializers.IntegerField()


class SearchQuerySerializer(serializers.Serializer):
    frame_no = serializers.CharField(required=False)
    engine_no = serializers.CharField(required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)


# Custom JWT token that includes user role
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['role'] = user.role
        token['username'] = user.username
        token['full_name'] = user.full_name
        return token
