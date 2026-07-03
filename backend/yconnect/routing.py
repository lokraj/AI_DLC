"""WebSocket URL routing for Y-Connect platform."""
from django.urls import re_path
from yconnect.consumers import ScanConsumer, NotificationConsumer

websocket_urlpatterns = [
    re_path(r'ws/scan/(?P<operator_id>\d+)/$', ScanConsumer.as_asgi()),
    re_path(r'ws/notifications/$', NotificationConsumer.as_asgi()),
]
