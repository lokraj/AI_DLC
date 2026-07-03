"""Pytest configuration for Y-Connect tests."""
import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'yconnect.settings')


def pytest_configure():
    os.environ['DJANGO_SETTINGS_MODULE'] = 'yconnect.settings'
    os.environ['DB_HOST'] = 'localhost'
    django.setup()
