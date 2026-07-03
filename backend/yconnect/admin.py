"""Django admin configuration."""
from django.contrib import admin
from yconnect.models import (
    User, VINMapping, AuditLog, ModelMaster, ExportJob,
    FiscalSequenceCounter, SystemConfig,
)

admin.site.register(User)
admin.site.register(VINMapping)
admin.site.register(AuditLog)
admin.site.register(ModelMaster)
admin.site.register(ExportJob)
admin.site.register(FiscalSequenceCounter)
admin.site.register(SystemConfig)
