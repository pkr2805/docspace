from __future__ import annotations

import asyncio
from collections import defaultdict
from typing import Any

from fastapi import WebSocket


class DocumentConnectionManager:
    """In-memory WebSocket broadcaster for live local/single-instance collaboration.

    On stateless serverless hosts (e.g., Vercel Functions), clients automatically fall
    back to lightweight conditional polling against `/api/documents/{id}/sync`.
    """

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, document_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._rooms[document_id].add(websocket)

    async def disconnect(self, document_id: str, websocket: WebSocket) -> None:
        async with self._lock:
            room = self._rooms.get(document_id)
            if room and websocket in room:
                room.discard(websocket)
                if not room:
                    self._rooms.pop(document_id, None)

    async def broadcast(self, document_id: str, message: dict[str, Any]) -> None:
        async with self._lock:
            sockets = list(self._rooms.get(document_id, ()))
        if not sockets:
            return
        stale: list[WebSocket] = []
        for ws in sockets:
            try:
                await ws.send_json(message)
            except Exception:
                stale.append(ws)
        for ws in stale:
            await self.disconnect(document_id, ws)


ws_manager = DocumentConnectionManager()
