"""WSGI config for Y-Connect platform."""
import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'yconnect.settings')
application = get_wsgi_application()
