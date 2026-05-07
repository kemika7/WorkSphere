from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import distinct, select

from app.deps import CurrentUser, DbSession
from app.models.chat import ChatMessage
from app.models.user import User
from app.services.mentions import notify_mentions, resolve_mentions
from app.websocket.manager import manager

router = APIRouter(prefix="/chat", tags=["chat"])

DEFAULT_CHANNELS = ["general", "engineering", "design", "product"]


class ChatIn(BaseModel):
    channel: str = Field(default="general", min_length=1, max_length=120)
    content: str = Field(min_length=1, max_length=2000)


def _serialize(msg: ChatMessage, user_name: str | None) -> dict:
    return {
        "id": msg.id,
        "channel": msg.channel,
        "user_id": msg.user_id,
        "user_name": user_name,
        "content": msg.content,
        "created_at": msg.created_at.isoformat(),
    }


@router.get("/channels")
async def list_channels(_: CurrentUser, db: DbSession) -> list[str]:
    used = (
        await db.execute(select(distinct(ChatMessage.channel)))
    ).scalars().all()
    return sorted(set(DEFAULT_CHANNELS) | set(used))


@router.get("/{channel}")
async def list_messages(channel: str, _: CurrentUser, db: DbSession) -> list[dict]:
    rows = (
        await db.execute(
            select(ChatMessage)
            .where(ChatMessage.channel == channel)
            .order_by(ChatMessage.created_at)
            .limit(200)
        )
    ).scalars().all()
    if not rows:
        return []
    user_ids = list({m.user_id for m in rows})
    users = {
        u.id: u.name
        for u in (await db.execute(select(User).where(User.id.in_(user_ids)))).scalars().all()
    }
    return [_serialize(m, users.get(m.user_id)) for m in rows]


@router.post("")
async def send_message(payload: ChatIn, current: CurrentUser, db: DbSession) -> dict:
    msg = ChatMessage(channel=payload.channel, user_id=current.id, content=payload.content)
    db.add(msg)
    await db.flush()

    mentioned = await resolve_mentions(db, payload.content)
    mentioned = [u for u in mentioned if u.id != current.id]
    await notify_mentions(
        db,
        actor_name=current.name,
        title=f"Mentioned in #{payload.channel}",
        body=payload.content,
        link=f"/chat?channel={payload.channel}",
        mentioned=mentioned,
    )
    await db.commit()
    await db.refresh(msg)

    out = _serialize(msg, current.name)
    await manager.broadcast("chat.message", out)
    return out
