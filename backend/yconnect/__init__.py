"""Y-Connect Factory Integration Platform."""
from .celery import app as celery_app

__all__ = ('celery_app',)
