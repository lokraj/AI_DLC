"""URL configuration for Y-Connect API."""
from django.contrib import admin
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from yconnect.views import (
    health_check,
    ScanSubmitView, OperatorRecordsView, OperatorRecordEditView,
    SupervisorExceptionView, SupervisorActionView, DailySummaryView,
    ExportTriggerView, ExportStatusView,
    AdminUserViewSet, AdminConfigView, AdminModelImportView, AdminModelListView, AdminModelDetailView, AdminRecordEditView,
    SupportSearchView, SupportRecordDetailView, SupportRetryUploadView,
)

router = DefaultRouter()
router.register(r'admin/users', AdminUserViewSet, basename='admin-users')

urlpatterns = [
    # Health
    path('api/health/', health_check, name='health-check'),

    # Auth
    path('api/auth/login/', TokenObtainPairView.as_view(), name='token-obtain'),
    path('api/auth/refresh/', TokenRefreshView.as_view(), name='token-refresh'),

    # Scanning
    path('api/scan/submit/', ScanSubmitView.as_view(), name='scan-submit'),
    path('api/scan/records/', OperatorRecordsView.as_view(), name='scan-records'),
    path('api/scan/records/<int:pk>/', OperatorRecordEditView.as_view(), name='scan-record-edit'),

    # Supervisor
    path('api/supervisor/exceptions/', SupervisorExceptionView.as_view(), name='supervisor-exceptions'),
    path('api/supervisor/exceptions/<int:pk>/<str:action_type>/', SupervisorActionView.as_view(), name='supervisor-action'),
    path('api/supervisor/summary/', DailySummaryView.as_view(), name='daily-summary'),

    # Export
    path('api/export/trigger/', ExportTriggerView.as_view(), name='export-trigger'),
    path('api/export/status/<int:pk>/', ExportStatusView.as_view(), name='export-status'),

    # Admin
    path('api/', include(router.urls)),
    path('api/admin/config/', AdminConfigView.as_view(), name='admin-config'),
    path('api/admin/models/import/', AdminModelImportView.as_view(), name='admin-model-import'),
    path('api/admin/models/', AdminModelListView.as_view(), name='admin-model-list'),
    path('api/admin/models/<int:pk>/', AdminModelDetailView.as_view(), name='admin-model-detail'),
    path('api/admin/records/<int:pk>/edit/', AdminRecordEditView.as_view(), name='admin-record-edit'),

    # Support
    path('api/support/search/', SupportSearchView.as_view(), name='support-search'),
    path('api/support/records/<int:pk>/', SupportRecordDetailView.as_view(), name='support-record-detail'),
    path('api/support/failed-uploads/', SupportRetryUploadView.as_view(), name='support-failed-uploads'),
    path('api/support/retry/<int:pk>/', SupportRetryUploadView.as_view(), name='support-retry'),

    # Django Admin (debug)
    path('django-admin/', admin.site.urls),
]
