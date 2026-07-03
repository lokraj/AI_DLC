"""REST API views for Y-Connect platform."""
import logging
from datetime import date, timedelta

from django.db.models import Q, Count
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import api_view, permission_classes, action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.parsers import MultiPartParser

from yconnect.models import (
    VINMapping, MappingStatus, ExportJob, ExportJobStatus,
    ModelMaster, SystemConfig, User, Role,
)
from yconnect.serializers import (
    ScanSubmitSerializer, VINMappingSerializer, VINMappingEditSerializer,
    ExceptionReviewSerializer, ExportJobSerializer, ModelMasterSerializer,
    UserSerializer, UserCreateSerializer, SystemConfigSerializer,
    DailySummarySerializer, SearchQuerySerializer,
    AuditLogSerializer,
)
from yconnect.permissions import IsOperator, IsSupervisor, IsAdmin, IsSupport
from yconnect.services.binding import create_binding
from yconnect.services.audit import log_action
from yconnect.services.model_master import import_csv
from yconnect.services.decryption import decrypt_sccu
from yconnect.tasks import task_export_daily, task_upload_retry

logger = logging.getLogger(__name__)


# --- Health Check ---

@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    """Health check endpoint for Docker/monitoring."""
    return Response({'status': 'healthy', 'timestamp': timezone.now()})


# --- Scanning ---

