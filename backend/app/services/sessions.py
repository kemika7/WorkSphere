"""Refresh-token persistence and rotation.

Each browser/device is a *session* (``session_id``). Within a session, the
refresh token rotates on every ``/auth/refresh`` call: the old row is marked
revoked + linked to the new row's id via ``replaced_by``. Detecting an attempt
to reuse a revoked token would let us harden further (revoke the whole session
chain) — left as a TODO.
"""
import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.jwt import create_access_token, create_refresh_token
from app.config import settings
from app.models.refresh_token import RefreshToken
from app.models.user import User


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def issue_session(
    db: AsyncSession,
    user: User,
    *,
    user_agent: str | None = None,
    ip: str | None = None,
    session_id: str | None = None,
) -> tuple[str, str, str]:
    """Create a new (or extend an existing) session and return tokens.

    Returns ``(access_token, refresh_token, session_id)``.
    """
    sid = session_id or uuid.uuid4().hex
    refresh = create_refresh_token(user.id, session_id=sid)
    expires = _now() + timedelta(days=settings.refresh_token_expire_days)

    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(refresh),
            session_id=sid,
            user_agent=(user_agent or "")[:500] or None,
            ip=(ip or "")[:64] or None,
            expires_at=expires,
        )
    )
    access = create_access_token(
        user.id, email=user.email, role=user.role, session_id=sid
    )
    return access, refresh, sid


async def rotate_refresh_token(
    db: AsyncSession,
    *,
    user: User,
    old_token: str,
    user_agent: str | None = None,
    ip: str | None = None,
) -> tuple[str, str, str]:
    """Validate the old refresh token, revoke it, and issue a fresh pair."""
    h = hash_token(old_token)
    row = (
        await db.execute(select(RefreshToken).where(RefreshToken.token_hash == h))
    ).scalar_one_or_none()
    if not row or row.revoked_at is not None or row.expires_at < _now():
        raise ValueError("Refresh token invalid or expired")
    if row.user_id != user.id:
        raise ValueError("Refresh token does not belong to user")

    access, new_refresh, sid = await issue_session(
        db,
        user,
        user_agent=user_agent,
        ip=ip,
        session_id=row.session_id,
    )
    new_row = (
        await db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == hash_token(new_refresh))
        )
    ).scalar_one()
    row.revoked_at = _now()
    row.replaced_by = new_row.id
    return access, new_refresh, sid


async def revoke_refresh_token(db: AsyncSession, token: str) -> None:
    h = hash_token(token)
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == h, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=_now())
    )


async def revoke_session(db: AsyncSession, user_id: str, session_id: str) -> int:
    res = await db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.user_id == user_id,
            RefreshToken.session_id == session_id,
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=_now())
    )
    return res.rowcount or 0


async def revoke_all_sessions(db: AsyncSession, user_id: str) -> int:
    res = await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=_now())
    )
    return res.rowcount or 0


async def list_active_sessions(db: AsyncSession, user_id: str) -> list[dict]:
    """Return the *latest* row per session, filtered to non-revoked, non-expired."""
    rows = (
        await db.execute(
            select(RefreshToken)
            .where(
                RefreshToken.user_id == user_id,
                RefreshToken.revoked_at.is_(None),
                RefreshToken.expires_at > _now(),
            )
            .order_by(RefreshToken.created_at.desc())
        )
    ).scalars().all()
    seen: set[str] = set()
    result: list[dict] = []
    for r in rows:
        if r.session_id in seen:
            continue
        seen.add(r.session_id)
        result.append(
            {
                "session_id": r.session_id,
                "user_agent": r.user_agent,
                "ip": r.ip,
                "created_at": r.created_at,
                "expires_at": r.expires_at,
            }
        )
    return result


async def session_is_active(db: AsyncSession, user_id: str, session_id: str) -> bool:
    row = (
        await db.execute(
            select(RefreshToken)
            .where(
                RefreshToken.user_id == user_id,
                RefreshToken.session_id == session_id,
                RefreshToken.revoked_at.is_(None),
                RefreshToken.expires_at > _now(),
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    return row is not None
