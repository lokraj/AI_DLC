"""Celery configuration for Y-Connect platform."""
import os
from celery import Celery

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'yconnect.settings')

app = Celery('yconnect')
app.config_from_object('django.conf:settings', namespace='CELERY')
app.autodiscover_tasks()