class ScanSubmitView(APIView):
    """Handle 3-scan submission from operators."""
    permission_classes = [IsAuthenticated, IsOperator]

    def post(self, request):
        serializer = ScanSubmitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = create_binding(
            frame_no=serializer.validated_data['frame_no'],
            engine_no=serializer.validated_data['engine_no'],
            sccu_qr=serializer.validated_data['sccu_qr'],
            operator_id=request.user.id,
        )

        if not result.success:
            return Response(
                {'error': result.error, 'success': False},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response({
            'success': True,
            'mapping_id': result.mapping_id,
            'status': result.status,
            'ccu_id': result.ccu_id,
            'passkey': result.passkey,
            'sccu_code': result.sccu_code,
            'model_code': result.model_code,
            'model_name': result.model_name,
            'model_year': result.model_year,
            'is_duplicate': result.is_duplicate,
            'duplicate_reason': result.duplicate_reason,
            'model_missing': result.model_code == '',
        })


# --- Operator Records (View & Edit own scans) ---

class OperatorRecordsView(APIView):
    """List scanned records. Operators see own records, supervisors/admins see all."""
    permission_classes = [IsAuthenticated, IsOperator]

    def get(self, request):
        # Supervisors and admins see all records, operators see only their own
        if request.user.role in [Role.SUPERVISOR, Role.ADMIN]:
            qs = VINMapping.objects.all()
        else:
            qs = VINMapping.objects.filter(operator_id=request.user.id)

        date_filter = request.query_params.get('date')
        status_filter = request.query_params.get('status')

        if date_filter == 'today':
            qs = qs.filter(scanned_at__date=timezone.now().date())
        elif date_filter:
            qs = qs.filter(scanned_at__date=date_filter)

        if status_filter:
            qs = qs.filter(status=status_filter)

        serializer = VINMappingSerializer(qs[:200], many=True)
        return Response(serializer.data)


class OperatorRecordEditView(APIView):
    """Operator can edit their own pre-export records."""
    permission_classes = [IsAuthenticated, IsOperator]

    def get(self, request, pk):
        try:
            mapping = VINMapping.objects.get(pk=pk, operator_id=request.user.id)
        except VINMapping.DoesNotExist:
            return Response({'error': 'Record not found'}, status=status.HTTP_404_NOT_FOUND)
        return Response(VINMappingSerializer(mapping).data)

    def put(self, request, pk):
        try:
            mapping = VINMapping.objects.get(pk=pk, operator_id=request.user.id)
        except VINMapping.DoesNotExist:
            return Response({'error': 'Record not found or not yours'}, status=status.HTTP_404_NOT_FOUND)

        if mapping.status not in [MappingStatus.VALIDATED, MappingStatus.VALIDATED]:
            return Response(
                {'error': f'Cannot edit record with status "{mapping.status}". Only pre-export records can be edited.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        original = {'frame_no': mapping.frame_no, 'engine_no': mapping.engine_no}

        allowed_fields = ['frame_no', 'engine_no']
        for field in allowed_fields:
            if field in request.data and request.data[field]:
                setattr(mapping, field, request.data[field].upper())

        mapping.save()

        log_action('RECORD_EDITED', request.user, mapping.id, {
            'before': original,
            'after': {'frame_no': mapping.frame_no, 'engine_no': mapping.engine_no},
            'edited_by': 'operator',
        })

        return Response(VINMappingSerializer(mapping).data)


# --- Supervisor ---

class SupervisorExceptionView(APIView):
    """Exception review queue for supervisors."""
    permission_classes = [IsAuthenticated, IsSupervisor]

    def get(self, request):
        """List all exception records."""
        exceptions = VINMapping.objects.filter(
            status=MappingStatus.DUPLICATE_EXCEPTION,
        )
        serializer = VINMappingSerializer(exceptions, many=True)
        return Response(serializer.data)


class SupervisorActionView(APIView):
    """Approve/Reject/Reassign exception records."""
    permission_classes = [IsAuthenticated, IsSupervisor]

    def post(self, request, pk, action_type):
        """Perform review action on exception record."""
        try:
            mapping = VINMapping.objects.get(pk=pk)
        except VINMapping.DoesNotExist:
            return Response({'error': 'Record not found'}, status=status.HTTP_404_NOT_FOUND)

        if mapping.status != MappingStatus.DUPLICATE_EXCEPTION:
            return Response(
                {'error': 'Record is not in reviewable state'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ExceptionReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data['reason']

        if action_type == 'approve':
            return self._approve(mapping, request.user, reason)
        elif action_type == 'reject':
            return self._reject(mapping, request.user, reason)
        elif action_type == 'reassign':
            operator_id = serializer.validated_data.get('operator_id')
            if not operator_id:
                return Response(
                    {'error': 'operator_id required for reassign'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return self._reassign(mapping, request.user, reason, operator_id)

        return Response({'error': 'Invalid action'}, status=status.HTTP_400_BAD_REQUEST)

    def _approve(self, mapping, supervisor, reason):
        # Mark conflicting record as superseded
        if mapping.metadata.get('conflicting_record_id'):
            VINMapping.objects.filter(
                id=mapping.metadata['conflicting_record_id']
            ).update(status=MappingStatus.SUPERSEDED)

        mapping.status = MappingStatus.VALIDATED
        mapping.supervisor = supervisor
        mapping.review_notes = reason
        mapping.validated_at = timezone.now()
        mapping.save()

        log_action('EXCEPTION_APPROVED', supervisor, mapping.id, {
            'reason': reason,
            'superseded_id': mapping.metadata.get('conflicting_record_id'),
        })
        return Response({'success': True, 'status': 'VALIDATED'})

    def _reject(self, mapping, supervisor, reason):
        mapping.status = MappingStatus.REJECTED
        mapping.supervisor = supervisor
        mapping.review_notes = reason
        mapping.save()

        log_action('EXCEPTION_REJECTED', supervisor, mapping.id, {'reason': reason})
        return Response({'success': True, 'status': 'REJECTED'})

    def _reassign(self, mapping, supervisor, reason, operator_id):
        try:
            operator = User.objects.get(pk=operator_id, is_active=True, role=Role.OPERATOR)
        except User.DoesNotExist:
            return Response({'error': 'Target operator not found or inactive'}, status=status.HTTP_400_BAD_REQUEST)

        mapping.status = MappingStatus.REASSIGNED
        mapping.supervisor = supervisor
        mapping.assigned_to = operator
        mapping.review_notes = reason
        mapping.save()

        log_action('EXCEPTION_REASSIGNED', supervisor, mapping.id, {
            'reason': reason, 'assigned_to': operator_id,
        })
        return Response({'success': True, 'status': 'REASSIGNED'})


class DailySummaryView(APIView):
    """Daily scanning progress summary."""
    permission_classes = [IsAuthenticated, IsSupervisor]

    def get(self, request):
        today = timezone.now().date()
        qs = VINMapping.objects.filter(scanned_at__date=today)

        summary = {
            'total_scanned': qs.count(),
            'validated': qs.filter(status=MappingStatus.VALIDATED).count(),
            'exceptions': qs.filter(status=MappingStatus.DUPLICATE_EXCEPTION).count(),
            'exported': qs.filter(status=MappingStatus.EXPORTED).count(),
            'rejected': qs.filter(status=MappingStatus.REJECTED).count(),
        }
        return Response(summary)


# --- Export ---

class ExportTriggerView(APIView):
    """Manual export trigger."""
    permission_classes = [IsAuthenticated, IsOperator]

    def post(self, request):
        """Trigger export job asynchronously."""
        task = task_export_daily.delay(request.user.id)
        return Response({
            'success': True,
            'message': 'Export job queued',
            'task_id': str(task.id),
        })


class ExportStatusView(APIView):
    """Check export job status."""
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            job = ExportJob.objects.get(pk=pk)
        except ExportJob.DoesNotExist:
            return Response({'error': 'Export job not found'}, status=status.HTTP_404_NOT_FOUND)

        serializer = ExportJobSerializer(job)
        return Response(serializer.data)


# --- Admin ---

class AdminUserViewSet(viewsets.ModelViewSet):
    """User management (Admin only)."""
    permission_classes = [IsAuthenticated, IsAdmin]
    queryset = User.objects.all().order_by('username')

    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        return UserSerializer

    def perform_destroy(self, instance):
        """Deactivate instead of delete."""
        instance.is_active = False
        instance.save()
        log_action('USER_DEACTIVATED', self.request.user, payload={'username': instance.username})

    def perform_create(self, serializer):
        user = serializer.save()
        log_action('USER_CREATED', self.request.user, payload={
            'username': user.username, 'role': user.role,
        })


class AdminConfigView(APIView):
    """System configuration management."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        configs = SystemConfig.objects.all()
        serializer = SystemConfigSerializer(configs, many=True)
        return Response(serializer.data)

    def put(self, request):
        key = request.data.get('key')
        value = request.data.get('value')
        if not key or value is None:
            return Response({'error': 'key and value required'}, status=status.HTTP_400_BAD_REQUEST)

        config, created = SystemConfig.objects.update_or_create(
            key=key,
            defaults={'value': value, 'updated_by': request.user},
        )
        log_action('CONFIG_CHANGED', request.user, payload={'key': key, 'new_value': value})
        return Response(SystemConfigSerializer(config).data)


class AdminModelImportView(APIView):
    """Model Master CSV/Excel import."""
    permission_classes = [IsAuthenticated, IsAdmin]
    parser_classes = [MultiPartParser]

    def post(self, request):
        file = request.FILES.get('file')
        if not file:
            return Response({'error': 'No file provided'}, status=status.HTTP_400_BAD_REQUEST)

        result = import_csv(file)

        if result.success:
            log_action(
                action_type='Scan_Register',
                table_name='model_master',
                row_id=0,
                performed_by=request.user.id,
                new_value={
                    'filename': file.name,
                    'added': result.added_count,
                    'updated': result.updated_count,
                },
            )

        return Response({
            'success': result.success,
            'added_count': result.added_count,
            'updated_count': result.updated_count,
            'total_rows': result.total_rows,
            'errors': result.errors,
        }, status=status.HTTP_200_OK if result.success else status.HTTP_400_BAD_REQUEST)


class AdminModelListView(APIView):
    """List, create, update, delete Model Master entries."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        """List all model master entries."""
        models = ModelMaster.objects.all().order_by('model_code')
        data = [
            {
                'id': m.id,
                'model_code': m.model_code,
                'model_name': m.model_name,
                'model_year': m.model_year,
                'vin_pattern': m.vin_pattern,
                'is_active': m.is_active,
            }
            for m in models
        ]
        return Response(data)

    def post(self, request):
        """Create a new model master entry."""
        required = ['model_code', 'model_name', 'model_year', 'vin_pattern']
        for field in required:
            if not request.data.get(field):
                return Response({'error': f'{field} is required'}, status=status.HTTP_400_BAD_REQUEST)

        model_code = request.data['model_code'].strip().upper()
        if len(model_code) > 6:
            return Response({'error': 'model_code max 6 characters'}, status=status.HTTP_400_BAD_REQUEST)

        if ModelMaster.objects.filter(model_code=model_code).exists():
            return Response({'error': f'Model code {model_code} already exists'}, status=status.HTTP_400_BAD_REQUEST)

        model = ModelMaster.objects.create(
            model_code=model_code,
            model_name=request.data['model_name'].strip()[:20],
            model_year=request.data['model_year'].strip()[:4],
            vin_pattern=request.data['vin_pattern'].strip().upper()[:25],
            is_active=request.data.get('is_active', True),
        )
        return Response({
            'id': model.id,
            'model_code': model.model_code,
            'model_name': model.model_name,
            'model_year': model.model_year,
            'vin_pattern': model.vin_pattern,
            'is_active': model.is_active,
        }, status=status.HTTP_201_CREATED)


class AdminModelDetailView(APIView):
    """Update or delete a model master entry."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def put(self, request, pk):
        """Update model master entry."""
        try:
            model = ModelMaster.objects.get(pk=pk)
        except ModelMaster.DoesNotExist:
            return Response({'error': 'Model not found'}, status=status.HTTP_404_NOT_FOUND)

        if 'model_name' in request.data:
            model.model_name = request.data['model_name'].strip()[:20]
        if 'model_year' in request.data:
            model.model_year = request.data['model_year'].strip()[:4]
        if 'vin_pattern' in request.data:
            model.vin_pattern = request.data['vin_pattern'].strip().upper()[:25]
        if 'is_active' in request.data:
            model.is_active = request.data['is_active']
        model.save()

        return Response({
            'id': model.id,
            'model_code': model.model_code,
            'model_name': model.model_name,
            'model_year': model.model_year,
            'vin_pattern': model.vin_pattern,
            'is_active': model.is_active,
        })

    def delete(self, request, pk):
        """Deactivate (soft delete) a model master entry."""
        try:
            model = ModelMaster.objects.get(pk=pk)
        except ModelMaster.DoesNotExist:
            return Response({'error': 'Model not found'}, status=status.HTTP_404_NOT_FOUND)

        model.is_active = False
        model.save()
        return Response({'success': True, 'message': f'Model {model.model_code} deactivated'})


class AdminRecordEditView(APIView):
    """Edit pre-export mapping records."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def put(self, request, pk):
        try:
            mapping = VINMapping.objects.get(pk=pk)
        except VINMapping.DoesNotExist:
            return Response({'error': 'Record not found'}, status=status.HTTP_404_NOT_FOUND)

        if mapping.status == MappingStatus.EXPORTED:
            return Response(
                {'error': 'Cannot edit exported records'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Capture original values
        original = {
            'frame_no': mapping.frame_no,
            'engine_no': mapping.engine_no,
            'ccu_id': mapping.ccu_id,
            'model_code': mapping.model_code,
        }

        serializer = VINMappingEditSerializer(mapping, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        log_action('RECORD_EDITED', request.user, mapping.id, {
            'before': original,
            'after': {k: getattr(mapping, k) for k in original.keys()},
        })
        return Response(VINMappingSerializer(mapping).data)


# --- Support ---

class SupportSearchView(APIView):
    """Search mapping records."""
    permission_classes = [IsAuthenticated, IsSupport]

    def get(self, request):
        serializer = SearchQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)

        qs = VINMapping.objects
        data = serializer.validated_data

        if data.get('frame_no'):
            qs = qs.filter(frame_no__icontains=data['frame_no'])
        if data.get('engine_no'):
            qs = qs.filter(engine_no__icontains=data['engine_no'])
        if data.get('date_from'):
            qs = qs.filter(scanned_at__date__gte=data['date_from'])
        if data.get('date_to'):
            qs = qs.filter(scanned_at__date__lte=data['date_to'])

        results = VINMappingSerializer(qs[:100], many=True)
        return Response(results.data)


class SupportRecordDetailView(APIView):
    """Record detail with decrypted CCU ID visible."""
    permission_classes = [IsAuthenticated, IsSupport]

    def get(self, request, pk):
        try:
            mapping = VINMapping.objects.get(pk=pk)
        except VINMapping.DoesNotExist:
            return Response({'error': 'Record not found'}, status=status.HTTP_404_NOT_FOUND)

        log_action('DATA_ACCESSED', request.user, mapping.id, {
            'fields_viewed': ['ccu_id', 'passkey'],
        })

        data = VINMappingSerializer(mapping).data
        data['passkey'] = mapping.passkey  # Explicitly include for support
        return Response(data)


class SupportRetryUploadView(APIView):
    """Manual upload retry for failed exports."""
    permission_classes = [IsAuthenticated, IsSupport]

    def get(self, request):
        """List failed upload jobs."""
        failed = ExportJob.objects.filter(status=ExportJobStatus.FAILED)
        serializer = ExportJobSerializer(failed, many=True)
        return Response(serializer.data)

    def post(self, request, pk):
        """Retry upload for specific job."""
        try:
            job = ExportJob.objects.get(pk=pk, status=ExportJobStatus.FAILED)
        except ExportJob.DoesNotExist:
            return Response(
                {'error': 'Job not found or not in failed state'},
                status=status.HTTP_404_NOT_FOUND,
            )

        task = task_upload_retry.delay(job.id, request.user.id)
        return Response({
            'success': True,
            'message': 'Retry queued',
            'task_id': str(task.id),
        })
