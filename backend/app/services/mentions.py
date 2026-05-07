"""Parse @handles out of free text and turn them into notifications.

Handles match local-part of email or first-name lowercase. Phase 4 keeps
this simple — Phase 4.5 can add explicit @username assignment.
"""
import re

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Notification
from app.models.user import User
from app.websocket.manager import manager

MENTION_RE = re.compile(r"@([A-Za-z0-9_.\-]+)")


async def resolve_mentions(db: AsyncSession, content: str) -> list[User]:
    handles = {h.lower() for h in MENTION_RE.findall(content)}
    if not handles:
        return []
    rows = (
        await db.execute(
            select(User).where(
                or_(
                    User.email.in_([h for h in handles]),
                    *[User.email.ilike(f"{h}@%") for h in handles],
                    *[User.name.ilike(f"{h.split('.')[0]} %") for h in handles],
                )
            )
        )
    ).scalars().all()
    return list({u.id: u for u in rows}.values())


async def notify_mentions(
    db: AsyncSession,
    *,
    actor_name: str,
    title: str,
    body: str,
    link: str | None,
    mentioned: list[User],
) -> None:
    if not mentioned:
        return
    payloads: list[dict] = []
    for user in mentioned:
        notif = Notification(
            user_id=user.id,
            type="mention",
            title=title,
            body=f"{actor_name}: {body[:200]}",
            link=link,
        )
        db.add(notif)
        await db.flush()
        payloads.append(
            {
                "user_id": user.id,
                "id": notif.id,
                "type": notif.type,
                "title": notif.title,
                "body": notif.body,
                "link": notif.link,
                "read": notif.read,
                "created_at": notif.created_at.isoformat(),
            }
        )
    for p in payloads:
        await manager.broadcast_to_user(p["user_id"], "notification.created", p)
