"""Django Channels WebSocket consumers for real-time scan feedback."""
import json
import logging

from channels.generic.websocket import AsyncWebsocketConsumer

logger = logging.getLogger(__name__)


class ScanConsumer(AsyncWebsocketConsumer):
    """WebSocket consumer for real-time scan feedback per operator."""

    async def connect(self):
        self.operator_id = self.scope['url_route']['kwargs']['operator_id']
        self.room_group_name = f'scan_{self.operator_id}'

        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name,
        )
        await self.accept()
        logger.info(f'WebSocket connected: operator {self.operator_id}')

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(
            self.room_group_name,
            self.channel_name,
        )
        logger.info(f'WebSocket disconnected: operator {self.operator_id}')

    async def scan_result(self, event):
        """Send scan result to WebSocket client."""
        await self.send(text_data=json.dumps(event['data']))

    async def notification(self, event):
        """Send notification to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'notification',
            'message': event['message'],
            'severity': event.get('severity', 'info'),
        }))


class NotificationConsumer(AsyncWebsocketConsumer):
    """WebSocket consumer for system-wide notifications."""

    async def connect(self):
        self.room_group_name = 'notifications'

        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name,
        )
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(
            self.room_group_name,
            self.channel_name,
        )

    async def system_notification(self, event):
        """Send system notification to all connected clients."""
        await self.send(text_data=json.dumps({
            'type': 'system_notification',
            'message': event['message'],
            'severity': event.get('severity', 'info'),
            'timestamp': event.get('timestamp'),
        }))
