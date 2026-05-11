"""WebSocket hub.

Connections are gated on a valid access token. When the token carries a
``sid`` claim (issued from the session service), we also confirm the session
hasn't been revoked — so logging out from another device boots the socket.
"""
import asyncio
import json
from typing import Any, Iterable

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect, status
from jose import JWTError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.jwt import decode_token
from app.database import get_db
from app.services.sessions import session_is_active

ws_router = APIRouter()


class ConnectionManager:
    def __init__(self) -> None:
        self._clients: dict[WebSocket, str] = {}
        self._lock = asyncio.Lock()

    async def connect(self, ws: WebSocket, user_id: str) -> None:
        await ws.accept()
        async with self._lock:
            self._clients[ws] = user_id

    async def disconnect(self, ws: WebSocket) -> None:
        async with self._lock:
            self._clients.pop(ws, None)

    async def _send(self, ws: WebSocket, message: str) -> None:
        try:
            await ws.send_text(message)
        except Exception:
            await self.disconnect(ws)

    async def broadcast(self, event: str, payload: Any) -> None:
        message = json.dumps({"event": event, "payload": payload}, default=str)
        async with self._lock:
            targets = list(self._clients.keys())
        for ws in targets:
            await self._send(ws, message)

    async def broadcast_to_users(
        self, user_ids: Iterable[str], event: str, payload: Any
    ) -> None:
        ids = set(user_ids)
        if not ids:
            return
        message = json.dumps({"event": event, "payload": payload}, default=str)
        async with self._lock:
            targets = [ws for ws, uid in self._clients.items() if uid in ids]
        for ws in targets:
            await self._send(ws, message)

    async def broadcast_to_user(self, user_id: str, event: str, payload: Any) -> None:
        await self.broadcast_to_users([user_id], event, payload)


manager = ConnectionManager()


@ws_router.websocket("/ws")
async def ws_endpoint(
    ws: WebSocket,
    token: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> None:
    if not token:
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    try:
        data = decode_token(token)
        if data.get("type") != "access":
            raise JWTError("not an access token")
        user_id = data.get("sub")
        if not user_id:
            raise JWTError("missing sub")
    except JWTError:
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    sid = data.get("sid")
    if sid and not await session_is_active(db, user_id, sid):
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await manager.connect(ws, user_id)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await manager.disconnect(ws)
