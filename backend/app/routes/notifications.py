from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select, update

from app.deps import CurrentUser, DbSession
from app.models.notification import Notification
from app.websocket.manager import manager

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _serialize(n: Notification) -> dict:
    return {
        "id": n.id,
        "type": n.type,
        "title": n.title,
        "body": n.body,
        "link": n.link,
        "read": n.read,
        "created_at": n.created_at.isoformat(),
    }


@router.get("")
async def list_notifications(current: CurrentUser, db: DbSession) -> list[dict]:
    rows = (
        await db.execute(
            select(Notification)
            .where(Notification.user_id == current.id)
            .order_by(desc(Notification.created_at))
            .limit(50)
        )
    ).scalars().all()
    return [_serialize(n) for n in rows]


@router.get("/unread-count")
async def unread_count(current: CurrentUser, db: DbSession) -> dict:
    n = (
        await db.execute(
            select(func.count(Notification.id)).where(
                Notification.user_id == current.id, Notification.read.is_(False)
            )
        )
    ).scalar_one()
    return {"unread": int(n or 0)}


@router.post("/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_read(notification_id: str, current: CurrentUser, db: DbSession) -> None:
    n = (
        await db.execute(
            select(Notification).where(
                Notification.id == notification_id, Notification.user_id == current.id
            )
        )
    ).scalar_one_or_none()
    if not n:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    n.read = True
    await db.commit()
    await manager.broadcast_to_user(current.id, "notification.read", {"id": n.id})


@router.post("/read-all", status_code=status.HTTP_204_NO_CONTENT)
async def read_all(current: CurrentUser, db: DbSession) -> None:
    await db.execute(
        update(Notification)
        .where(Notification.user_id == current.id, Notification.read.is_(False))
        .values(read=True)
    )
    await db.commit()
    await manager.broadcast_to_user(current.id, "notification.read_all", {})


class CreateIn(BaseModel):
    user_id: str
    type: str = Field(default="info")
    title: str = Field(min_length=1, max_length=255)
    body: str | None = None
    link: str | None = None


@router.post("")
async def create_notification(
    payload: CreateIn, current: CurrentUser, db: DbSession
) -> dict:
    if current.role not in {"owner", "admin"} and current.id != payload.user_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot create for another user")
    n = Notification(**payload.model_dump())
    db.add(n)
    await db.commit()
    await db.refresh(n)
    payload_out = _serialize(n)
    await manager.broadcast_to_user(n.user_id, "notification.created", payload_out)
    return payload_out
