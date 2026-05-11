"""Convenience helpers for broadcasting realtime events.

Centralizing the payload shape keeps frontend listeners decoupled from the
individual route handlers — every route emits the same ``analytics.updated``
event with a ``project_id`` so React Query can invalidate exactly the right
keys.
"""
from app.websocket.manager import manager


async def emit_analytics_updated(
    *, project_id: str | None, reason: str
) -> None:
    if not project_id:
        return
    await manager.broadcast(
        "analytics.updated",
        {"project_id": project_id, "reason": reason},
    )


async def emit_git_synced(*, project_id: str | None, repo: str) -> None:
    if not project_id:
        return
    await manager.broadcast(
        "git.synced", {"project_id": project_id, "repo": repo}
    )
