"""**القناةُ الحيّةُ لتطبيقَي الزبون والمتجر** — يصلها ما يُبثّ إلى صاحب الحساب وحدَه.

الإشارةُ (`delivery_changed`) تقول «تغيّر طلبك»، والتطبيقُ يقرأ حالَه من بابه. **والقراءةُ الدوريّةُ في التطبيق باقيةٌ خلفها**: مقبسٌ انقطع لا يترك
شاشةً قديمة. وفتحُه يُسكت إشعارَ هذا الجهاز ما دام أمامَ صاحبه (`presence`) — كقناتَي الراكب والكابتن.
"""

from __future__ import annotations

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.enums import UserRole
from app.ws import events
from app.ws.hub import Subscription
from app.ws.routes import VISIBILITY, _authenticate, _clear_presence, _Presence, _presence_tasks, _pump, _serve

delivery_ws_router = APIRouter(prefix="/ws", tags=["realtime"])


async def _reader(websocket: WebSocket, presence: _Presence) -> None:
    while True:
        message = await websocket.receive_json()
        if isinstance(message, dict) and message.get("type") == VISIBILITY:
            await presence.report(message)


async def _account(websocket: WebSocket, token: str, device_id: str | None, role: UserRole) -> None:
    await websocket.accept()
    redis = get_redis_client()
    async with SessionLocal() as session:
        user = await _authenticate(session, websocket, token, role)
        if user is None:
            return
    presence = _Presence(redis, user.id, device_id)
    try:
        async with Subscription(redis) as subscription:
            await subscription.subscribe(events.user_channel(user.id))
            await websocket.send_json({"type": "connected"})
            await _serve(websocket, _pump(websocket, subscription), _reader(websocket, presence), *_presence_tasks(presence))
    except WebSocketDisconnect:
        pass
    finally:
        await _clear_presence(redis, user.id, device_id)


@delivery_ws_router.websocket("/market")
async def customer_channel(websocket: WebSocket, token: str = Query(...), device_id: str | None = Query(default=None)) -> None:
    await _account(websocket, token, device_id, UserRole.CUSTOMER)


@delivery_ws_router.websocket("/merchant")
async def store_channel(websocket: WebSocket, token: str = Query(...), device_id: str | None = Query(default=None)) -> None:
    await _account(websocket, token, device_id, UserRole.MERCHANT)
