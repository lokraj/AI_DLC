"""Management command to seed initial system configuration."""
from django.core.management.base import BaseCommand
from django.conf import settings
from yconnect.models import SystemConfig


INITIAL_CONFIG = [
    ('BASE_CODE', settings.BASE_CODE, 'Plant identifier for filenames'),
    ('EXPORT_SCHEDULE_TIME', '', 'HH:MM local time for auto export (empty = disabled)'),
    ('UPLOAD_DEADLINE_UTC', settings.UPLOAD_DEADLINE_UTC, 'Daily upload deadline (HH:MM UTC)'),
    ('S3_DESTINATION_PREFIX', settings.S3_DESTINATION_PREFIX, 'S3 upload path prefix'),
    ('S3_BACKUP_PREFIX', settings.S3_BACKUP_PREFIX, 'S3 backup path prefix'),
    ('LOCAL_BACKUP_DIR', settings.LOCAL_BACKUP_DIR, 'Local backup directory path'),
]


class Command(BaseCommand):
    help = 'Seed initial system configuration values'

    def handle(self, *args, **options):
        created_count = 0
        for key, value, description in INITIAL_CONFIG:
            _, created = SystemConfig.objects.get_or_create(
                key=key,
                defaults={'value': value, 'description': description},
            )
            if created:
                created_count += 1
                self.stdout.write(f'  Created: {key} = {value}')
            else:
                self.stdout.write(f'  Exists: {key}')

        self.stdout.write(self.style.SUCCESS(f'Config seeding complete: {created_count} new entries'))
